import express from "express";
import rateLimit from "express-rate-limit";
import { reportMissingUniversity } from "./contactController.js";

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,                    // 5 contact submissions per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later." },
});

router.post("/contact/university-not-found", contactLimiter, reportMissingUniversity);

export default router;
