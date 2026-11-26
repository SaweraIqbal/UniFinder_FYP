import express from "express";
import {
  signup,
  login,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
} from "./controllers/authController.js";
import { getUserById,getStudentProfile,Student_Profile,updateStudentProfile } from "./controllers/profilecontroll.js";
import { verifyToken, authorizeRoles } from "../../shared/middleware/authMiddleware.js";
const router = express.Router();
router.post("/signup", signup);
router.post("/verify-email/:token", verifyEmail);
router.post("/resend-verification", resendVerificationEmail);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/user/:id", verifyToken, getUserById);
router.post("/Student_profile", verifyToken, authorizeRoles("student"), Student_Profile);
router.get("/student_profile/:id", verifyToken, authorizeRoles("student"), getStudentProfile);
router.put("/Student_profile/update", verifyToken, authorizeRoles("student"), updateStudentProfile);

export default router;