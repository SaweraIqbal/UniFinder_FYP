import { useEffect, useState } from "react";
import { PageHeader, Select } from "./ui";
import { getApplicationCounts } from "../../admissions/api";

// Numbers only. Applicants' details belong to the campus that received them.
export default function ApplicationCountsSection() {
  const [intake, setIntake] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getApplicationCounts(intake).then((res) => {
      if (!alive) return;
      if (res.ok) { setData(res.data); setError(""); } else setError(res.data.message);
    });
    return () => { alive = false; };
  }, [intake]);

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto min-w-0">
      <PageHeader title="Applications" subtitle="Number of applicants at each campus." />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-slate-500">Loading numbers…</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <p className="text-sm text-slate-600"><span className="text-3xl font-semibold text-slate-800 tabular-nums">{data.total}</span> {data.total === 1 ? "applicant" : "applicants"} in total</p>
            {data.intakes.length > 0 && (
              <Select label="Intake" aria-label="Intake" value={intake} onChange={(e) => setIntake(e.target.value)}>
                <option value="">All intakes</option>
                {data.intakes.map((name) => <option key={name} value={name}>{name}</option>)}
              </Select>
            )}
          </div>
          {data.campuses.length ? (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600"><th className="px-5 py-3 font-semibold">Campus</th><th className="px-5 py-3 font-semibold text-right">Applicants</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.campuses.map((c) => (
                    <tr key={c.campus_id}><td className="px-5 py-3.5 text-slate-800">{c.campus_name}</td><td className="px-5 py-3.5 text-right font-semibold text-slate-800 tabular-nums">{c.applicants}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-slate-600">Your university has no campuses yet.</p>}
        </>
      )}
    </div>
  );
}
