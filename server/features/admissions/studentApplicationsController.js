import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import { UPLOADS_DIR } from "../../shared/paths.js";
import { withTransaction } from "../../shared/transaction.js";
import { canApplyNow, getAdmissionStatus } from "../../shared/utils/admissionStatus.js";
import {
  applicationMode, canChangeStatus, EDITABLE_STATUSES, levelGroup, parseJson, profileLevel, stepsForLevel,
} from "./admissionRules.js";
import {
  cleanForm, documentList, fillEmpty, meritPercentage, prefillForm, validateForm,
} from "./applicationForm.js";
import {
  detectType, filePathOf, isAllowedType, readProfileFile, removeFile, removeFolder, safeUserId, storeFile,
} from "./applicationFiles.js";
import { loadSteps, q } from "./procedureController.js";

const fail = (res, where, message) => (e) => {
  console.error(`${where}:`, e.message);
  return res.status(500).json({ message });
};

// ── Shared loaders ───────────────────────────────────────────────────────────

const loadOffer = async (campusProgramId) => {
  const [row] = await q(
    `SELECT cp.id, cp.campus_id, cp.status AS offer_status, cp.shifts, cp.details,
            p.name, p.degree_type, p.level,
            c.name AS campus_name, c.university_id, c.campus_admin_uid, c.status AS campus_status, c.city,
            c.admission_open, c.admission_close, c.admission_status_override, c.intake_name,
            c.required_documents, c.quota_policy, u.name AS university_name
     FROM campus_programs cp
     JOIN campuses c ON c.id = cp.campus_id
     LEFT JOIN programs p ON p.id = cp.program_id
     LEFT JOIN universities u ON u.id = c.university_id
     WHERE cp.id = ? LIMIT 1`,
    [campusProgramId]
  );
  if (!row) return null;
  const details = parseJson(row.details, {});
  const name = row.name || details.original_name || "";
  const degree = row.degree_type || "";
  return {
    ...row,
    details,
    shift_list: String(row.shifts || "").split(/[,/]/).map((s) => s.trim()).filter(Boolean),
    program_name: degree && name && !name.toLowerCase().startsWith(degree.toLowerCase()) ? `${degree} ${name}` : name,
  };
};

const loadStudent = async (uid) => {
  const [[profile], [signup], academic, tests] = await Promise.all([
    q("SELECT * FROM Student_Profile WHERE user_uid = ?", [uid]),
    q("SELECT name, email FROM Student_signup WHERE id = ?", [uid]),
    q("SELECT * FROM student_academic_records WHERE user_uid = ? ORDER BY end_year DESC", [uid]),
    q("SELECT * FROM student_test_scores WHERE user_uid = ? ORDER BY test_date DESC", [uid]),
  ]);
  return { profile, signup, academic, tests };
};

export const loadDocuments = (applicationId) =>
  q("SELECT id, doc_key, label, original_name, stored_name, mime_type, size FROM application_documents WHERE application_id = ? ORDER BY created_at", [applicationId]);
export const publicDocument = (d) => ({
  id: d.id, doc_key: d.doc_key, label: d.label, original_name: d.original_name, mime_type: d.mime_type, size: d.size,
});

const ownApplication = async (req) => {
  const [row] = await q("SELECT * FROM student_applications WHERE id = ? AND student_uid = ?", [req.params.id, req.user.id]);
  return row || null;
};

const context = async (application) => {
  const offer = await loadOffer(application.campus_program_id);
  const steps = await loadSteps(application.university_id);
  const form = cleanForm(parseJson(application.form_data, {}), application.program_level);
  const documents = documentList({ campus: offer, steps, programLevel: application.program_level, form });
  return { offer, steps, form, documents };
};
const check = (form, { offer, documents }, uploaded) =>
  validateForm(form, { shifts: offer?.shift_list || [], documents, uploaded: uploaded.map((d) => d.doc_key) });

/** Copies files the profile already has into the draft, only where the draft has none. */
const copyProfileFiles = async (applicationId, student, uid) => {
  const certificate = (level) => student.academic.find((r) => r.level_type === level)?.certificate_url;
  const sources = [
    ["photo", "Passport-size Photograph", student.profile?.photo_url],
    ["cnic", "CNIC / B-Form", student.profile?.cnic_doc_url],
    ["father_cnic", "Father / Guardian CNIC", student.profile?.father_cnic_doc_url],
    ["domicile", "Domicile Certificate", student.profile?.domicile_doc_url],
    ["matric", "Matric / O-Level Certificate", certificate("Matric")],
    ["intermediate", "Intermediate / A-Level Result Card", certificate("Intermediate")],
    ["bachelor", "Bachelor's Transcript / Degree", certificate("Bachelor")],
    ["ms_mphil", "MS / MPhil Transcript / Degree", certificate("MS_MPhil")],
    ["test_score", "Entry Test Score Card", student.tests[0]?.scorecard_url],
  ];
  const existing = new Set((await loadDocuments(applicationId)).map((d) => d.doc_key));
  for (const [key, label, url] of sources) {
    if (!url || existing.has(key)) continue;
    const file = await readProfileFile(uid, url);
    const type = detectType(file?.buffer);
    if (!file || !isAllowedType(key, type)) continue;
    const saved = await storeFile(applicationId, file.buffer, type);
    await q(
      `INSERT IGNORE INTO application_documents (id, application_id, doc_key, label, stored_name, original_name, mime_type, size)
       VALUES (?,?,?,?,?,?,?,?)`,
      [uuidv4(), applicationId, key, label, saved.storedName, file.name.slice(0, 255), saved.mimeType, saved.size]
    );
  }
};

const closedMessage = (offer) =>
  getAdmissionStatus(offer) === "upcoming" ? "Admissions at this campus have not opened yet." : "Admissions are closed at this campus.";

// ── Start or continue ────────────────────────────────────────────────────────

/** POST /api/student/applications { campus_program_id } - returns the draft to edit */
export const startApplication = async (req, res) => {
  const programId = req.body?.campus_program_id;
  if (typeof programId !== "string" || !programId) return res.status(400).json({ message: "Please choose a program." });
  const uid = req.user.id;
  try {
    const offer = await loadOffer(programId);
    if (!offer || offer.offer_status !== "published" || offer.campus_status !== "active" || !offer.program_name) {
      return res.status(404).json({ message: "This program is not available." });
    }
    const intake = offer.intake_name || "";
    const find = async () => (await q(
      "SELECT id, status, reference_no, form_data, program_level FROM student_applications WHERE student_uid = ? AND campus_program_id = ? AND intake_name = ?",
      [uid, programId, intake]
    ))[0];
    let existing = await find();
    if (existing && !["draft", "changes_requested", "withdrawn"].includes(existing.status)) {
      return res.status(409).json({
        code: "ALREADY_APPLIED", id: existing.id,
        message: `You have already applied for this program (${existing.reference_no}).`,
      });
    }
    if (existing?.status === "changes_requested") return res.json({ id: existing.id });

    if (!offer.campus_admin_uid) return res.status(409).json({ message: "This campus is not accepting online applications yet." });
    if (!canApplyNow(offer)) return res.status(409).json({ code: "ADMISSION_CLOSED", message: closedMessage(offer) });

    const student = await loadStudent(uid);
    const fresh = prefillForm(student, offer.level);
    if (!existing) {
      const id = uuidv4();
      const reference = `APP-${new Date().getFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      // Two tabs at the same moment: the unique key keeps one row and both continue with it.
      await q(
        `INSERT INTO student_applications
           (id, reference_no, student_uid, campus_id, university_id, campus_program_id, program_name,
            program_level, intake_name, status, form_data)
         VALUES (?,?,?,?,?,?,?,?,?,'draft',?)`,
        [id, reference, uid, offer.campus_id, offer.university_id, programId, offer.program_name, offer.level, intake, JSON.stringify(fresh)]
      ).catch((e) => { if (e.code !== "ER_DUP_ENTRY") throw e; });
      existing = await find();
    } else if (existing.status === "withdrawn") {
      const old = await loadDocuments(existing.id);
      await withTransaction(async (query) => {
        await query("DELETE FROM application_documents WHERE application_id = ?", [existing.id]);
        await query("DELETE FROM application_steps WHERE application_id = ?", [existing.id]);
        await query(
          `UPDATE student_applications SET status = 'draft', status_note = NULL, submitted_at = NULL, reviewed_by = NULL,
             reviewed_at = NULL, merit_percentage = NULL, program_name = ?, program_level = ?, form_data = ? WHERE id = ?`,
          [offer.program_name, offer.level, JSON.stringify(fresh), existing.id]
        );
        await query(
          "INSERT INTO application_history (application_id, from_status, to_status, actor_role) VALUES (?, 'withdrawn', 'draft', 'student')",
          [existing.id]
        );
      });
      await Promise.all(old.map((d) => removeFile(existing.id, d.stored_name)));
    } else {
      // Continue a draft: pick up anything added to the profile since, without touching typed values.
      const merged = fillEmpty(cleanForm(parseJson(existing.form_data, {}), offer.level), fresh);
      await q("UPDATE student_applications SET form_data = ?, program_level = ? WHERE id = ? AND status = 'draft'", [JSON.stringify(merged), offer.level, existing.id]);
    }
    await copyProfileFiles(existing.id, student, uid);
    return res.status(201).json({ id: existing.id });
  } catch (e) {
    return fail(res, "startApplication", "Could not open the admission form.")(e);
  }
};

// ── Read ─────────────────────────────────────────────────────────────────────

/** GET /api/student/applications */
export const listMyApplications = async (req, res) => {
  try {
    return res.json(await q(
      `SELECT a.id, a.reference_no, a.campus_id, a.campus_program_id, a.program_name, a.intake_name, a.status,
              a.status_note, a.submitted_at, a.updated_at, c.name AS campus_name, c.city, u.name AS university_name
       FROM student_applications a
       LEFT JOIN campuses c ON c.id = a.campus_id
       LEFT JOIN universities u ON u.id = a.university_id
       WHERE a.student_uid = ? ORDER BY COALESCE(a.submitted_at, a.updated_at) DESC`,
      [req.user.id]
    ));
  } catch (e) {
    return fail(res, "listMyApplications", "Could not load your applications.")(e);
  }
};

/** GET /api/student/applications/:id - everything the form, tracker and print page need */
export const getMyApplication = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    const ctx = await context(application);
    const [uploaded, progress, history, [signup]] = await Promise.all([
      loadDocuments(application.id),
      q("SELECT id, step_order, step_type, title, state, scheduled_at, venue, marks_obtained, marks_total, note FROM application_steps WHERE application_id = ? ORDER BY step_order", [application.id]),
      q("SELECT from_status, to_status, note, actor_role, created_at FROM application_history WHERE application_id = ? ORDER BY id", [application.id]),
      q("SELECT email FROM Student_signup WHERE id = ?", [req.user.id]),
    ]);
    const group = levelGroup(application.program_level);
    const { offer } = ctx;
    return res.json({
      application: {
        id: application.id, reference_no: application.reference_no, status: application.status,
        status_note: application.status_note, program_name: application.program_name,
        program_level: application.program_level, intake_name: application.intake_name,
        submitted_at: application.submitted_at, campus_id: application.campus_id, campus_program_id: application.campus_program_id,
      },
      campus: {
        name: offer?.campus_name || null, university_name: offer?.university_name || null,
        city: offer?.city || null, quota_policy: offer?.quota_policy || null,
      },
      offer: {
        shifts: offer?.shift_list || [], entry_test: offer?.details?.entryTest || null,
        test_note: offer?.details?.testNote || null,
        interview: offer?.details?.interviewOn ? offer.details.interviewNote || "Interview required" : null,
        merit: Array.isArray(offer?.details?.merit) ? offer.details.merit : [],
        eligibility: Array.isArray(offer?.details?.eligibility) ? offer.details.eligibility : [],
      },
      email: signup?.email || null,
      editable: EDITABLE_STATUSES.includes(application.status),
      mode: applicationMode(ctx.steps, group),
      can_submit_now: application.status === "changes_requested" || (offer ? canApplyNow(offer) : false),
      procedure: stepsForLevel(ctx.steps, group),
      form: ctx.form,
      required_documents: ctx.documents,
      documents: uploaded.map(publicDocument),
      errors: EDITABLE_STATUSES.includes(application.status) ? check(ctx.form, ctx, uploaded) : {},
      steps: progress,
      history: history.filter((h) => h.to_status !== "draft"),
    });
  } catch (e) {
    return fail(res, "getMyApplication", "Could not load the application.")(e);
  }
};

// ── Edit ─────────────────────────────────────────────────────────────────────

/** PUT /api/student/applications/:id { form } - saves the draft and reports what is still missing */
export const saveDraft = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    const form = cleanForm(req.body?.form, application.program_level);
    const result = await q(
      "UPDATE student_applications SET form_data = ?, updated_at = NOW() WHERE id = ? AND status IN (?)",
      [JSON.stringify(form), application.id, EDITABLE_STATUSES]
    );
    if (!result.affectedRows) return res.status(409).json({ message: "This application can no longer be edited." });
    const ctx = await context({ ...application, form_data: form });
    return res.json({ errors: check(form, ctx, await loadDocuments(application.id)), required_documents: ctx.documents });
  } catch (e) {
    return fail(res, "saveDraft", "Could not save the form.")(e);
  }
};

/** POST /api/student/applications/:id/documents (multipart: doc_key, file) */
export const uploadDocument = async (req, res) => {
  let saved;
  let application;
  try {
    application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    if (!EDITABLE_STATUSES.includes(application.status)) return res.status(409).json({ message: "This application can no longer be edited." });
    const { documents } = await context(application);
    const wanted = documents.find((d) => d.key === req.body?.doc_key);
    if (!wanted) return res.status(400).json({ message: "This document is not part of the form." });
    const type = detectType(req.file?.buffer);
    if (!isAllowedType(wanted.key, type)) {
      return res.status(400).json({ message: wanted.key === "photo" ? "The photo must be a JPG, PNG or WEBP image." : "Only PDF, JPG and PNG files are allowed." });
    }
    const [before] = await q("SELECT stored_name FROM application_documents WHERE application_id = ? AND doc_key = ?", [application.id, wanted.key]);
    saved = await storeFile(application.id, req.file.buffer, type);
    await q(
      `INSERT INTO application_documents (id, application_id, doc_key, label, stored_name, original_name, mime_type, size)
       VALUES (?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE label = VALUES(label), stored_name = VALUES(stored_name),
         original_name = VALUES(original_name), mime_type = VALUES(mime_type), size = VALUES(size)`,
      [uuidv4(), application.id, wanted.key, wanted.label, saved.storedName, String(req.file.originalname || "").slice(0, 255), saved.mimeType, saved.size]
    );
    if (before) await removeFile(application.id, before.stored_name);
    return res.status(201).json({ documents: (await loadDocuments(application.id)).map(publicDocument) });
  } catch (e) {
    if (saved) await removeFile(application.id, saved.storedName);
    return fail(res, "uploadDocument", "Could not upload the file.")(e);
  }
};

/** DELETE /api/student/applications/:id/documents/:docId */
export const deleteDocument = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    if (!EDITABLE_STATUSES.includes(application.status)) return res.status(409).json({ message: "This application can no longer be edited." });
    const [doc] = await q("SELECT stored_name FROM application_documents WHERE id = ? AND application_id = ?", [req.params.docId, application.id]);
    if (!doc) return res.status(404).json({ message: "File not found." });
    await q("DELETE FROM application_documents WHERE id = ?", [req.params.docId]);
    await removeFile(application.id, doc.stored_name);
    return res.json({ documents: (await loadDocuments(application.id)).map(publicDocument) });
  } catch (e) {
    return fail(res, "deleteDocument", "Could not remove the file.")(e);
  }
};

export const sendDocument = async (res, applicationId, docId) => {
  const [doc] = await q("SELECT stored_name, mime_type FROM application_documents WHERE id = ? AND application_id = ?", [docId, applicationId]);
  const filePath = doc && filePathOf(applicationId, doc.stored_name);
  if (!filePath) return res.status(404).json({ message: "File not found." });
  return res.sendFile(filePath, { headers: { "Content-Type": doc.mime_type, "Cache-Control": "private, no-store" } });
};

/** GET /api/student/applications/:id/documents/:docId */
export const viewDocument = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "File not found." });
    return await sendDocument(res, application.id, req.params.docId);
  } catch (e) {
    return fail(res, "viewDocument", "Could not open the file.")(e);
  }
};

// ── Submit, withdraw, delete ─────────────────────────────────────────────────

/** POST /api/student/applications/:id/submit { declaration, save_to_profile } */
export const submitApplication = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    if (!canChangeStatus("student", application.status, "submitted")) {
      return res.status(409).json({ message: "This application has already been submitted." });
    }
    if (req.body?.declaration !== true) return res.status(400).json({ message: "Please accept the declaration." });

    const ctx = await context(application);
    const { offer, form, steps } = ctx;
    const group = levelGroup(application.program_level);
    const first = application.status === "draft";
    // Answering a change request must work even after the closing date.
    if (first) {
      if (!offer || offer.offer_status !== "published" || offer.campus_status !== "active") {
        return res.status(409).json({ message: "This program is no longer available." });
      }
      if (!offer.campus_admin_uid) return res.status(409).json({ message: "This campus is not accepting online applications yet." });
      if (!canApplyNow(offer)) return res.status(409).json({ code: "ADMISSION_CLOSED", message: closedMessage(offer) });
      if (applicationMode(steps, group) === "physical") {
        return res.status(409).json({ code: "PHYSICAL_ONLY", message: "This university accepts this application in person only. Print the form and take it to the campus." });
      }
    }
    const errors = check(form, ctx, await loadDocuments(application.id));
    if (Object.keys(errors).length) {
      return res.status(422).json({ code: "INCOMPLETE", message: "Some required information is missing or not valid.", errors });
    }

    await withTransaction(async (query) => {
      const result = await query(
        `UPDATE student_applications
         SET status = 'submitted', status_note = NULL, submitted_at = COALESCE(submitted_at, NOW()), applicant_name = ?,
             seat_category = ?, merit_percentage = ?, intake_name = ?, program_name = ?
         WHERE id = ? AND status = ?`,
        [form.personal.full_name, form.program.seat_category, meritPercentage(form),
         first ? offer.intake_name || "" : application.intake_name,
         first ? offer.program_name || application.program_name : application.program_name, application.id, application.status]
      );
      if (!result.affectedRows) throw Object.assign(new Error("status changed"), { conflict: true });
      if (first) {
        const procedure = stepsForLevel(steps, group);
        if (procedure.length) {
          await query(
            "INSERT INTO application_steps (id, application_id, step_order, step_type, title, state, venue) VALUES ?",
            [procedure.map((s, i) => [uuidv4(), application.id, i + 1, s.step_type, s.title, s.step_type === "application" ? "completed" : "pending", s.venue])]
          );
        }
      }
      await query(
        "INSERT INTO application_history (application_id, from_status, to_status, actor_role) VALUES (?,?,'submitted','student')",
        [application.id, application.status]
      );
    });

    if (req.body?.save_to_profile === true) {
      // The application is already submitted: a profile problem must not turn that into an error.
      await saveToProfile(req.user.id, form, application).catch((e) => console.error("saveToProfile:", e.message));
    }
    return res.json({ message: "Application submitted.", reference_no: application.reference_no });
  } catch (e) {
    if (e.conflict || e.code === "ER_DUP_ENTRY") return res.status(409).json({ code: "ALREADY_APPLIED", message: "You have already applied for this program." });
    return fail(res, "submitApplication", "Could not submit the application.")(e);
  }
};

/** Fills EMPTY profile fields only. A saved value is never replaced. */
const saveToProfile = async (uid, form, application) => {
  const { personal, family, address, academic, test } = form;
  const [[profile], [signup]] = await Promise.all([
    q("SELECT * FROM Student_Profile WHERE user_uid = ?", [uid]),
    q("SELECT email, avatar_url FROM Student_signup WHERE id = ?", [uid]),
  ]);
  if (!profile) {
    await q("INSERT INTO Student_Profile (std_id, user_uid, email, nationality) VALUES (?,?,?,NULL)", [uuidv4(), uid, signup?.email || null]);
  }
  const columns = {
    full_name: personal.full_name, dob: personal.dob, gender: personal.gender, cnic: personal.cnic,
    nationality: personal.nationality, religion: personal.religion, blood_group: personal.blood_group,
    disability_notes: personal.disability_notes, mobile: personal.mobile, whatsapp: personal.whatsapp,
    father_name: family.father_name, father_cnic: family.father_cnic, father_occupation: family.father_occupation,
    guardian_contact: family.guardian_contact, domicile_province: address.domicile_province,
    domicile_district: address.domicile_district, city: address.city, address: address.permanent,
    mailing_address: address.same_mailing ? "" : address.mailing, target_level: profileLevel(application.program_level),
  };
  const empty = Object.entries(columns).filter(([key, value]) => value && !profile?.[key]);
  if (empty.length) {
    await q(
      `UPDATE Student_Profile SET ${empty.map(([key]) => `${key} = ?`).join(", ")} WHERE user_uid = ?`,
      [...empty.map(([, value]) => value), uid]
    );
  }

  // Files: copied into the student's own folder, again only where the profile has none.
  const documents = await loadDocuments(application.id);
  const userFolder = path.join(UPLOADS_DIR, "students", safeUserId(uid));
  const copyOut = async (key) => {
    const doc = documents.find((d) => d.doc_key === key);
    const source = doc && filePathOf(application.id, doc.stored_name);
    if (!source) return null;
    const photo = key === "photo";
    const name = photo ? `avatar${path.extname(doc.stored_name)}` : `${Date.now()}-${key}${path.extname(doc.stored_name)}`;
    const folder = path.join(userFolder, photo ? "avatar" : "documents");
    await fsp.mkdir(folder, { recursive: true });
    await fsp.copyFile(source, path.join(folder, name));
    return photo ? `/uploads/students/${safeUserId(uid)}/avatar/${name}` : `/api/student/files/${name}`;
  };
  for (const [key, column] of [["photo", "photo_url"], ["cnic", "cnic_doc_url"], ["father_cnic", "father_cnic_doc_url"], ["domicile", "domicile_doc_url"]]) {
    if (profile?.[column]) continue;
    const url = await copyOut(key);
    if (!url) continue;
    await q(`UPDATE Student_Profile SET ${column} = ? WHERE user_uid = ?`, [url, uid]);
    if (key === "photo" && !signup?.avatar_url) await q("UPDATE Student_signup SET avatar_url = ? WHERE id = ?", [url, uid]);
  }

  const saved = new Set((await q("SELECT level_type FROM student_academic_records WHERE user_uid = ?", [uid])).map((r) => r.level_type));
  const certificate = { Matric: "matric", Intermediate: "intermediate", Bachelor: "bachelor", MS_MPhil: "ms_mphil" };
  const orNull = (value) => (value === "" ? null : value);
  for (const r of academic) {
    if (saved.has(r.level_type)) continue;
    await q(
      `INSERT INTO student_academic_records
         (id, user_uid, level_type, institution, board_university, degree_program, roll_reg_number, end_year, result_status,
          expected_completion, score_type, marks_obtained, marks_total, cgpa, cgpa_scale, certificate_url)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [uuidv4(), uid, r.level_type, r.institution, r.board_university, r.degree_program, r.roll_reg_number, orNull(r.passing_year),
       r.result_status === "awaiting" ? "Result awaited" : "Completed", orNull(r.expected_completion), r.score_type,
       orNull(r.marks_obtained), orNull(r.marks_total), orNull(r.cgpa), orNull(r.cgpa_scale), await copyOut(certificate[r.level_type])]
    );
  }
  const [hasTest] = await q("SELECT id FROM student_test_scores WHERE user_uid = ? LIMIT 1", [uid]);
  if (test.test_type && !hasTest) {
    await q(
      "INSERT INTO student_test_scores (id, user_uid, test_type, test_name, score, percentile, test_date, scorecard_url) VALUES (?,?,?,?,?,?,?,?)",
      [uuidv4(), uid, test.test_type, orNull(test.test_name), orNull(test.score), orNull(test.percentile), orNull(test.test_date), await copyOut("test_score")]
    );
  }
};

/** POST /api/student/applications/:id/withdraw */
export const withdrawApplication = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    if (!canChangeStatus("student", application.status, "withdrawn")) {
      return res.status(409).json({ message: "This application can no longer be withdrawn." });
    }
    await withTransaction(async (query) => {
      const result = await query("UPDATE student_applications SET status = 'withdrawn' WHERE id = ? AND status = ?", [application.id, application.status]);
      if (!result.affectedRows) throw Object.assign(new Error("status changed"), { conflict: true });
      await query(
        "INSERT INTO application_history (application_id, from_status, to_status, actor_role) VALUES (?,?,'withdrawn','student')",
        [application.id, application.status]
      );
    });
    return res.json({ message: "Application withdrawn." });
  } catch (e) {
    if (e.conflict) return res.status(409).json({ message: "The campus has just updated this application. Please refresh." });
    return fail(res, "withdrawApplication", "Could not withdraw the application.")(e);
  }
};

/** DELETE /api/student/applications/:id - drafts only */
export const deleteDraft = async (req, res) => {
  try {
    const application = await ownApplication(req);
    if (!application) return res.status(404).json({ message: "Application not found." });
    const result = await q("DELETE FROM student_applications WHERE id = ? AND status = 'draft'", [application.id]);
    if (!result.affectedRows) return res.status(409).json({ message: "Only a draft can be deleted." });
    await removeFolder(application.id);
    return res.json({ message: "Draft deleted." });
  } catch (e) {
    return fail(res, "deleteDraft", "Could not delete the draft.")(e);
  }
};
