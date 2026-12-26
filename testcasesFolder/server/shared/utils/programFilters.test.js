import { test } from "node:test";
import assert from "node:assert/strict";
import { semesterFee, minMarks, entryTests, programFilterValues } from "../../../../server/shared/utils/programFilters.js";

test("fee: import format (semester_fee)", () => {
  assert.equal(semesterFee({ semester_fee: 199700 }), 199700);
});

test("fee: dashboard format picks per-semester tuition, not admission fee", () => {
  const d = {
    fees: [
      { head: "Admission Fee", amount: 28000, frequency: "One Time" },
      { head: "Tuition Fee", amount: "137,790", frequency: "Per Semester" },
    ],
  };
  assert.equal(semesterFee(d), 137790);
});

test("fee: yearly / credit-hour only -> null", () => {
  assert.equal(semesterFee({ fees: [{ head: "Tuition", amount: 400000, frequency: "Year" }] }), null);
  assert.equal(semesterFee({ fees: [{ head: "Tuition", amount: 9000, frequency: "Credit Hour" }] }), null);
});

test("fee: falls back to fee column text", () => {
  assert.equal(semesterFee({}, "PKR 185,000 / semester"), 185000);
  assert.equal(semesterFee({}, "28000"), null);
});

test("marks: numbers, percent strings, CGPA skipped, minimum_marks fallback", () => {
  assert.equal(minMarks({ eligibility: [{ minPct: 60 }, { minPct: "45%" }] }), 45);
  assert.equal(minMarks({ eligibility: [{ minPct: "60% or CGPA 2.5" }] }), 60);
  assert.equal(minMarks({ eligibility: [{ minPct: "3.0/4.0 CGPA" }] }), null);
  assert.equal(minMarks({ minimum_marks: 50 }), 50);
  assert.equal(minMarks({}), null);
});

test("entry tests: free text maps to filter labels", () => {
  assert.deepEqual(entryTests({ entryTest: "UOL Entry Test or NTS" }).sort(), ["NTS/NAT", "University's Own"]);
  assert.deepEqual(entryTests({ entryTest: "LAT (Law Admission Test conducted by HEC, min 50% score)" }), ["LAT"]);
  assert.deepEqual(entryTests({ entrance_test_type: "University Allied Health Test / MDCAT" }).sort(), ["MDCAT", "University's Own"]);
  assert.deepEqual(entryTests({ entrance_test_required: false }), ["No Test Required"]);
});

test("entry tests: dashboard dropdown values (old and new)", () => {
  assert.deepEqual(entryTests({ entryTest: "None" }), ["No Test Required"]);
  assert.deepEqual(entryTests({ entryTest: "NTS-NAT" }), ["NTS/NAT"]);
  assert.deepEqual(entryTests({ entryTest: "NTS/NAT" }), ["NTS/NAT"]);
  assert.deepEqual(entryTests({ entryTest: "University's Own Test" }), ["University's Own"]);
  assert.deepEqual(entryTests({ entryTest: "SAT Accepted" }), ["SAT Accepted"]);
  assert.deepEqual(entryTests({ entryTest: "ETEA" }), ["ETEA"]);
});

test("entry tests: missing data is unknown, not 'No Test Required'", () => {
  assert.equal(entryTests({}), null);
  assert.equal(entryTests({ semester_fee: 100000 }), null);
});

test("programFilterValues parses JSON strings and bad JSON safely", () => {
  assert.deepEqual(programFilterValues('{"semester_fee":120000,"minimum_marks":45,"entryTest":"ECAT"}'), {
    semester_fee: 120000, min_marks: 45, entry_tests: ["ECAT"],
  });
  assert.deepEqual(programFilterValues("{bad json"), { semester_fee: null, min_marks: null, entry_tests: null });
});
