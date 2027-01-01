import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getMyApplication, myDocumentPath } from "../api";
import { formatDay } from "../constants";
import ApplicationSummary, { ApplicantPhoto } from "../components/ApplicationSummary";

export default function PrintApplicationPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getMyApplication(id).then((res) => { if (alive) { if (res.ok) setData(res.data); else setError(res.data.message); } });
    return () => { alive = false; };
  }, [id]);

  if (error) return <p role="alert" className="p-8 text-sm text-red-600">{error}</p>;
  if (!data) return <p className="p-8 text-sm text-slate-500">Loading form…</p>;
  const { application, campus, documents } = data;
  const photo = documents.find((d) => d.doc_key === "photo");
  const draft = application.status === "draft";
  return (
    <main className="bg-gray-50 print:bg-white min-h-screen">
      <style>{"@page { size: A4; margin: 14mm; }"}</style>
      <div className="max-w-3xl mx-auto px-5 py-8 print:p-0 print:max-w-none">
        <div className="flex items-center justify-between gap-4 mb-6 print:hidden">
          <Link to={draft ? "/applications" : `/applications/${id}`} className="text-sm font-semibold text-slate-600 hover:text-orange-600">← Back</Link>
          <button type="button" onClick={() => window.print()} className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold">Print or Save as PDF</button>
        </div>
        <header className="flex items-start justify-between gap-5 mb-5">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-900">Admission Form</h1>
            <p className="text-base text-slate-800 mt-1">{campus.university_name}</p>
            <p className="text-sm text-slate-700">{campus.name}</p>
            <p className="text-sm text-slate-700 mt-2">{draft ? "Not submitted online" : `Reference ${application.reference_no}, submitted ${formatDay(application.submitted_at)}`}</p>
          </div>
          <ApplicantPhoto path={photo && myDocumentPath(id, photo.id)} className="w-28 h-32" />
        </header>
        <ApplicationSummary application={application} campus={campus} email={data.email} form={data.form} documents={documents} documentPath={(docId) => myDocumentPath(id, docId)} />
        <section className="mt-6 bg-white rounded-2xl border border-slate-200 p-5 print:border-0 print:p-0 break-inside-avoid">
          <h3 className="text-base font-semibold text-slate-800">Declaration</h3>
          <p className="text-sm text-slate-700 mt-2">I declare that the information and documents given in this form are true. I understand that wrong information can cancel my admission.</p>
          <div className="grid grid-cols-2 gap-12 mt-14">
            {["Applicant's signature and date", "Father / Guardian's signature and date"].map((label) => <p key={label} className="border-t border-slate-500 pt-2 text-sm text-slate-700">{label}</p>)}
          </div>
        </section>
      </div>
    </main>
  );
}
