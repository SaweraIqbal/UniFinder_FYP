import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import db from "../../../shared/db.js";
import { UPLOADS_DIR } from "../../../shared/paths.js";

const isSafeCampusId = (id) => /^[A-Za-z0-9_-]+$/.test(id || "");

export const verifyCampusImageOwner = (req, res, next) => {
  const { campusId } = req.params;
  if (!isSafeCampusId(campusId)) {
    return res.status(400).json({ message: "Invalid campus ID" });
  }

  db.query(
    "SELECT id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
    [campusId, req.user.id],
    (error, campuses) => {
      if (error) {
        return res.status(500).json({ message: "Could not verify campus ownership" });
      }
      if (!campuses.length) {
        return res.status(403).json({ message: "You can only add images to your own campus." });
      }
      next();
    },
  );
};

const storage = multer.diskStorage({
  destination: (req, _file, callback) => {
    const directory = path.join(UPLOADS_DIR, "campuses", req.params.campusId);
    fs.mkdir(directory, { recursive: true }, (error) => callback(error, directory));
  },
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

export const campusImageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowed[extension] !== file.mimetype) {
      return callback(new Error("Choose a PNG, JPG, or WebP image."));
    }
    callback(null, true);
  },
});
