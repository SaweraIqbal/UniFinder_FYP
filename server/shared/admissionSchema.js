// Tables for the admission procedure and online admission form.
// Additive only, so it is safe to run on every boot.
// The older `applications` table belongs to university-admin verification.

const q = (db, sql, values = []) =>
  new Promise((resolve, reject) =>
    db.query(sql, values, (err, rows) => (err ? reject(err) : resolve(rows)))
  );

const OPTIONS = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci";

const TABLES = [
  // One ordered list per university. applies_to = JSON list of levels, NULL = all levels.
  `CREATE TABLE IF NOT EXISTS admission_procedure_steps (
     id               VARCHAR(36)   NOT NULL PRIMARY KEY,
     university_id    VARCHAR(255)  NOT NULL,
     step_order       INT           NOT NULL,
     step_type        VARCHAR(30)   NOT NULL,
     title            VARCHAR(150)  NOT NULL,
     description      TEXT          NULL,
     applies_to       JSON          NULL,
     application_mode VARCHAR(10)   NULL,
     start_date       DATE          NULL,
     end_date         DATE          NULL,
     venue            VARCHAR(255)  NULL,
     fee_amount       DECIMAL(10,2) NULL,
     fee_instructions TEXT          NULL,
     receipt_required TINYINT(1)    NOT NULL DEFAULT 0,
     created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
     INDEX idx_aps_uni (university_id, step_order)
   ) ${OPTIONS}`,

  // form_data is a copy of what the student submitted, so later profile changes do not alter it.
  // applicant_name, seat_category and merit_percentage are copied out of it for search and sorting.
  `CREATE TABLE IF NOT EXISTS student_applications (
     id                VARCHAR(36)  NOT NULL PRIMARY KEY,
     reference_no      VARCHAR(20)  NOT NULL UNIQUE,
     student_uid       VARCHAR(255) NOT NULL,
     campus_id         VARCHAR(255) NOT NULL,
     university_id     VARCHAR(255) NOT NULL,
     campus_program_id VARCHAR(255) NOT NULL,
     program_name      VARCHAR(300) NOT NULL,
     program_level     VARCHAR(30)  NULL,
     intake_name       VARCHAR(100) NOT NULL DEFAULT '',
     status            VARCHAR(20)  NOT NULL DEFAULT 'draft',
     status_note       TEXT         NULL,
     form_data         JSON         NULL,
     applicant_name    VARCHAR(100) NULL,
     seat_category     VARCHAR(30)  NULL,
     merit_percentage  DECIMAL(5,2) NULL,
     submitted_at      DATETIME     NULL,
     reviewed_by       VARCHAR(255) NULL,
     reviewed_at       DATETIME     NULL,
     created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     UNIQUE KEY uq_sa_student_program (student_uid, campus_program_id, intake_name),
     INDEX idx_sa_campus (campus_id, status),
     INDEX idx_sa_university (university_id, status),
     CONSTRAINT fk_sa_student FOREIGN KEY (student_uid)
       REFERENCES Student_signup(id) ON DELETE CASCADE
   ) ${OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS application_documents (
     id             VARCHAR(36)  NOT NULL PRIMARY KEY,
     application_id VARCHAR(36)  NOT NULL,
     doc_key        VARCHAR(80)  NOT NULL,
     label          VARCHAR(200) NOT NULL,
     stored_name    VARCHAR(100) NOT NULL,
     original_name  VARCHAR(255) NULL,
     mime_type      VARCHAR(50)  NOT NULL,
     size           INT          NOT NULL,
     created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_ad_key (application_id, doc_key),
     CONSTRAINT fk_ad_app FOREIGN KEY (application_id)
       REFERENCES student_applications(id) ON DELETE CASCADE
   ) ${OPTIONS}`,

  // The applicant's own copy of the procedure, filled in by the campus.
  `CREATE TABLE IF NOT EXISTS application_steps (
     id             VARCHAR(36)  NOT NULL PRIMARY KEY,
     application_id VARCHAR(36)  NOT NULL,
     step_order     INT          NOT NULL,
     step_type      VARCHAR(30)  NOT NULL,
     title          VARCHAR(150) NOT NULL,
     state          VARCHAR(20)  NOT NULL DEFAULT 'pending',
     scheduled_at   DATETIME     NULL,
     venue          VARCHAR(255) NULL,
     marks_obtained DECIMAL(8,2) NULL,
     marks_total    DECIMAL(8,2) NULL,
     note           TEXT         NULL,
     updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_as_app (application_id, step_order),
     CONSTRAINT fk_as_app FOREIGN KEY (application_id)
       REFERENCES student_applications(id) ON DELETE CASCADE
   ) ${OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS application_history (
     id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
     application_id VARCHAR(36)  NOT NULL,
     from_status    VARCHAR(20)  NULL,
     to_status      VARCHAR(20)  NOT NULL,
     note           TEXT         NULL,
     actor_role     VARCHAR(20)  NOT NULL,
     created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     INDEX idx_ah_app (application_id),
     CONSTRAINT fk_ah_app FOREIGN KEY (application_id)
       REFERENCES student_applications(id) ON DELETE CASCADE
   ) ${OPTIONS}`,
];

const COLUMNS = [
  // Lets a campus admin see only their own campus's activity.
  ["activity_log", "campus_id", "VARCHAR(255) NULL"],
  // Links a campus program request to the row the super admin reviews.
  ["campus_program_requests", "program_id", "VARCHAR(255) NULL"],
];

export default async function initAdmissionSchema(db) {
  for (const sql of TABLES) await q(db, sql);
  for (const [table, column, definition] of COLUMNS) {
    const [row] = await q(
      db,
      `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
       WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
      [table, column]
    );
    if (!row.c) await q(db, `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
  console.log("Admission tables ready");
}
