import { useCallback, useEffect, useState } from "react";
import { useUniversityAdmin } from "./UniversityAdminContext";
import { StatusChip, Textarea } from "./ui";
import { getCampusProgramRequests, reviewCampusProgramRequest } from "../../admissions/api";
import { formatDay } from "../../admissions/constants";

const STAGE = {
  pending: ["pending", "Waiting for You"], forwarded: ["forwarded", "With Super Admin"],
  approved: ["verified", "Approved"], rejected: ["rejected", "Rejected"],
};

export default function CampusRequestsTab() {
  const { addToast, refetch } = useUniversityAdmin();
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  const [rejecting, setRejecting] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const { ok, data } = await getCampusProgramRequests();
    if (ok) { setRequests(data); setError(""); } else setError(data.message);
  }, []);
  useEffect(() => { load(); }, [load]);

  const review = async (id, action) => {
    setBusy(id);
    const { ok, data } = await reviewCampusProgramRequest(id, action, reason);
    setBusy("");
    addToast(data.message, ok ? "success" : "error");
    if (ok) { setRejecting(""); setReason(""); refetch(); }
    load();
  };

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!requests) return <p className="text-sm text-slate-500">Loading requests…</p>;
  if (!requests.length) return <p className="text-sm text-slate-600">No campus has requested a program yet.</p>;
  return (
    <ul className="space-y-4">
      {requests.map((r) => {
        const [status, label] = STAGE[r.stage];
        const note = r.rejection_note || r.rejection_reason;
        return (
          <li key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-800">{r.program_name}</h3>
                <p className="text-sm text-slate-600 mt-0.5">{r.level}, requested by {r.campus_name} on {formatDay(r.submitted_at)}</p>
              </div>
              <StatusChip status={status} label={label} />
            </div>
            {r.justification && <p className="text-sm text-slate-600 mt-3 whitespace-pre-line break-words">{r.justification}</p>}
            {r.stage === "rejected" && note && <p className="text-sm text-red-700 mt-3">Reason: {note}</p>}
            {r.stage === "pending" && (rejecting === r.id ? (
              <div className="mt-4">
                <Textarea label="Reason for rejection" aria-label="Reason for rejection" rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="flex gap-3 mt-3">
                  <button type="button" disabled={!reason.trim() || busy === r.id} onClick={() => review(r.id, "reject")} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold">Reject Request</button>
                  <button type="button" onClick={() => { setRejecting(""); setReason(""); }} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex gap-3 mt-4">
                <button type="button" disabled={busy === r.id} onClick={() => review(r.id, "approve")} className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold">Approve</button>
                <button type="button" onClick={() => { setRejecting(r.id); setReason(""); }} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50">Reject</button>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
