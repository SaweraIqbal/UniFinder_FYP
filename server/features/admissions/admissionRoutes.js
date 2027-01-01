// Admission procedure and online admission form. Mounted at /api in server.js.
import express from "express";
import multer from "multer";
import { verifyToken, authorizeRoles } from "../../shared/middleware/authMiddleware.js";
import { MAX_FILE_SIZE } from "./applicationFiles.js";
import {
  getApplicationCounts, getCampusProcedure, getMySteps, requireOwnUniversity, saveMySteps,
} from "./procedureController.js";
import { listCampusProgramRequests, reviewCampusProgramRequest } from "../university/controllers/campusProgramRequestsController.js";
import {
  deleteDocument, deleteDraft, getMyApplication, listMyApplications, saveDraft, startApplication,
  submitApplication, uploadDocument, viewDocument, withdrawApplication,
} from "./studentApplicationsController.js";
import {
  changeStatus, getApplicant, listApplicants, listByMarks, requireApplication, requireOwnCampus,
  updateStep, viewApplicantDocument,
} from "./campusApplicationsController.js";

const router = express.Router();
const student = [verifyToken, authorizeRoles("student")];
const university = [verifyToken, authorizeRoles("university"), requireOwnUniversity];
const campus = [verifyToken, authorizeRoles("campus"), requireOwnCampus];
const applicant = [...campus, requireApplication];

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_SIZE, files: 1 } });
const oneFile = (req, res, next) =>
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    return res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "The file must be under 10 MB." : "The file could not be uploaded." });
  });

// Procedure
router.get("/universities/me/admission-steps", ...university, getMySteps);
router.put("/universities/me/admission-steps", ...university, saveMySteps);
router.get("/universities/me/application-counts", ...university, getApplicationCounts);
router.get("/universities/me/campus-program-requests", ...university, listCampusProgramRequests);
router.put("/universities/me/campus-program-requests/:id", ...university, reviewCampusProgramRequest);
router.get("/campuses/:id/admission-procedure", getCampusProcedure);

// Student
router.get   ("/student/applications",                      ...student, listMyApplications);
router.post  ("/student/applications",                      ...student, startApplication);
router.get   ("/student/applications/:id",                  ...student, getMyApplication);
router.put   ("/student/applications/:id",                  ...student, saveDraft);
router.delete("/student/applications/:id",                  ...student, deleteDraft);
router.post  ("/student/applications/:id/submit",           ...student, submitApplication);
router.post  ("/student/applications/:id/withdraw",         ...student, withdrawApplication);
router.post  ("/student/applications/:id/documents",        ...student, oneFile, uploadDocument);
router.get   ("/student/applications/:id/documents/:docId", ...student, viewDocument);
router.delete("/student/applications/:id/documents/:docId", ...student, deleteDocument);

// Campus admin
router.get  ("/campus/:campusId/applications",                         ...campus, listApplicants);
router.get  ("/campus/:campusId/applications/marks",                   ...campus, listByMarks);
router.get  ("/campus/:campusId/applications/:appId",                  ...applicant, getApplicant);
router.patch("/campus/:campusId/applications/:appId/status",           ...applicant, changeStatus);
router.patch("/campus/:campusId/applications/:appId/steps/:stepId",    ...applicant, updateStep);
router.get  ("/campus/:campusId/applications/:appId/documents/:docId", ...applicant, viewApplicantDocument);

export default router;
