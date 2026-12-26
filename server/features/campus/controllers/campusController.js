import { v4 as uuidv4 } from "uuid";
import { programFilterValues } from "../../../shared/utils/programFilters.js";
import process from "node:process";
import db from "../../../shared/db.js";
import { evaluateHostelCompletion } from "../../hostel/hostelCompleteness.js";

const q = (sql, vals = []) =>
  new Promise((res, rej) => db.query(sql, vals, (e, r) => (e ? rej(e) : res(r))));

const isCampusOwner = async (campusId, userId) => {
  const rows = await q(
    "SELECT id FROM campuses WHERE id = ? AND campus_admin_uid = ? LIMIT 1",
    [campusId, userId]
  );
  return rows.length > 0;
};

const parseJson = (value, fallback) => {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return fallback; }
};

// ---------------------------------------------------------------------------
// mergeProgramRows
// ---------------------------------------------------------------------------
// When a campus has multiple campus_programs rows for the same program
// (e.g. an Oct-25 seeded row with real fee/eligibility data whose program FK
// points to an orphaned programs record, alongside a Nov-22 scraped stub with
// valid FK but empty details), we merge them into one rich record so the
// comparison page and campus detail page always show complete information.
//
// Priority rules (all non-destructive — existing data is never deleted):
//   1. Group rows by their resolved program name (p.name from LEFT JOIN, or
//      the program_name column stored on the orphan row itself via original_name).
//   2. Within each group, pick the row that has the richest details:
//      a row with fees[] beats a row with only metadata keys.
//   3. The winning row's details are merged with any supplementary fields from
//      other rows in the group, so nothing is lost.
// ---------------------------------------------------------------------------
const detailRichness = (details) => {
  if (!details || typeof details !== "object") return 0;
  let score = 0;
  if (Array.isArray(details.fees)        && details.fees.length)        score += 10;
  if (Array.isArray(details.eligibility) && details.eligibility.length) score += 5;
  if (details.entryTest && details.entryTest !== "None")                 score += 3;
  if (details.semester_fee > 0)                                          score += 2;
  if (details.merit && details.merit.length)                             score += 1;
  return score;
};

const mergeProgramRows = (rows) => {
  // Build a map keyed by the canonical display name so duplicates group together
  const groups = new Map();

  for (const row of rows) {
    const details = parseJson(row.details, {});

    // Resolve the best available program name:
    //   - p.name comes from the LEFT JOIN (null when FK is broken)
    //   - fall back to cp.original_name or a metadata key inside details
    const programName = row.name
      || details.original_name
      || null;

    if (!programName) {
      // Completely unresolvable row — keep as-is, don't discard it
      const key = `__orphan__${row.id}`;
      groups.set(key, [{ ...row, details }]);
      continue;
    }

    const degreeType = (row.degree_type || "").toUpperCase();
    const level      = row.level || "";
    // Key on name + degree_type + level so e.g. "BS Computer Science" and
    // "MS Computer Science" are not merged together
    const key = `${degreeType}|${level}|${programName}`.toLowerCase();

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...row, details });
  }

  const merged = [];

  for (const group of groups.values()) {
    if (group.length === 1) {
      merged.push(group[0]);
      continue;
    }

    // Sort: richest details first
    group.sort((a, b) => detailRichness(b.details) - detailRichness(a.details));
    const primary   = group[0];
    const secondary = group.slice(1);

    // Deep-merge: start from primary, fill any missing keys from secondary rows
    const mergedDetails = { ...primary.details };
    for (const other of secondary) {
      for (const [k, v] of Object.entries(other.details)) {
        if (mergedDetails[k] == null || mergedDetails[k] === "" ||
            (Array.isArray(mergedDetails[k]) && mergedDetails[k].length === 0)) {
          mergedDetails[k] = v;
        }
      }
      // Prefer non-null scalar fields from other rows when primary is missing them
      if (!primary.fee      && other.fee)      primary.fee      = other.fee;
      if (!primary.duration && other.duration) primary.duration = other.duration;
      if (!primary.shifts   && other.shifts)   primary.shifts   = other.shifts;
    }

    merged.push({ ...primary, details: mergedDetails });
  }

  // Restore original ordering (by name)
  merged.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  return merged;
};

const SAVE_FIELDS = [
  "name", "campus_type", "city", "province", "address", "description", "why_choose", "students",
  "lat", "lng",
  "phone", "whatsapp", "email", "office_hours",
  "shift_morning", "shift_evening", "shift_weekend",
  "gender_policy", "class_arrangement",
  "admission_open", "admission_close", "intake_name", "classes_start",
  "required_documents",
  "scholarships",
  "quota_policy",
  "announcements",
  "admission_status_override",
  "cover_image",

  "history", "duration", "fee",
];

export const getMyCampus = (req, res) => {
  const uid = req.params.uid;
  if (String(uid) !== String(req.user?.id) && req.user?.role !== "admin") {
    return res.status(403).json({ message: "Forbidden" });
  }
  db.query(
    `SELECT c.*, u.name AS university_name, u.university_type AS sector,
            u.hec_rank, u.oric_domain, u.campus_count
     FROM campuses c
     LEFT JOIN universities u ON u.id = c.university_id
     WHERE c.campus_admin_uid = ? LIMIT 1`,
    [uid],
    (err, rows) => {
      if (err) {
        console.error("getMyCampus DB error:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (rows && rows.length > 0) return res.status(200).json(rows[0]);

      db.query(
        `SELECT cr.id, cr.registrantUserId AS campus_admin_uid, cr.universityId AS university_id,
                cr.officialName AS name, cr.city, cr.province, cr.address, cr.phone,
                cr.officialEmail AS email, cr.campusType AS campus_type,
                u.name AS university_name, u.university_type AS sector,
                u.hec_rank, u.oric_domain, u.campus_count
         FROM campus_registrations cr
         LEFT JOIN universities u ON u.id = cr.universityId
         WHERE cr.registrantUserId = ? AND cr.status = 'approved'
         ORDER BY cr.submittedAt DESC LIMIT 1`,
        [uid],
        (err2, crRows) => {
          if (err2) {
            console.error("getMyCampus fallback DB error:", err2.message);
            return res.status(500).json({ message: "DB error" });
          }
          if (!crRows || !crRows.length) return res.status(200).json(null);
          return res.status(200).json(crRows[0]);
        }
      );
    }
  );
};

export const saveCampus = (req, res) => {
  const campus_admin_uid = req.user.id;

  db.query(
    `SELECT id, universityId AS university_id
       FROM campus_registrations
      WHERE registrantUserId = ? AND status = 'approved'
      ORDER BY submittedAt DESC
      LIMIT 1`,
    [campus_admin_uid],
    (err, vrows) => {
      if (err) {
        console.error("saveCampus approval check:", err.sqlMessage || err.message);
        return res.status(500).json({ message: "DB error" });
      }
      if (!vrows.length)
        return res.status(403).json({ message: "Your campus is not approved yet." });

      const universityId = vrows[0].university_id;
      const verificationId = null;

      const stripSeps = (v) => String(v || "").replace(/[\s\-().]/g, "");

      const PK_MOBILE_RE   = /^\+923\d{9}$/;

      const PK_LANDLINE_RE = /^\+92\d{9,12}$/;

      const isValidCampusPhone    = (v) => !v || PK_MOBILE_RE.test(stripSeps(v)) || PK_LANDLINE_RE.test(stripSeps(v));
      const isValidCampusWhatsApp = (v) => !v || PK_MOBILE_RE.test(stripSeps(v)) || PK_LANDLINE_RE.test(stripSeps(v));

      const phoneVal    = req.body.phone    !== undefined ? req.body.phone    : undefined;
      const whatsappVal = req.body.whatsapp !== undefined ? req.body.whatsapp : undefined;

      const contactErrors = {};
      if (phoneVal !== undefined && phoneVal !== "" && phoneVal !== null && !isValidCampusPhone(phoneVal)) {
        contactErrors.phone = "Enter a valid Pakistani phone number (e.g., +92-42-111-128-128 or +923001234567).";
      }
      if (whatsappVal !== undefined && whatsappVal !== "" && whatsappVal !== null && !isValidCampusWhatsApp(whatsappVal)) {
        contactErrors.whatsapp = "Enter a valid Pakistani phone number (e.g., +923001234567 or +92-42-111-128-128).";
      }
      if (Object.keys(contactErrors).length) {
        return res.status(422).json({ errors: contactErrors });
      }

      const cols = [];
      const vals = [];
      for (const f of SAVE_FIELDS) {
        if (req.body[f] !== undefined) {
          cols.push(f);
          vals.push(req.body[f]);
        }
      }

      db.query(
        "SELECT id FROM campuses WHERE campus_admin_uid = ? LIMIT 1",
        [campus_admin_uid],
        (err2, rows) => {
          if (err2) {
            console.error("saveCampus lookup:", err2.sqlMessage || err2.message);
            return res.status(500).json({ message: "DB error" });
          }

          if (rows.length > 0) {

            const id = rows[0].id;
            if (!cols.length) return res.status(200).json({ message: "Nothing to update", id });
            const setClause = cols.map((c) => `\`${c}\`=?`).join(", ");
            return db.query(
              `UPDATE campuses SET ${setClause}, updated_at=NOW() WHERE id=?`,
              [...vals, id],
              (e3) => {
                if (e3) {
                  console.error("saveCampus update:", e3.sqlMessage || e3.message);
                  return res.status(500).json({ message: "DB error" });
                }
                return res.status(200).json({ message: "Campus details updated", id });
              }
            );
          }

          const id = uuidv4();
          const baseCols = ["id", "university_id", "campus_admin_uid", "verification_id"];
          const baseVals = [id, universityId, campus_admin_uid, verificationId];
          const allCols = [...baseCols, ...cols];
          const allVals = [...baseVals, ...vals];
          const ph = allCols.map(() => "?").join(",");
          return db.query(
            `INSERT INTO campuses (${allCols.map((c) => `\`${c}\``).join(",")}) VALUES (${ph})`,
            allVals,
            (e4) => {
              if (e4) {
                console.error("saveCampus insert:", e4.sqlMessage || e4.message);
                return res.status(500).json({ message: "DB error" });
              }
              return res.status(201).json({ message: "Campus details saved", id });
            }
          );
        }
      );
    }
  );
};

export const getOverviewStats = async (req, res) => {
  const { campusId } = req.params;
  try {
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only access stats for your own campus." });
    }
    const [programs, images, societies, hostels, facilities, profile] = await Promise.all([
      q("SELECT COUNT(*) AS c FROM campus_programs WHERE campus_id=?", [campusId]),
      q("SELECT COUNT(*) AS c FROM campus_images   WHERE campus_id=?", [campusId]),
      q("SELECT COUNT(*) AS c FROM campus_societies WHERE campus_id=?", [campusId]),
      q("SELECT COUNT(*) AS c FROM campus_hostels   WHERE campus_id=? AND status='live'", [campusId]),
      q("SELECT selected_ids FROM campus_facilities WHERE campus_id=?", [campusId]),
      q(`SELECT name, city, phone, email, address, description, shift_morning, shift_evening,
                shift_weekend, gender_policy, whatsapp, office_hours,
                admission_open, admission_close, intake_name
         FROM campuses WHERE id=?`, [campusId]),
    ]);

    const facilityIds = (() => {
      try { return JSON.parse(facilities[0]?.selected_ids || "[]"); } catch { return []; }
    })();

    const p = profile[0] || {};
    const sections = {
      profile: !!(p.name && p.city),
      contact: !!(p.phone || p.email),
      description: !!p.description,
      facilities: facilityIds.length > 0,
      gallery: images[0].c > 0,
      societies: societies[0].c > 0,
      hostels: hostels[0].c > 0,
      programs: programs[0].c > 0,
      admissions_calendar: !!(p.admission_open && p.admission_close),
    };
    const doneCount = Object.values(sections).filter(Boolean).length;
    const totalSections = Object.keys(sections).length;

    return res.json({
      programs_count: programs[0].c,
      images_count: images[0].c,
      societies_count: societies[0].c,
      linked_hostels: hostels[0].c,
      completeness: { done: doneCount, total: totalSections, sections },
    });
  } catch (e) {
    console.error("getOverviewStats DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const getCampusActivity = async (req, res) => {
  const { campusId } = req.params;
  const limit = Math.min(50, parseInt(req.query.limit, 10) || 10);
  try {
    if (!(await isCampusOwner(campusId, req.user.id))) {
      return res.status(403).json({ message: "You can only access activity for your own campus." });
    }

    const campusRows = await q(
      "SELECT university_id FROM campuses WHERE id=? LIMIT 1", [campusId]
    );
    if (!campusRows.length) return res.json([]);

    const rows = await q(
      `SELECT action, actor_name, description, entity_type, created_at
       FROM activity_log
       WHERE university_id=?
       ORDER BY created_at DESC
       LIMIT ?`,
      [campusRows[0].university_id, limit]
    );
    return res.json(rows);
  } catch (e) {
    console.error("getCampusActivity DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

export const listCampusesByUniversity = (req, res) => {
  db.query(
    `SELECT
       c.*,
       u.banner_url AS university_banner,
       (SELECT image_url FROM campus_images
        WHERE campus_id = c.id
        ORDER BY featured DESC, created_at DESC LIMIT 1) AS cover_image,
       (SELECT COUNT(*) FROM campus_programs cp
        WHERE cp.campus_id = c.id AND cp.status = 'published') AS program_count
     FROM campuses c
     LEFT JOIN universities u ON u.id = c.university_id
     WHERE c.university_id = ?
     ORDER BY c.is_main DESC, c.created_at ASC`,
    [req.params.universityId],
    (err, rows) => {
      if (err) {
        console.error("listCampusesByUniversity DB error:", err.message);
        return res.status(500).json({ message: "DB error" });
      }
      return res.status(200).json(rows);
    }
  );
};

export const searchCampuses = async (req, res) => {
  const { city, university, program } = req.query;

  try {
    const where = [];
    const vals  = [];

    if (city) {
      where.push("LOWER(c.city) LIKE ?");
      vals.push(`%${city.toLowerCase()}%`);
    }
    if (university) {
      where.push("(LOWER(u.name) LIKE ? OR LOWER(c.name) LIKE ?)");
      vals.push(`%${university.toLowerCase()}%`, `%${university.toLowerCase()}%`);
    }
    if (program) {

      where.push(`EXISTS (
        SELECT 1 FROM campus_programs cp2
        JOIN programs p2 ON p2.id = cp2.program_id
        WHERE cp2.campus_id = c.id
          AND cp2.status = 'published'
          AND LOWER(p2.name) LIKE ?
      )`);
      vals.push(`%${program.toLowerCase()}%`);
    }

    const whereClause = where.length ? `WHERE c.status = 'active' AND ${where.join(" AND ")}` : "WHERE c.status = 'active'";

    const campusRows = await q(
      `SELECT
         c.id, c.name, c.campus_type, c.is_main,
         c.city, c.province,
         c.lat, c.lng,
         c.gender_policy,
         c.hostel_available,
         c.shift_morning, c.shift_evening, c.shift_weekend,
         c.admission_open, c.admission_close,
         c.admission_status_override,
         c.students, c.cover_image,
         c.scholarships,
         u.id            AS university_id,
         u.name          AS university_name,
         u.logo_url,
         u.banner_url    AS university_banner,
         u.university_type AS sector
       FROM campuses c
       LEFT JOIN universities u ON u.id = c.university_id
       ${whereClause}
       ORDER BY c.is_main DESC, c.created_at DESC`,
      vals
    );

    if (!campusRows.length) return res.status(200).json([]);

    const campusIds = campusRows.map((r) => r.id);
    const placeholders = campusIds.map(() => "?").join(",");

    const programRows = await q(
      `SELECT
         cp.campus_id,
         p.name          AS program_name,
         p.level         AS program_level,
         p.degree_type,
         cp.details      AS details_json,
         cp.fee          AS fee_text,
         cp.shifts       AS shift_label
       FROM campus_programs cp
       JOIN programs p ON p.id = cp.program_id
       WHERE cp.campus_id IN (${placeholders})
         AND cp.status = 'published'
       ORDER BY cp.campus_id, p.name`,
      campusIds
    );

    const missingCoverIds = campusRows
      .filter((r) => !r.cover_image)
      .map((r) => r.id);

    let coverMap = {};
    if (missingCoverIds.length) {
      const coverRows = await q(
        `SELECT campus_id, image_url
         FROM campus_images
         WHERE campus_id IN (${missingCoverIds.map(() => "?").join(",")})
         ORDER BY featured DESC, created_at DESC`,
        missingCoverIds
      );

      for (const row of coverRows) {
        if (!coverMap[row.campus_id]) coverMap[row.campus_id] = row.image_url;
      }
    }

    // Hostel genders per campus.
    // Sources:
    //   1. campus_hostels — hostels registered by the campus admin (live status)
    //   2. hostels + hostel_listing_details — independent private/university hostels
    //      registered by external owners (approved status), linked via campus_id
    const hostelRows = await q(
      `SELECT campus_id, gender
       FROM campus_hostels
       WHERE campus_id IN (${placeholders}) AND status = 'live'`,
      campusIds
    );
    // Also fetch independent owner hostels that are linked to these campuses
    const privateHostelRows = await q(
      `SELECT h.campus_id, hld.gender
       FROM hostels h
       JOIN hostel_listing_details hld ON hld.hostel_id = h.id
       WHERE h.campus_id IN (${placeholders})
         AND h.status = 'approved'
         AND h.campus_id IS NOT NULL`,
      campusIds
    );
    const hostelGendersByCampus = {};
    const normaliseGenderLabels = (g) => {
      const lower = String(g || "").toLowerCase().trim();
      if (/mixed|co-?ed|both/.test(lower)) return ["Boys", "Girls"];
      if (/girl|female|women/.test(lower))  return ["Girls"];
      if (/boy|male|\bmen\b/.test(lower))   return ["Boys"];
      return [];
    };
    for (const h of [...hostelRows, ...privateHostelRows]) {
      if (!h.campus_id) continue;
      const labels = normaliseGenderLabels(h.gender);
      if (!labels.length) continue;
      if (!hostelGendersByCampus[h.campus_id]) hostelGendersByCampus[h.campus_id] = new Set();
      for (const label of labels) hostelGendersByCampus[h.campus_id].add(label);
    }

    const programsByCampus = {};
    const feesByCampus     = {};
    const minMarksByCampus = {};
    const entryTestsByCampus = {};

    for (const pr of programRows) {
      const cid = pr.campus_id;

      // One normaliser for all 3 details formats (bulk import, dashboard, empty)
      const { semester_fee, min_marks, entry_tests } = programFilterValues(pr.details_json, pr.fee_text);

      if (!programsByCampus[cid]) programsByCampus[cid] = [];
      programsByCampus[cid].push({
        name:        pr.program_name,
        level:       pr.program_level,
        degree_type: pr.degree_type,
        fee_numeric: semester_fee || 0,
        min_marks:   min_marks,          // null = unknown
        entry_tests: entry_tests || [],  // [] = unknown
        shift_label: pr.shift_label,
      });

      if (semester_fee) {
        if (!feesByCampus[cid]) feesByCampus[cid] = { min: semester_fee, max: semester_fee };
        else {
          feesByCampus[cid].min = Math.min(feesByCampus[cid].min, semester_fee);
          feesByCampus[cid].max = Math.max(feesByCampus[cid].max, semester_fee);
        }
      }

      // Most lenient (lowest) requirement across the campus's programs
      if (min_marks !== null && (minMarksByCampus[cid] === undefined || min_marks < minMarksByCampus[cid])) {
        minMarksByCampus[cid] = min_marks;
      }

      if (entry_tests) {
        if (!entryTestsByCampus[cid]) entryTestsByCampus[cid] = new Set();
        for (const t of entry_tests) entryTestsByCampus[cid].add(t);
      }
    }

    const result = campusRows.map((c) => {
      const programs  = programsByCampus[c.id] || [];
      const fees      = feesByCampus[c.id]     || { min: 0, max: 0 };

      const shifts = [];
      if (c.shift_morning) shifts.push("Morning");
      if (c.shift_evening) shifts.push("Evening");
      if (c.shift_weekend) shifts.push("Weekend");

      for (const pr of programs) {
        if (pr.shift_label) {
          const parts = pr.shift_label.split(/[,;\/]/).map((s) => s.trim());
          for (const part of parts) {
            const normalised = part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
            if (["Morning", "Evening", "Weekend"].includes(normalised) && !shifts.includes(normalised)) {
              shifts.push(normalised);
            }
          }
        }
      }

      return {
        ...c,
        cover_image:  c.cover_image || coverMap[c.id] || null,
        programs,
        fee_min:      fees.min,
        fee_max:      fees.max,
        fee:          fees.min,
        shifts,
        min_marks:    minMarksByCampus[c.id] ?? 0,   // 0 = unknown (kept for compatibility)
        entry_tests:  entryTestsByCampus[c.id] ? [...entryTestsByCampus[c.id]] : [],
        hostel_genders: hostelGendersByCampus[c.id] ? [...hostelGendersByCampus[c.id]] : [],
        // Derive hostel_available from actual live hostel rows instead of the
        // DB default-1 column, so campuses with no hostel records don't falsely
        // pass the "Any Hostel" filter.
        hostel_available: (hostelGendersByCampus[c.id]?.size ?? 0) > 0,
        scholarship_available: (() => {
          const s = c.scholarships;
          if (!s) return false;
          if (typeof s === "string") {
            const trimmed = s.trim();
            if (trimmed === "" || trimmed === "[]" || trimmed === "null") return false;
            try { const parsed = JSON.parse(trimmed); return Array.isArray(parsed) ? parsed.length > 0 : true; } catch { return true; }
          }
          if (Array.isArray(s)) return s.length > 0;
          return true;
        })(),
      };
    });

    return res.status(200).json(result);
  } catch (err) {
    console.error("searchCampuses error:", err);
    return res.status(500).json({ message: "DB error" });
  }
};

export const compareCampuses = async (req, res) => {
  const raw = String(req.query.ids || "");
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (ids.length < 2) {
    return res.status(400).json({ message: "At least 2 campus IDs are required." });
  }

  const fetchOne = async (campusId) => {
    const rows = await q(
      `SELECT c.id, c.name, c.campus_type, c.city, c.province, c.address,
              c.description, c.why_choose, c.lat, c.lng, c.phone, c.whatsapp,
              c.email, c.office_hours, c.shift_morning, c.shift_evening,
              c.shift_weekend, c.gender_policy, c.hostel_available, c.is_main,
              c.admission_open, c.admission_close, c.intake_name, c.classes_start,
              c.class_arrangement, c.admission_status_override, c.students,
              c.cover_image, c.required_documents, c.scholarships,
              c.quota_policy, c.announcements,
              u.name AS university_name, u.logo_url, u.banner_url AS university_banner,
              u.university_type AS sector, u.hec_rank, u.oric_domain, u.campus_count,
              COALESCE(up.established_year, u.established_year) AS university_established_year,
              u.employment_rate AS university_employment_rate
       FROM campuses c
       LEFT JOIN universities u ON u.id = c.university_id
       LEFT JOIN university_profiles up ON up.university_id = u.id
       WHERE c.id = ? LIMIT 1`,
      [campusId]
    );

    if (!rows.length) return null;

    const [programs, images, facilities, societies, hostels] = await Promise.all([
      q(
        `SELECT cp.id, cp.fee, cp.duration, cp.shifts, cp.details,
                p.name, p.level, p.degree_type
         FROM campus_programs cp
         LEFT JOIN programs p ON p.id = cp.program_id
         WHERE cp.campus_id = ? AND cp.status = 'published'
         ORDER BY COALESCE(p.name, ''), cp.created_at ASC`,
        [campusId]
      ),
      q(
        `SELECT id, image_url, caption, category, featured
         FROM campus_images WHERE campus_id = ?
         ORDER BY featured DESC, created_at DESC LIMIT 1`,
        [campusId]
      ),
      q("SELECT * FROM campus_facilities WHERE campus_id = ? LIMIT 1", [campusId]),
      q(
        `SELECT id, name, category, description, initials
         FROM campus_societies WHERE campus_id = ? ORDER BY created_at ASC`,
        [campusId]
      ),
      q(
        `SELECT id, name, hostel_type, gender, rooms, rent_min, walk_dist, contact, amenities, rooms_detail, status
         FROM campus_hostels WHERE campus_id = ? AND status = 'live'
         ORDER BY gender ASC, created_at ASC`,
        [campusId]
      ),
    ]);

    const facility = facilities[0];

    return {
      ...rows[0],
      required_documents: parseJson(rows[0].required_documents, []),
      scholarships: parseJson(rows[0].scholarships, []),
      announcements: parseJson(rows[0].announcements, []),
      programs: mergeProgramRows(
        programs.map((p) => ({ ...p, details: parseJson(p.details, {}) }))
      ),
      images,
      facilities: facility
        ? {
            ...facility,
            selected_ids: parseJson(facility.selected_ids, []),
            transport_routes: parseJson(facility.transport_routes, []),
          }
        : null,
      societies,
      hostels: hostels.map((h) => ({
        ...h,
        amenities: parseJson(h.amenities, []),
        rooms_detail: parseJson(h.rooms_detail, []),
      })),
    };
  };

  try {
    const results = await Promise.all(ids.map(fetchOne));

    return res.status(200).json(results.filter(Boolean));
  } catch (e) {
    console.error("compareCampuses error:", e);
    return res.status(500).json({ message: "DB error" });
  }
};

export const getCampusById = async (req, res) => {
  try {
    const rows = await q(
      `SELECT c.id, c.name, c.campus_type, c.city, c.province, c.address,
              c.description, c.why_choose, c.lat, c.lng, c.phone, c.whatsapp,
              c.email, c.office_hours, c.shift_morning, c.shift_evening,
              c.shift_weekend, c.gender_policy, c.hostel_available, c.is_main,
              c.admission_open, c.admission_close, c.intake_name, c.classes_start,
              c.class_arrangement, c.admission_status_override, c.students,
              c.cover_image, c.required_documents, c.scholarships,
              c.quota_policy, c.announcements,
              u.name AS university_name, u.logo_url, u.banner_url AS university_banner,
              u.university_type AS sector, u.hec_rank, u.oric_domain, u.campus_count,
              COALESCE(up.established_year, u.established_year) AS university_established_year,
              u.employment_rate AS university_employment_rate
       FROM campuses c
       LEFT JOIN universities u ON u.id=c.university_id
            LEFT JOIN university_profiles up ON up.university_id=u.id
       WHERE c.id=? LIMIT 1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: "Campus not found" });

    const campusId = req.params.id;
    const [programs, images, facilities, societies] = await Promise.all([
      q(
        `SELECT cp.id, cp.fee, cp.duration, cp.shifts, cp.details,
                p.name, p.level, p.degree_type
         FROM campus_programs cp
         LEFT JOIN programs p ON p.id=cp.program_id
         WHERE cp.campus_id=? AND cp.status='published'
         ORDER BY COALESCE(p.name, ''), cp.created_at ASC`,
        [campusId]
      ),
      q(
        `SELECT id, image_url, caption, category, featured
         FROM campus_images WHERE campus_id=?
         ORDER BY featured DESC, created_at DESC`,
        [campusId]
      ),
      q("SELECT * FROM campus_facilities WHERE campus_id=? LIMIT 1", [campusId]),
      q(
        `SELECT id, name, category, description, initials
         FROM campus_societies WHERE campus_id=? ORDER BY created_at ASC`,
        [campusId]
      ),
    ]);

    const facility = facilities[0];
    return res.status(200).json({
      ...rows[0],
      required_documents: parseJson(rows[0].required_documents, []),
      scholarships: parseJson(rows[0].scholarships, []),
      announcements: parseJson(rows[0].announcements, []),
      programs: mergeProgramRows(
        programs.map((program) => ({ ...program, details: parseJson(program.details, {}) }))
      ),
      images,
      facilities: facility ? {
        ...facility,
        selected_ids: parseJson(facility.selected_ids, []),
        transport_routes: parseJson(facility.transport_routes, []),
      } : null,
      societies,
    });
  } catch (e) {
    console.error("getCampusById DB error:", e.message);
    return res.status(500).json({ message: "DB error" });
  }
};

const toRad = (d) => (d * Math.PI) / 180;
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const num = (v) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const CAMPUS_NEARBY_RADIUS_KM = 5;

const campusGeoCache = new Map();

const loadCampusGeoCache = async () => {
  if (campusGeoCache.size) return campusGeoCache;
  const rows = await q(
    `SELECT id, name, city, lat, lng FROM campuses
     WHERE lat IS NOT NULL AND lng IS NOT NULL AND lat <> 0 AND lng <> 0`
  );
  rows.forEach((campus) => {
    const lat = Number(campus.lat);
    const lng = Number(campus.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      campusGeoCache.set(campus.id, { ...campus, lat, lng });
    }
  });
  return campusGeoCache;
};

// GET /api/campuses/filter-options
// Returns distinct province + city pairs from the live campuses table joined
// with their parent university so the frontend never needs hardcoded lists.
export const getCampusFilterOptions = async (req, res) => {
  try {
    const rows = await q(
      `SELECT DISTINCT
         TRIM(c.city)     AS city,
         TRIM(c.province) AS province,
         u.university_type AS university_type
       FROM campuses c
       LEFT JOIN universities u ON u.id = c.university_id
       WHERE c.status = 'active'
         AND c.city IS NOT NULL
         AND TRIM(c.city) <> ''
       ORDER BY c.province, c.city`
    );

    // Build province → cities map
    const provinceMap = {};
    for (const row of rows) {
      const prov = row.province?.trim() || "";
      const city = row.city?.trim()     || "";
      if (!city) continue;
      if (!provinceMap[prov]) provinceMap[prov] = new Set();
      provinceMap[prov].add(city);
    }

    const provinces = Object.entries(provinceMap).map(([province, citySet]) => ({
      province,
      cities: [...citySet].sort(),
    }));

    return res.json({ provinces });
  } catch (e) {
    console.error("getCampusFilterOptions error:", e);
    return res.status(500).json({ message: "DB error" });
  }
};

const jsonOr = (v, fallback) => {
  if (v == null) return fallback;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const genderOf = (v) => {
  const g = (v || "").toLowerCase();
  return g === "mixed" ? "both" : g;
};

export const listApprovedCampusHostels = async (req, res) => {
  try {
    const campusId = req.params.id;

    const campusRows = await q(
      `SELECT lat, lng, name, hostel_available FROM campuses WHERE id=? LIMIT 1`,
      [campusId]
    );

    const registeredRows = await q(
      `SELECT h.id, h.name, h.hostel_type, h.address, h.lat AS latitude, h.lng AS longitude,
              h.floors, h.nearby_distance, h.owner_name, h.owner_contact,
              h.warden_name, h.warden_contact,
              d.gender, d.contact_phone AS phone, d.description AS about,
              d.amenities, d.mess_details, d.additional_fees, d.hostel_rules,
              d.check_in_time, d.check_out_time
       FROM hostels h
       LEFT JOIN hostel_listing_details d ON d.hostel_id = h.id
       WHERE h.campus_id = ? AND h.status = 'approved'
       ORDER BY h.created_at ASC`,
      [campusId]
    );
    if (!campusRows.length) {
      return res.status(404).json({ message: "Campus not found" });
    }
    if (!campusRows[0].hostel_available) return res.json([]);

    const cLat = num(campusRows[0].lat);
    const cLng = num(campusRows[0].lng);

    const rows = await q(
      `SELECT id, name, gender, hostel_type, address, walk_dist, contact,
              rooms, rent_min, distance_km, latitude, longitude, amenities
       FROM campus_hostels
       WHERE campus_id = ? AND status IN ('live','approved')
       ORDER BY created_at ASC`,
      [campusId]
    );

    const photoRows = rows.length
      ? await q(
          `SELECT id, hostel_id, image_url, caption, is_cover
           FROM campus_hostel_photos
           WHERE hostel_id IN (${rows.map(() => "?").join(",")})
           ORDER BY is_cover DESC, sort_order ASC, created_at ASC`,
          rows.map((r) => r.id)
        )
      : [];

    const photosByHostel = new Map();
    for (const photo of photoRows) {
      if (!photosByHostel.has(photo.hostel_id)) photosByHostel.set(photo.hostel_id, []);
      photosByHostel.get(photo.hostel_id).push({
        id: photo.id,
        image_url: photo.image_url,
        caption: photo.caption,
      });
    }

    const hostels = rows.map((h) => {
      const photos = photosByHostel.get(h.id) || [];
      const stored = num(h.distance_km);
      const hLat = num(h.latitude);
      const hLng = num(h.longitude);
      const computed =
        stored ??
        (cLat != null && cLng != null && hLat != null && hLng != null
          ? Math.round(haversineKm(cLat, cLng, hLat, hLng) * 10) / 10
          : null);

      return {
        id: h.id,
        name: h.name,
        gender: genderOf(h.gender),
        address: h.address || h.walk_dist || null,
        phone: h.contact || null,
        rooms: num(h.rooms),
        rent_min: num(h.rent_min),
        amenities: jsonOr(h.amenities, []),
        latitude: hLat,
        longitude: hLng,
        distance_km: computed,
        ownership: h.hostel_type || "Campus Hostel",
        cover_url: photos[0]?.image_url || null,
        photos,
      };
    });

    const registeredIds = registeredRows.map((hostel) => hostel.id);
    const [registeredPhotos, registeredRooms] = registeredIds.length
      ? await Promise.all([
          q(
            `SELECT id, hostel_id, image_url, caption
             FROM hostel_photos WHERE hostel_id IN (${registeredIds.map(() => "?").join(",")})
             ORDER BY created_at ASC`,
            registeredIds
          ),
          q(
            `SELECT id, hostel_id, room_type, total_rooms, beds_per_room,
                    available_beds, monthly_rent, description
             FROM hostel_rooms WHERE hostel_id IN (${registeredIds.map(() => "?").join(",")})
             ORDER BY created_at ASC`,
            registeredIds
          ),
        ])
      : [[], []];

    const photosByRegisteredHostel = new Map();
    for (const photo of registeredPhotos) {
      if (!photosByRegisteredHostel.has(photo.hostel_id)) photosByRegisteredHostel.set(photo.hostel_id, []);
      photosByRegisteredHostel.get(photo.hostel_id).push(photo);
    }
    const roomsByHostel = new Map();
    for (const room of registeredRooms) {
      if (!roomsByHostel.has(room.hostel_id)) roomsByHostel.set(room.hostel_id, []);
      roomsByHostel.get(room.hostel_id).push(room);
    }

    const ownerManagedHostels = registeredRows.map((h) => {
      const photos = photosByRegisteredHostel.get(h.id) || [];
      const rooms = roomsByHostel.get(h.id) || [];
      const amenitiesData = jsonOr(h.amenities, {});
      const amenityItems = Array.isArray(amenitiesData)
        ? amenitiesData
        : [
            ...(Array.isArray(amenitiesData.inRoom?.items) ? amenitiesData.inRoom.items : []),
            ...(Array.isArray(amenitiesData.facilities) ? amenitiesData.facilities : []),
          ];
      const fees = jsonOr(h.additional_fees, {});
      const latitude = num(h.latitude);
      const longitude = num(h.longitude);
      const rents = rooms.map((room) => num(room.monthly_rent)).filter((rent) => rent != null);
      const distance = cLat != null && cLng != null && latitude != null && longitude != null
        ? Math.round(haversineKm(cLat, cLng, latitude, longitude) * 10) / 10
        : null;

      return {
        id: h.id,
        name: h.name,
        gender: genderOf(h.gender),
        address: h.address,
        phone: h.phone,
        rooms: rooms.reduce((sum, room) => sum + Number(room.total_rooms || 0), 0),
        rent_min: rents.length ? Math.min(...rents) : null,
        rent_max: rents.length ? Math.max(...rents) : null,
        amenities: amenityItems.map((item) => typeof item === "string" ? item : item?.name).filter(Boolean),
        facilities: amenitiesData.facilities || [],
        latitude,
        longitude,
        distance_km: distance,
        ownership: h.hostel_type === "campus" ? "Campus Hostel" : "Private Hostel",
        cover_url: photos[0]?.image_url || null,
        photos,
        about: h.about,
        floors: h.floors,
        nearby_distance: h.nearby_distance,
        owner_name: h.owner_name,
        owner_contact: h.owner_contact,
        warden_name: h.warden_name,
        warden_contact: h.warden_contact,
        hostel_rules: jsonOr(h.hostel_rules, []),
        mess_details: jsonOr(h.mess_details, {}),
        additional_fees: fees,
        check_in_time: h.check_in_time,
        check_out_time: h.check_out_time,
        room_details: rooms,
      };
    });

    const campusGeo = (await loadCampusGeoCache()).get(campusId) || {
      lat: cLat,
      lng: cLng,
    };
    const linkedIds = new Set(registeredRows.map((hostel) => hostel.id));

    const nearbyCandidates =
      campusGeo.lat != null && campusGeo.lng != null
        ? (
            await q(
              `SELECT h.id, h.name, h.hostel_type, h.campus_id, h.address,
                      h.lat AS latitude, h.lng AS longitude, h.floors,
                      h.nearby_distance, h.owner_name, h.owner_contact,
                      h.warden_name, h.warden_contact,
                      d.gender, d.contact_phone AS phone, d.description AS about,
                      d.amenities, d.mess_details, d.additional_fees, d.hostel_rules,
                      d.check_in_time, d.check_out_time
               FROM hostels h
               LEFT JOIN hostel_listing_details d ON d.hostel_id = h.id
               WHERE h.status = 'approved'
                 AND h.lat IS NOT NULL AND h.lng IS NOT NULL
               ORDER BY h.created_at ASC
               LIMIT 300`
            )
          )
            .filter((hostel) => !linkedIds.has(hostel.id))
            .map((hostel) => {
              const latitude = num(hostel.latitude);
              const longitude = num(hostel.longitude);
              if (latitude == null || longitude == null) return null;
              const distance = haversineKm(campusGeo.lat, campusGeo.lng, latitude, longitude);
              if (distance > CAMPUS_NEARBY_RADIUS_KM) return null;
              return {
                ...hostel,
                latitude,
                longitude,
                distance_km: Math.round(distance * 10) / 10,
              };
            })
            .filter(Boolean)
            .sort((a, b) => a.distance_km - b.distance_km)
        : [];

    const nearbyIds = nearbyCandidates.map((hostel) => hostel.id);
    const [nearbyPhotos, nearbyRooms] = nearbyIds.length
      ? await Promise.all([
          q(
            `SELECT id, hostel_id, image_url, caption
             FROM hostel_photos WHERE hostel_id IN (${nearbyIds.map(() => "?").join(",")})
             ORDER BY is_cover DESC, created_at ASC`,
            nearbyIds
          ),
          q(
            `SELECT id, hostel_id, room_type, total_rooms, beds_per_room,
                    available_beds, monthly_rent, description
             FROM hostel_rooms WHERE hostel_id IN (${nearbyIds.map(() => "?").join(",")})
             ORDER BY created_at ASC`,
            nearbyIds
          ),
        ])
      : [[], []];

    const nearbyPhotosByHostel = new Map();
    for (const photo of nearbyPhotos) {
      if (!nearbyPhotosByHostel.has(photo.hostel_id)) nearbyPhotosByHostel.set(photo.hostel_id, []);
      nearbyPhotosByHostel.get(photo.hostel_id).push(photo);
    }
    const nearbyRoomsByHostel = new Map();
    for (const room of nearbyRooms) {
      if (!nearbyRoomsByHostel.has(room.hostel_id)) nearbyRoomsByHostel.set(room.hostel_id, []);
      nearbyRoomsByHostel.get(room.hostel_id).push(room);
    }

    const nearbyHostels = nearbyCandidates
      .map((h) => {
        const photos = nearbyPhotosByHostel.get(h.id) || [];
        const rooms = nearbyRoomsByHostel.get(h.id) || [];
        const completion = evaluateHostelCompletion(
          {
            ...h,
            lat: h.latitude,
            lng: h.longitude,
            status: "approved",
          },
          { rooms, photos, listing: { ...h, description: h.about } }
        );
        if (!completion.isLive) return null;

        const amenitiesData = jsonOr(h.amenities, {});
        const amenityItems = Array.isArray(amenitiesData)
          ? amenitiesData
          : [
              ...(Array.isArray(amenitiesData.inRoom?.items) ? amenitiesData.inRoom.items : []),
              ...(Array.isArray(amenitiesData.facilities) ? amenitiesData.facilities : []),
            ];
        const rents = rooms
          .map((room) => num(room.monthly_rent))
          .filter((rent) => rent != null);

        return {
          id: h.id,
          name: h.name,
          gender: genderOf(h.gender),
          address: h.address,
          phone: h.phone,
          rooms: completion.counts.roomsCount,
          rent_min: completion.counts.rentMin ?? (rents.length ? Math.min(...rents) : null),
          rent_max: completion.counts.rentMax ?? (rents.length ? Math.max(...rents) : null),
          amenities: amenityItems
            .map((item) => (typeof item === "string" ? item : item?.name))
            .filter(Boolean),
          facilities: jsonOr(amenitiesData.facilities, []),
          latitude: h.latitude,
          longitude: h.longitude,
          distance_km: h.distance_km,
          ownership:
            h.hostel_type === "campus" ? "Campus Hostel" : "Private Hostel",
          nearby: true,
          cover_url: photos[0]?.image_url || null,
          photos,
          about: h.about,
          floors: h.floors,
          nearby_distance: h.nearby_distance,
          owner_name: h.owner_name,
          owner_contact: h.owner_contact,
          warden_name: h.warden_name,
          warden_contact: h.warden_contact,
          hostel_rules: jsonOr(h.hostel_rules, []),
          mess_details: jsonOr(h.mess_details, {}),
          additional_fees: jsonOr(h.additional_fees, {}),
          check_in_time: h.check_in_time,
          check_out_time: h.check_out_time,
          room_details: rooms,
        };
      })
      .filter(Boolean);

    return res.json([...hostels, ...ownerManagedHostels, ...nearbyHostels]);
  } catch (e) {
    console.error("listApprovedCampusHostels:", e.message);
    return res.status(500).json({ message: "Could not load hostels." });
  }
};
