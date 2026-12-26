import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const UPLOADS_DIR = path.join(BACKEND_ROOT, "uploads");
export const PRIVATE_UPLOADS_DIR = path.join(BACKEND_ROOT, "private_uploads");
export const PRIVATE_DIR = path.join(BACKEND_ROOT, "private");
export const DATA_DIR = path.join(BACKEND_ROOT, "data");
export const BACKUPS_DIR = path.join(BACKEND_ROOT, "backups");
export const PROJECT_ROOT = path.resolve(BACKEND_ROOT, "..");

/**
 * Some tables store the full disk path of an uploaded file (e.g.
 * hostel_documents.file_path, applications.loe_path). That path breaks when the
 * project folder moves or the database is used on another PC. Try the stored
 * path first, then look for the same file name inside the folder it belongs to.
 */
export function resolveStoredFile(storedPath, baseDir) {
  if (!storedPath || !baseDir) return null;
  const resolvedBase = path.resolve(baseDir);
  const basePrefix = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  const direct = path.resolve(storedPath);
  if (direct.startsWith(basePrefix) && fs.existsSync(direct)) return direct;
  const fileName = path.basename(String(storedPath).split(/[\\/]/).pop() || "");
  if (!fileName || fileName === "." || fileName === "..") return null;
  const fallback = path.resolve(resolvedBase, fileName);
  if (!fallback.startsWith(basePrefix)) return null;
  return fs.existsSync(fallback) ? fallback : null;
}
