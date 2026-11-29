-- ============================================================================
-- UniFinder 002 — filter data cleanup (optional, safe to run more than once)
--
-- Run on the existing database: phpMyAdmin > uni_finder > SQL > paste > Go.
-- It does NOT create or drop tables. It only makes a few values consistent.
--
-- The homepage filters already work without this file (the code now reads all
-- the different formats). This just tidies the data so other pages show the
-- same values the dashboards use.
-- ============================================================================

START TRANSACTION;

-- 1) Gender policy: "Coeducational" / "Co-Education" -> "co-education"
--    ("co-education" is the value the campus dashboard saves.)
UPDATE `campuses`
SET `gender_policy` = 'co-education', `updated_at` = `updated_at`
WHERE LOWER(`gender_policy`) IN ('coeducational', 'co-education', 'co education', 'coed')
  AND BINARY `gender_policy` <> 'co-education';

-- 2) Campus hostel gender: "Male" -> "Boys", "Female" -> "Girls"
--    (the dashboard offers Boys / Girls / Mixed)
UPDATE `campus_hostels` SET `gender` = 'Boys',  `updated_at` = `updated_at` WHERE LOWER(`gender`) = 'male';
UPDATE `campus_hostels` SET `gender` = 'Girls', `updated_at` = `updated_at` WHERE LOWER(`gender`) = 'female';

COMMIT;

-- 3) Review only (nothing is changed): rows that can never show on the site
--    a) programs linked to a campus that no longer exists
SELECT COUNT(*) AS programs_without_campus
FROM `campus_programs` cp LEFT JOIN `campuses` c ON c.id = cp.campus_id
WHERE c.id IS NULL;

--    b) campus programs pointing to a program that no longer exists
SELECT COUNT(*) AS campus_programs_without_program
FROM `campus_programs` cp LEFT JOIN `programs` p ON p.id = cp.program_id
WHERE p.id IS NULL;
