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

export const listSocieties = async (req, res) => {
  try {
    if (!(await isCampusOwner(req.params.campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only access societies for your own campus." });
    }
    const rows = await q(
      "SELECT * FROM campus_societies WHERE campus_id=? ORDER BY created_at ASC",
      [req.params.campusId]
    );
    return res.json(rows);
  } catch (e) {
    console.error("listSocieties DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const addSociety = async (req, res) => {
  const { campusId } = req.params;
  const { name, category, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ message: "name is required" });

  const initials = (name || "").split(/\s+/).filter(Boolean)
    .map((w) => w[0].toUpperCase()).slice(0, 2).join("");

  try {
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only manage societies for your own campus." });
    }
    const id = uuidv4();
    await q(
      "INSERT INTO campus_societies (id, campus_id, name, category, description, initials) VALUES (?,?,?,?,?,?)",
      [id, campusId, name.trim(), category || "Other", description || null, initials]
    );
    return res.status(201).json({ message: "Society added", id, initials });
  } catch (e) {
    console.error("addSociety DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const updateSociety = async (req, res) => {
  const { id } = req.params;
  const { name, category, description } = req.body;
  const initials = (name || "").split(/\s+/).filter(Boolean)
    .map((w) => w[0].toUpperCase()).slice(0, 2).join("");
  try {
    const society = await q("SELECT campus_id FROM campus_societies WHERE id = ? LIMIT 1", [id]);
    if (!society.length) return res.status(404).json({ message: "Society not found." });
    if (!(await isCampusOwner(society[0].campus_id, req.user.id))) {
      return res.status(403).json({ message: "You can only manage societies for your own campus." });
    }
    await q(
      "UPDATE campus_societies SET name=?, category=?, description=?, initials=?, updated_at=NOW() WHERE id=?",
      [name?.trim(), category, description, initials, id]
    );
    return res.json({ message: "Society updated" });
  } catch (e) {
    console.error("updateSociety DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const deleteSociety = async (req, res) => {
  try {
    const society = await q("SELECT campus_id FROM campus_societies WHERE id = ? LIMIT 1", [req.params.id]);
    if (!society.length) return res.status(404).json({ message: "Society not found." });
    if (!(await isCampusOwner(society[0].campus_id, req.user.id))) {
      return res.status(403).json({ message: "You can only manage societies for your own campus." });
    }
    await q("DELETE FROM campus_societies WHERE id=?", [req.params.id]);
    return res.json({ message: "Society deleted" });
  } catch (e) {
    console.error("deleteSociety DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};
