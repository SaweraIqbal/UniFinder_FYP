
import { v4 as uuidv4 } from "uuid";
import db from "../../../shared/db.js";

export const addProgram = (req, res) => {
  const { university_id, name, level, duration, fee, description } = req.body;
  if (!university_id || !name) {
    return res.status(400).json({ message: "university_id and program name are required" });
  }
  const id = uuidv4();
  db.query(
    "SELECT id FROM universities WHERE id = ? AND owner_uid = ? LIMIT 1",
    [university_id, req.user.id],
    (ownerErr, rows) => {
      if (ownerErr) {
        console.error("University program owner lookup failed:", ownerErr.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!rows.length) {
        return res.status(403).json({ message: "You can only add programs to your own university." });
      }

      db.query(
        `INSERT INTO programs (id, university_id, name, level, duration, fee, description)
         VALUES (?,?,?,?,?,?,?)`,
        [id, university_id, name, level || null, duration || null, fee || null, description || null],
        (err) => {
          if (err) {
            console.error("University program insert failed:", err.message);
            return res.status(500).json({ message: "DB error" });
          }
          return res.status(201).json({ message: "Program added", id });
        }
      );
    }
  );
};

export const listPrograms = (req, res) => {
  db.query(
    "SELECT * FROM programs WHERE university_id = ? ORDER BY created_at DESC",
    [req.params.id],
    (err, rows) => {
      if (err) {
        console.error("University program list failed:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      return res.status(200).json(rows);
    }
  );
};

export const deleteProgram = (req, res) => {
  db.query(
    `DELETE p
     FROM programs p
     JOIN universities u ON u.id = p.university_id
     WHERE p.id = ? AND u.owner_uid = ?`,
    [req.params.programId, req.user.id],
    (err, result) => {
      if (err) {
        console.error("University program delete failed:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!result.affectedRows) return res.status(404).json({ message: "Program not found" });
      return res.status(200).json({ message: "Program deleted" });
    }
  );
};
