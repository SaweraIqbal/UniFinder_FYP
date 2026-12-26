import db from "../../../shared/db.js";
import { v4 as uuidv4 } from "uuid";

export const getUserById = (req, res) => {
  const { id } = req.params;
  if (id !== req.user.id) {
    return res.status(403).json({ message: "Access denied" });
  }

  const sql = "SELECT id, name, username, email, avatar_url, assigned_id, role FROM Student_signup WHERE id = ?";

  db.query(sql, [req.user.id], (err, result) => {
    if (err) {
      console.error("DB ERROR:", err);
      return res.status(500).json({ message: "Server error" });
    }

    if (result.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json(result[0]);
  });
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CNIC_RE = /^\d{13}$/;

const validateLegacyProfileFields = ({ full_name, username, email, dob, age, cnic, gender, address }) => {
  if (full_name !== undefined && full_name !== null && (typeof full_name !== "string" || full_name.trim().length > 150)) {
    return "Invalid full name (max 150 characters)";
  }
  if (username !== undefined && username !== null && (typeof username !== "string" || username.trim().length > 100)) {
    return "Invalid username (max 100 characters)";
  }
  if (email !== undefined && email !== null && email !== "") {
    if (typeof email !== "string" || email.trim().length > 254 || !EMAIL_RE.test(email.trim())) {
      return "Invalid email format";
    }
  }
  if (dob !== undefined && dob !== null && dob !== "") {
    if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob.trim()) || Number.isNaN(Date.parse(dob))) {
      return "Invalid date of birth (expected YYYY-MM-DD)";
    }
  }
  if (age !== undefined && age !== null && age !== "") {
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 10 || parsedAge > 120) {
      return "Invalid age (expected 10–120)";
    }
  }
  if (cnic !== undefined && cnic !== null && cnic !== "") {
    if (typeof cnic !== "string" || !CNIC_RE.test(cnic.replace(/-/g, "").trim())) {
      return "Invalid CNIC format (expected 13 digits)";
    }
  }
  if (gender !== undefined && gender !== null && gender !== "") {
    if (typeof gender !== "string" || gender.trim().length > 30) {
      return "Invalid gender";
    }
  }
  if (address !== undefined && address !== null && (typeof address !== "string" || address.length > 500)) {
    return "Invalid address (max 500 characters)";
  }
  return null;
};

export const Student_Profile = (req, res) => {

  const std_id = uuidv4();

  const {
    full_name,
    username,
    email,
    dob,
    age,
    cnic,
    gender,
    address
  } = req.body;
  const user_uid = req.user.id;

  const validationError = validateLegacyProfileFields({ full_name, username, email, dob, age, cnic, gender, address });
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  const sql = `
    INSERT INTO Student_Profile
    (std_id, user_uid, full_name, username, email, dob, age, cnic, gender, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      std_id,
      user_uid,
      full_name,
      username,
      email,
      dob,
      age,
      cnic,
      gender,
      address
    ],
    (err) => {

      if (err) {
        console.error("[Student_Profile] DB error:", err.message);
        return res.status(500).json({
          message: "DB Error"
        });
      }

      return res.status(201).json({
        message: "Student profile created successfully",
        profile: {
          std_id,
          user_uid
        }
      });
    }
  );
};

export const getStudentProfile = (req, res) => {
  const { id } = req.params;
  if (id !== req.user.id) {
    return res.status(403).json({ message: "Access denied" });
  }

  const sql = `
    SELECT * FROM Student_Profile
    WHERE user_uid = ?
  `;

  db.query(sql, [req.user.id], (err, result) => {
    if (err) return res.status(500).json({ message: "Server error" });

    if (result.length === 0) {
      return res.status(200).json(null);
    }

    return res.status(200).json(result[0]);
  });
};

export const updateStudentProfile = (req, res) => {
  const {
    full_name,
    username,
    email,
    dob,
    age,
    cnic,
    gender,
    address
  } = req.body;
  const user_uid = req.user.id;

  const validationError = validateLegacyProfileFields({ full_name, username, email, dob, age, cnic, gender, address });
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  // Check for duplicate email before updating
  if (email) {
    db.query(
      "SELECT id FROM Student_signup WHERE LOWER(email) = LOWER(?) AND id <> ? LIMIT 1",
      [email.trim(), user_uid],
      (dupErr, dupRows) => {
        if (dupErr) {
          console.error("[updateStudentProfile] duplicate-check DB error:", dupErr.message);
          return res.status(500).json({ message: "Server error" });
        }
        if (dupRows.length > 0) {
          return res.status(409).json({ message: "This email is already in use by another account" });
        }
        doUpdate();
      }
    );
  } else {
    doUpdate();
  }

  function doUpdate() {
  // Always store email in lowercase for consistency
  const normalizedEmail = email ? email.trim().toLowerCase() : email;

  const sql1 = `
    UPDATE Student_Profile
    SET full_name=COALESCE(?, full_name), username=COALESCE(?, username),
        email=COALESCE(?, email), dob=COALESCE(?, dob), age=COALESCE(?, age),
        cnic=COALESCE(?, cnic), gender=COALESCE(?, gender),
        address=COALESCE(?, address)
    WHERE user_uid=?
  `;

  const sql2 = `
    UPDATE Student_signup
    SET name=COALESCE(?, name), username=COALESCE(?, username),
        email=COALESCE(?, email)
    WHERE id=?
  `;

  db.query(sql1,
    [
      full_name ?? null, username ?? null, normalizedEmail ?? null,
      dob ?? null, age ?? null, cnic ?? null, gender ?? null, address ?? null,
      user_uid
    ],
    (err) => {
      if (err) {
        if (err.code === "ER_DUP_ENTRY") {
          return res.status(409).json({ message: "This email is already in use by another account" });
        }
        return res.status(500).json({ message: "Server error" });
      }

      db.query(sql2,
        [full_name ?? null, username ?? null, normalizedEmail ?? null, user_uid],
        (err2) => {
          if (err2) {
            if (err2.code === "ER_DUP_ENTRY") {
              return res.status(409).json({ message: "This email is already in use by another account" });
            }
            return res.status(500).json({ message: "Server error" });
          }

          return res.status(200).json({
            message: "Profile + Signup updated successfully"
          });
        }
      );
    }
  );
  }
};