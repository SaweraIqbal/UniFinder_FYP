import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";
import db from "../shared/db.js";

export const seedSuperAdmin = () =>
  new Promise((resolve) => {
    if (process.env.SEED_ADMIN !== "true") {
      return resolve();
    }

    const name = process.env.SEED_ADMIN_NAME || "Super Admin";
    const username = process.env.SEED_ADMIN_USERNAME || "superadmin";
    const email = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD || "";
    const role = "admin";

    if (!email || !password) {
      console.warn("SEED_ADMIN is true, but SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD is missing. Skipping admin seed.");
      return resolve();
    }

    db.query(
      "SELECT id FROM Student_signup WHERE LOWER(email) = LOWER(?)",
      [email],
      (err, rows) => {
        if (err) {
          console.error("Seed admin error:", err.message);
          return resolve();
        }

        if (rows.length > 0) {
          console.log(`SuperAdmin account already exists for ${email}; leaving existing password unchanged.`);
          return resolve();
        }

        bcrypt.hash(password, 10, (hashErr, hashed) => {
          if (hashErr) {
            console.error("Seed admin hash error:", hashErr.message);
            return resolve();
          }
          db.query(
            "INSERT INTO Student_signup (id, name, username, email, password, role, email_verified) VALUES (?,?,?,?,?,?,1)",
            [uuidv4(), name, username, email, hashed, role],
            (err2) => {
              if (err2) console.error("Seed admin insert error:", err2.message);
              else console.log(`SuperAdmin seeded for ${email}`);
              resolve();
            }
          );
        });
      }
    );
  });

if (process.argv[1] && process.argv[1].endsWith("seedAdmin.js")) {
  seedSuperAdmin().then(() => process.exit(0));
}

export default seedSuperAdmin;
