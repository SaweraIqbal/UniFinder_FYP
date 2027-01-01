import { v4 as uuidv4 } from "uuid";
import db from "../../shared/db.js";
import { withTransaction } from "../../shared/transaction.js";
import { ACTIVE_STATUSES, cleanSteps, parseJson } from "./admissionRules.js";

export const q = (sql, vals = []) =>
  new Promise((res, rej) => db.query(sql, vals, (e, r) => (e ? rej(e) : res(r))));

export const loadSteps = async (universityId) => {
  const rows = await q(
    `SELECT id, step_order, step_type, title, description, applies_to, application_mode, start_date,
            end_date, venue, fee_amount, fee_instructions, receipt_required
     FROM admission_procedure_steps WHERE university_id = ? ORDER BY step_order ASC`,
    [universityId]
  );
  return rows.map((s) => ({
    ...s,
    applies_to: parseJson(s.applies_to, []),
    fee_amount: s.fee_amount == null ? null : Number(s.fee_amount),
    receipt_required: Boolean(s.receipt_required),
  }));
};

/** The university always comes from the logged-in owner, never from the request. */
export const requireOwnUniversity = async (req, res, next) => {
  try {
    const [university] = await q("SELECT id, name FROM universities WHERE owner_uid = ? LIMIT 1", [req.user.id]);
    if (!university) return res.status(403).json({ message: "No university is linked to this account." });
    req.university = university;
    return next();
  } catch (e) {
    console.error("requireOwnUniversity:", e.message);
    return res.status(500).json({ message: "Server error" });
  }
};

/** GET /api/universities/me/admission-steps */
export const getMySteps = async (req, res) => {
  try {
    return res.json({ steps: await loadSteps(req.university.id) });
  } catch (e) {
    console.error("getMySteps:", e.message);
    return res.status(500).json({ message: "Could not load the admission procedure." });
  }
};

/** PUT /api/universities/me/admission-steps - replaces the whole ordered list */
export const saveMySteps = async (req, res) => {
  const { steps, error } = cleanSteps(req.body?.steps);
  if (error) return res.status(400).json({ message: error });
  try {
    const { id: universityId, name } = req.university;
    await withTransaction(async (query) => {
      await query("DELETE FROM admission_procedure_steps WHERE university_id = ?", [universityId]);
      if (steps.length) {
        await query(
          `INSERT INTO admission_procedure_steps
             (id, university_id, step_order, step_type, title, description, applies_to, application_mode,
              start_date, end_date, venue, fee_amount, fee_instructions, receipt_required)
           VALUES ?`,
          [steps.map((s, i) => [
            uuidv4(), universityId, i + 1, s.step_type, s.title, s.description,
            s.applies_to ? JSON.stringify(s.applies_to) : null, s.application_mode, s.start_date, s.end_date,
            s.venue, s.fee_amount, s.fee_instructions, s.receipt_required,
          ])]
        );
      }
      await query(
        `INSERT INTO activity_log (id, university_id, actor_user_id, actor_name, action, entity_type, description)
         VALUES (?,?,?,?,?,?,?)`,
        [uuidv4(), universityId, req.user.id, name, "admission_procedure_updated", "admission_procedure",
         `Admission procedure updated (${steps.length} steps).`]
      );
    });
    return res.json({ message: "Admission procedure saved.", steps: await loadSteps(universityId) });
  } catch (e) {
    console.error("saveMySteps:", e.message);
    return res.status(500).json({ message: "Could not save the admission procedure." });
  }
};

/** GET /api/campuses/:id/admission-procedure - public */
export const getCampusProcedure = async (req, res) => {
  try {
    const [campus] = await q("SELECT university_id, campus_admin_uid FROM campuses WHERE id = ? LIMIT 1", [req.params.id]);
    if (!campus) return res.status(404).json({ message: "Campus not found." });
    return res.json({
      steps: await loadSteps(campus.university_id),
      accepts_applications: Boolean(campus.campus_admin_uid),
    });
  } catch (e) {
    console.error("getCampusProcedure:", e.message);
    return res.status(500).json({ message: "Could not load the admission procedure." });
  }
};

/**
 * GET /api/universities/me/application-counts?intake=
 * Campus names and numbers only: a university admin never receives student data here.
 */
export const getApplicationCounts = async (req, res) => {
  try {
    const intake = typeof req.query.intake === "string" ? req.query.intake : "";
    const values = [ACTIVE_STATUSES];
    if (intake) values.push(intake);
    const [campuses, intakes] = await Promise.all([
      q(
        `SELECT c.id AS campus_id, c.name AS campus_name, COUNT(a.id) AS applicants
         FROM campuses c
         LEFT JOIN student_applications a
           ON a.campus_id = c.id AND a.status IN (?) ${intake ? "AND a.intake_name = ?" : ""}
         WHERE c.university_id = ? GROUP BY c.id, c.name ORDER BY applicants DESC, c.name ASC`,
        [...values, req.university.id]
      ),
      q(
        `SELECT DISTINCT intake_name FROM student_applications
         WHERE university_id = ? AND intake_name <> '' AND status IN (?) ORDER BY intake_name`,
        [req.university.id, ACTIVE_STATUSES]
      ),
    ]);
    const rows = campuses.map((c) => ({ ...c, applicants: Number(c.applicants) }));
    return res.json({
      campuses: rows,
      total: rows.reduce((sum, c) => sum + c.applicants, 0),
      intakes: intakes.map((i) => i.intake_name),
    });
  } catch (e) {
    console.error("getApplicationCounts:", e.message);
    return res.status(500).json({ message: "Could not load the numbers." });
  }
};
