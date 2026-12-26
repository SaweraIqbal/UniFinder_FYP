
import { v4 as uuidv4 } from "uuid";
import fs from "node:fs/promises";
import db from "../../../shared/db.js";

const removeUploadedFile = async (file) => {
  if (!file?.path) return;
  try {
    await fs.unlink(file.path);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error("University image upload cleanup failed:", err.message);
    }
  }
};

export const addImage = async (req, res) => {
  const { university_id, caption } = req.body;
  if (!university_id || !req.file) {
    await removeUploadedFile(req.file);
    return res.status(400).json({ message: "university_id and image are required" });
  }
  const id = uuidv4();
  const imageUrl = `/uploads/${req.file.filename}`;
  db.query(
    "SELECT id FROM universities WHERE id = ? AND owner_uid = ? LIMIT 1",
    [university_id, req.user.id],
    async (ownerErr, rows) => {
      if (ownerErr) {
        await removeUploadedFile(req.file);
        console.error("University image owner lookup failed:", ownerErr.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!rows.length) {
        await removeUploadedFile(req.file);
        return res.status(403).json({ message: "You can only add images to your own university." });
      }

      db.query(
        "INSERT INTO university_images (id, university_id, image_url, caption) VALUES (?,?,?,?)",
        [id, university_id, imageUrl, caption || null],
        async (err) => {
          if (err) {
            await removeUploadedFile(req.file);
            console.error("University image insert failed:", err.message);
            return res.status(500).json({ message: "DB error" });
          }
          return res.status(201).json({ message: "Image added", id, image_url: imageUrl });
        }
      );
    }
  );
};


export const listImages = (req, res) => {
  db.query(
    "SELECT * FROM university_images WHERE university_id = ? ORDER BY created_at DESC",
    [req.params.id],
    (err, rows) => {
      if (err) {
        console.error("University image list failed:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      return res.status(200).json(rows);
    }
  );
};


export const deleteImage = (req, res) => {
  db.query(
    `DELETE ui
     FROM university_images ui
     JOIN universities u ON u.id = ui.university_id
     WHERE ui.id = ? AND u.owner_uid = ?`,
    [req.params.imageId, req.user.id],
    (err, result) => {
      if (err) {
        console.error("University image delete failed:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!result.affectedRows) return res.status(404).json({ message: "Image not found" });
      return res.status(200).json({ message: "Image deleted" });
    }
  );
};
