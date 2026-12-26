import express from "express";
import multer from "multer";
import { verifyToken, authorizeRoles } from "../../shared/middleware/authMiddleware.js";
import { upload, privateVerificationUpload } from "../../shared/middleware/upload.js";
import {
  submitDocuments,
  downloadVerificationDocument,
  getMyVerification,
  listRequests,
  approveRequest,
  rejectRequest,
} from "./controllers/verificationController.js";
import {
  getMyUniversity,
  saveUniversity,
  listUniversities,
  getUniversityById,
  updateAccount,
  getAccount,
  uploadAvatar,
} from "./controllers/universityController.js";
import {
  addImage,
  listImages,
  deleteImage,
} from "./controllers/imagesController.js";
import {
  addProgram,
  listPrograms,
  deleteProgram,
} from "./controllers/programsController.js";
import { searchAccount } from "../admin/controllers/searchController.js";
import {
  adminListUniversities,
  adminListPrograms,
  adminListProgramRequests,
  adminApproveProgramRequest,
  adminRejectProgramRequest,
  adminListActivity,
  adminListCampusRegistrations,
  adminUpdateCampusRegistrationStatus,
} from "../admin/controllers/adminController.js";
import {
  submitProgramRequest,
  getMyProgramRequests,
} from "./controllers/programRequestsController.js";
import {
  confirmUniversityAdminEmail,
  requestApplicationInformation,
  setUniversityPassword,
  showUniversityPasswordSetup,
  streamAuthorizationLetter,
  submitUniversityAdminApplication,
} from "./controllers/universityAdminApplicationController.js";
import {
  getMe,
  getMyStats,
  getMyPrograms,
  getMyActivity,
  patchMyProfile,
  uploadLogo,
  uploadBanner,
  getMyGallery,
  addMyGalleryImage,
  deleteMyGalleryImage,
  getProgramCatalog,
  runSeed,
  syncHec,
  health,
} from "./controllers/universityMeController.js";
import {
  getProgramHierarchy,
  searchCampusesForProgram,
  searchDistinctPrograms,
} from "../programs/programSearchController.js";

const router = express.Router();

router.get("/programs/search", searchDistinctPrograms);
router.get("/programs/hierarchy", getProgramHierarchy);
router.get("/programs/search/results", searchCampusesForProgram);

const applicationLetterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(pdf|png|jpe?g)$/i.test(file.originalname);
    cb(ok ? null : new Error("Only PDF, JPG or PNG files up to 5 MB are allowed."), ok);
  },
});

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(png|jpe?g)$/i.test(file.originalname);
    if (!ok) {
      return cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "Only PNG and JPG are accepted for logos."));
    }
    cb(null, true);
  },
});

const bannerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(png|jpe?g)$/i.test(file.originalname);
    if (!ok) {
      return cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "Only PNG and JPG are accepted for banners."));
    }
    cb(null, true);
  },
});

const galleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(png|jpe?g|webp)$/i.test(file.originalname);
    if (!ok) {
      return cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "Only PNG, JPG or WebP are accepted for gallery photos."));
    }
    cb(null, true);
  },
});

const handleUploadError = (uploadMiddleware, fieldName) => (req, res, next) => {
  uploadMiddleware.single(fieldName)(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: { code: "FILE_TOO_LARGE", message: "File exceeds size limit." } });
      }
      return res.status(400).json({ error: { code: "UPLOAD_ERROR", message: err.message } });
    }
    next();
  });
};

router.get(
  "/universities/me",
  verifyToken, authorizeRoles("university"),
  getMe,
);
router.get(
  "/universities/me/stats",
  verifyToken, authorizeRoles("university"),
  getMyStats,
);
router.get(
  "/universities/me/programs",
  verifyToken, authorizeRoles("university"),
  getMyPrograms,
);
router.get(
  "/universities/me/activity",
  verifyToken, authorizeRoles("university"),
  getMyActivity,
);
router.patch(
  "/universities/me/profile",
  verifyToken, authorizeRoles("university"),
  express.json(),
  patchMyProfile,
);
router.post(
  "/universities/me/logo",
  verifyToken, authorizeRoles("university"),
  handleUploadError(logoUpload, "logo"),
  uploadLogo,
);
router.post(
  "/universities/me/banner",
  verifyToken, authorizeRoles("university"),
  handleUploadError(bannerUpload, "banner"),
  uploadBanner,
);
router.get(
  "/universities/me/gallery",
  verifyToken, authorizeRoles("university"),
  getMyGallery,
);
router.post(
  "/universities/me/gallery",
  verifyToken, authorizeRoles("university"),
  handleUploadError(galleryUpload, "image"),
  addMyGalleryImage,
);
router.delete(
  "/universities/me/gallery/:imageId",
  verifyToken, authorizeRoles("university"),
  deleteMyGalleryImage,
);

router.post(
  "/universities/me/program-requests",
  verifyToken, authorizeRoles("university"),
  express.json(),
  submitProgramRequest,
);
router.get(
  "/universities/me/program-requests",
  verifyToken, authorizeRoles("university"),
  getMyProgramRequests,
);

router.get("/programs/catalog", getProgramCatalog);

router.post("/seed",     verifyToken, authorizeRoles("admin"), runSeed);
router.post("/sync-hec", verifyToken, authorizeRoles("admin"), syncHec);

router.get("/health", health);

router.post(
  "/university/documents",
  verifyToken, authorizeRoles("university"),
  privateVerificationUpload.fields([
    { name: "hecCertificate",        maxCount: 1 },
    { name: "charterCertificate",    maxCount: 1 },
    { name: "accreditationDocument", maxCount: 1 },
    { name: "universityLogo",        maxCount: 1 },
  ]),
  submitDocuments,
);
router.get(
  "/university/documents/:filename",
  verifyToken, authorizeRoles("university", "admin"),
  downloadVerificationDocument,
);

router.post(
  "/university/verification",
  verifyToken, authorizeRoles("university"),
  (req, res) => {
    applicationLetterUpload.single("authorization_letter")(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          errors: { authorization_letter: "Only PDF, JPG or PNG files up to 5 MB are allowed." },
        });
      }
      return submitUniversityAdminApplication(req, res);
    });
  },
);

router.get("/university/verification/confirm/:token", confirmUniversityAdminEmail);
router.get("/university/invitation/:token",  showUniversityPasswordSetup);
router.post("/university/invitation/:token", express.urlencoded({ extended: false }), setUniversityPassword);
router.get("/university/verification/:uid", verifyToken, getMyVerification);

router.get("/universities",    listUniversities);
router.get("/universities/:id", getUniversityById);

router.post(
  "/university/images",
  verifyToken, authorizeRoles("university"),
  upload.single("image"),
  addImage,
);
router.get("/university/:id/images", listImages);
router.delete(
  "/university/images/:imageId",
  verifyToken, authorizeRoles("university"),
  deleteImage,
);

router.post(
  "/university/programs",
  verifyToken, authorizeRoles("university"),
  addProgram,
);
router.get("/university/:id/programs", listPrograms);
router.delete(
  "/university/programs/:programId",
  verifyToken, authorizeRoles("university"),
  deleteProgram,
);

router.get("/university/account/:uid", verifyToken, getAccount);
router.put(
  "/university/account",
  verifyToken, authorizeRoles("university"),
  updateAccount,
);
router.post(
  "/account/:uid/avatar",
  verifyToken, authorizeRoles("student", "university", "campus", "hostel", "campus_hostel", "admin"),
  upload.single("avatar"),
  uploadAvatar,
);
router.get(
  "/university/:uid/profile",
  verifyToken, authorizeRoles("university", "admin"),
  getMyUniversity,
);
router.post(
  "/university/profile",
  verifyToken, authorizeRoles("university"),
  upload.fields([{ name: "logo", maxCount: 1 }, { name: "banner", maxCount: 1 }]),
  saveUniversity,
);

router.get("/admin/search",    verifyToken, authorizeRoles("admin"), searchAccount);
router.get("/admin/verifications",          verifyToken, authorizeRoles("admin"), listRequests);
router.put("/admin/verifications/:id/approve", verifyToken, authorizeRoles("admin"), approveRequest);
router.put("/admin/verifications/:id/reject",  verifyToken, authorizeRoles("admin"), rejectRequest);
router.post(
  "/admin/verifications/:id/request-information",
  verifyToken, authorizeRoles("admin"),
  requestApplicationInformation,
);
router.get(
  "/admin/verifications/:id/authorization-letter",
  verifyToken, authorizeRoles("admin"),
  streamAuthorizationLetter,
);

router.get(
  "/admin/universities",
  verifyToken, authorizeRoles("admin"),
  adminListUniversities,
);
router.get(
  "/admin/programs",
  verifyToken, authorizeRoles("admin"),
  adminListPrograms,
);
router.get(
  "/admin/program-requests",
  verifyToken, authorizeRoles("admin"),
  adminListProgramRequests,
);
router.put(
  "/admin/program-requests/:id/approve",
  verifyToken, authorizeRoles("admin"),
  express.json(),
  adminApproveProgramRequest,
);
router.put(
  "/admin/program-requests/:id/reject",
  verifyToken, authorizeRoles("admin"),
  express.json(),
  adminRejectProgramRequest,
);
router.get(
  "/admin/activity",
  verifyToken, authorizeRoles("admin"),
  adminListActivity,
);

router.get(
  "/admin/campus-registrations",
  verifyToken, authorizeRoles("admin"),
  adminListCampusRegistrations,
);
router.patch(
  "/admin/campus-registrations/:id/status",
  verifyToken, authorizeRoles("admin"),
  express.json(),
  adminUpdateCampusRegistrationStatus,
);

export default router;
