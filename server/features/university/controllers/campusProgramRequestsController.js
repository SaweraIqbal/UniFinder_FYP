// University review of program requests sent by its campuses.
// Campus admin -> university admin (here) -> super admin (existing program request queue).
import { v4 as uuidv4 } from "uuid";
import db from "../../../shared/db.js";
import { withTransaction } from "../../../shared/transaction.js";

const q = (sql, vals = []) =>
  new Promise((res, rej) => db.query(sql, vals, (e, r) => (e ? rej(e) : res(r))));

const LEVELS = ["Undergraduate", "MS", "MPhil", "PhD", "ADP", "Diploma"];
const normalizeLevel = (level) => (level === "Associate Degree" ? "ADP" : LEVELS.includes(level) ? level : "Undergraduate");

/** "BS Computer Science" -> { degree: "BS", name: "Computer Science" } */
export const splitDegree = (value) => {
  const text = String(value || "").trim().replace(/\s+/g, " ");
  const match = /^(BSc|BS|BE|ADP|MSc|MS|MPhil|PhD)\s+(.+)$/i.exec(text);
  return match ? { degree: match[1], name: match[2] } : { degree: "", name: text };
};

/** What the campus sees: the university's decision, then the super admin's. */
export const requestStage = (request) => {
  if (request.status === "rejected") return "rejected";
  if (request.status !== "approved") return "pending";
  return { approved: "approved", rejected: "rejected" }[request.program_status] || "forwarded";
};

/** GET /api/universities/me/campus-program-requests */
export const listCampusProgramRequests = async (req, res) => {
  try {
    const rows = await q(
      `SELECT r.id, r.program_name, r.level, r.justification, r.status, r.rejection_note, r.submitted_at, r.reviewed_at,
              c.name AS campus_name, p.status AS program_status, p.rejection_reason
       FROM campus_program_requests r
       JOIN campuses c ON c.id = r.campus_id
       LEFT JOIN programs p ON p.id = r.program_id
       WHERE c.university_id = ? ORDER BY (r.status = 'pending') DESC, r.submitted_at DESC`,
      [req.university.id]
    );
    return res.json(rows.map((r) => ({ ...r, stage: requestStage(r) })));
  } catch (e) {
    console.error("listCampusProgramRequests:", e.message);
    return res.status(500).json({ message: "Could not load campus requests." });
  }
};

class ReviewError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** PUT /api/universities/me/campus-program-requests/:id { action: approve|reject, reason } */
export const reviewCampusProgramRequest = async (req, res) => {
  const { action } = req.body || {};
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
  if (!["approve", "reject"].includes(action)) return res.status(400).json({ message: "Choose approve or reject." });
  if (action === "reject" && !reason) return res.status(400).json({ message: "Please give a reason." });

  try {
    const message = await withTransaction(async (query) => {
      const [request] = await query(
        `SELECT r.*, c.university_id AS owner_university FROM campus_program_requests r
         JOIN campuses c ON c.id = r.campus_id WHERE r.id = ? FOR UPDATE`,
        [req.params.id]
      );
      if (!request || request.owner_university !== req.university.id) throw new ReviewError(404, "Request not found.");
      if (request.status !== "pending") throw new ReviewError(409, "This request has already been reviewed.");

      let programId = null;
      let result = "Request rejected.";
      if (action === "approve") {
        const level = normalizeLevel(request.level);
        const { degree, name } = splitDegree(request.program_name);
        const [existing] = await query(
          `SELECT id, status FROM programs
           WHERE university_id = ? AND level = ? AND (LOWER(name) = LOWER(?) OR LOWER(CONCAT_WS(' ', NULLIF(degree_type, ''), name)) = LOWER(?))
           ORDER BY FIELD(status, 'approved', 'pending', 'rejected') LIMIT 1`,
          [req.university.id, level, name, request.program_name.trim()]
        );
        if (existing?.status === "rejected") {
          throw new ReviewError(409, "The super admin has already rejected this program for your university.");
        }
        programId = existing?.id || uuidv4();
        if (!existing) {
          await query(
            `INSERT INTO programs (id, university_id, name, degree_type, level, original_name, status, created_via, submitted_by)
             VALUES (?,?,?,?,?,?,'pending','admin_request',?)`,
            [programId, req.university.id, name, degree, level, request.program_name.trim(), req.user.id]
          );
        }
        result = existing?.status === "approved"
          ? "Approved. This program is already in your catalog, so the campus can add it now."
          : existing ? "Approved. The same program is already waiting for the super admin."
          : "Approved and sent to the super admin for final approval.";
      }
      await query(
        `UPDATE campus_program_requests
         SET status = ?, rejection_note = ?, program_id = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?`,
        [action === "approve" ? "approved" : "rejected", reason || null, programId, req.user.id, request.id]
      );
      await query(
        `INSERT INTO activity_log (id, university_id, campus_id, actor_user_id, actor_name, action, entity_type, entity_id, description)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [uuidv4(), req.university.id, request.campus_id, req.user.id, req.university.name,
         action === "approve" ? "campus_program_request_approved" : "campus_program_request_rejected", "program_request", request.id,
         `Campus program request "${request.program_name}" ${action === "approve" ? "approved by the university" : "rejected by the university"}.`]
      );
      return result;
    });
    return res.json({ message });
  } catch (e) {
    if (e instanceof ReviewError) return res.status(e.status).json({ message: e.message });
    console.error("reviewCampusProgramRequest:", e.message);
    return res.status(500).json({ message: "Could not review the request." });
  }
};
