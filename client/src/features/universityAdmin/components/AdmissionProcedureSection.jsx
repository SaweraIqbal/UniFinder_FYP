import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useUniversityAdmin } from "./UniversityAdminContext";
import { Input, PageHeader, Select, Textarea } from "./ui";
import { getMyAdmissionSteps, saveMyAdmissionSteps } from "../../admissions/api";
import { APPLICATION_MODES, MAX_STEPS, STEP_LEVELS, STEP_TYPES, stepType } from "../../admissions/constants";
import { ProcedureTimeline } from "../../admissions/components/AdmissionProcedure";

const ICON_BTN = "p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent";
const TEMPLATES = {
  online: ["application", "application_fee", "entry_test", "interview", "merit_list", "document_verification", "fee_submission", "admission_confirmed"],
  physical: ["application", "entry_test", "merit_list", "fee_submission", "admission_confirmed"],
};

export default function AdmissionProcedureSection() {
  const { addToast, setUnsaved } = useUniversityAdmin();
  const nextKey = useRef(1);
  const [steps, setSteps] = useState(null);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // `key` keeps each row's inputs stable while steps are moved or removed.
  const toRow = (s) => ({
    key: nextKey.current++,
    step_type: s.step_type,
    title: s.title || "",
    description: s.description || "",
    applies_to: s.applies_to || [],
    application_mode: s.application_mode || "online",
    start_date: s.start_date ? String(s.start_date).slice(0, 10) : "",
    end_date: s.end_date ? String(s.end_date).slice(0, 10) : "",
    venue: s.venue || "",
    fee_amount: s.fee_amount ?? "",
    fee_instructions: s.fee_instructions || "",
    receipt_required: Boolean(s.receipt_required),
  });
  const newRow = (type, extra = {}) => toRow({ step_type: type, title: type === "other" ? "" : stepType(type).label, ...extra });

  useEffect(() => {
    let alive = true;
    getMyAdmissionSteps().then(({ ok, data }) => {
      if (!alive) return;
      if (ok) setSteps(data.steps.map(toRow)); else setError(data.message);
    });
    return () => { alive = false; };
  }, []);

  // The dashboard asks before leaving this page while there are unsaved steps.
  useEffect(() => {
    setUnsaved(dirty);
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); setUnsaved(false); };
  }, [dirty, setUnsaved]);

  const change = (next) => { setSteps(next); setDirty(true); };
  const update = (key, patch) => change(steps.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (index, by) => {
    const next = [...steps];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    change(next);
  };
  // Changing the type also changes the title, unless the admin has written their own.
  const changeType = (step, type) => {
    const auto = !step.title || step.title === stepType(step.step_type).label;
    update(step.key, { step_type: type, ...(auto ? { title: type === "other" ? "" : stepType(type).label } : {}) });
  };
  const toggleLevel = (step, level) => update(step.key, {
    applies_to: step.applies_to.includes(level) ? step.applies_to.filter((l) => l !== level) : [...step.applies_to, level],
  });

  const payload = (steps || []).map((s) => {
    const fee = s.step_type === "application_fee";
    return {
      key: s.key, step_type: s.step_type, title: s.title, description: s.description, applies_to: s.applies_to,
      application_mode: s.step_type === "application" ? s.application_mode : null,
      start_date: s.start_date || null, end_date: s.end_date || null, venue: s.venue,
      fee_amount: fee ? s.fee_amount : null, fee_instructions: fee ? s.fee_instructions : "", receipt_required: fee && s.receipt_required,
    };
  });

  const save = async () => {
    setSaving(true);
    const { ok, data } = await saveMyAdmissionSteps(payload);
    setSaving(false);
    if (ok) { setSteps(data.steps.map(toRow)); setDirty(false); }
    addToast(data.message, ok ? "success" : "error");
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto min-w-0">
      <PageHeader
        title="Admission Procedure"
        subtitle="Add the steps in order. Students see them on the page of every campus of your university."
        action={steps && (
          <button type="button" onClick={save} disabled={saving || !dirty} className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
            {saving ? "Saving…" : dirty ? "Save and Publish" : "Saved"}
          </button>
        )}
      />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!steps && !error && <p className="text-sm text-slate-500">Loading steps…</p>}

      {steps?.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-6">
          <h2 className="text-sm font-semibold text-slate-800">Start with a template</h2>
          <p className="text-sm text-slate-600 mt-1">You can change, add or remove any step afterwards.</p>
          <div className="flex flex-wrap gap-3 mt-4">
            {[["online", "Online application"], ["physical", "Physical application"]].map(([mode, label]) => (
              <button key={mode} type="button" onClick={() => change(TEMPLATES[mode].map((t) => newRow(t, t === "application" ? { application_mode: mode } : {})))}
                className="px-4 py-2.5 rounded-xl border border-orange-500 text-orange-600 hover:bg-orange-50 text-sm font-semibold">{label}</button>
            ))}
          </div>
        </div>
      )}

      {steps && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <div className="xl:col-span-3 space-y-4 min-w-0">
            {steps.map((step, index) => (
              <section key={step.key} aria-label={`Step ${index + 1}`} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-slate-800">Step {index + 1}</h2>
                  <div className="flex">
                    <button type="button" aria-label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className={ICON_BTN}><ArrowUp size={16} /></button>
                    <button type="button" aria-label={`Move step ${index + 1} down`} disabled={index === steps.length - 1} onClick={() => move(index, 1)} className={ICON_BTN}><ArrowDown size={16} /></button>
                    <button type="button" aria-label={`Remove step ${index + 1}`} onClick={() => change(steps.filter((s) => s.key !== step.key))} className={`${ICON_BTN} hover:text-red-600`}><Trash2 size={16} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select label="Step type" aria-label="Step type" value={step.step_type} onChange={(e) => changeType(step, e.target.value)}>
                    {STEP_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </Select>
                  <Input label="Title" aria-label="Title" value={step.title} maxLength={150} placeholder="e.g. Campus visit" onChange={(e) => update(step.key, { title: e.target.value })} />
                  {step.step_type === "application" && (
                    <Select label="How do students apply?" aria-label="How do students apply?" value={step.application_mode} onChange={(e) => update(step.key, { application_mode: e.target.value })}>
                      {Object.entries(APPLICATION_MODES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </Select>
                  )}
                  {step.step_type === "application_fee" && (
                    <Input label="Fee amount (PKR)" aria-label="Fee amount" type="number" min="0" value={step.fee_amount} onChange={(e) => update(step.key, { fee_amount: e.target.value })} />
                  )}
                  <Input label="Venue (optional)" aria-label="Venue" value={step.venue} maxLength={255} onChange={(e) => update(step.key, { venue: e.target.value })} />
                  <Input label="Start date (optional)" aria-label="Start date" type="date" value={step.start_date} onChange={(e) => update(step.key, { start_date: e.target.value })} />
                  <Input label="End date (optional)" aria-label="End date" type="date" min={step.start_date || undefined} value={step.end_date} onChange={(e) => update(step.key, { end_date: e.target.value })} />
                </div>
                {step.step_type === "application" && step.application_mode === "physical" && (
                  <p className="text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mt-4">Students will not be able to submit online. They can fill the form here, print it and bring it to the campus.</p>
                )}
                {step.step_type === "application_fee" && (
                  <div className="mt-4 space-y-4">
                    <Textarea label="Payment instructions" aria-label="Payment instructions" rows={2} maxLength={1000} value={step.fee_instructions} placeholder="Bank, account title and where to get the challan" onChange={(e) => update(step.key, { fee_instructions: e.target.value })} />
                    <label className="flex items-center gap-2.5 text-sm text-slate-700">
                      <input type="checkbox" checked={step.receipt_required} onChange={(e) => update(step.key, { receipt_required: e.target.checked })} className="w-4 h-4 accent-orange-500" />
                      Students must upload the paid receipt with the form
                    </label>
                  </div>
                )}
                <div className="mt-4">
                  <Textarea label="Details (optional)" aria-label="Details" rows={3} maxLength={2000} value={step.description} placeholder="Syllabus, passing marks, what to bring" onChange={(e) => update(step.key, { description: e.target.value })} />
                </div>
                <fieldset className="mt-4">
                  <legend className="text-sm font-medium text-slate-700 mb-2">Applies to {step.applies_to.length ? "" : "all levels"}</legend>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(STEP_LEVELS).map(([id, label]) => {
                      const on = step.applies_to.includes(id);
                      return (
                        <button key={id} type="button" aria-pressed={on} onClick={() => toggleLevel(step, id)}
                          className={`px-3 py-1.5 rounded-full border text-sm transition-colors ${on ? "border-orange-500 bg-orange-50 text-orange-700 font-medium" : "border-slate-200 text-slate-600 hover:border-orange-300"}`}>{label}</button>
                      );
                    })}
                  </div>
                </fieldset>
              </section>
            ))}

            {steps.length < MAX_STEPS ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-5">
                <p className="text-sm font-semibold text-slate-800 mb-3">{steps.length ? "Add the next step" : "Or add the first step yourself"}</p>
                <div className="flex flex-wrap gap-2">
                  {STEP_TYPES.map(({ id, label }) => (
                    <button key={id} type="button" onClick={() => change([...steps, newRow(id)])} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:border-orange-400 hover:text-orange-600 transition-colors">
                      <Plus size={14} aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : <p className="text-sm text-slate-500">You have reached the limit of {MAX_STEPS} steps.</p>}
          </div>

          <aside className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 min-w-0">
            <h2 className="text-sm font-semibold text-slate-800 mb-4">Student view</h2>
            {steps.length ? <ProcedureTimeline steps={payload} showLevels /> : <p className="text-sm text-slate-500">Your steps will appear here as you add them.</p>}
          </aside>
        </div>
      )}
    </div>
  );
}
