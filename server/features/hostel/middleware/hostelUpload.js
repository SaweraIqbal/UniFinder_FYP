
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { UPLOADS_DIR, PRIVATE_UPLOADS_DIR } from "../../../shared/paths.js";

const publicUploadRoot = path.join(UPLOADS_DIR, "hostels");
const privateUploadRoot = path.join(PRIVATE_UPLOADS_DIR, "hostels");

const createUploader = (rootDir, folder, maxSize, extensions) => {
  const directory = path.join(rootDir, folder);
  fs.mkdirSync(directory, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, directory),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: maxSize, files: 1 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();

      if (!extensions.includes(ext)) {
        return cb(new Error("Unsupported file type"));
      }

      const allowedMime = {
        ".jpg": ["image/jpeg"],
        ".jpeg": ["image/jpeg"],
        ".png": ["image/png"],
        ".webp": ["image/webp"],
        ".pdf": ["application/pdf"],
      };

      if (!allowedMime[ext]?.includes(file.mimetype)) {
        return cb(new Error("Invalid file MIME type"));
      }

      cb(null, true);
    },
  });
};

export const hostelPhotoUpload = createUploader(
  publicUploadRoot,
  "photos",
  5 * 1024 * 1024,
  [".jpg", ".jpeg", ".png", ".webp"]
);

export const hostelDocumentUpload = createUploader(
  privateUploadRoot,
  "documents",
  10 * 1024 * 1024,
  [".pdf", ".jpg", ".jpeg", ".png"]
);
