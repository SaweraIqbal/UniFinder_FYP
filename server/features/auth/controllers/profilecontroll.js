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
        return res.status(500).json({
          message: "DB Error",
          error: err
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

  // Validate email format if provided
  if (email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ message: "Invalid email format" });
    }
  }

  // Check for duplicate email before updating
  if (email) {
    db.query(
      "SELECT id FROM Student_signup WHERE LOWER(email) = LOWER(?) AND id <> ? LIMIT 1",
      [email.trim(), user_uid],
      (dupErr, dupRows) => {
        if (dupErr) return res.status(500).json({ message: "DB error", error: dupErr.message });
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
    SET full_name=?, username=?, email=?, dob=?, age=?, cnic=?, gender=?, address=?
    WHERE user_uid=?
  `;

  const sql2 = `
    UPDATE Student_signup
    SET name=?, username=?, email=?
    WHERE id=?
  `;

  db.query(sql1,
    [full_name, username, normalizedEmail, dob, age, cnic, gender, address, user_uid],
    (err) => {
      if (err) {
        if (err.code === "ER_DUP_ENTRY") {
          return res.status(409).json({ message: "This email is already in use by another account" });
        }
        return res.status(500).json({ message: "Server error" });
      }

      db.query(sql2,
        [full_name, username, normalizedEmail, user_uid],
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