import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { toast } from "react-toastify";
import { fetchFileUrl, openFile } from "../api";
import { formatDateTime, formatDay, percentageOf, QUALIFICATIONS, SEAT_CATEGORIES, stepType, STEP_LEVELS, levelGroup } from "../constants";
import { StepBadge } from "./Badge";

const Field = ({ label, value, wide }) => (
  <div className={wide ? "sm:col-span-2" : ""}>
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="text-sm text-slate-800 mt-0.5 break-words whitespace-pre-line">{value || "Not provided"}</dd>
  </div>
);

function Section({ title, step, onEdit, children }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 print:border-0 print:p-0 print:mb-4 break-inside-avoid">
      <div className="flex items-center justify-between gap-3 mb-4 print:mb-2 print:border-b print:border-slate-400">
        <h3 className="text-base font-semibold text-slate-800">{title}</h3>
        {onEdit && <button type="button" onClick={() => onEdit(step)} className="text-sm font-semibold text-orange-600 hover:text-orange-700 print:hidden">Edit</button>}
      </div>
      {children}
    </section>
  );
}
const Grid = ({ children }) => <dl className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 print:gap-2">{children}</dl>;

export function ApplicantPhoto({ path, className = "w-24 h-28" }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    let url = "";
    fetchFileUrl(path).then((value) => {
      url = value;
      if (alive) setSrc(value); else URL.revokeObjectURL(value);
    }).catch(() => {});
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [path]);
  return src
    ? <img src={src} alt="Applicant" className={`${className} object-cover rounded-lg border border-slate-200 shrink-0`} />
    : <div className={`${className} rounded-lg border border-slate-200 bg-slate-50 shrink-0 flex items-center justify-center text-xs text-slate-500`}>Photo</div>;
}

/** The complete form, read-only. One component for the student, the campus admin and the print page. */
export default function ApplicationSummary({ application, campus, email, form, documents, documentPath, onEdit }) {
  const { program, personal, family, address, academic, test } = form;
  const view = async (doc) => {
    if (!(await openFile(documentPath(doc.id)))) toast.error("This file could not be opened.");
  };
  const hasTest = Boolean(test.test_type);

  return (
    <div className="space-y-5 print:space-y-3">
      <Section title="Program" step={0} onEdit={onEdit}>
        <Grid>
          <Field label="Program" value={application.program_name} />
          <Field label="Level" value={STEP_LEVELS[levelGroup(application.program_level)]} />
          <Field label="Campus" value={[campus.name, campus.university_name].filter(Boolean).join(", ")} />
          <Field label="Intake" value={application.intake_name} />
          <Field label="Shift" value={program.shift} />
          <Field label="Seat Category" value={[SEAT_CATEGORIES[program.seat_category], program.quota_details].filter(Boolean).join(": ")} />
        </Grid>
      </Section>

      <Section title="Personal Information" step={1} onEdit={onEdit}>
        <Grid>
          <Field label="Full Name" value={personal.full_name} />
          <Field label="CNIC / B-Form / Passport" value={personal.cnic} />
          <Field label="Date of Birth" value={formatDay(personal.dob)} />
          <Field label="Gender" value={personal.gender} />
          <Field label="Nationality" value={personal.nationality} />
          <Field label="Religion" value={personal.religion} />
          <Field label="Mobile" value={personal.mobile} />
          <Field label="WhatsApp" value={personal.whatsapp} />
          <Field label="Email" value={email} />
          <Field label="Blood Group" value={personal.blood_group} />
          {personal.disability_notes && <Field wide label="Disability Details" value={personal.disability_notes} />}
        </Grid>
      </Section>

      <Section title="Family" step={2} onEdit={onEdit}>
        <Grid>
          <Field label="Father's Name" value={family.father_name} />
          <Field label="Father's CNIC" value={family.father_cnic} />
          <Field label="Father's Occupation" value={family.father_occupation} />
          <Field label="Guardian Contact" value={family.guardian_contact} />
          {family.guardian_name && <Field label="Guardian" value={`${family.guardian_name} (${family.guardian_relation})`} />}
        </Grid>
      </Section>

      <Section title="Address" step={3} onEdit={onEdit}>
        <Grid>
          <Field label="Domicile" value={[address.domicile_district, address.domicile_province].filter(Boolean).join(", ")} />
          <Field label="City" value={address.city} />
          <Field label="Permanent Address" value={address.permanent} />
          <Field label="Mailing Address" value={address.same_mailing ? "Same as permanent address" : address.mailing} />
        </Grid>
      </Section>

      <Section title="Academic Record" step={4} onEdit={onEdit}>
        <ul className="divide-y divide-slate-100">
          {academic.map((r) => {
            const pct = percentageOf(r);
            const score = r.score_type === "cgpa" ? r.cgpa && `CGPA ${r.cgpa}/${r.cgpa_scale}` : r.marks_obtained && `${r.marks_obtained}/${r.marks_total}`;
            return (
              <li key={r.level_type} className="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{QUALIFICATIONS[r.level_type]}{r.degree_program && `: ${r.degree_program}`}</p>
                  <p className="text-sm text-slate-600">{[r.institution, r.board_university].filter(Boolean).join(", ") || "Not provided"}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {[r.roll_reg_number && `Roll / Reg. no. ${r.roll_reg_number}`, r.passing_year && `Year ${r.passing_year}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-800 tabular-nums">{score || "No result"}{pct && ` (${pct}%)`}</p>
                  {r.result_status === "awaiting" && <p className="text-xs text-amber-700">Result awaited, expected {formatDay(r.expected_completion)}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Entry Test" step={5} onEdit={onEdit}>
        {hasTest ? (
          <Grid>
            <Field label="Test" value={test.test_name || test.test_type} />
            <Field label="Score" value={[test.score && `${test.score}${test.total ? `/${test.total}` : ""}`, test.percentile && `${test.percentile} percentile`].filter(Boolean).join(", ")} />
            <Field label="Test Date" value={formatDay(test.test_date)} />
          </Grid>
        ) : <p className="text-sm text-slate-500">No test score added.</p>}
      </Section>

      <Section title="Documents" step={6} onEdit={onEdit}>
        {documents.length ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {documents.map((doc) => (
              <li key={doc.id}>
                <button type="button" onClick={() => view(doc)} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 text-left hover:bg-slate-50 print:border-0 print:p-0">
                  <FileText size={16} className="text-orange-500 shrink-0 print:hidden" aria-hidden="true" />
                  <span className="min-w-0 truncate">{doc.label}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">No documents uploaded.</p>}
      </Section>
    </div>
  );
}

export function StepTracker({ steps }) {
  if (!steps.length) return <p className="text-sm text-slate-500">The university has not published steps for this program.</p>;
  return (
    <ol className="space-y-4">
      {steps.map((s) => (
        <li key={s.id} className="flex gap-3">
          <span className="w-6 h-6 rounded-full bg-orange-50 text-orange-700 text-xs font-semibold flex items-center justify-center shrink-0">{s.step_order}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">{s.title || stepType(s.step_type).label}</p>
              <StepBadge state={s.state} />
            </div>
            {s.scheduled_at && <p className="text-sm text-slate-700 mt-1">{formatDateTime(s.scheduled_at)}</p>}
            {s.venue && <p className="text-sm text-slate-600 break-words">{s.venue}</p>}
            {s.marks_obtained != null && <p className="text-sm text-slate-700">Marks: {Number(s.marks_obtained)}/{Number(s.marks_total)}</p>}
            {s.note && <p className="text-sm text-slate-600 whitespace-pre-line break-words mt-1">{s.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
