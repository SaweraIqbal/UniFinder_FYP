/**
 * admin.js — API functions used exclusively by admin dashboard components.
 * Auth-flow functions (login, signup, verification submission) remain in
 * features/auth/api/verification.js.
 */
import { API, authHeaders } from "../../../shared/api/client";

export async function adminListUniversities({ q = "", type = "", profile_status = "", scope = "approved", claimed = "", page = 1, limit = 25 } = {}) {
  const params = new URLSearchParams();
  if (q)              params.set("q", q);
  if (type)           params.set("type", type);
  if (profile_status) params.set("profile_status", profile_status);
  if (scope)          params.set("scope", scope);
  if (claimed !== "") params.set("claimed", claimed);
  params.set("page", String(page));
  params.set("limit", String(limit));
  const res = await fetch(`${API}/api/admin/universities?${params}`, { headers: authHeaders() });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

export async function adminListPrograms({ university_id = "", level = "", status = "", q = "", page = 1, limit = 25 } = {}) {
  const params = new URLSearchParams();
  if (university_id) params.set("university_id", university_id);
  if (level)         params.set("level", level);
  if (status)        params.set("status", status);
  if (q)             params.set("q", q);
  params.set("page", String(page));
  params.set("limit", String(limit));
  const res = await fetch(`${API}/api/admin/programs?${params}`, { headers: authHeaders() });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

export async function adminListProgramRequests({ status = "pending", page = 1, limit = 25 } = {}) {
  const params = new URLSearchParams({ status, page: String(page), limit: String(limit) });
  const res = await fetch(`${API}/api/admin/program-requests?${params}`, { headers: authHeaders() });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

export async function adminApproveProgramRequest(id) {
  const res = await fetch(`${API}/api/admin/program-requests/${id}/approve`, {
    method: "PUT",
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json() };
}

export async function adminRejectProgramRequest(id, reason) {
  const res = await fetch(`${API}/api/admin/program-requests/${id}/reject`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  return { ok: res.ok, data: await res.json() };
}

export async function adminListActivity({ university_id = "", page = 1, limit = 25 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (university_id) params.set("university_id", university_id);
  const res = await fetch(`${API}/api/admin/activity?${params}`, { headers: authHeaders() });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

export async function adminListCampusRegistrations({ status = "", q = "", page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) params.set("status", status);
  if (q)      params.set("q", q);
  const res = await fetch(`${API}/api/admin/campus-registrations?${params}`, { headers: authHeaders(), cache: "no-store" });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

export async function adminUpdateCampusRegistrationStatus(id, body) {
  const res = await fetch(`${API}/api/admin/campus-registrations/${id}/status`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status, data: await res.json() };
}
