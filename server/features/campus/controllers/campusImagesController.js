import { v4 as uuidv4 } from "uuid";
import fs from "fs/promises";
import path from "path";
import db from "../../../shared/db.js";
import { UPLOADS_DIR } from "../../../shared/paths.js";

export const addCampusImage = (req, res) => {
  const { caption, category } = req.body;
  const campus_id = req.params.campusId || req.body.campus_id;
  const externalUrl = typeof req.body.image_url === "string" ? req.body.image_url.trim() : "";
  if (!campus_id || (!req.file && !externalUrl))
    return res.status(400).json({ message: "campus_id and an image or image_url are required" });
  if (req.body.campus_id && req.body.campus_id !== campus_id) {
    if (req.file) {
      fs.unlink(req.file.path)
        .catch((error) => console.error("Campus image upload cleanup failed:", error.message));
    }
    return res.status(400).json({ message: "Campus ID does not match the upload destination." });
  }
  if (req.file && (
    !["image/png", "image/jpeg", "image/webp"].includes(req.file.mimetype) ||
    req.file.size > 5 * 1024 * 1024
  )) {
    fs.unlink(req.file.path)
      .catch((error) => console.error("Campus image upload cleanup failed:", error.message));
    return res.status(400).json({ message: "Choose a PNG, JPG, or WebP image up to 5 MB." });
  }
  if (externalUrl) {
    try {
      const parsed = new URL(externalUrl);
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || externalUrl.length > 500) {
        return res.status(400).json({ message: "Enter a valid HTTP or HTTPS image URL" });
      }
    } catch {
      return res.status(400).json({ message: "Enter a valid HTTP or HTTPS image URL" });
    }
  }

  const imageUrl = req.file
    ? `/uploads/campuses/${campus_id}/${req.file.filename}`
    : externalUrl;
  const id = uuidv4();
  const discardUpload = () => {
    if (req.file) {
      fs.unlink(req.file.path)
        .catch((error) => console.error("Campus image upload cleanup failed:", error.message));
    }
  };

  db.query(
    "SELECT id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
    [campus_id, req.user.id],
    (ownerError, campuses) => {
      if (ownerError) {
        discardUpload();
        console.error("Campus image owner lookup failed:", ownerError.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!campuses.length) {
        discardUpload();
        return res.status(403).json({ message: "You can only add images to your own campus." });
      }

      db.query(
        `INSERT INTO campus_images (id, campus_id, image_url, caption, category)
         VALUES (?,?,?,?,?)`,
        [id, campus_id, imageUrl, caption || null, category || "Campus Building"],
        (err) => {
          if (err) {
            discardUpload();
            console.error("Campus image insert failed:", err.message);
            return res.status(500).json({ message: "DB error" });
          }

          db.query(
            "UPDATE campuses SET cover_image=?, updated_at=NOW() WHERE id=? AND (cover_image IS NULL OR cover_image='')",
            [imageUrl, campus_id],
            (eCover) => {
              if (eCover) console.error("auto cover_image set failed:", eCover.message);
            }
          );

          return res.status(201).json({ message: "Image added", id, image_url: imageUrl });
        },
      );
    },
  );
};

export const listCampusImages = (req, res) => {
  db.query(
    `SELECT id, image_url, caption, category, featured, created_at
     FROM campus_images
     WHERE campus_id=?
     ORDER BY featured DESC, created_at DESC`,
    [req.params.campusId],
    (err, rows) => {
      if (err) {
        console.error("Campus image list failed:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      return res.status(200).json(rows);
    }
  );
};

export const deleteCampusImage = (req, res) => {
  const { imageId } = req.params;
  db.query(
    `SELECT ci.image_url
     FROM campus_images ci
     JOIN campuses c ON c.id = ci.campus_id
     WHERE ci.id = ? AND c.campus_admin_uid = ?
     LIMIT 1`,
    [imageId, req.user.id],
    (lookupError, rows) => {
      if (lookupError)
        {
          console.error("Campus image lookup failed:", lookupError.message);
          return res.status(500).json({ message: "DB error" });
        }
      if (!rows.length) return res.status(404).json({ message: "Image not found" });

      db.query("DELETE FROM campus_images WHERE id=?", [imageId], async (deleteError, result) => {
        if (deleteError)
          {
            console.error("Campus image delete failed:", deleteError.message);
            return res.status(500).json({ message: "DB error" });
          }
        if (!result.affectedRows)
          return res.status(404).json({ message: "Image not found" });

        const imageUrl = rows[0].image_url || "";
        const legacyMatch = /^\/uploads\/([^/\\]+)$/.exec(imageUrl);
        const campusMatch = /^\/uploads\/campuses\/([A-Za-z0-9_-]+)\/([^/\\]+)$/.exec(imageUrl);
        const relativePath = campusMatch
          && campusMatch[2] !== "."
          && campusMatch[2] !== ".."
          && path.basename(campusMatch[2]) === campusMatch[2]
            ? path.join("campuses", campusMatch[1], campusMatch[2])
          : legacyMatch && path.basename(legacyMatch[1]) === legacyMatch[1]
            ? legacyMatch[1]
            : null;
        if (relativePath) {
          const uploadRoot = path.resolve(UPLOADS_DIR) + path.sep;
          const filePath = path.resolve(UPLOADS_DIR, relativePath);
          if (!filePath.startsWith(uploadRoot)) {
            return res.status(400).json({ message: "Invalid campus image path" });
          }
          try {
            await fs.unlink(filePath);
          } catch (fileError) {
            if (fileError.code !== "ENOENT") {
              console.error("Campus image file deletion failed:", fileError.message);
              return res.status(500).json({
                message: "Image removed from the gallery, but its file could not be deleted.",
                deleted: true,
              });
            }
          }
        }

        return res.status(200).json({ message: "Image deleted" });
      });
    },
  );
};

export const featureCampusImage = (req, res) => {
  const { imageId } = req.params;

  db.query(
    `SELECT ci.campus_id, ci.image_url, ci.featured
     FROM campus_images ci
     JOIN campuses c ON c.id = ci.campus_id
     WHERE ci.id = ? AND c.campus_admin_uid = ?
     LIMIT 1`,
    [imageId, req.user.id],
    (err, rows) => {
    if (err) {
      console.error("Campus image feature lookup failed:", err.message);
      return res.status(500).json({ message: "DB error" });
    }
    if (!rows.length)
      return res.status(404).json({ message: "Image not found" });

    const { campus_id, image_url, featured } = rows[0];
    const newFeatured = featured ? 0 : 1;

    db.query(
      "UPDATE campus_images SET featured=? WHERE id=?",
      [newFeatured, imageId],
      (e2) => {
        if (e2) {
          console.error("Campus image feature update failed:", e2.message);
          return res.status(500).json({ message: "DB error" });
        }

        if (newFeatured) {
          db.query(
            "UPDATE campuses SET cover_image=?, updated_at=NOW() WHERE id=?",
            [image_url, campus_id],
            (e3) => {
              if (e3) console.error("cover_image sync failed:", e3.message);
            }
          );
        }

        return res.status(200).json({ message: "Feature toggled", featured: !!newFeatured });
      }
    );
  });
};
