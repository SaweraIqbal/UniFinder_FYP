/**
 * fix_avatar_urls.mjs
 * One-time script: clears photo_url / avatar_url values that point to the
 * private /api/student/files/ path (uploaded via wrong endpoint).
 * Run once: node scripts/fix_avatar_urls.mjs
 */
import db from "../shared/db.js";

const q = (sql, values = []) =>
  new Promise((resolve, reject) =>
    db.query(sql, values, (err, rows) => (err ? reject(err) : resolve(rows)))
  );

const r1 = await q(
  "UPDATE Student_Profile SET photo_url = NULL WHERE photo_url LIKE '/api/student/files/%'"
);
console.log(`Student_Profile rows fixed: ${r1.affectedRows}`);

const r2 = await q(
  "UPDATE Student_signup SET avatar_url = NULL WHERE avatar_url LIKE '/api/student/files/%'"
);
console.log(`Student_signup rows fixed: ${r2.affectedRows}`);

console.log("Done — users will be prompted to re-upload via the correct avatar endpoint.");
process.exit(0);
