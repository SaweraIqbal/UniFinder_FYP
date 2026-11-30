/**
 * programFilters.js
 *
 * campus_programs.details is stored in three different JSON formats:
 *   A) bulk import:  semester_fee, minimum_marks, entrance_test_type, entrance_test_required
 *   B) dashboard:    fees[{head, amount, frequency}], eligibility[{minPct}], entryTest
 *   C) nothing usable (no fee / marks / test keys)
 *
 * These helpers read any of them and return the flat values the homepage
 * filters need. NULL means "unknown" — never guessed.
 */

export const ENTRY_TEST_LABELS = Object.freeze({
  NONE: "No Test Required",
  ECAT: "ECAT",
  MDCAT: "MDCAT",
  ETEA: "ETEA",
  NTS: "NTS/NAT",
  LAT: "LAT",
  OWN: "University's Own",
  SAT: "SAT Accepted",
});

const L = ENTRY_TEST_LABELS;

/** First number in a value ("PKR 199,700 / semester" -> 199700, "60%" -> 60). */
export function firstNumber(value) {
  if (value === null || value === undefined) return null;
  const m = String(value).replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

export function parseDetails(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

const NON_TUITION_HEAD =
  /admission|registration|security|misc|exam|library|hostel|transport|deposit|processing/i;

/** Tuition per semester in PKR, or null. */
export function semesterFee(details, feeColumn = null) {
  const d = details || {};
  if (typeof d.semester_fee === "number" && d.semester_fee > 0) return Math.round(d.semester_fee);
  if (typeof d.semester_fee === "string" && firstNumber(d.semester_fee) > 0) {
    return Math.round(firstNumber(d.semester_fee));
  }

  if (Array.isArray(d.fees)) {
    const perSemester = d.fees.filter(
      (f) => f && /semester/i.test(String(f.frequency || "")) && firstNumber(f.amount) > 0,
    );
    const pick =
      perSemester.find((f) => /tuition/i.test(String(f.head || ""))) ||
      perSemester.find((f) => !NON_TUITION_HEAD.test(String(f.head || "")));
    if (pick) return Math.round(firstNumber(pick.amount));
  }

  if (feeColumn && /semester/i.test(String(feeColumn)) && firstNumber(feeColumn) > 0) {
    return Math.round(firstNumber(feeColumn));
  }
  return null;
}

/** Lowest required admission percentage (30–100), or null. CGPA-only values are skipped. */
export function minMarks(details) {
  const d = details || {};
  const values = [];

  if (Array.isArray(d.eligibility)) {
    for (const row of d.eligibility) {
      if (!row) continue;
      const text = String(row.minPct ?? "");
      if (/cgpa|gpa|\/\s*4/i.test(text) && !/%/.test(text)) continue;
      const n = firstNumber(text);
      if (n !== null && n >= 30 && n <= 100) values.push(n);
    }
  }

  if (!values.length) {
    const n = firstNumber(d.minimum_marks);
    if (n !== null && n >= 30 && n <= 100) values.push(n);
  }

  return values.length ? Math.round(Math.min(...values)) : null;
}

/** Entry tests mapped to the homepage filter labels, or null when unknown. */
export function entryTests(details) {
  const d = details || {};
  const raw = d.entryTest ?? d.entrance_test_type ?? d.admission_test ?? null;
  const text = String(raw ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  const out = new Set();

  if (text && text !== "null") {
    if (/^(none|no test|no test required|not required|n\/a)$|no (entry )?test (required)?/.test(text)) out.add(L.NONE);
    if (/\becat\b/.test(text)) out.add(L.ECAT);
    if (/\bmdcat\b/.test(text)) out.add(L.MDCAT);
    if (/\betea\b/.test(text)) out.add(L.ETEA);
    if (/\bnts\b|\bnat\b|nts-nat|nts\/nat|\bgat\b/.test(text)) out.add(L.NTS);
    if (/\blat\b/.test(text)) out.add(L.LAT);
    if (/\bsat\b/.test(text)) out.add(L.SAT);
    if (
      /universit|\buol\b|\bucp\b|fast-nuces|nu admission|departmental|aptitude|own test|entry test|university admission test|allied health test|engineering test|pharmacy test|\bcpsp\b|hec criteria/.test(
        text,
      )
    ) {
      out.add(L.OWN);
    }
  }

  if (!out.size && d.entrance_test_required === false) out.add(L.NONE);
  return out.size ? [...out] : null;
}

/** All three values for one campus_programs row. */
export function programFilterValues(detailsRaw, feeColumn = null) {
  const details = parseDetails(detailsRaw);
  return {
    semester_fee: semesterFee(details, feeColumn),
    min_marks: minMarks(details),
    entry_tests: entryTests(details),
  };
}
