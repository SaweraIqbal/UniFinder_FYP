import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import authRoutes from "./features/auth/authRoutes.js";
import studentProfileRoutes from "./features/auth/studentProfileRoutes.js";
import dashboardRoutes from "./features/admin/dashboardRoutes.js";
import universityRoutes from "./features/university/universityRoutes.js";
import campusRoutes from "./features/campus/campusRoutes.js";
import registrationRoutes from "./features/campus/registrationRoutes.js";
import contactRoutes from "./features/contact/contactRoutes.js";
import db, { dbReady } from "./shared/db.js";
import initSchema from "./shared/schema.js";
import seedSuperAdmin from "./seeds/seedAdmin.js";
import seedUniversities from "./seeds/seedUniversities.js";
import seedPrograms from "./seeds/seedPrograms.js";
import initStudentProfileSchema from "./shared/studentProfileSchema.js";
import backfillAssignedIds from "./seeds/backfillIds.js";
import { cleanupUnverifiedAccounts } from "./features/auth/cleanupUnverifiedAccounts.js";
import createHostelSchema from "./shared/hostelSchema.js";
import hostelRoutes from "./features/hostel/hostelRoutes.js";
import hostelModuleRoutes from "./features/hostel/hostelModuleRoutes.js";
import hostelProfileRoutes from "./features/hostel/hostelProfileRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(helmet({
  // Allow the frontend (different port) to load images, fonts, and media
  // served from this API server. Without this Helmet blocks all cross-origin
  // resource loads with ERR_BLOCKED_BY_RESPONSE.NotSameOrigin.
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true,
}));
app.use(express.json());

const studentUploadsDir = path.join(__dirname, "uploads", "students");
const legacyStudentAvatarDirs = [
  path.join(studentUploadsDir, "avatars"),
  path.join(__dirname, "shared", "uploads", "students", "avatars"),
];

app.use("/uploads/students", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();

  const currentAvatar = /^\/([a-zA-Z0-9_-]+)\/avatar\/(avatar\.(?:jpg|jpeg|png|webp))$/i.exec(req.path);
  const legacyAvatar = /^\/avatars\/([a-zA-Z0-9_-]+_avatar\.(?:jpg|jpeg|png|webp))$/i.exec(req.path);
  if (!currentAvatar && !legacyAvatar) return res.sendStatus(404);

  const filePath = currentAvatar
    ? path.join(studentUploadsDir, currentAvatar[1], "avatar", currentAvatar[2])
    : legacyStudentAvatarDirs
        .map((dir) => path.join(dir, legacyAvatar[1]))
        .find((candidate) => fs.existsSync(candidate));
  if (!filePath) return res.sendStatus(404);

  return res.sendFile(filePath, { maxAge: 0 }, (error) => {
    if (!error || res.headersSent) return;
    res.sendStatus(error.statusCode === 404 ? 404 : 500);
  });
});

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use(
  "/uploads/universities",
  express.static(path.join(__dirname, "uploads", "universities"), {
    maxAge: "365d",
    immutable: true,
    etag: true,
  }),
);

dbReady
  .then(() => {
    initSchema(db, () => {
      createHostelSchema(db).catch((err) => {
        console.error("Hostel schema initialization failed:", err.message);
      });
      initStudentProfileSchema(db).catch((err) => {
        console.error("Student profile schema initialization failed:", err.message);
      });

      let cleanupInProgress = false;
      const cleanupExpiredSignups = async () => {
        if (cleanupInProgress) return;
        cleanupInProgress = true;
        try {
          const deletedCount = await cleanupUnverifiedAccounts(db);
          if (deletedCount) {
            console.log(`[email verification] deleted ${deletedCount} expired unverified account(s)`);
          }
        } catch (error) {
          console.error("[email verification] expired-account cleanup failed:", error.message);
        } finally {
          cleanupInProgress = false;
        }
      };
      cleanupExpiredSignups();
      const cleanupTimer = setInterval(cleanupExpiredSignups, 5 * 60 * 1000);
      cleanupTimer.unref();

      seedSuperAdmin()
        .then(() => seedUniversities())
        .then(() => seedPrograms())
        .catch((seedErr) => console.error("Seed failed:", seedErr));
      setTimeout(backfillAssignedIds, 1500);
    });
  })
  .catch((error) => {
    console.error("Database initialization failed:", error.message);
  });

app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,                   // 20 attempts per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later." },
}));

app.use("/api/auth", authRoutes);
app.use("/api", dashboardRoutes);
app.use("/api", registrationRoutes);
app.use("/api", universityRoutes);
app.use("/api", campusRoutes);
app.use("/api", contactRoutes);
app.use("/api/hostels", hostelRoutes);
app.use("/api/hostels", hostelModuleRoutes);
app.use("/api/hostels", hostelProfileRoutes);
app.use("/api/student", studentProfileRoutes);

app.use(
  "/uploads/hostels/photos",
  express.static(path.resolve("uploads/hostels/photos"))
);

// NOTE: /uploads/students/{userId}/ subdirs are intentionally NOT served as static.
// Sensitive documents (CNIC, transcripts) are only served through the
// authenticated /api/student/files/:filename endpoint.

app.use((err, req, res, next) => {
  if (err) {
    const isDev = process.env.NODE_ENV !== "production";
    console.error("Request error:", err.message);
    return res.status(err.status || 400).json({
      message: isDev ? err.message : "An unexpected error occurred",
    });
  }
  next();
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
