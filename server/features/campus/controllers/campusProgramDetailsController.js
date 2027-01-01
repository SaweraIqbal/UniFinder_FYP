import { v4 as uuidv4 } from "uuid";
import db from "../../../shared/db.js";
import { requestStage } from "../../university/controllers/campusProgramRequestsController.js";

const q = (sql, vals = []) =>
  new Promise((res, rej) => db.query(sql, vals, (e, r) => (e ? rej(e) : res(r))));

const isCampusOwner = async (campusId, userId) => {
  const rows = await q(
    "SELECT id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
    [campusId, userId]
  );
  return rows.length > 0;
};

const getProgramCampusId = async (programId) => {
  const rows = await q("SELECT campus_id FROM campus_programs WHERE id = ? LIMIT 1", [programId]);
  return rows[0]?.campus_id || null;
};

const safe = (v) => {
  if (!v) return null;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch { return null; }
};

// GET /api/campus/programs/:id/detail
// Returns the full rich detail object for one campus_programs row
export const getProgramDetail = async (req, res) => {
  try {
    const campusId = await getProgramCampusId(req.params.id);
    if (!campusId) return res.status(404).json({ message: "Program offering not found." });
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only access programs for your own campus." });
    }

    const rows = await q(
      `SELECT cp.*, p.name AS program_name, p.level, p.degree_type
       FROM campus_programs cp
       LEFT JOIN programs p ON p.id = cp.program_id
       WHERE cp.id=?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: "Program offering not found." });
    const row = rows[0];
    return res.json({ ...row, details: safe(row.details) || {} });
  } catch (e) {
    console.error("getProgramDetail DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

// PUT /api/campus/programs/:id/detail
// Saves rich JSON detail (eligibility, merit, fees, scholarships, dates…)
// Also updates shifts and status on the campus_programs row
export const saveProgramDetail = async (req, res) => {
  const { id } = req.params;
  const { details, shifts, status, duration, fee } = req.body;

  try {
    const campusId = await getProgramCampusId(id);
    if (!campusId) return res.status(404).json({ message: "Program offering not found." });
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only manage programs for your own campus." });
    }

    // Denormalize semester_fee as a flat root key so the homepage SQL
    // (which reads $.semester_fee) works for dashboard-entered programs too.
    const detailsWithFee = { ...(details || {}) };
    if (Array.isArray(detailsWithFee.fees)) {
      const semRow = detailsWithFee.fees.find((f) =>
        /semester/i.test(f.frequency || "")
      );
      const amount = semRow ? Number(String(semRow.amount).replace(/,/g, "")) : NaN;
      if (amount > 0) {
        detailsWithFee.semester_fee = amount;
      }
    }
    const detailJson = JSON.stringify(detailsWithFee);
    const updates = ["details=?", "shifts=?", "status=?"];
    const values = [detailJson, shifts || null, status || "draft"];
    if (duration !== undefined) {
      updates.push("duration=?");
      values.push(duration || null);
    }
    // Save the flat fee column so the campus detail page can display it
    // even before details.fees[] is parsed (and for seeded programs that use it)
    if (fee !== undefined) {
      updates.push("fee=?");
      values.push(fee || null);
    }
    values.push(id);

    await q(
      `UPDATE campus_programs SET ${updates.join(", ")}, updated_at=NOW() WHERE id=?`,
      values
    );
    return res.json({ message: "Program detail saved." });
  } catch (e) {
    console.error("saveProgramDetail DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

// PUT /api/campus/programs/:id/publish   /  unpublish
export const publishProgram = async (req, res) => {
  try {
    const campusId = await getProgramCampusId(req.params.id);
    if (!campusId) return res.status(404).json({ message: "Program offering not found." });
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only manage programs for your own campus." });
    }
    await q("UPDATE campus_programs SET status='published', updated_at=NOW() WHERE id=?", [req.params.id]);
    return res.json({ message: "Program published." });
  } catch (e) {
    console.error("publishProgram DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const unpublishProgram = async (req, res) => {
  try {
    const campusId = await getProgramCampusId(req.params.id);
    if (!campusId) return res.status(404).json({ message: "Program offering not found." });
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only manage programs for your own campus." });
    }
    await q("UPDATE campus_programs SET status='draft', updated_at=NOW() WHERE id=?", [req.params.id]);
    return res.json({ message: "Program unpublished." });
  } catch (e) {
    console.error("unpublishProgram DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

// GET /api/campus/:campusId/program-requests
export const listProgramRequests = async (req, res) => {
  try {
    if (!(await isCampusOwner(req.params.campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only access program requests for your own campus." });
    }
    const rows = await q(
      `SELECT r.*, p.status AS program_status, p.rejection_reason
       FROM campus_program_requests r LEFT JOIN programs p ON p.id = r.program_id
       WHERE r.campus_id=?
       ORDER BY r.submitted_at DESC`,
      [req.params.campusId]
    );
    return res.json(rows.map((r) => ({ ...r, stage: requestStage(r) })));
  } catch (e) {
    console.error("listProgramRequests DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

// POST /api/campus/program-requests
// Campus admin submits a request for a new program not yet in the university list
export const submitProgramRequest = async (req, res) => {
  const { campus_id, program_name, level, justification } = req.body;
  if (!campus_id || !program_name?.trim())
    return res.status(400).json({ message: "campus_id and program_name are required." });

  try {
    const campusRows = await q(
      "SELECT id, university_id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
      [campus_id, req.user.id]
    );
    if (!campusRows.length)
      return res.status(403).json({ message: "You can only submit requests for your own campus." });

    const id = uuidv4();
    await q(
      `INSERT INTO campus_program_requests
         (id, campus_id, university_id, program_name, level, justification, status, submitted_at)
       VALUES (?,?,?,?,?,?,'pending',NOW())`,
      [id, campus_id, campusRows[0].university_id,
       program_name.trim(), level || "Undergraduate", justification?.trim() || null]
    );
    q(
      `INSERT INTO activity_log (id, university_id, campus_id, actor_user_id, actor_name, action, entity_type, entity_id, description)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [uuidv4(), campusRows[0].university_id, campus_id, req.user.id, "Campus Admin", "program_request_submitted",
       "program_request", id, `Program request submitted to the university: "${program_name.trim()}".`]
    ).catch((e) => console.error("activity_log:", e.message));
    return res.status(201).json({ message: "Program request submitted.", id });
  } catch (e) {
    console.error("submitProgramRequest DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};
