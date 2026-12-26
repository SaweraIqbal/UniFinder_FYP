import { v4 as uuidv4 } from "uuid";
import db from "../../../shared/db.js";

const q = (sql, vals = []) =>
  new Promise((res, rej) => db.query(sql, vals, (e, r) => (e ? rej(e) : res(r))));

const isCampusOwner = async (campusId, userId) => {
  const rows = await q(
    "SELECT id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
    [campusId, userId]
  );
  return rows.length > 0;
};

export const listCampusPrograms = async (req, res) => {
  try {
    const rows = await q(
      `SELECT
         cp.id, cp.program_id, cp.fee, cp.duration,
         cp.shifts, cp.status, cp.details,
         p.name, p.level, p.degree_type
       FROM campus_programs cp
       JOIN programs p ON p.id = cp.program_id
       WHERE cp.campus_id = ?
       ORDER BY p.name`,
      [req.params.campusId]
    );
    return res.json(rows);
  } catch (e) {
    console.error("listCampusPrograms DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const listUniversityApprovedPrograms = async (req, res) => {
  try {
    const rows = await q(
      `SELECT id, name, level, degree_type
       FROM programs
       WHERE university_id = ? AND status = 'approved'
       ORDER BY name`,
      [req.params.universityId]
    );
    return res.json(rows);
  } catch (e) {
    console.error("listUniversityApprovedPrograms DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const addCampusProgram = async (req, res) => {
  const { campus_id, program_id, fee, duration } = req.body;
  if (!campus_id || !program_id)
    return res.status(400).json({ message: "campus_id and program_id are required" });

  try {
    if (!(await isCampusOwner(campus_id, req.user.id))) {
      return res.status(403).json({ message: "You can only manage programs for your own campus." });
    }
    const existing = await q(
      "SELECT id FROM campus_programs WHERE campus_id=? AND program_id=?",
      [campus_id, program_id]
    );
    if (existing.length)
      return res.status(409).json({ message: "Program already added to this campus." });

    const id = uuidv4();
    await q(
      `INSERT INTO campus_programs
         (id, campus_id, program_id, fee, duration, status)
       VALUES (?,?,?,?,?,'draft')`,
      [id, campus_id, program_id, fee || null, duration || null]
    );
    return res.status(201).json({ message: "Program added to campus", id });
  } catch (e) {
    console.error("addCampusProgram DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const deleteCampusProgram = async (req, res) => {
  try {
    const rows = await q("SELECT campus_id FROM campus_programs WHERE id = ? LIMIT 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "Program offering not found." });
    if (!(await isCampusOwner(rows[0].campus_id, req.user.id))) {
      return res.status(403).json({ message: "You can only manage programs for your own campus." });
    }
    await q("DELETE FROM campus_programs WHERE id = ?", [req.params.id]);
    return res.status(200).json({ message: "Removed" });
  } catch (err) {
    console.error("deleteCampusProgram DB error:", err.message);
    return res.status(500).json({ message: "DB error" });
  }
};
