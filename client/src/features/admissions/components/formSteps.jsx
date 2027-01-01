import { useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { toast } from "react-toastify";
import DatePicker from "../../profile/components/DatePicker";
import { ALL_TEST_TYPES } from "../../profile/config/profileRequirements";
import { CITIES_BY_PROVINCE } from "../../../shared/data/pakistan_cities";
import { formatMinPct } from "../../../shared/utils/eligibility";
import { deleteDocument, myDocumentPath, openFile, uploadDocument } from "../api";
import { percentageOf, QUALIFICATIONS, SEAT_CATEGORIES } from "../constants";

const INPUT = "w-full px-3 py-2.5 rounded-xl border text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300";
const border = (error) => (error ? "border-red-400" : "border-slate-200");
const idOf = (name) => `f-${name.replaceAll(".", "-")}`;

/** Builds inputs bound to one section, e.g. field("personal", "full_name", "Full Name", { required: true }) */
export function useFields({ form, errors, setField }) {
  const Label = (name, label, required) => (
    <label htmlFor={idOf(name)} className="block text-sm font-medium text-slate-700 mb-1.5">
      {label}{required && <span className="text-orange-600" aria-hidden="true"> *</span>}
    </label>
  );
  const Message = (name, hint) =>
    errors[name]
      ? <p id={`${idOf(name)}-error`} className="mt-1 text-sm text-red-600">{errors[name]}</p>
      : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null;

  return function field(section, key, label, options = {}) {
    const { required, type = "text", choices, hint, wide, placeholder, max, inputMode, index } = options;
    const name = index == null ? `${section}.${key}` : `${section}.${index}.${key}`;
    const value = (index == null ? form[section][key] : form[section][index][key]) ?? "";
    const set = (next) => setField(section, key, next, index);
    const common = {
      id: idOf(name), value, "aria-required": required || undefined, "aria-invalid": Boolean(errors[name]),
      "aria-describedby": errors[name] ? `${idOf(name)}-error` : undefined,
      className: `${INPUT} ${border(errors[name])}`, onChange: (e) => set(e.target.value),
    };
    let control;
    if (choices) {
      const list = Array.isArray(choices) ? choices.map((c) => [c, c]) : Object.entries(choices);
      control = (
        <select {...common}>
          <option value="">Select</option>
          {value && !list.some(([id]) => id === value) && <option value={value}>{value}</option>}
          {list.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
        </select>
      );
    } else if (type === "date") {
      control = <div id={idOf(name)}><DatePicker value={value} onChange={set} max={max} /></div>;
    } else if (type === "textarea") {
      control = <textarea {...common} rows={3} placeholder={placeholder} />;
    } else {
      control = <input {...common} type={type} inputMode={inputMode} placeholder={placeholder} autoComplete="off" />;
    }
    return <div key={name} className={wide ? "sm:col-span-2" : ""}>{Label(name, label, required)}{control}{Message(name, hint)}</div>;
  };
}

const Grid = ({ children }) => <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{children}</div>;
const ReadOnly = ({ label, value }) => (
  <div>
    <p className="text-sm font-medium text-slate-700 mb-1.5">{label}</p>
    <p className="px-3 py-2.5 rounded-xl bg-slate-100 text-sm text-slate-700 break-words">{value || "Not set"}</p>
  </div>
);
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function ProgramStep({ data, form, field }) {
  const { application, campus, offer } = data;
  const category = form.program.seat_category;
  return (
    <Grid>
      <ReadOnly label="Program" value={application.program_name} />
      <ReadOnly label="Campus" value={[campus.name, campus.university_name].filter(Boolean).join(", ")} />
      {offer.shifts.length > 0 && field("program", "shift", "Shift", { required: true, choices: offer.shifts })}
      {field("program", "seat_category", "Seat Category", { required: true, choices: SEAT_CATEGORIES, hint: "Most students apply on Open Merit." })}
      {category === "other_quota" && field("program", "quota_details", "Which quota?", { required: true, placeholder: "e.g. Employee's child, minority" })}
      {application.intake_name && <ReadOnly label="Intake" value={application.intake_name} />}
      {campus.quota_policy && (
        <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-800">Quota policy of this campus</p>
          <p className="text-sm text-slate-600 whitespace-pre-line mt-1">{campus.quota_policy}</p>
        </div>
      )}
      {offer.eligibility.length > 0 && (
        <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-800">Eligibility for this program</p>
          <ul className="text-sm text-slate-600 mt-1 space-y-1">
            {offer.eligibility.map((e, i) => <li key={i}>{[e.qualification, e.minPct && `${formatMinPct(e.minPct)} minimum`, e.subjects].filter(Boolean).join(", ")}</li>)}
          </ul>
        </div>
      )}
    </Grid>
  );
}

export function PersonalStep({ data, field }) {
  return (
    <Grid>
      {field("personal", "full_name", "Full Name", { required: true, hint: "As on your Matric certificate" })}
      {field("personal", "cnic", "CNIC / B-Form Number", { required: true, placeholder: "35202-1234567-1", hint: "Use your passport number if you are not Pakistani" })}
      {field("personal", "dob", "Date of Birth", { required: true, type: "date", max: todayIso() })}
      {field("personal", "gender", "Gender", { required: true, choices: ["Male", "Female", "Other"] })}
      {field("personal", "nationality", "Nationality", { required: true })}
      {field("personal", "religion", "Religion")}
      {field("personal", "mobile", "Mobile Number", { required: true, inputMode: "tel", placeholder: "03001234567" })}
      {field("personal", "whatsapp", "WhatsApp Number", { inputMode: "tel" })}
      <ReadOnly label="Email (from your account)" value={data.email} />
      {field("personal", "blood_group", "Blood Group", { choices: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] })}
      {field("personal", "disability_notes", "Disability Details (if any)", { type: "textarea", wide: true })}
    </Grid>
  );
}

export function FamilyStep({ form, field }) {
  return (
    <Grid>
      {field("family", "father_name", "Father's Name", { required: true })}
      {field("family", "father_cnic", "Father's CNIC", { required: /^pakistan/i.test(form.personal.nationality || "Pakistani"), placeholder: "35202-1234567-1" })}
      {field("family", "father_occupation", "Father's Occupation")}
      {field("family", "guardian_contact", "Father / Guardian Contact Number", { required: true, inputMode: "tel" })}
      {field("family", "guardian_name", "Guardian's Name", { hint: "Only if your guardian is not your father" })}
      {form.family.guardian_name && field("family", "guardian_relation", "Relation with Guardian", { required: true })}
    </Grid>
  );
}

export function AddressStep({ form, field, setField }) {
  return (
    <Grid>
      {field("address", "domicile_province", "Domicile Province", { required: true, choices: Object.keys(CITIES_BY_PROVINCE) })}
      {field("address", "domicile_district", "Domicile District", { required: true })}
      {field("address", "city", "City", { required: true })}
      <div className="hidden sm:block" />
      {field("address", "permanent", "Permanent Address", { required: true, type: "textarea", wide: true })}
      <label className="sm:col-span-2 flex items-center gap-2.5 text-sm text-slate-700">
        <input type="checkbox" checked={form.address.same_mailing} onChange={(e) => setField("address", "same_mailing", e.target.checked)} className="w-4 h-4 accent-orange-500" />
        My mailing address is the same as my permanent address
      </label>
      {!form.address.same_mailing && field("address", "mailing", "Mailing Address", { required: true, type: "textarea", wide: true })}
    </Grid>
  );
}

const Segmented = ({ label, value, options, onChange }) => (
  <fieldset>
    <legend className="block text-sm font-medium text-slate-700 mb-1.5">{label}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`px-4 py-2 rounded-xl border text-sm font-medium transition-colors ${value === id ? "border-orange-500 bg-orange-50 text-orange-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          {text}
        </button>
      ))}
    </div>
  </fieldset>
);

export function AcademicStep({ form, field, setField }) {
  return (
    <div className="space-y-8">
      {form.academic.map((record, index) => {
        const f = (key, label, options) => field("academic", key, label, { ...options, index });
        const set = (key) => (value) => setField("academic", key, value, index);
        const awaiting = record.result_status === "awaiting";
        const pct = percentageOf(record);
        return (
          <section key={record.level_type} aria-label={QUALIFICATIONS[record.level_type]}>
            <h3 className="text-base font-semibold text-slate-800 mb-4">{QUALIFICATIONS[record.level_type]}</h3>
            <div className="space-y-5">
              <Grid>
                <Segmented label="Result" value={record.result_status} onChange={set("result_status")} options={[["declared", "Declared"], ["awaiting", "Result awaited"]]} />
                <Segmented label="Marks or CGPA" value={record.score_type} onChange={set("score_type")} options={[["marks", "Marks"], ["cgpa", "CGPA"]]} />
              </Grid>
              <Grid>
                {f("degree_program", record.level_type === "Matric" || record.level_type === "Intermediate" ? "Group" : "Degree", { required: true, placeholder: record.level_type === "Intermediate" ? "e.g. ICS, Pre-Engineering" : "" })}
                {f("institution", "School / College / University", { required: true })}
                {f("board_university", "Board / Awarding University", { required: true, placeholder: "e.g. BISE Lahore" })}
                {f("roll_reg_number", "Roll / Registration Number", { required: true })}
                {record.score_type === "cgpa" ? (
                  <>
                    {f("cgpa", awaiting ? "CGPA So Far" : "CGPA", { required: true, inputMode: "decimal" })}
                    {f("cgpa_scale", "CGPA Scale", { required: true, inputMode: "decimal", placeholder: "4" })}
                  </>
                ) : (
                  <>
                    {f("marks_obtained", awaiting ? "First-Year / Latest Marks" : "Marks Obtained", { required: true, inputMode: "decimal" })}
                    {f("marks_total", "Total Marks", { required: true, inputMode: "decimal", placeholder: "1100" })}
                  </>
                )}
                {awaiting
                  ? f("expected_completion", "Expected Result Date", { required: true, type: "date" })
                  : f("passing_year", "Passing Year", { required: true, inputMode: "numeric", placeholder: "2026" })}
                {pct && <ReadOnly label="Percentage" value={`${pct}%`} />}
              </Grid>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function TestStep({ data, form, field }) {
  const { offer } = data;
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        This step is optional. Add a score only if you have already taken a test. If the university holds its own test, you can apply now and take it later.
      </p>
      {offer.entry_test && !/^(none|no test required)$/i.test(offer.entry_test) && (
        <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">Test for this program: {offer.entry_test}{offer.test_note ? `. ${offer.test_note}` : ""}</p>
      )}
      <Grid>
        {field("test", "test_type", "Test", { choices: ALL_TEST_TYPES })}
        {form.test.test_type === "Other" && field("test", "test_name", "Test Name", { required: true })}
        {field("test", "score", "Score", { inputMode: "decimal" })}
        {field("test", "total", "Total Marks", { inputMode: "decimal" })}
        {field("test", "percentile", "Percentile", { inputMode: "decimal" })}
        {field("test", "test_date", "Test Date", { type: "date", max: todayIso() })}
      </Grid>
    </div>
  );
}

function DocumentRow({ applicationId, doc, file, error, onChanged }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const run = async (action) => {
    setBusy(true);
    const { ok, data } = await action;
    setBusy(false);
    if (ok) onChanged(data.documents);
    else toast.error(data.message || "Something went wrong. Please try again.");
  };
  const choose = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (picked.size > 10 * 1024 * 1024) { toast.error("The file must be under 10 MB."); return; }
    run(uploadDocument(applicationId, doc.key, picked));
  };
  return (
    <li className={`rounded-xl border p-4 ${error ? "border-red-400" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{doc.label}{doc.required ? <span className="text-orange-600" aria-hidden="true"> *</span> : <span className="font-normal text-slate-500"> (optional)</span>}</p>
          {doc.note && <p className="text-sm text-slate-600 whitespace-pre-line mt-0.5">{doc.note}</p>}
          {file && (
            <button type="button" onClick={async () => { if (!(await openFile(myDocumentPath(applicationId, file.id)))) toast.error("This file could not be opened."); }}
              className="mt-1.5 max-w-full inline-flex items-center gap-1.5 text-sm text-green-700 hover:underline">
              <FileText size={15} className="shrink-0" aria-hidden="true" /><span className="truncate">{file.original_name || "View file"}</span>
            </button>
          )}
          {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
        </div>
        <div className="flex items-center gap-3">
          <input ref={input} type="file" aria-label={`Upload ${doc.label}`} className="sr-only" accept={doc.key === "photo" ? ".jpg,.jpeg,.png,.webp" : ".pdf,.jpg,.jpeg,.png"} onChange={choose} />
          {file && !busy && <button type="button" onClick={() => run(deleteDocument(applicationId, file.id))} className="text-sm font-medium text-slate-500 hover:text-red-600">Remove</button>}
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:border-orange-400 hover:text-orange-700 disabled:opacity-50">
            <Upload size={15} aria-hidden="true" /> {busy ? "Please wait…" : file ? "Replace" : "Upload"}
          </button>
        </div>
      </div>
    </li>
  );
}

export function DocumentsStep({ data, documents, requiredDocuments, errors, onDocuments }) {
  const byKey = new Map(documents.map((d) => [d.doc_key, d]));
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">PDF, JPG or PNG, up to 10 MB each. Files already saved in your profile are added for you.</p>
      <ul className="space-y-3">
        {requiredDocuments.map((doc) => (
          <DocumentRow key={doc.key} applicationId={data.application.id} doc={doc} file={byKey.get(doc.key)} error={errors[`documents.${doc.key}`]} onChanged={onDocuments} />
        ))}
      </ul>
    </div>
  );
}
