import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { toast } from "react-toastify";
import { getCampusDetail } from "../../campus/api/campus";
import { getMyApplication, myDocumentPath, saveDraft, startApplication, submitApplication } from "../api";
import { percentageOf, programLabel } from "../constants";
import ApplicationSummary from "../components/ApplicationSummary";
import {
  AcademicStep, AddressStep, DocumentsStep, FamilyStep, PersonalStep, ProgramStep, TestStep, useFields,
} from "../components/formSteps";

const STEPS = [
  { id: "program",   label: "Program",    Component: ProgramStep },
  { id: "personal",  label: "Personal",   Component: PersonalStep },
  { id: "family",    label: "Family",     Component: FamilyStep },
  { id: "address",   label: "Address",    Component: AddressStep },
  { id: "academic",  label: "Academic",   Component: AcademicStep },
  { id: "test",      label: "Entry Test", Component: TestStep },
  { id: "documents", label: "Documents",  Component: DocumentsStep },
  { id: "review",    label: "Review" },
];
const PRIMARY = "px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors";
const SECONDARY = "px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors";
const errorsOf = (errors, id) => Object.fromEntries(Object.entries(errors).filter(([name]) => name.startsWith(`${id}.`)));

const Shell = ({ children }) => (
  <main className="min-h-screen bg-gray-50"><div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">{children}</div></main>
);
const Notice = ({ title, text, action }) => (
  <Shell>
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-xl">
      <h1 className="text-xl font-bold text-slate-800">{title}</h1>
      {text && <p className="text-sm text-slate-600 mt-2">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  </Shell>
);

/** /apply/:campusId?program=  Chooses a program, then opens (or continues) its draft. */
export default function ApplyPage() {
  const { campusId } = useParams();
  const [params, setParams] = useSearchParams();
  const programId = params.get("program") || "";
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    if (!programId) return undefined;
    let alive = true;
    (async () => {
      const started = await startApplication(programId);
      const loaded = started.ok ? await getMyApplication(started.data.id) : started;
      if (!alive) return;
      if (loaded.ok) setData(loaded.data); else setProblem(loaded.data);
    })();
    return () => { alive = false; setData(null); setProblem(null); };
  }, [programId]);

  if (!programId) return <ProgramPicker campusId={campusId} onPick={(id) => setParams({ program: id })} />;
  if (problem) {
    return (
      <Notice
        title={problem.code === "ALREADY_APPLIED" ? "You have already applied" : "This form could not be opened"}
        text={problem.message}
        action={problem.id
          ? <Link to={`/applications/${problem.id}`} className={`${PRIMARY} inline-block`}>View Application</Link>
          : <Link to={`/campus-detail?id=${encodeURIComponent(campusId)}`} className={`${SECONDARY} inline-block`}>Back to Campus</Link>}
      />
    );
  }
  if (!data) return <Shell><p className="text-sm text-slate-500">Filling the form from your profile…</p></Shell>;
  return <ApplicationForm key={data.application.id} initial={data} />;
}

function ProgramPicker({ campusId, onPick }) {
  const [campus, setCampus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let alive = true;
    getCampusDetail(campusId).then((c) => { if (alive) { if (c) setCampus(c); else setFailed(true); } }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [campusId]);
  const programs = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (campus?.programs || [])
      .map((p) => ({ id: p.id, level: p.level, label: programLabel(p) }))
      .filter((p) => p.id && p.label && p.label.toLowerCase().includes(text))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [campus, query]);

  if (failed) return <Notice title="Campus not found" text="This campus could not be loaded." action={<Link to="/homepage" className={`${PRIMARY} inline-block`}>Find a Campus</Link>} />;
  if (!campus) return <Shell><p className="text-sm text-slate-500">Loading programs…</p></Shell>;
  return (
    <Shell>
      <h1 className="text-2xl font-bold text-slate-800">Choose your program</h1>
      <p className="text-sm text-slate-600 mt-1">{campus.name}</p>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search programs" aria-label="Search programs"
        className="mt-5 w-full max-w-md px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
      {programs.length ? (
        <ul className="mt-5 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {programs.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p.id)} className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-orange-50">
                <span className="text-sm font-semibold text-slate-800">{p.label}</span>
                <span className="text-sm text-slate-500 shrink-0">{p.level}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-600 mt-5">{query ? "No program matches your search." : "This campus has not published any programs yet."}</p>}
    </Shell>
  );
}

// The program's minimum is only a warning: the campus decides.
function belowMinimum(offer, academic) {
  const limits = offer.eligibility.map((e) => String(e.minPct ?? "").trim()).filter((v) => /^\d+(\.\d+)?%?$/.test(v)).map(parseFloat);
  const latest = [...academic].reverse().map(percentageOf).find(Boolean);
  return limits.length && latest && Number(latest) < Math.min(...limits) ? { latest, minimum: Math.min(...limits) } : null;
}

function ApplicationForm({ initial }) {
  const navigate = useNavigate();
  const { application, offer, mode, can_submit_now: canSubmit } = initial;
  const physical = mode === "physical" && application.status === "draft";
  const [form, setForm] = useState(initial.form);
  const [errors, setErrors] = useState(initial.errors);
  const [documents, setDocuments] = useState(initial.documents);
  const [requiredDocuments, setRequiredDocuments] = useState(initial.required_documents);
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(() => new Set()); // steps whose errors are shown
  const [saveState, setSaveState] = useState("saved"); // saved | dirty | saving | failed
  const [declaration, setDeclaration] = useState(false);
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState("");
  const latest = useRef(form);
  const queue = useRef(Promise.resolve());
  const heading = useRef(null);

  const setField = useCallback((section, key, value, index) => {
    setForm((prev) => {
      const next = index == null
        ? { ...prev, [section]: { ...prev[section], [key]: value } }
        : { ...prev, [section]: prev[section].map((row, i) => (i === index ? { ...row, [key]: value } : row)) };
      latest.current = next;
      return next;
    });
    setSaveState("dirty");
  }, []);

  // Saves run one after another, so an older save can never overwrite a newer one.
  const save = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const sent = latest.current;
      setSaveState("saving");
      const res = await saveDraft(application.id, sent);
      if (res.ok) {
        setErrors(res.data.errors);
        setRequiredDocuments(res.data.required_documents);
        setSaveState(sent === latest.current ? "saved" : "dirty");
      } else setSaveState("failed");
      return res;
    });
    return queue.current;
  }, [application.id]);

  useEffect(() => {
    if (saveState !== "dirty") return undefined;
    const timer = setTimeout(save, 1200);
    return () => clearTimeout(timer);
  }, [form, saveState, save]);

  useEffect(() => {
    if (saveState === "saved" || reference) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState, reference]);

  const goTo = (index) => {
    setStep(index);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const showErrors = (id) => setChecked((prev) => new Set(prev).add(id));
  const focusError = () => requestAnimationFrame(() => {
    const el = document.querySelector("[aria-invalid=true]");
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  });

  const next = async () => {
    const { id } = STEPS[step];
    showErrors(id);
    const res = await save();
    if (!res.ok) { toast.error(res.data.message || "Could not save. Please try again."); return; }
    if (Object.keys(errorsOf(res.data.errors, id)).length) { focusError(); return; }
    goTo(step + 1);
  };

  const jumpToFirstProblem = (all) => {
    const index = STEPS.findIndex((s) => Object.keys(errorsOf(all, s.id)).length);
    if (index < 0) return false;
    STEPS.forEach((s) => showErrors(s.id));
    goTo(index);
    return true;
  };

  const finish = async () => {
    setSubmitting(true);
    const saved = await save();
    if (!saved.ok) { setSubmitting(false); toast.error(saved.data.message); return; }
    if (jumpToFirstProblem(saved.data.errors)) { setSubmitting(false); toast.error("Please complete the highlighted fields."); return; }
    if (physical) { navigate(`/applications/${application.id}/print`); return; }
    const res = await submitApplication(application.id, { declaration, save_to_profile: saveToProfile });
    setSubmitting(false);
    if (res.ok) { setReference(res.data.reference_no); window.scrollTo({ top: 0 }); return; }
    toast.error(res.data.message || "Could not submit the application.");
    if (res.data.errors) { setErrors(res.data.errors); jumpToFirstProblem(res.data.errors); }
  };

  const current = STEPS[step];
  const visibleErrors = checked.has(current.id) ? errors : {};
  const field = useFields({ form, errors: visibleErrors, setField });
  const missing = Object.keys(errors).length;
  const warning = current.id === "academic" || current.id === "review" ? belowMinimum(offer, form.academic) : null;

  if (reference) {
    return (
      <Notice
        title="Application submitted"
        text={`The campus can now see your complete form. Your reference number is ${reference}.`}
        action={(
          <div className="flex flex-wrap gap-3">
            <Link to={`/applications/${application.id}`} className={PRIMARY}>Track Application</Link>
            <Link to={`/applications/${application.id}/print`} className={SECONDARY}>Print Form</Link>
          </div>
        )}
      />
    );
  }

  const Step = current.Component;
  return (
    <Shell>
      <h1 className="text-2xl font-bold text-slate-800">Admission Form</h1>
      <p className="text-sm text-slate-600 mt-1">{application.program_name}, {initial.campus.name}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm">
        <span className={missing ? "text-amber-700" : "text-green-700"}>{missing ? `${missing} required ${missing === 1 ? "item" : "items"} left` : "All required information is complete"}</span>
        <span className="text-slate-500" role="status">{{ saved: "Draft saved", dirty: "Saving soon…", saving: "Saving…", failed: "" }[saveState]}</span>
        {saveState === "failed" && <button type="button" onClick={save} className="font-semibold text-red-600">Not saved. Try again</button>}
      </div>
      {application.status === "changes_requested" && (
        <div className="mt-4 rounded-xl bg-orange-50 border border-orange-200 px-4 py-3">
          <p className="text-sm font-semibold text-orange-900">The campus asked for changes</p>
          <p className="text-sm text-orange-900 whitespace-pre-line mt-1">{application.status_note}</p>
        </div>
      )}
      {physical && <p className="mt-4 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-900">This university accepts the application in person. Fill the form here, print it and take it to the campus.</p>}
      {!canSubmit && <p className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">Admissions at this campus are not open now, so this form cannot be submitted.</p>}

      <nav aria-label="Form steps" className="mt-6 overflow-x-auto">
        <ol className="flex gap-2 min-w-max pb-1">
          {STEPS.map((s, i) => {
            const complete = s.id !== "review" && !Object.keys(errorsOf(errors, s.id)).length;
            return (
              <li key={s.id}>
                <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => goTo(i)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-full border text-sm font-medium transition-colors ${i === step ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-orange-300"}`}>
                  {complete ? <Check size={14} aria-label="Complete" /> : <span className="tabular-nums">{i + 1}</span>}{s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className={current.id === "review" ? "mt-5" : "mt-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7"}>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-bold text-slate-800 mb-5 focus:outline-none">{current.id === "review" ? "Review your application" : current.label}</h2>
        {warning && (
          <p className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
            Your latest result is {warning.latest}%. This program asks for at least {warning.minimum}%. You can still apply, but the campus may not accept it.
          </p>
        )}
        {Step ? (
          <Step data={initial} form={form} errors={visibleErrors} field={field} setField={setField} documents={documents}
            requiredDocuments={requiredDocuments} onDocuments={(list) => { setDocuments(list); save(); }} />
        ) : (
          <>
            <ApplicationSummary application={application} campus={initial.campus} email={initial.email} form={form} documents={documents}
              documentPath={(id) => myDocumentPath(application.id, id)} onEdit={goTo} />
            {!physical && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 mt-5 space-y-4">
                <label className="flex items-start gap-3 text-sm text-slate-700">
                  <input type="checkbox" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} className="w-4 h-4 mt-0.5 accent-orange-500 shrink-0" />
                  <span>I declare that the information and documents are true. I understand that wrong information can cancel my admission. I agree to share this complete form, including my CNIC and documents, with this campus.</span>
                </label>
                <label className="flex items-start gap-3 text-sm text-slate-700">
                  <input type="checkbox" checked={saveToProfile} onChange={(e) => setSaveToProfile(e.target.checked)} className="w-4 h-4 mt-0.5 accent-orange-500 shrink-0" />
                  <span>Also save new details to my profile. Details already in my profile will not change.</span>
                </label>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 mt-6">
        {step > 0 ? <button type="button" onClick={() => goTo(step - 1)} className={SECONDARY}>Back</button> : <span />}
        {current.id === "review" ? (
          <button type="button" onClick={finish} disabled={submitting || (!physical && (!declaration || !canSubmit))} className={PRIMARY}>
            {submitting ? "Please wait…" : physical ? "Print Form" : application.status === "changes_requested" ? "Submit Again" : "Submit Application"}
          </button>
        ) : <button type="button" onClick={next} className={PRIMARY}>Save and Next</button>}
      </div>
    </Shell>
  );
}
