import { v4 as uuidv4 } from "uuid";
import { withTransaction } from "../../shared/transaction.js";
import { sendNotification } from "../../shared/email/emailService.js";
import {
  ACTIVE_STATUSES, canChangeStatus, isReopen, nextStatuses, NOTE_REQUIRED, parseJson,
} from "./admissionRules.js";
import { cleanForm, SEAT_CATEGORIES } from "./applicationForm.js";
import { loadDocuments, publicDocument, sendDocument } from "./studentApplicationsController.js";
import { q } from "./procedureController.js";

const PAGE_SIZE = 20;
const STEP_STATES = ["pending", "scheduled", "completed", "failed", "skipped"];
const STATUS_TEXT = {
  under_review: "under review", changes_requested: "waiting for your changes", shortlisted: "shortlisted",
  waitlisted: "on the waiting list", accepted: "accepted", rejected: "not accepted",
};
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Runs before every route below: a campus admin can only reach their own campus. */
export const requireOwnCampus = async (req, res, next) => {
  try {
    const [campus] = await q("SELECT id, name, university_id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1", [req.params.campusId, req.user.id]);
    if (!campus) return res.status(403).json({ message: "You can only open applicants of your own campus." });
    req.campus = campus;
    return next();
  } catch (e) {
    console.error("requireOwnCampus:", e.message);
    return res.status(500).json({ message: "Server error" });
  }
};

/** Loads req.application. Drafts do not exist for a campus; a withdrawal ends its access. */
export const requireApplication = async (req, res, next) => {
  try {
    const [application] = await q("SELECT * FROM student_applications WHERE id = ? AND campus_id = ?", [req.params.appId, req.campus.id]);
    if (!application || application.status === "draft") return res.status(404).json({ message: "Application not found." });
    if (application.status === "withdrawn") return res.status(410).json({ message: "The student withdrew this application." });
    req.application = application;
    return next();
  } catch (e) {
    console.error("requireApplication:", e.message);
    return res.status(500).json({ message: "Server error" });
  }
};

const like = (value) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

/** GET /api/campus/:campusId/applications?status&program&category&search&sort&page */
export const listApplicants = async (req, res) => {
  try {
    const { status, program, category, sort } = req.query;
    const search = text(req.query.search, 100);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const where = ["campus_id = ?", "status IN (?)"];
    const values = [req.campus.id, ACTIVE_STATUSES.includes(status) ? [status] : ACTIVE_STATUSES];
    if (typeof program === "string" && program) { where.push("campus_program_id = ?"); values.push(program); }
    if (SEAT_CATEGORIES.includes(category)) { where.push("seat_category = ?"); values.push(category); }
    if (search) { where.push("(applicant_name LIKE ? OR reference_no LIKE ?)"); values.push(like(search), like(search)); }
    const clause = where.join(" AND ");
    const order = sort === "marks" ? "merit_percentage DESC, submitted_at ASC" : "submitted_at DESC";

    const [applications, [{ total }], counts, programs] = await Promise.all([
      q(
        `SELECT id, reference_no, applicant_name, program_name, seat_category, merit_percentage, status, submitted_at
         FROM student_applications WHERE ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`,
        [...values, PAGE_SIZE, (page - 1) * PAGE_SIZE]
      ),
      q(`SELECT COUNT(*) AS total FROM student_applications WHERE ${clause}`, values),
      q("SELECT status, COUNT(*) AS n FROM student_applications WHERE campus_id = ? AND status IN (?) GROUP BY status", [req.campus.id, ACTIVE_STATUSES]),
      q("SELECT campus_program_id AS id, MAX(program_name) AS name FROM student_applications WHERE campus_id = ? AND status IN (?) GROUP BY campus_program_id ORDER BY name", [req.campus.id, ACTIVE_STATUSES]),
    ]);
    return res.json({
      applications, programs, page,
      total: Number(total), pages: Math.max(1, Math.ceil(Number(total) / PAGE_SIZE)),
      counts: { ...Object.fromEntries(ACTIVE_STATUSES.map((s) => [s, 0])), ...Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) },
    });
  } catch (e) {
    console.error("listApplicants:", e.message);
    return res.status(500).json({ message: "Could not load applicants." });
  }
};

/** GET /api/campus/:campusId/applications/marks?program= - applicants of one program, highest marks first */
export const listByMarks = async (req, res) => {
  const program = req.query.program;
  if (typeof program !== "string" || !program) return res.status(400).json({ message: "Choose a program." });
  try {
    const rows = await q(
      `SELECT a.id, a.reference_no, a.applicant_name, a.seat_category, a.merit_percentage, a.status, a.form_data,
              (SELECT s.marks_obtained FROM application_steps s WHERE s.application_id = a.id AND s.step_type = 'entry_test' AND s.marks_obtained IS NOT NULL ORDER BY s.step_order LIMIT 1) AS test_marks,
              (SELECT s.marks_total FROM application_steps s WHERE s.application_id = a.id AND s.step_type = 'entry_test' AND s.marks_obtained IS NOT NULL ORDER BY s.step_order LIMIT 1) AS test_total
       FROM student_applications a WHERE a.campus_id = ? AND a.campus_program_id = ? AND a.status IN (?)
       ORDER BY a.merit_percentage DESC, test_marks DESC, a.submitted_at ASC`,
      [req.campus.id, program, ACTIVE_STATUSES.filter((s) => s !== "rejected")]
    );
    return res.json(rows.map(({ form_data, ...row }) => {
      const test = parseJson(form_data, {})?.test || {};
      return { ...row, own_test: test.score ? `${test.test_name || test.test_type}: ${test.score}${test.total ? `/${test.total}` : ""}` : "" };
    }));
  } catch (e) {
    console.error("listByMarks:", e.message);
    return res.status(500).json({ message: "Could not load the list." });
  }
};

/** GET /api/campus/:campusId/applications/:appId - the complete submitted form */
export const getApplicant = async (req, res) => {
  try {
    const a = req.application;
    const [documents, steps, history, [signup]] = await Promise.all([
      loadDocuments(a.id),
      q("SELECT id, step_order, step_type, title, state, scheduled_at, venue, marks_obtained, marks_total, note FROM application_steps WHERE application_id = ? ORDER BY step_order", [a.id]),
      q("SELECT from_status, to_status, note, actor_role, created_at FROM application_history WHERE application_id = ? ORDER BY id", [a.id]),
      q("SELECT email FROM Student_signup WHERE id = ?", [a.student_uid]),
    ]);
    return res.json({
      application: {
        id: a.id, reference_no: a.reference_no, status: a.status, status_note: a.status_note, program_name: a.program_name,
        program_level: a.program_level, intake_name: a.intake_name, submitted_at: a.submitted_at,
      },
      campus: { name: req.campus.name },
      email: signup?.email || null,
      form: cleanForm(parseJson(a.form_data, {}), a.program_level),
      // While changes are requested, this shows the edits the student has saved so far.
      documents: documents.map(publicDocument),
      steps,
      history: history.filter((h) => h.to_status !== "draft"),
      next_statuses: nextStatuses(a.status),
    });
  } catch (e) {
    console.error("getApplicant:", e.message);
    return res.status(500).json({ message: "Could not load the application." });
  }
};

/** GET /api/campus/:campusId/applications/:appId/documents/:docId */
export const viewApplicantDocument = async (req, res) => {
  try {
    return await sendDocument(res, req.application.id, req.params.docId);
  } catch (e) {
    console.error("viewApplicantDocument:", e.message);
    return res.status(500).json({ message: "Could not open the file." });
  }
};

/** Only the student is emailed. The message holds no CNIC, marks or documents. */
const notifyStudent = async (application, subject, body) => {
  const [student] = await q("SELECT email FROM Student_signup WHERE id = ?", [application.student_uid]);
  sendNotification({
    recipientUid: application.student_uid, recipientEmail: student?.email, subject, type: "student_application",
    body: `${body}\n\nLog in to UniFinder and open My Applications to see the details.`,
  });
};
const logForCampus = (req, action, description) =>
  q(
    `INSERT INTO activity_log (id, university_id, campus_id, actor_user_id, actor_name, action, entity_type, entity_id, description)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [uuidv4(), req.campus.university_id, req.campus.id, req.user.id, req.campus.name, action, "student_application", req.application.id, description]
  ).catch((e) => console.error("activity_log:", e.message));

/** PATCH /api/campus/:campusId/applications/:appId/status { status, note } */
export const changeStatus = async (req, res) => {
  const { application, campus } = req;
  const to = req.body?.status;
  const note = text(req.body?.note, 1000);
  if (!canChangeStatus("campus", application.status, to)) return res.status(409).json({ message: "This status change is not allowed." });
  if (!note && (NOTE_REQUIRED.includes(to) || isReopen(application.status, to))) {
    return res.status(400).json({ message: "Please write a note for the student." });
  }
  try {
    await withTransaction(async (query) => {
      const result = await query(
        "UPDATE student_applications SET status = ?, status_note = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ? AND status = ?",
        [to, note || null, req.user.id, application.id, application.status]
      );
      if (!result.affectedRows) throw Object.assign(new Error("status changed"), { conflict: true });
      await query(
        "INSERT INTO application_history (application_id, from_status, to_status, note, actor_role) VALUES (?,?,?,?,'campus')",
        [application.id, application.status, to, note || null]
      );
    });
    await notifyStudent(
      application, `Application ${application.reference_no}: ${STATUS_TEXT[to]}`,
      `Your application for ${application.program_name} at ${campus.name} is now ${STATUS_TEXT[to]}.`
    ).catch((e) => console.error("notifyStudent:", e.message));
    // Reference only, no student name: the university admin can read this log.
    logForCampus(req, "application_status_updated", `Application ${application.reference_no} is now ${to.replace("_", " ")}.`);
    return res.json({ message: "Status updated. The student can see it now." });
  } catch (e) {
    if (e.conflict) return res.status(409).json({ message: "This application was changed a moment ago. Please refresh." });
    console.error("changeStatus:", e.message);
    return res.status(500).json({ message: "Could not update the status." });
  }
};

/** PATCH /api/campus/:campusId/applications/:appId/steps/:stepId */
export const updateStep = async (req, res) => {
  const { application, campus } = req;
  const { state } = req.body || {};
  const scheduled = text(req.body?.scheduled_at, 16).replace("T", " ") || null;
  const number = (value) => (value === "" || value == null ? null : Number(value));
  const got = number(req.body?.marks_obtained);
  const total = number(req.body?.marks_total);
  if (!STEP_STATES.includes(state)) return res.status(400).json({ message: "Choose a valid state." });
  if (scheduled && (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(scheduled) || Number.isNaN(Date.parse(scheduled.replace(" ", "T"))))) {
    return res.status(400).json({ message: "Enter a valid date and time." });
  }
  if (state === "scheduled" && !scheduled) return res.status(400).json({ message: "Choose the date and time." });
  if ([got, total].some((n) => n != null && (!Number.isFinite(n) || n < 0 || n > 99999))) return res.status(400).json({ message: "Enter valid marks." });
  if (got != null && total == null) return res.status(400).json({ message: "Enter the total marks too." });
  if (got != null && got > total) return res.status(400).json({ message: "Marks cannot be more than the total." });
  if (["accepted", "rejected"].includes(application.status) && ["scheduled"].includes(state)) {
    return res.status(409).json({ message: "Reopen the application before scheduling a step." });
  }
  try {
    const [step] = await q("SELECT title, state, scheduled_at FROM application_steps WHERE id = ? AND application_id = ?", [req.params.stepId, application.id]);
    if (!step) return res.status(404).json({ message: "Step not found." });
    await q(
      "UPDATE application_steps SET state = ?, scheduled_at = ?, venue = ?, marks_obtained = ?, marks_total = ?, note = ? WHERE id = ?",
      [state, scheduled, text(req.body?.venue, 255) || null, got, total, text(req.body?.note, 1000) || null, req.params.stepId]
    );
    const changed = state === "scheduled" && (step.state !== "scheduled" || String(step.scheduled_at || "").slice(0, 16) !== scheduled);
    if (changed) {
      const venue = text(req.body?.venue, 255);
      await notifyStudent(
        application, `${step.title} scheduled: ${application.reference_no}`,
        `${step.title} for your application to ${campus.name} is on ${scheduled}${venue ? ` at ${venue}` : ""}.`
      ).catch((e) => console.error("notifyStudent:", e.message));
    }
    logForCampus(req, "application_step_updated", `${step.title} for application ${application.reference_no} is now ${state}.`);
    return res.json({ message: changed ? "Saved. The student can see it now." : "Saved." });
  } catch (e) {
    console.error("updateStep:", e.message);
    return res.status(500).json({ message: "Could not save this step." });
  }
};
