import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { useCampusAdmin } from "../CampusAdminContext";
import { Card, FormInput, FormSelect, FormTextarea, PrimaryBtn, SecondaryBtn } from "../ui";
import {
  applicantDocumentPath, changeApplicationStatus, getApplicant, getApplicants, getApplicantsByMarks, updateApplicationStep,
} from "../../../admissions/api";
import { APPLICATION_STATUS, formatDateTime, formatDay, SEAT_CATEGORIES, STEP_STATES } from "../../../admissions/constants";
import ApplicationSummary, { ApplicantPhoto } from "../../../admissions/components/ApplicationSummary";
import { StatusBadge, StepBadge } from "../../../admissions/components/Badge";
import { HistoryList } from "../../../admissions/pages/ApplicationDetailPage";
import { toCsv } from "../../../admissions/csv";

const STATUSES = ["submitted", "under_review", "changes_requested", "shortlisted", "waitlisted", "accepted", "rejected"];
const NOTE_REQUIRED = ["rejected", "changes_requested"];

function StepEditor({ step, onSave }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const initial = {
    state: step.state, scheduled_at: step.scheduled_at ? String(step.scheduled_at).slice(0, 16).replace(" ", "T") : "",
    venue: step.venue || "", marks_obtained: step.marks_obtained == null ? "" : Number(step.marks_obtained),
    marks_total: step.marks_total == null ? "" : Number(step.marks_total), note: step.note || "",
  };
  const [form, setForm] = useState(initial);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const scored = ["entry_test", "interview"].includes(step.step_type);
  const save = async () => {
    setSaving(true);
    const ok = await onSave(step.id, form);
    setSaving(false);
    if (ok) setOpen(false);
  };
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">{step.step_order}. {step.title}</p>
        <StepBadge state={step.state} />
      </div>
      {!open && (
        <>
          <p className="text-sm text-slate-600 mt-1">
            {[formatDateTime(step.scheduled_at), step.venue, step.marks_obtained != null && `Marks ${Number(step.marks_obtained)}/${Number(step.marks_total)}`].filter(Boolean).join(" · ")}
          </p>
          <button type="button" onClick={() => { setForm(initial); setOpen(true); }} className="text-sm font-semibold text-orange-600 hover:text-orange-700 mt-1">Update</button>
        </>
      )}
      {open && (
        <div className="space-y-3 mt-3">
          <FormSelect label="State" aria-label="State" value={form.state} onChange={set("state")}>
            {Object.entries(STEP_STATES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </FormSelect>
          <FormInput label="Date and time" aria-label="Date and time" type="datetime-local" value={form.scheduled_at} onChange={set("scheduled_at")} />
          <FormInput label="Venue" aria-label="Venue" value={form.venue} maxLength={255} onChange={set("venue")} />
          {scored && (
            <div className="grid grid-cols-2 gap-3">
              <FormInput label="Marks" aria-label="Marks" type="number" min="0" step="any" value={form.marks_obtained} onChange={set("marks_obtained")} />
              <FormInput label="Out of" aria-label="Out of" type="number" min="0" step="any" value={form.marks_total} onChange={set("marks_total")} />
            </div>
          )}
          <FormTextarea label="Note for the student" aria-label="Step note" rows={2} maxLength={1000} value={form.note} onChange={set("note")} />
          <div className="flex gap-2">
            <PrimaryBtn size="sm" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save Step"}</PrimaryBtn>
            <SecondaryBtn size="sm" onClick={() => setOpen(false)}>Cancel</SecondaryBtn>
          </div>
        </div>
      )}
    </li>
  );
}

function Applicant({ campusId, id, onBack, onChanged }) {
  const { addToast } = useCampusAdmin();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await getApplicant(campusId, id);
    if (res.ok) { setData(res.data); setError(""); setStatus(""); setNote(""); } else { setData(null); setError(res.data.message); }
  }, [campusId, id]);
  useEffect(() => { load(); }, [load]);

  const back = (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-orange-600">
      <ArrowLeft className="w-4 h-4" aria-hidden="true" /> All Applicants
    </button>
  );
  if (error) return <div className="space-y-4">{back}<p role="alert" className="text-sm text-red-600">{error}</p></div>;
  if (!data) return <div className="space-y-4">{back}<p className="text-sm text-slate-500">Loading application…</p></div>;

  const { application, documents } = data;
  const reopening = ["accepted", "rejected"].includes(application.status);
  const noteNeeded = NOTE_REQUIRED.includes(status) || reopening;
  const photo = documents.find((d) => d.doc_key === "photo");
  const pathOf = (docId) => applicantDocumentPath(campusId, id, docId);

  const saveStatus = async () => {
    setSaving(true);
    const res = await changeApplicationStatus(campusId, id, status, note);
    setSaving(false);
    addToast(res.data.message, res.ok ? "success" : "error");
    load();
    onChanged();
  };
  const saveStep = async (stepId, body) => {
    const res = await updateApplicationStep(campusId, id, stepId, body);
    addToast(res.data.message, res.ok ? "success" : "error");
    if (res.ok) load();
    return res.ok;
  };

  return (
    <div className="space-y-5">
      {back}
      <Card>
        <div className="flex flex-wrap items-start gap-5">
          <ApplicantPhoto path={photo && pathOf(photo.id)} />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold text-slate-800">{data.form.personal.full_name}</h2>
            <p className="text-sm text-slate-600 mt-1">{application.program_name}</p>
            <p className="text-sm text-slate-500 mt-1">{application.reference_no} · Submitted {formatDay(application.submitted_at)}</p>
          </div>
          <StatusBadge status={application.status} />
        </div>
      </Card>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 order-2 xl:order-1">
          <ApplicationSummary application={application} campus={data.campus} email={data.email} form={data.form} documents={documents} documentPath={pathOf} />
        </div>
        <div className="space-y-5 order-1 xl:order-2">
          <Card>
            <h3 className="text-base font-semibold text-slate-800 mb-3">Decision</h3>
            {data.next_statuses.length ? (
              <>
                <FormSelect label="New status" aria-label="New status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">Choose a status</option>
                  {data.next_statuses.map((s) => <option key={s} value={s}>{reopening ? "Reopen (Under Review)" : APPLICATION_STATUS[s].label}</option>)}
                </FormSelect>
                <FormTextarea className="mt-3" label={noteNeeded ? "Note for the student (required)" : "Note for the student (optional)"} aria-label="Status note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                <PrimaryBtn className="mt-3 w-full justify-center" onClick={saveStatus} disabled={saving || !status || (noteNeeded && !note.trim())}>{saving ? "Saving…" : "Update Status"}</PrimaryBtn>
              </>
            ) : <p className="text-sm text-slate-600">Waiting for the student to send the changes.</p>}
          </Card>
          <Card>
            <h3 className="text-base font-semibold text-slate-800 mb-3">Admission Steps</h3>
            {data.steps.length
              ? <ol className="divide-y divide-slate-100">{data.steps.map((s) => <StepEditor key={s.id} step={s} onSave={saveStep} />)}</ol>
              : <p className="text-sm text-slate-600">The university had not published an admission procedure when this student applied.</p>}
          </Card>
          <Card><h3 className="text-base font-semibold text-slate-800 mb-3">History</h3><HistoryList history={data.history} /></Card>
        </div>
      </div>
    </div>
  );
}

const TH = ({ children, right }) => <th className={`px-4 py-3 font-semibold ${right ? "text-right" : ""}`}>{children}</th>;
const Table = ({ head, children }) => (
  <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
    <table className="w-full text-sm min-w-[720px]">
      <thead><tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">{head}</tr></thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);

function MarksList({ campusId, programs, onOpen }) {
  const [program, setProgram] = useState(programs[0]?.id || "");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!program) return undefined;
    let alive = true;
    getApplicantsByMarks(campusId, program).then((res) => {
      if (!alive) return;
      if (res.ok) { setRows(res.data); setError(""); } else setError(res.data.message);
    });
    return () => { alive = false; };
  }, [campusId, program]);

  const testText = (r) => (r.test_marks != null ? `${Number(r.test_marks)}/${Number(r.test_total)}` : r.own_test);
  const download = () => {
    const csv = toCsv(
      ["No.", "Reference", "Student", "Seat category", "Latest result %", "Entry test", "Status"],
      rows.map((r, i) => [i + 1, r.reference_no, r.applicant_name, SEAT_CATEGORIES[r.seat_category], r.merit_percentage ?? "", testText(r), APPLICATION_STATUS[r.status].label]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "applicants-by-marks.csv" });
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!programs.length) return <Card><p className="text-sm text-slate-600">No student has applied to this campus yet.</p></Card>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FormSelect label="Program" aria-label="Program" value={program} onChange={(e) => { setRows(null); setProgram(e.target.value); }}>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </FormSelect>
        <SecondaryBtn onClick={download} disabled={!rows?.length}><Download className="w-4 h-4" aria-hidden="true" /> Download CSV</SecondaryBtn>
      </div>
      <p className="text-sm text-slate-600">Sorted by marks in the latest qualification, then the entry test. This is not an official merit list, because it does not use your university's merit formula.</p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!rows && !error && <p className="text-sm text-slate-500">Loading list…</p>}
      {rows?.length > 0 && (
        <Table head={<><TH>No.</TH><TH>Student</TH><TH>Seat Category</TH><TH right>Latest Result</TH><TH right>Entry Test</TH><TH>Status</TH></>}>
          {rows.map((r, i) => (
            <tr key={r.id}>
              <td className="px-4 py-3 text-slate-600 tabular-nums">{i + 1}</td>
              <td className="px-4 py-3"><button type="button" onClick={() => onOpen(r.id)} className="font-semibold text-slate-800 hover:text-orange-600 text-left">{r.applicant_name}</button></td>
              <td className="px-4 py-3 text-slate-600">{SEAT_CATEGORIES[r.seat_category]}</td>
              <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums">{r.merit_percentage != null ? `${Number(r.merit_percentage)}%` : "None"}</td>
              <td className="px-4 py-3 text-right text-slate-700 tabular-nums">{testText(r) || "None"}</td>
              <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

const EMPTY = { status: "", program: "", category: "", search: "", sort: "", page: 1 };

export default function ApplicantsPage() {
  const { campus, loadingCampus, refreshApplicantCount } = useCampusAdmin();
  const campusId = campus?.id;
  const [view, setView] = useState("list");
  const [openId, setOpenId] = useState("");
  const [filters, setFilters] = useState(EMPTY);
  const [query, setQuery] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!campusId) return;
    const res = await getApplicants(campusId, filters);
    if (res.ok) { setData(res.data); setError(""); } else setError(res.data.message);
  }, [campusId, filters]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => (f.search === query.trim() ? f : { ...f, search: query.trim(), page: 1 })), 350);
    return () => clearTimeout(timer);
  }, [query]);

  if (!campusId) return <p className="text-sm text-slate-500">{loadingCampus ? "Loading applicants…" : "Your campus could not be loaded."}</p>;
  if (openId) return <Applicant campusId={campusId} id={openId} onBack={() => setOpenId("")} onChanged={() => { load(); refreshApplicantCount(); }} />;

  const filter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const all = data ? Object.values(data.counts).reduce((sum, n) => sum + n, 0) : 0;
  return (
    <div className="space-y-5">
      <div className="flex gap-2" role="group" aria-label="View">
        {[["list", "All Applicants"], ["marks", "Sorted by Marks"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${view === id ? "bg-slate-800 text-white" : "bg-white border border-gray-200 text-slate-600"}`}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-slate-500">Loading applicants…</p>}
      {data && view === "marks" && <MarksList campusId={campusId} programs={data.programs} onOpen={setOpenId} />}
      {data && view === "list" && (
        <>
          <div className="flex flex-wrap gap-2">
            {["", ...STATUSES].map((id) => (
              <button key={id || "all"} type="button" aria-pressed={filters.status === id} onClick={() => filter({ status: id })}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium border ${filters.status === id ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-gray-200 text-slate-600 hover:border-orange-300"}`}>
                {id ? APPLICATION_STATUS[id].label : "All"} <span className="tabular-nums">{id ? data.counts[id] : all}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormInput label="Search" aria-label="Search" type="search" value={query} placeholder="Name or reference" onChange={(e) => setQuery(e.target.value)} />
            <FormSelect label="Program" aria-label="Program" value={filters.program} onChange={(e) => filter({ program: e.target.value })}>
              <option value="">All programs</option>{data.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </FormSelect>
            <FormSelect label="Seat category" aria-label="Seat category" value={filters.category} onChange={(e) => filter({ category: e.target.value })}>
              <option value="">All categories</option>{Object.entries(SEAT_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </FormSelect>
            <FormSelect label="Sort by" aria-label="Sort by" value={filters.sort} onChange={(e) => filter({ sort: e.target.value })}>
              <option value="">Newest first</option><option value="marks">Highest marks first</option>
            </FormSelect>
          </div>
          {data.applications.length ? (
            <Table head={<><TH>Student</TH><TH>Program</TH><TH right>Latest Result</TH><TH>Submitted</TH><TH>Status</TH><TH /></>}>
              {data.applications.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-slate-800">{a.applicant_name}</p><p className="text-xs text-slate-500">{a.reference_no}</p></td>
                  <td className="px-4 py-3 text-slate-700">{a.program_name}</td>
                  <td className="px-4 py-3 text-right text-slate-800 tabular-nums">{a.merit_percentage != null ? `${Number(a.merit_percentage)}%` : "None"}</td>
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDay(a.submitted_at)}</td>
                  <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-right"><button type="button" onClick={() => setOpenId(a.id)} className="font-semibold text-orange-600 hover:text-orange-700">Open</button></td>
                </tr>
              ))}
            </Table>
          ) : <Card><p className="text-sm text-slate-600">{all ? "No applicant matches these filters." : "No student has applied to this campus yet."}</p></Card>}
          {data.pages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-600">Page {data.page} of {data.pages}, {data.total} applicants</p>
              <div className="flex gap-2">
                <SecondaryBtn size="sm" disabled={data.page <= 1} onClick={() => filter({ page: data.page - 1 })}>Previous</SecondaryBtn>
                <SecondaryBtn size="sm" disabled={data.page >= data.pages} onClick={() => filter({ page: data.page + 1 })}>Next</SecondaryBtn>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
