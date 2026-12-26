import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import multer  from "multer";
import path from "node:path";

import { PRIVATE_UPLOADS_DIR } from "../../shared/paths.js";
import { verifyToken, authorizeRoles } from "../../shared/middleware/authMiddleware.js";
import {
  getApprovedUniversities,
  submitRegistration,
  getMyRegistration,
  resubmitRegistration,
  getUniversityCampusRegistrations,
  uniUpdateRegistrationStatus,
  updateRegistrationStatus,
  downloadRegistrationDocument,
} from "./controllers/registrationController.js";

const CAMPUS_REG_DOCS_DIR = path.join(PRIVATE_UPLOADS_DIR, "campus-registrations");
fs.mkdirSync(CAMPUS_REG_DOCS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CAMPUS_REG_DOCS_DIR),
  filename:    (_req, _file, cb) => cb(null, `${crypto.randomUUID()}.pdf`),
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    cb(
      null,
      file.fieldname === "document" &&
        path.extname(file.originalname).toLowerCase() === ".pdf" &&
        file.mimetype === "application/pdf"
    );
  },
});

const uploadMiddleware = (req, res, next) => {
  upload.single("document")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        message:
          err.code === "LIMIT_FILE_SIZE"
            ? "Each file must be 10 MB or smaller."
            : "Invalid upload fields or too many files.",
      });
    }

    next();
  });
};

const router = express.Router();

router.get("/universities/approved", getApprovedUniversities);

router.post("/campus-registrations",
  verifyToken, authorizeRoles("campus"), uploadMiddleware, submitRegistration);

router.get("/campus-registrations/mine",
  verifyToken, authorizeRoles("campus"), getMyRegistration);

router.post("/campus-registrations/:id/resubmit",
  verifyToken, authorizeRoles("campus"), uploadMiddleware, resubmitRegistration);

router.get("/campus-registrations",
  verifyToken, authorizeRoles("university"), getUniversityCampusRegistrations);

router.patch("/campus-registrations/:id/tier1",
  verifyToken, authorizeRoles("university"), express.json(), uniUpdateRegistrationStatus);

router.patch("/campus-registrations/:id/status",
  verifyToken, authorizeRoles("admin"), express.json(), updateRegistrationStatus);

router.get("/campus-registrations/:id/document",
  verifyToken, authorizeRoles("campus", "university", "admin"), downloadRegistrationDocument);

export default router;
