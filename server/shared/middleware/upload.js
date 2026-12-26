

import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { UPLOADS_DIR, PRIVATE_UPLOADS_DIR } from "../paths.js";

const uploadDir = UPLOADS_DIR;
const privateVerificationDir = path.join(PRIVATE_UPLOADS_DIR, "university-verification");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(privateVerificationDir)) {
  fs.mkdirSync(privateVerificationDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-z0-9]/gi, "_")
      .slice(0, 40);
    cb(null, `${Date.now()}-${base}${ext}`);
  },
});

const privateDocStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, privateVerificationDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const ALLOWED_EXT  = /^\.(pdf|doc|docx|png|jpe?g|webp)$/i;
const ALLOWED_MIME = /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|image\/png|image\/jpeg|image\/webp)$/i;

const IMG_EXT  = /^\.(png|jpe?g|webp)$/i;
const IMG_MIME = /^image\/(png|jpeg|webp)$/i;

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const ok  = ALLOWED_EXT.test(ext) && ALLOWED_MIME.test(file.mimetype);
  cb(ok ? null : new Error("Only PDF, DOC/DOCX or image files are allowed"), ok);
};

const imageOnlyFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const ok  = IMG_EXT.test(ext) && IMG_MIME.test(file.mimetype);
  cb(ok ? null : new Error("Only PNG, JPG or WebP image files are allowed"), ok);
};

export const upload = multer({
  storage,
  fileFilter: imageOnlyFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

export const privateVerificationUpload = multer({
  storage: privateDocStorage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

export default upload;
