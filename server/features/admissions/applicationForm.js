// The generic admission form: which fields exist, how the profile fills them,
// which documents are needed, and validation. Pure functions, no database access.
import { isRealDate, levelGroup, parseJson, profileLevel, stepsForLevel } from "./admissionRules.js";
import { localDay } from "../../shared/utils/admissionStatus.js";

export const REQUIRED_QUALIFICATIONS = {
  ADP:   ["Matric", "Intermediate"],
  BS:    ["Matric", "Intermediate"],
  MS:    ["Matric", "Intermediate", "Bachelor"],
  MPhil: ["Matric", "Intermediate", "Bachelor"],
  PhD:   ["Matric", "Intermediate", "Bachelor", "MS_MPhil"],
};
export const SEAT_CATEGORIES = ["open_merit", "hafiz_quran", "sports", "disability", "other_quota"];

// field -> maximum length. Anything not listed here is dropped.
const SECTIONS = {
  program:  { shift: 50, seat_category: 30, quota_details: 200 },
  personal: {
    full_name: 100, dob: 10, gender: 20, nationality: 60, cnic: 20, religion: 50, blood_group: 10,
    disability_notes: 1000, mobile: 20, whatsapp: 20,
  },
  family: {
    father_name: 100, father_cnic: 20, father_occupation: 100, guardian_name: 100,
    guardian_relation: 50, guardian_contact: 20,
  },
  address: { domicile_province: 60, domicile_district: 60, city: 100, permanent: 500, mailing: 500 },
  test: { test_type: 60, test_name: 100, score: 12, total: 12, percentile: 6, test_date: 10 },
};
const ACADEMIC_FIELDS = {
  degree_program: 200, institution: 200, board_university: 200, roll_reg_number: 100, passing_year: 4,
  result_status: 10, score_type: 10, marks_obtained: 12, marks_total: 12, cgpa: 6, cgpa_scale: 6,
  expected_completion: 10,
};

const str = (value, max) => (value == null ? "" : String(value).trim().slice(0, max));
const pick = (source, fields) =>
  Object.fromEntries(Object.entries(fields).map(([key, max]) => [key, str(source?.[key], max)]));

/** Keeps only known fields, as trimmed strings, with one academic record per required level. */
export const cleanForm = (input, programLevel) => {
  const form = Object.fromEntries(Object.entries(SECTIONS).map(([name, fields]) => [name, pick(input?.[name], fields)]));
  form.address.same_mailing = input?.address?.same_mailing === true;
  const given = Array.isArray(input?.academic) ? input.academic : [];
  form.academic = REQUIRED_QUALIFICATIONS[profileLevel(programLevel)].map((level_type) => {
    const record = pick(given.find((r) => r?.level_type === level_type), ACADEMIC_FIELDS);
    return {
      level_type,
      ...record,
      result_status: record.result_status === "awaiting" ? "awaiting" : "declared",
      score_type: record.score_type === "cgpa" ? "cgpa" : "marks",
    };
  });
  return form;
};

const day = (value) => {
  const text = value instanceof Date ? localDay(value) : str(value, 10);
  return isRealDate(text) ? text : "";
};
const num = (value) => (value == null || value === "" ? "" : String(Number(value)));

/** Builds the form from the saved profile. Whatever the profile lacks stays "". */
export const prefillForm = ({ profile, signup, academic = [], tests = [] }, programLevel) => {
  const p = profile || {};
  const test = tests[0];
  return cleanForm({
    program: {},
    personal: {
      full_name: p.full_name || signup?.name, dob: day(p.dob), gender: p.gender, nationality: p.nationality,
      cnic: p.cnic, religion: p.religion, blood_group: p.blood_group, disability_notes: p.disability_notes,
      mobile: p.mobile, whatsapp: p.whatsapp,
    },
    family: {
      father_name: p.father_name, father_cnic: p.father_cnic, father_occupation: p.father_occupation,
      guardian_contact: p.guardian_contact,
    },
    address: {
      domicile_province: p.domicile_province, domicile_district: p.domicile_district, city: p.city,
      permanent: p.address, mailing: p.mailing_address,
    },
    academic: academic.map((r) => ({
      level_type: r.level_type,
      degree_program: r.degree_program || r.group_discipline,
      institution: r.institution, board_university: r.board_university, roll_reg_number: r.roll_reg_number,
      passing_year: r.end_year,
      result_status: /await|progress/i.test(r.result_status || "") ? "awaiting" : "declared",
      // Trust the numbers that exist over the saved score_type.
      score_type: r.marks_obtained == null && r.cgpa != null ? "cgpa" : "marks",
      marks_obtained: num(r.marks_obtained), marks_total: num(r.marks_total),
      cgpa: num(r.cgpa), cgpa_scale: num(r.cgpa_scale), expected_completion: day(r.expected_completion),
    })),
    test: test ? {
      test_type: test.test_type, test_name: test.test_name, score: num(test.score),
      percentile: num(test.percentile), test_date: day(test.test_date),
    } : {},
  }, programLevel);
};

/** Fills only the EMPTY fields of a draft from newer profile data. */
export const fillEmpty = (draft, source) => {
  const merged = structuredClone(draft);
  for (const section of Object.keys(SECTIONS)) {
    for (const key of Object.keys(SECTIONS[section])) {
      if (!merged[section][key]) merged[section][key] = source[section][key];
    }
  }
  merged.academic = merged.academic.map((record, i) => {
    const untouched = ["institution", "marks_obtained", "cgpa", "passing_year"].every((k) => !record[k]);
    return untouched ? source.academic[i] : record;
  });
  return merged;
};

// ── Documents ────────────────────────────────────────────────────────────────

// Campus document names that match something the profile already stores.
const KNOWN_DOCUMENTS = {
  "Matric Certificate": "matric",
  "Intermediate Result Card": "intermediate",
  "Bachelor's Transcript / Degree": "bachelor",
  "Master's Transcript / Degree": "ms_mphil",
  "GAT Score Card": "test_score",
  "CNIC / B-Form": "cnic",
  "Domicile Certificate": "domicile",
  "Passport-size Photographs": "photo",
};
const QUALIFICATION_DOCUMENT = {
  Matric: ["matric", "Matric / O-Level Certificate"],
  Intermediate: ["intermediate", "Intermediate / A-Level Result Card"],
  Bachelor: ["bachelor", "Bachelor's Transcript / Degree"],
  MS_MPhil: ["ms_mphil", "MS / MPhil Transcript / Degree"],
};
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 70);

/** [{ key, label, required, note }] for this campus, level, seat category and procedure. */
export const documentList = ({ campus, steps, programLevel, form }) => {
  const group = levelGroup(programLevel);
  const docs = new Map();
  const add = (key, label, required, note = "") => {
    const before = docs.get(key);
    docs.set(key, { key, label: before?.label || label, required: required || before?.required || false, note: before?.note || note });
  };

  add("photo", "Passport-size Photograph", true);
  add("cnic", "CNIC / B-Form", true);

  // The campus editor has no Diploma level, so Diploma follows the undergraduate list.
  const docLevel = group === "Diploma" ? "UG" : group;
  const rows = parseJson(campus?.required_documents, []);
  const wanted = (Array.isArray(rows) ? rows : []).filter(
    (r) => r?.name && (r.all || !r.levels?.length || r.levels.includes(docLevel))
  );
  for (const row of wanted) {
    const label = str(row.name === "Other (specify)" ? row.custom : row.name, 200);
    if (!label) continue;
    const key = KNOWN_DOCUMENTS[row.name] || `campus_${slug(label)}`;
    // A score card cannot be required from a student who has not taken a test yet.
    add(key, label, key !== "test_score", str(row.note, 300));
  }
  if (!wanted.length) {
    for (const level of REQUIRED_QUALIFICATIONS[profileLevel(programLevel)]) add(...QUALIFICATION_DOCUMENT[level], true);
  }
  for (const record of form?.academic || []) {
    const key = QUALIFICATION_DOCUMENT[record.level_type]?.[0];
    if (record.result_status === "awaiting" && docs.has(key)) {
      docs.get(key).note = "Result awaited: upload a hope certificate or your latest result.";
    }
  }

  const category = form?.program?.seat_category;
  if (category === "hafiz_quran") add("hafiz_certificate", "Hafiz-e-Quran Certificate", true);
  if (category === "sports") add("sports_certificate", "Sports Certificate", true);
  if (category === "disability") add("disability_certificate", "Disability Certificate", true);
  if (category === "other_quota") add("quota_document", "Quota Document", true);

  const feeStep = stepsForLevel(steps || [], group).find((s) => s.step_type === "application_fee");
  if (feeStep && Number(feeStep.receipt_required)) add("fee_receipt", "Application Fee Receipt", true, str(feeStep.fee_instructions, 1000));

  add("test_score", "Entry Test Score Card", false);
  add("father_cnic", "Father / Guardian CNIC", false);
  return [...docs.values()];
};

// ── Validation ───────────────────────────────────────────────────────────────

const digits = (value) => value.replace(/[-\s]/g, "");
const isCnic = (value) => /^\d{13}$/.test(digits(value));
const isMobile = (value) => /^03\d{9}$/.test(digits(value));
const isNumber = (value) => /^\d+(\.\d+)?$/.test(value);
const REQUIRED = "This field is required";

/**
 * Returns { "section.field": message }. Used while saving a draft (to show what is
 * missing) and again on submit, so the browser and the server can never disagree.
 */
export const validateForm = (form, { shifts = [], documents = [], uploaded = [], now = new Date() }) => {
  const errors = {};
  const need = (section, fields) => fields.forEach((f) => { if (!form[section][f]) errors[`${section}.${f}`] = REQUIRED; });
  const today = localDay(now);
  const thisYear = now.getFullYear();

  need("program", ["seat_category"]);
  if (form.program.seat_category && !SEAT_CATEGORIES.includes(form.program.seat_category)) errors["program.seat_category"] = "Choose a valid seat category";
  if (form.program.seat_category === "other_quota") need("program", ["quota_details"]);
  if (shifts.length && !shifts.includes(form.program.shift)) errors["program.shift"] = form.program.shift ? "Choose a valid shift" : REQUIRED;

  need("personal", ["full_name", "dob", "gender", "nationality", "cnic", "mobile"]);
  const { dob, cnic, mobile, whatsapp, nationality } = form.personal;
  if (dob && (!isRealDate(dob) || dob > `${thisYear - 10}${today.slice(4)}` || dob < `${thisYear - 80}-01-01`)) {
    errors["personal.dob"] = "Enter a valid date of birth";
  }
  const pakistani = !nationality || /^pakistan/i.test(nationality);
  if (cnic && pakistani && !isCnic(cnic)) errors["personal.cnic"] = "CNIC or B-Form must have 13 digits";
  if (cnic && !pakistani && !/^[a-z0-9-]{5,20}$/i.test(cnic)) errors["personal.cnic"] = "Enter a valid CNIC or passport number";
  if (mobile && !isMobile(mobile)) errors["personal.mobile"] = "Use 11 digits, for example 03001234567";
  if (whatsapp && !/^\+?\d{10,15}$/.test(digits(whatsapp))) errors["personal.whatsapp"] = "Enter a valid WhatsApp number";

  need("family", ["father_name", "guardian_contact", ...(pakistani ? ["father_cnic"] : [])]);
  if (form.family.father_cnic && pakistani && !isCnic(form.family.father_cnic)) errors["family.father_cnic"] = "CNIC must have 13 digits";
  if (form.family.guardian_contact && !/^\+?\d{10,15}$/.test(digits(form.family.guardian_contact))) errors["family.guardian_contact"] = "Enter a valid phone number";
  if (form.family.guardian_name) need("family", ["guardian_relation"]);

  need("address", ["domicile_province", "domicile_district", "city", "permanent"]);
  if (!form.address.same_mailing) need("address", ["mailing"]);

  form.academic.forEach((r, i) => {
    const at = (field) => `academic.${i}.${field}`;
    const fields = ["degree_program", "institution", "board_university", "roll_reg_number"];
    if (r.result_status === "declared") fields.push("passing_year");
    fields.forEach((f) => {
      if (!r[f]) errors[at(f)] = REQUIRED;
    });
    if (r.passing_year) {
      const year = Number(r.passing_year);
      if (!/^\d{4}$/.test(r.passing_year) || year < 1960 || year > thisYear + (r.result_status === "awaiting" ? 2 : 0)) errors[at("passing_year")] = "Enter a valid year";
    }
    const [got, outOf] = r.score_type === "cgpa" ? ["cgpa", "cgpa_scale"] : ["marks_obtained", "marks_total"];
    for (const f of [got, outOf]) {
      if (!r[f]) errors[at(f)] = REQUIRED;
      else if (!isNumber(r[f])) errors[at(f)] = "Enter a number";
    }
    if (isNumber(r[outOf]) && Number(r[outOf]) === 0) errors[at(outOf)] = "Must be more than 0";
    else if (isNumber(r[got]) && isNumber(r[outOf]) && Number(r[got]) > Number(r[outOf])) errors[at(got)] = "Cannot be more than the total";
    if (r.score_type === "cgpa" && isNumber(r.cgpa_scale) && Number(r.cgpa_scale) > 10) errors[at("cgpa_scale")] = "Enter a valid scale, for example 4";
    if (r.result_status === "awaiting" && !isRealDate(r.expected_completion)) errors[at("expected_completion")] = r.expected_completion ? "Enter a valid date" : REQUIRED;
  });

  const t = form.test;
  const testStarted = Object.values(t).some(Boolean);
  if (testStarted && !t.test_type) errors["test.test_type"] = "Choose the test, or clear this section";
  if (t.test_type === "Other" && !t.test_name) errors["test.test_name"] = REQUIRED;
  for (const f of ["score", "total", "percentile"]) if (t[f] && !isNumber(t[f])) errors[`test.${f}`] = "Enter a number";
  if (isNumber(t.score) && isNumber(t.total) && Number(t.score) > Number(t.total)) errors["test.score"] = "Cannot be more than the total";
  if (isNumber(t.percentile) && Number(t.percentile) > 100) errors["test.percentile"] = "Cannot be more than 100";
  if (t.test_date && (!isRealDate(t.test_date) || t.test_date > today)) errors["test.test_date"] = "Date cannot be in the future";

  for (const doc of documents) {
    if (doc.required && !uploaded.includes(doc.key)) errors[`documents.${doc.key}`] = "Please upload this document";
  }
  return errors;
};

/** Percentage of the latest qualification that has marks: used for sorting, not as an official merit. */
export const meritPercentage = (form) => {
  for (const r of [...form.academic].reverse()) {
    const [got, total] = r.score_type === "cgpa" ? [r.cgpa, r.cgpa_scale] : [r.marks_obtained, r.marks_total];
    if (isNumber(got) && Number(total) > 0) return Math.round((Number(got) / Number(total)) * 10000) / 100;
  }
  return null;
};
