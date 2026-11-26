/**
 * profileRequirements.js  — Single source of truth for all profile rules.
 *
 * This file is imported by:
 *   - Every section component (to show required markers and validate)
 *   - ProfileReadinessCard   (to build the missing-items checklist)
 *   - DocumentsVault         (to flag Missing docs)
 *   - Backend controller     (completeness computation — logic replicated there
 *                             to avoid ESM cross-boundary issues)
 *
 * To change a rule, change it ONLY here.
 */

// ── Levels ────────────────────────────────────────────────────────────────────
export const LEVELS = ["ADP", "BS", "MS", "MPhil", "PhD"];

// ── Section visibility ────────────────────────────────────────────────────────
// Sections not listed here are visible for ALL levels.
export const SECTION_VISIBILITY = {
  researchProfile: ["MS", "MPhil", "PhD"],
  references:      ["MS", "MPhil", "PhD"],
};

export const isSectionVisible = (sectionKey, level) => {
  const rule = SECTION_VISIBILITY[sectionKey];
  if (!rule) return true; // visible for all
  return rule.includes(level);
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
// Which record level_types are required for each target level.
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
  Bachelor:      "Bachelor's Degree",
  Master:        "Master's Degree",
  MS_MPhil:      "MS / MPhil",
  PhD:           "PhD",
};

// ── Entry Test Scores ─────────────────────────────────────────────────────────
// null = optional for that level; a string = one of these test types required
export const TEST_REQUIRED = {
  ADP:   null,
  BS:    null,   // flagged as "Required for medical/engineering; recommended otherwise"
  MS:    "GAT General",
  MPhil: "GAT General",
  PhD:   "GAT Subject",
};

export const TEST_TYPES = [
  "MDCAT",
  "ECAT",
  "NAT",
  "SAT",
  "GAT General",
  "GAT Subject",
  "GRE",
  "University-specific",
  "Other",
];

export const GAT_HELPER = {
  "GAT General": "HEC minimum: 50 percentile",
  "GAT Subject": "HEC minimum: 60 percentile",
  GRE:           "Score 150+ Verbal, 150+ Quantitative recommended",
};

// ── Research Profile ──────────────────────────────────────────────────────────
export const RESEARCH_RULES = {
  MS:    { interests: false, sop: false, proposal: false },
  MPhil: { interests: true,  sop: true,  proposal: false },
  PhD:   { interests: true,  sop: true,  proposal: true  },
};

// ── References ────────────────────────────────────────────────────────────────
export const REFERENCES_RULES = {
  MS:    { min: 0, max: 2 },
  MPhil: { min: 2, max: 2 },
  PhD:   { min: 2, max: 3 },
};

