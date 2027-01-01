import test from "node:test";
import assert from "node:assert/strict";
import {
  applicationMode, canChangeStatus, cleanSteps, MAX_STEPS, stepsForLevel,
} from "../../../../server/features/admissions/admissionRules.js";
import {
  cleanForm, documentList, fillEmpty, meritPercentage, prefillForm, validateForm,
} from "../../../../server/features/admissions/applicationForm.js";
import { detectType, isAllowedType } from "../../../../server/features/admissions/applicationFiles.js";
import { canApplyNow, getAdmissionStatus } from "../../../../server/shared/utils/admissionStatus.js";
import { requestStage, splitDegree } from "../../../../server/features/university/controllers/campusProgramRequestsController.js";
import { getAdmissionStatus as clientStatus } from "../../../../client/src/shared/utils/admissionStatus.js";
import { computeCompletionClient } from "../../../../client/src/features/profile/config/profileRequirements.js";
import { formatMinPct } from "../../../../client/src/shared/utils/eligibility.js";
import { safeReturnTo } from "../../../../client/src/shared/utils/returnTo.js";
import { toCsv } from "../../../../client/src/features/admissions/csv.js";

const { computeCompleteness } = await import("../../../../server/features/auth/controllers/studentProfileController.js");

test("admission status: override first, the closing day is open, client and server agree", () => {
  const lateOnLastDay = new Date(2027, 0, 31, 23, 30);
  const dates = { admission_open: "2026-11-01", admission_close: "2027-01-31" };
  const cases = [
    [{ admission_status_override: "not_open", ...dates }, "closed"],
    [{ admission_status_override: "open", admission_open: "2025-01-01", admission_close: "2025-02-01" }, "open"],
    [{ admission_status_override: "", ...dates }, "closing_soon"],
    [{ ...dates, admission_close: "2027-01-30" }, "closed"],
    [{ ...dates, admission_open: "2027-02-01", admission_close: "2027-03-01" }, "upcoming"],
    [{ ...dates, admission_close: "2027-06-01" }, "open"],
    [{}, "unknown"],
  ];
  for (const [campus, expected] of cases) {
    assert.equal(getAdmissionStatus(campus, lateOnLastDay), expected);
    assert.equal(clientStatus(campus, lateOnLastDay).type, expected);
  }
  assert.equal(canApplyNow(dates, lateOnLastDay), true);
  assert.equal(canApplyNow({ admission_status_override: "closed" }), false);
});

test("profile reaches 100% without an entry test, and client and server agree", () => {
  const fields = ["full_name", "father_name", "dob", "gender", "cnic", "nationality", "domicile_province", "domicile_district", "mobile", "address", "city", "photo_url", "cnic_doc_url"];
  const profile = { target_level: "BS", ...Object.fromEntries(fields.map((f) => [f, "x"])) };
  const academic = [{ level_type: "Matric" }, { level_type: "Intermediate" }];
  for (const [p, a, prefs, expected] of [[profile, academic, {}, 100], [profile, academic.slice(0, 1), null, 60], [null, [], null, 0]]) {
    assert.equal(computeCompleteness(p, a, [], prefs).percentage, expected);
    assert.equal(computeCompletionClient(p, a, [], prefs, "BS").percentage, expected);
  }
});

test("procedure: validation, level filter and mode", () => {
  const app = (application_mode, applies_to = []) => ({ step_type: "application", title: "Apply", application_mode, applies_to });
  const { steps } = cleanSteps([app("online", ["UG"]), app("physical", ["PhD"]), { step_type: "interview", title: "Interview", applies_to: ["PhD"] }, { step_type: "merit_list", title: "List" }]);
  assert.equal(applicationMode(steps, "UG"), "online");
  assert.equal(applicationMode(steps, "PhD"), "physical");
  assert.equal(applicationMode(steps, "ADP"), "online");
  assert.deepEqual(stepsForLevel(steps, "UG").map((s) => s.step_type), ["application", "merit_list"]);
  for (const bad of [
    null, [app("online"), app("physical", ["UG"])], [app("post")], [{ step_type: "nope", title: "x" }], [{ step_type: "interview", title: " " }],
    [{ step_type: "interview", title: "x", start_date: "2027-02-31" }], [{ step_type: "interview", title: "x", start_date: "2027-02-10", end_date: "2027-02-01" }],
    [{ step_type: "application_fee", title: "x", fee_amount: -5 }], [{ step_type: "other", title: "x", applies_to: ["Nursery"] }],
    Array.from({ length: MAX_STEPS + 1 }, () => ({ step_type: "other", title: "x" })),
  ]) assert.ok(cleanSteps(bad).error, JSON.stringify(bad)?.slice(0, 80));
});

test("status changes: every role can do only what it should", () => {
  const all = ["draft", "submitted", "under_review", "changes_requested", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"];
  const allowed = (role, from) => all.filter((to) => canChangeStatus(role, from, to));
  assert.deepEqual(allowed("student", "draft"), ["submitted"]);
  assert.deepEqual(allowed("student", "changes_requested"), ["submitted", "withdrawn"]);
  assert.deepEqual(allowed("student", "accepted"), []);
  assert.deepEqual(allowed("campus", "draft"), []);
  assert.deepEqual(allowed("campus", "withdrawn"), []);
  assert.deepEqual(allowed("campus", "changes_requested"), []);
  assert.deepEqual(allowed("campus", "accepted"), ["under_review"]);
  assert.deepEqual(allowed("campus", "submitted"), ["under_review", "changes_requested", "shortlisted", "waitlisted", "accepted", "rejected"]);
  assert.deepEqual(allowed("university", "submitted"), []);
});

const complete = () => cleanForm({
  program: { seat_category: "open_merit" },
  personal: { full_name: "Ayan", dob: "2006-03-04", gender: "Male", nationality: "Pakistani", cnic: "35202-1234567-1", mobile: "0300-1234567" },
  family: { father_name: "Father", father_cnic: "3520212345671", guardian_contact: "03001234567" },
  address: { domicile_province: "Punjab", domicile_district: "Lahore", city: "Lahore", permanent: "Street 1", same_mailing: true },
  academic: ["Matric", "Intermediate"].map((level_type) => ({ level_type, degree_program: "Science", institution: "School", board_university: "BISE", roll_reg_number: "1", passing_year: "2024", marks_obtained: "900", marks_total: "1100" })),
}, "Undergraduate");
const errorsFor = (form, options = {}) => Object.keys(validateForm(form, { now: new Date(2027, 0, 15), ...options }));

test("form: an empty profile gives empty fields, and a complete form has no errors", () => {
  const empty = prefillForm({}, "Undergraduate");
  assert.equal(empty.personal.cnic, "");
  assert.equal(empty.academic.length, 2);
  assert.ok(errorsFor(empty).includes("personal.cnic"));
  assert.ok(!errorsFor(empty).some((e) => e.startsWith("test.")), "entry test must stay optional");
  assert.deepEqual(errorsFor(complete()), []);
});

test("form: wrong values are refused", () => {
  const change = (edit) => { const form = complete(); edit(form); return errorsFor(form); };
  assert.deepEqual(change((f) => { f.personal.cnic = "12345"; }), ["personal.cnic"]);
  assert.deepEqual(change((f) => { f.personal.dob = "2030-01-01"; }), ["personal.dob"]);
  assert.deepEqual(change((f) => { f.academic[1].marks_obtained = "1200"; }), ["academic.1.marks_obtained"]);
  assert.deepEqual(change((f) => { f.academic[1].result_status = "awaiting"; f.academic[1].passing_year = ""; }), ["academic.1.expected_completion"]);
  assert.deepEqual(change((f) => { f.personal.nationality = "Afghan"; f.personal.cnic = "AB123456"; f.family.father_cnic = ""; }), []);
  assert.deepEqual(change((f) => { f.test.score = "50"; }), ["test.test_type"]);
  assert.deepEqual(errorsFor(complete(), { shifts: ["Morning"] }), ["program.shift"]);
  assert.deepEqual(errorsFor(complete(), { documents: [{ key: "cnic", required: true }], uploaded: [] }), ["documents.cnic"]);
});

test("form: unknown fields are dropped and a draft keeps what the student typed", () => {
  const form = cleanForm({ personal: { full_name: " Ayan ", is_admin: true }, status: "accepted" }, "PhD");
  assert.equal(form.personal.full_name, "Ayan");
  assert.equal(form.personal.is_admin, undefined);
  assert.equal(form.status, undefined);
  assert.equal(form.academic.length, 4);
  const draft = cleanForm({ personal: { full_name: "Typed" } }, "Undergraduate");
  const merged = fillEmpty(draft, cleanForm({ personal: { full_name: "Profile", religion: "Islam" } }, "Undergraduate"));
  assert.equal(merged.personal.full_name, "Typed");
  assert.equal(merged.personal.religion, "Islam");
});

test("documents follow the campus list, level, seat category and fee step", () => {
  const campus = { required_documents: JSON.stringify([{ name: "Domicile Certificate", all: true }, { name: "GAT Score Card", levels: ["UG"] }, { name: "Other (specify)", custom: "NOC", levels: ["PhD"] }]) };
  const form = complete();
  form.program.seat_category = "hafiz_quran";
  const steps = [{ step_type: "application_fee", receipt_required: 1, applies_to: ["UG"] }];
  const required = documentList({ campus, steps, programLevel: "Undergraduate", form }).filter((d) => d.required).map((d) => d.key);
  assert.deepEqual(required.sort(), ["cnic", "domicile", "fee_receipt", "hafiz_certificate", "photo"]);
  const fallback = documentList({ campus: {}, steps: [], programLevel: "Undergraduate", form: complete() }).filter((d) => d.required).map((d) => d.key);
  assert.deepEqual(fallback, ["photo", "cnic", "matric", "intermediate"]);
});

test("files are checked by content, not by name", () => {
  assert.equal(detectType(Buffer.from("%PDF-1.7 hello world")), "pdf");
  assert.equal(detectType(Buffer.from("<html><script>alert(1)</script>")), null);
  assert.equal(isAllowedType("photo", "pdf"), false);
  assert.equal(isAllowedType("cnic", null), false);
});

test("small helpers: percentage, eligibility text, CSV, login return path, program names", () => {
  assert.equal(meritPercentage(complete()), 81.82);
  assert.deepEqual(["60", "60%", "60.0", "60% or CGPA 2.5/4.0", null].map(formatMinPct), ["60%", "60%", "60%", "60% or CGPA 2.5/4.0", ""]);
  assert.match(toCsv(["Name"], [["=HYPERLINK(1)"], ['A "B"']]), /"'=HYPERLINK\(1\)"\r\n"A ""B"""/);
  assert.equal(safeReturnTo("/apply/1?program=2", "student"), "/apply/1?program=2");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "/admin/dashboard", null]) assert.equal(safeReturnTo(bad, "student"), "");
  assert.equal(safeReturnTo("/apply/1", "campus"), "");
  assert.deepEqual(splitDegree("BS Computer  Science"), { degree: "BS", name: "Computer Science" });
  assert.deepEqual(splitDegree("Business Administration"), { degree: "", name: "Business Administration" });
  assert.equal(requestStage({ status: "approved", program_status: "pending" }), "forwarded");
  assert.equal(requestStage({ status: "approved", program_status: "approved" }), "approved");
  assert.equal(requestStage({ status: "pending" }), "pending");
});
