import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { getMyApplication, myDocumentPath, withdrawApplication } from "../api";
import { APPLICATION_STATUS, formatDateTime, formatDay, WITHDRAWABLE } from "../constants";
import ApplicationSummary, { StepTracker } from "../components/ApplicationSummary";
import { StatusBadge } from "../components/Badge";

export const HistoryList = ({ history }) => (
  <ol className="space-y-3">
    {[...history].reverse().map((h, i) => (
      <li key={i}>
        <p className="text-sm font-medium text-slate-800">{APPLICATION_STATUS[h.to_status]?.label || h.to_status}</p>
        <p className="text-xs text-slate-500">{formatDateTime(h.created_at)}, by {h.actor_role === "campus" ? "the campus" : "the student"}</p>
        {h.note && <p className="text-sm text-slate-600 whitespace-pre-line break-words mt-0.5">{h.note}</p>}
      </li>
    ))}
  </ol>
);
const Panel = ({ title, children }) => (
  <section className="bg-white rounded-2xl border border-slate-200 p-5">
    <h2 className="text-base font-semibold text-slate-800 mb-4">{title}</h2>{children}
  </section>
);

export default function ApplicationDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    const res = await getMyApplication(id);
    if (res.ok) { setData(res.data); setError(""); } else setError(res.data.message);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const withdraw = async () => {
    const { ok, data: result } = await withdrawApplication(id);
    setConfirming(false);
    if (ok) toast.success("Application withdrawn."); else toast.error(result.message);
    load();
  };

  if (data?.application.status === "draft") return <Navigate to="/applications" replace />;
  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <Link to="/applications" className="text-sm font-semibold text-slate-600 hover:text-orange-600">← My Applications</Link>
        {error && <p role="alert" className="text-sm text-red-600 mt-4">{error}</p>}
        {!data && !error && <p className="text-sm text-slate-500 mt-4">Loading application…</p>}
        {data && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 mt-4">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-slate-800">{data.application.program_name}</h1>
                <p className="text-sm text-slate-600 mt-1">{[data.campus.name, data.campus.university_name].filter(Boolean).join(", ")}</p>
                <p className="text-sm text-slate-500 mt-1">{data.application.reference_no} · Submitted {formatDay(data.application.submitted_at)}</p>
              </div>
              <StatusBadge status={data.application.status} />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-sm font-semibold">
              {data.application.status === "changes_requested" && (
                <Link to={`/apply/${encodeURIComponent(data.application.campus_id)}?program=${encodeURIComponent(data.application.campus_program_id)}`} className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white">Make Changes</Link>
              )}
              <Link to={`/applications/${id}/print`} className="text-orange-600 hover:text-orange-700">Print Form</Link>
              {WITHDRAWABLE.includes(data.application.status) && (confirming ? (
                <span className="flex flex-wrap items-center gap-3">
                  <span className="font-normal text-slate-600">Withdraw this application?</span>
                  <button type="button" onClick={withdraw} className="text-red-600">Yes, withdraw</button>
                  <button type="button" onClick={() => setConfirming(false)} className="text-slate-600">Keep it</button>
                </span>
              ) : <button type="button" onClick={() => setConfirming(true)} className="text-slate-500 hover:text-red-600">Withdraw</button>)}
            </div>
            {data.application.status_note && data.application.status !== "withdrawn" && (
              <p className="mt-5 rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-700 whitespace-pre-line"><span className="font-semibold">Note from the campus: </span>{data.application.status_note}</p>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mt-6">
              <div className="lg:col-span-2 order-2 lg:order-1">
                <ApplicationSummary application={data.application} campus={data.campus} email={data.email} form={data.form} documents={data.documents} documentPath={(docId) => myDocumentPath(id, docId)} />
              </div>
              <div className="space-y-6 order-1 lg:order-2">
                <Panel title="Admission Steps"><StepTracker steps={data.steps} /></Panel>
                <Panel title="History"><HistoryList history={data.history} /></Panel>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
