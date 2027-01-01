import { useState } from "react";
import { APPLICATION_MODES, formatRange, STEP_LEVELS, stepsForLevel, stepType } from "../constants";

const Chip = ({ children, tone = "bg-slate-100 text-slate-700" }) => (
  <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${tone}`}>{children}</span>
);

// Read-only timeline: campus page, form sidebar and the university admin preview.
export function ProcedureTimeline({ steps, showLevels = false }) {
  return (
    <ol>
      {steps.map((step, index) => {
        const { Icon, label } = stepType(step.step_type);
        const last = index === steps.length - 1;
        const dates = formatRange(step.start_date, step.end_date);
        return (
          <li key={step.id || step.key || index} className="flex gap-4">
            <div className="flex flex-col items-center">
              <span className="w-10 h-10 rounded-full bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                <Icon size={18} aria-hidden="true" />
              </span>
              {!last && <span className="w-px flex-1 bg-orange-200 my-1" />}
            </div>
            <div className={`min-w-0 flex-1 ${last ? "" : "pb-7"}`}>
              <p className="text-xs font-semibold text-slate-500">Step {index + 1}{step.title !== label && ` · ${label}`}</p>
              <h3 className="text-base font-bold text-gray-800 mt-0.5 break-words">{step.title || label}</h3>
              {(step.application_mode || dates || step.fee_amount || (showLevels && step.applies_to?.length > 0)) && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {step.application_mode && <Chip tone="bg-blue-50 text-blue-700">{APPLICATION_MODES[step.application_mode]}</Chip>}
                  {step.fee_amount ? <Chip tone="bg-green-50 text-green-700">PKR {Number(step.fee_amount).toLocaleString()}</Chip> : null}
                  {dates && <Chip>{dates}</Chip>}
                  {showLevels && step.applies_to?.map((l) => <Chip key={l} tone="bg-violet-50 text-violet-700">{STEP_LEVELS[l]}</Chip>)}
                </div>
              )}
              {step.venue && <p className="text-sm text-gray-700 mt-2 break-words">Venue: {step.venue}</p>}
              {step.description && <p className="text-sm leading-relaxed text-gray-600 whitespace-pre-line break-words mt-2">{step.description}</p>}
              {step.fee_instructions && <p className="text-sm leading-relaxed text-gray-600 whitespace-pre-line break-words mt-2">{step.fee_instructions}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function AdmissionProcedure({ steps, failed }) {
  const [level, setLevel] = useState("");
  const differs = steps?.some((s) => s.applies_to?.length);
  const visible = level ? stepsForLevel(steps, level) : steps;

  return (
    <div className="max-w-6xl mx-auto px-5 md:px-6 lg:px-8 py-10">
      <h2 className="text-xl font-bold text-gray-800">Admission Procedure</h2>
      <p className="text-sm text-gray-500 mt-1 mb-6">The steps from application to admission, published by the university.</p>
      {failed && <p className="text-sm text-red-600">The admission procedure could not be loaded. Please refresh the page.</p>}
      {!steps && !failed && <p className="text-sm text-gray-500">Loading steps…</p>}
      {steps?.length === 0 && <p className="text-sm text-gray-500">The university has not published its admission procedure yet.</p>}
      {steps?.length > 0 && (
        <>
          {differs && (
            <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Program level">
              {[["", "All levels"], ...Object.entries(STEP_LEVELS)].map(([id, label]) => (
                <button key={id || "all"} type="button" aria-pressed={level === id} onClick={() => setLevel(id)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${level === id ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-slate-200 text-slate-600 hover:border-orange-300"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-7 max-w-3xl">
            {visible.length ? <ProcedureTimeline steps={visible} showLevels={!level} /> : <p className="text-sm text-gray-500">No steps are published for this level.</p>}
          </div>
        </>
      )}
    </div>
  );
}
