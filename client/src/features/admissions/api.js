import { API, authHeaders } from "../../shared/api/client";

async function request(path, { method = "GET", body, form } = {}) {
  try {
    const res = await fetch(`${API}/api${path}`, {
      method,
      headers: { ...authHeaders(), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
    });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, data: { message: "Could not reach the server. Please check your connection." } };
  }
}
const enc = encodeURIComponent;

// Procedure
export const getAdmissionProcedure = (campusId) => request(`/campuses/${enc(campusId)}/admission-procedure`);
export const getMyAdmissionSteps = () => request("/universities/me/admission-steps");
export const saveMyAdmissionSteps = (steps) => request("/universities/me/admission-steps", { method: "PUT", body: { steps } });
export const getApplicationCounts = (intake = "") => request(`/universities/me/application-counts${intake ? `?intake=${enc(intake)}` : ""}`);

// Campus program requests (university review)
export const getCampusProgramRequests = () => request("/universities/me/campus-program-requests");
export const reviewCampusProgramRequest = (id, action, reason) =>
  request(`/universities/me/campus-program-requests/${enc(id)}`, { method: "PUT", body: { action, reason } });

// Student
const mine = (id = "") => `/student/applications${id ? `/${enc(id)}` : ""}`;
export const getMyApplications = () => request(mine());
export const startApplication = (campus_program_id) => request(mine(), { method: "POST", body: { campus_program_id } });
export const getMyApplication = (id) => request(mine(id));
export const saveDraft = (id, form) => request(mine(id), { method: "PUT", body: { form } });
export const deleteDraft = (id) => request(mine(id), { method: "DELETE" });
export const submitApplication = (id, body) => request(`${mine(id)}/submit`, { method: "POST", body });
export const withdrawApplication = (id) => request(`${mine(id)}/withdraw`, { method: "POST" });
export const uploadDocument = (id, docKey, file) => {
  const form = new FormData();
  form.append("doc_key", docKey);
  form.append("file", file);
  return request(`${mine(id)}/documents`, { method: "POST", form });
};
export const deleteDocument = (id, docId) => request(`${mine(id)}/documents/${enc(docId)}`, { method: "DELETE" });
export const myDocumentPath = (id, docId) => `${mine(id)}/documents/${enc(docId)}`;

// Campus admin
const campus = (campusId) => `/campus/${enc(campusId)}/applications`;
export const getApplicants = (campusId, filters = {}) => {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return request(`${campus(campusId)}?${params}`);
};
export const getApplicantsByMarks = (campusId, program) => request(`${campus(campusId)}/marks?program=${enc(program)}`);
export const getApplicant = (campusId, id) => request(`${campus(campusId)}/${enc(id)}`);
export const changeApplicationStatus = (campusId, id, status, note) =>
  request(`${campus(campusId)}/${enc(id)}/status`, { method: "PATCH", body: { status, note } });
export const updateApplicationStep = (campusId, id, stepId, body) =>
  request(`${campus(campusId)}/${enc(id)}/steps/${enc(stepId)}`, { method: "PATCH", body });
export const applicantDocumentPath = (campusId, id, docId) => `${campus(campusId)}/${enc(id)}/documents/${enc(docId)}`;

// Private files need the login token, so they are fetched and shown from memory.
export async function fetchFileUrl(path) {
  const res = await fetch(`${API}/api${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("File not available");
  return URL.createObjectURL(await res.blob());
}
export async function openFile(path) {
  // The tab is opened first, because browsers block a window opened after waiting.
  const tab = window.open("", "_blank");
  try {
    const url = await fetchFileUrl(path);
    if (tab) tab.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch {
    tab?.close();
    return false;
  }
}
