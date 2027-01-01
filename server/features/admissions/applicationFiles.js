// Files of an application live in server/private/applications/{applicationId}.
// That folder is never served statically: only the routes below /api can read it.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import { PRIVATE_DIR, UPLOADS_DIR } from "../../shared/paths.js";

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ROOT = path.join(PRIVATE_DIR, "applications");
const folderOf = (applicationId) => path.join(ROOT, path.basename(applicationId));
const MIME = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Reads the real type from the first bytes: the file name can lie. */
export const detectType = (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  if (buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
};

/** The photo must be an image; everything else may be PDF, JPG or PNG. */
export const isAllowedType = (docKey, type) =>
  docKey === "photo" ? ["jpg", "png", "webp"].includes(type) : ["pdf", "jpg", "png"].includes(type);

export const storeFile = async (applicationId, buffer, type) => {
  const folder = folderOf(applicationId);
  await fsp.mkdir(folder, { recursive: true });
  const storedName = `${uuidv4()}.${type}`;
  await fsp.writeFile(path.join(folder, storedName), buffer, { flag: "wx", mode: 0o600 });
  return { storedName, mimeType: MIME[type], size: buffer.length };
};

export const filePathOf = (applicationId, storedName) => {
  const filePath = path.join(folderOf(applicationId), path.basename(storedName));
  return fs.existsSync(filePath) ? filePath : null;
};
export const removeFile = (applicationId, storedName) =>
  fsp.unlink(path.join(folderOf(applicationId), path.basename(storedName))).catch(() => {});
export const removeFolder = (applicationId) =>
  fsp.rm(folderOf(applicationId), { recursive: true, force: true }).catch(() => {});

export const safeUserId = (uid) => String(uid).replace(/[^a-zA-Z0-9_-]/g, "");

/** Finds a file saved in the student's own profile. Never looks outside that student's folder. */
export const readProfileFile = async (uid, url) => {
  if (!url || /^https?:/i.test(url)) return null;
  const name = path.basename(String(url));
  const folder = path.join(UPLOADS_DIR, "students", safeUserId(uid));
  for (const filePath of [path.join(folder, "documents", name), path.join(folder, "avatar", name)]) {
    try {
      const buffer = await fsp.readFile(filePath);
      if (buffer.length <= MAX_FILE_SIZE) return { buffer, name };
    } catch { /* try the next place */ }
  }
  return null;
};
