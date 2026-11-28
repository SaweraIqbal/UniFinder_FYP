/**
 * profileRequirements.js  — Single source of truth for all profile rules.
 *
 * Sections (always 4, all levels):
 *   1. Personal Information   — 25 pts
 *   2. Academic Records       — 40 pts
 *   3. Entry Test Scores      — 25 pts
 *   4. Admission Preferences  — 10 pts
 *
 * Research Profile and References are removed from the student profile page.
 * Those data models still exist in the DB but are not surfaced here.
 */

// ── Levels ────────────────────────────────────────────────────────────────────
export const LEVELS = ["ADP", "BS", "MS", "MPhil", "PhD"];

// ── Section weights (must sum to 100) ─────────────────────────────────────────
export const SECTION_WEIGHTS = {
  personal:    25,
  academic:    40,
  tests:       25,
  preferences: 10,
};

// ── Personal Information ──────────────────────────────────────────────────────
// Same required set for every level.
export const PERSONAL_REQUIRED_FIELDS = [
  "full_name",
  "father_name",
  "dob",
  "gender",
  "cnic",
  "nationality",
  "domicile_province",
  "domicile_district",
  "mobile",
  "address",
  "city",
  "photo_url",
  "cnic_doc_url",
];

export const PERSONAL_FIELD_LABELS = {
  full_name:          "Full Name (as on CNIC)",
  father_name:        "Father / Guardian Name",
  dob:                "Date of Birth",
  gender:             "Gender",
  cnic:               "CNIC / B-Form Number",
  nationality:        "Nationality",
  domicile_province:  "Domicile Province",
  domicile_district:  "Domicile District",
  mobile:             "Mobile Number",
  address:            "Permanent Address",
  city:               "City",
  photo_url:          "Profile Photo",
  cnic_doc_url:       "CNIC / B-Form Copy (upload)",
};

// ── Academic Records ──────────────────────────────────────────────────────────
/**
 * Required level_type values per target level.
 * ADP  → Matric + Intermediate
 * BS   → Matric + Intermediate
 * MS   → Matric + Intermediate + Bachelor
 * MPhil→ Matric + Intermediate + Bachelor
 * PhD  → Matric + Intermediate + Bachelor + MS_MPhil
 */
export const ACADEMIC_REQUIRED_TYPES = {
  ADP:   ["Matric", "Intermediate"],
  BS:    ["Matric", "Intermediate"],
  MS:    ["Matric", "Intermediate", "Bachelor"],
  MPhil: ["Matric", "Intermediate", "Bachelor"],
  PhD:   ["Matric", "Intermediate", "Bachelor", "MS_MPhil"],
};

export const ACADEMIC_LEVEL_LABELS = {
  Matric:        "Matric / O-Level",
  Intermediate:  "Intermediate / A-Level",
  ADP:           "ADP (Associate Degree)",
  Bachelor:      "Bachelor's / BS (16 Years)",
  Master:        "Master's Degree",
  MS_MPhil:      "MS / MPhil (18 Years)",
  PhD:           "PhD",
};

// ── Entry Test Scores ─────────────────────────────────────────────────────────
/**
 * Per-level test requirement policy:
 *   - ADP   → optional (no tests required; section auto-completes)
 *   - BS    → at least 1 test from UG_TEST_TYPES required
 *   - MS    → at least 1 test from GRAD_TEST_TYPES required
 *   - MPhil → at least 1 test from GRAD_TEST_TYPES required
 *   - PhD   → at least 1 test from PHD_TEST_TYPES required
 */
export const TEST_POLICY = {
  ADP:   { required: false, minCount: 0, group: "ug" },
  BS:    { required: true,  minCount: 1, group: "ug" },
  MS:    { required: true,  minCount: 1, group: "grad" },
  MPhil: { required: true,  minCount: 1, group: "grad" },
  PhD:   { required: true,  minCount: 1, group: "phd" },
};

/** Tests that satisfy the BS requirement (at least one needed) */
export const UG_TEST_TYPES = [
  "MDCAT",
  "ECAT",
  "LAT",
  "NET",
  "NAT",
  "SAT",
  "University Departmental Test",
  "Other",
];

/** Tests that satisfy the MS/MPhil requirement */
export const GRAD_TEST_TYPES = [
  "GAT General",
  "HAT",
  "University Departmental Test",
  "Other",
];

/** Tests that satisfy the PhD requirement */
export const PHD_TEST_TYPES = [
  "GAT Subject",
  "GRE",
  "University Departmental Test",
  "Other",
];

/** All distinct test types (union for the dropdown) */
export const ALL_TEST_TYPES = [
  "MDCAT",
  "ECAT",
  "LAT",
  "NET",
  "NAT",
  "SAT",
  "GAT General",
  "GAT Subject",
  "HAT",
  "GRE",
  "University Departmental Test",
  "Other",
];

/** Human-readable hint shown inside the test form for specific types */
export const TEST_HINTS = {
  "GAT General":  "HEC minimum passing score: 50 percentile",
  "GAT Subject":  "HEC minimum passing score: 60 percentile",
  "GRE":          "Recommended: 150+ Verbal, 150+ Quantitative",
  "MDCAT":        "Required for MBBS / BDS admissions",
  "ECAT":         "Required for Engineering programs",
};

/**
 * Returns the allowed test types for a given target level.
 * Used in the dropdown to show only relevant options.
 */
export const getTestTypesForLevel = (level) => {
  const policy = TEST_POLICY[level];
  if (!policy || !policy.required) return ALL_TEST_TYPES; // ADP: show all, all optional
  if (policy.group === "ug")   return UG_TEST_TYPES;
  if (policy.group === "grad") return GRAD_TEST_TYPES;
  if (policy.group === "phd")  return PHD_TEST_TYPES;
  return ALL_TEST_TYPES;
};

/**
 * Returns true when a student's test score list satisfies the requirement
 * for the given target level.
 */
export const isTestSectionComplete = (testScores = [], level) => {
  const policy = TEST_POLICY[level];
  if (!policy || !policy.required) return true; // ADP — always complete
  const allowedTypes = getTestTypesForLevel(level);
  return testScores.filter((s) => allowedTypes.includes(s.test_type)).length >= policy.minCount;
};

// ── Profile Completion Calculator (frontend) ──────────────────────────────────
/**
 * Computes the section-by-section and total completion percentage
 * for a given target level purely on the client side.
 *
 * Arguments:
 *   profile      — object from GET /api/student/profile
 *   academicRecs — array  from GET /api/student/academic-records
 *   testScores   — array  from GET /api/student/test-scores
 *   preferences  — object from GET /api/student/preferences  (null if not set)
 *
 * Returns: { percentage: number, sections: { personal, academic, tests, preferences } }
 *   where each section value is 0–weight (the raw points).
 */
export const computeCompletionClient = (profile, academicRecs, testScores, preferences, level) => {
  const lv = level || profile?.target_level || "BS";

  // ── Personal (25 pts) ───────────────────────────────────────────────────────
  const personalDone = PERSONAL_REQUIRED_FIELDS.filter((f) => Boolean(profile?.[f])).length;
  const personalPts  = Math.round((personalDone / PERSONAL_REQUIRED_FIELDS.length) * SECTION_WEIGHTS.personal);

  // ── Academic (40 pts) ───────────────────────────────────────────────────────
  const required     = ACADEMIC_REQUIRED_TYPES[lv] || ["Matric", "Intermediate"];
  const presentTypes = (academicRecs || []).map((r) => r.level_type);
  const academicDone = required.filter((t) => presentTypes.includes(t)).length;
  const academicPts  = Math.round((academicDone / required.length) * SECTION_WEIGHTS.academic);

  // ── Tests (25 pts) ──────────────────────────────────────────────────────────
  const testComplete = isTestSectionComplete(testScores, lv);
  const testPts      = testComplete ? SECTION_WEIGHTS.tests : 0;

  // ── Preferences (10 pts) ───────────────────────────────────────────────────
  const prefsPts = preferences ? SECTION_WEIGHTS.preferences : 0;

  const total = Math.min(personalPts + academicPts + testPts + prefsPts, 100);

  return {
    percentage: total,
    sections: {
      personal:    personalPts,
      academic:    academicPts,
      tests:       testPts,
      preferences: prefsPts,
    },
    // Convenience flags
    isPersonalComplete:    personalPts  === SECTION_WEIGHTS.personal,
    isAcademicComplete:    academicPts  === SECTION_WEIGHTS.academic,
    isTestsComplete:       testPts      === SECTION_WEIGHTS.tests,
    isPreferencesComplete: prefsPts     === SECTION_WEIGHTS.preferences,
    missingAcademic:       required.filter((t) => !presentTypes.includes(t)),
  };
};
