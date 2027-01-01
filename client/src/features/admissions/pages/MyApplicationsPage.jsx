import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { deleteDraft, getMyApplications } from "../api";
import { formatDay } from "../constants";
import { StatusBadge } from "../components/Badge";

export default function MyApplicationsPage() {
  const [applications, setApplications] = useState(null);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState("");

  const load = useCallback(async () => {
    const { ok, data } = await getMyApplications();
    if (ok) { setApplications(data); setError(""); } else setError(data.message);
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (id) => {
    const { ok, data } = await deleteDraft(id);
    setConfirmId("");
    if (!ok) toast.error(data.message);
    load();
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-2xl font-bold text-slate-800">My Applications</h1>
        {error && <p role="alert" className="text-sm text-red-600 mt-4">{error}</p>}
        {!applications && !error && <p className="text-sm text-slate-500 mt-4">Loading your applications…</p>}
        {applications?.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 mt-6">
            <p className="text-sm text-slate-600">You have not started any application yet.</p>
            <Link to="/homepage" className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold">Find a Campus</Link>
          </div>
        )}
        <ul className="space-y-4 mt-6">
          {applications?.map((a) => {
            const editable = ["draft", "changes_requested"].includes(a.status);
            return (
              <li key={a.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-800">{a.program_name}</h2>
                    <p className="text-sm text-slate-600 mt-0.5">{[a.campus_name, a.university_name].filter(Boolean).join(", ") || "Campus no longer listed"}</p>
                    <p className="text-xs text-slate-500 mt-1">{a.submitted_at ? `${a.reference_no} · Submitted ${formatDay(a.submitted_at)}` : `Last saved ${formatDay(a.updated_at)}`}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                {a.status_note && !["withdrawn", "draft"].includes(a.status) && (
                  <p className="text-sm text-slate-700 bg-slate-50 rounded-xl px-4 py-3 mt-4 whitespace-pre-line break-words"><span className="font-semibold">Note from the campus: </span>{a.status_note}</p>
                )}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-sm font-semibold">
                  {editable && (
                    <Link to={`/apply/${encodeURIComponent(a.campus_id)}?program=${encodeURIComponent(a.campus_program_id)}`} className="text-orange-600 hover:text-orange-700">
                      {a.status === "draft" ? "Continue Form" : "Make Changes"}
                    </Link>
                  )}
                  {a.status !== "draft" && <Link to={`/applications/${a.id}`} className="text-orange-600 hover:text-orange-700">View Details</Link>}
                  {a.status === "draft" && (confirmId === a.id ? (
                    <span className="flex flex-wrap items-center gap-3">
                      <span className="font-normal text-slate-600">Delete this draft and its files?</span>
                      <button type="button" onClick={() => remove(a.id)} className="text-red-600">Yes, delete</button>
                      <button type="button" onClick={() => setConfirmId("")} className="text-slate-600">Keep it</button>
                    </span>
                  ) : <button type="button" onClick={() => setConfirmId(a.id)} className="text-slate-500 hover:text-red-600">Delete Draft</button>)}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
