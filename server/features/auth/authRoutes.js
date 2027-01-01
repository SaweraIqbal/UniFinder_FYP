import express from "express";
import rateLimit from "express-rate-limit";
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

const authStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later." },
  skip: (req) =>
    process.env.NODE_ENV === "development" ||
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip),
});

router.post("/signup", authStrictLimiter, signup);
router.post("/verify-email/:token", verifyEmail);
router.post("/resend-verification", authStrictLimiter, resendVerificationEmail);
router.post("/login", authStrictLimiter, login);
router.post("/forgot-password", authStrictLimiter, forgotPassword);
router.post("/reset-password", authStrictLimiter, resetPassword);
router.get("/user/:id", verifyToken, getUserById);
router.post("/Student_profile", verifyToken, authorizeRoles("student"), Student_Profile);
router.get("/student_profile/:id", verifyToken, authorizeRoles("student"), getStudentProfile);
router.put("/Student_profile/update", verifyToken, authorizeRoles("student"), updateStudentProfile);

export default router;