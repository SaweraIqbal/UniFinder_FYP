import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dotenv = require(path.resolve(__dirname, "../../../server/node_modules/dotenv"));
const mysql = require(path.resolve(__dirname, "../../../server/node_modules/mysql2/promise"));
const bcrypt = require(path.resolve(__dirname, "../../../server/node_modules/bcryptjs"));
const jwt = require(path.resolve(__dirname, "../../../server/node_modules/jsonwebtoken"));

dotenv.config({ path: path.resolve(__dirname, "../../../server/.env") });

export const API_URL = process.env.E2E_API_URL || "http://localhost:5000";

function getDbConfig() {
  return {
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "uni_finder",
  };
}

export async function createVerifiedE2EUser({
  role = "student",
  name = "E2E Test Student",
  usernamePrefix = "e2euser",
  password = "E2EPassword1!",
} = {}) {
  const conn = await mysql.createConnection(getDbConfig());
  try {
    const id = crypto.randomUUID();
    const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `e2e+${role}+${stamp}@unifinder.test`;
    const username = `${usernamePrefix}_${stamp}`.slice(0, 40);
    const hash = await bcrypt.hash(password, 8);
    const assignedId = `E2E-${stamp.slice(-6)}`;

    await conn.execute(
      `INSERT INTO Student_signup
         (id, name, username, email, password, role, assigned_id, email_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, name, username, email, hash, role, assignedId],
    );

    return { id, name, username, email, password, role };
  } finally {
    await conn.end();
  }
}

export async function cleanupE2EUsers() {
  const conn = await mysql.createConnection(getDbConfig());
  try {
    const [rows] = await conn.execute(
      "SELECT id FROM Student_signup WHERE email LIKE 'e2e+%@unifinder.test'",
    );
    if (!rows.length) return 0;

    const ids = rows.map((r) => r.id);
    const ph = ids.map(() => "?").join(",");

    const tables = [
      "student_academic_records",
      "student_test_scores",
      "student_admission_preferences",
      "student_research_profiles",
      "student_publications",
      "student_references",
      "student_experiences",
      "Student_Profile",
      "email_verification_tokens",
    ];
    for (const table of tables) {
      try {
        await conn.execute(`DELETE FROM ${table} WHERE user_uid IN (${ph})`, ids);
      } catch {
        // Ignore if a table doesn't exist or uses different FK
      }
    }
    await conn.execute(`DELETE FROM Student_signup WHERE id IN (${ph})`, ids);
    return ids.length;
  } finally {
    await conn.end();
  }
}

export async function getAnyUniversityId() {
  const conn = await mysql.createConnection(getDbConfig());
  try {
    const [rows] = await conn.execute(
      `SELECT id, name, description, about_text
       FROM universities
       WHERE description IS NOT NULL AND description <> ''
       LIMIT 1`,
    );
    if (rows.length) return rows[0];
    const [fallback] = await conn.execute("SELECT id, name, description, about_text FROM universities LIMIT 1");
    return fallback[0] || null;
  } finally {
    await conn.end();
  }
}

export async function loginViaUi(page, { email, password }) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

export async function seedSessionInBrowser(page, user) {
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );
  await page.goto("/");
  await page.evaluate(
    ({ token: t, user: u }) => {
      sessionStorage.setItem("token", t);
      sessionStorage.setItem("userId", u.id);
      sessionStorage.setItem(
        "user",
        JSON.stringify({
          id: u.id,
          email: u.email,
          role: u.role,
          name: u.name,
          username: u.username,
        }),
      );
    },
    { token, user },
  );
  return token;
}
