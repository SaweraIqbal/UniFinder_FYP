import { API, authHeaders } from "../../../shared/api/client";

export const CAMPUS_DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1562774053-701939374585?w=1200&auto=format&fit=crop&q=80";

export async function getMyCampusRequest(uid) {
  const res = await fetch(`${API}/api/campus/request/${uid}`, { headers: authHeaders() });
  return res.json().catch(() => ({}));
}
export async function getMyCampus(uid) {
  const res = await fetch(`${API}/api/campus/${uid}/profile`, { headers: authHeaders() });
  return res.json().catch(() => ({}));
}
export async function saveCampus(payload) {
  const res = await fetch(`${API}/api/campus/profile`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function getCampusOverviewStats(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/overview-stats`, {
    headers: authHeaders(),
  });
  return res.json().catch(() => ({}));
}
export async function getCampusActivity(campusId, limit = 10) {
  const res = await fetch(`${API}/api/campus/${campusId}/activity?limit=${limit}`, {
    headers: authHeaders(),
  });
  return res.json().catch(() => ({}));
}

export async function listCampusImages(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/images`);
  return res.json().catch(() => ({}));
}
export async function addCampusImage(formData) {
  const campusId = formData.get("campus_id");
  if (!campusId) throw new Error("Campus ID is required to upload an image");
  const res = await fetch(`${API}/api/campus/${encodeURIComponent(campusId)}/images`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function addCampusImageLink(payload) {
  const res = await fetch(`${API}/api/campus/${encodeURIComponent(payload.campus_id)}/images`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function deleteCampusImage(imageId) {
  const res = await fetch(`${API}/api/campus/images/${imageId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function featureCampusImage(imageId) {
  const res = await fetch(`${API}/api/campus/images/${imageId}/feature`, {
    method: "PUT", headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function listCampusPrograms(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/programs`);
  return res.json().catch(() => ({}));
}

export async function listUniversityApprovedPrograms(universityId) {
  const res = await fetch(`${API}/api/universities/${universityId}/programs/approved`);
  if (!res.ok) return [];
  return res.json().catch(() => ({}));
}
export async function addCampusProgram(payload) {
  const res = await fetch(`${API}/api/campus/programs`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function deleteCampusProgram(id) {
  const res = await fetch(`${API}/api/campus/programs/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function getCampusProgramDetail(id) {
  const res = await fetch(`${API}/api/campus/programs/${id}/detail`, {
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function saveCampusProgramDetail(id, payload) {
  const res = await fetch(`${API}/api/campus/programs/${id}/detail`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function publishCampusProgram(id) {
  const res = await fetch(`${API}/api/campus/programs/${id}/publish`, {
    method: "PUT", headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function unpublishCampusProgram(id) {
  const res = await fetch(`${API}/api/campus/programs/${id}/unpublish`, {
    method: "PUT", headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function listCampusProgramRequests(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/program-requests`, {
    headers: authHeaders(),
  });
  return res.json().catch(() => ({}));
}
export async function submitCampusProgramRequest(payload) {
  const res = await fetch(`${API}/api/campus/program-requests`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function listCampusSocieties(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/societies`, {
    headers: authHeaders(),
  });
  return res.json().catch(() => ({}));
}
export async function addCampusSociety(campusId, payload) {
  const res = await fetch(`${API}/api/campus/${campusId}/societies`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function updateCampusSociety(id, payload) {
  const res = await fetch(`${API}/api/campus/societies/${id}`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function deleteCampusSociety(id) {
  const res = await fetch(`${API}/api/campus/societies/${id}`, {
    method: "DELETE", headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function getCampusFacilities(campusId) {
  const res = await fetch(`${API}/api/campus/${campusId}/facilities`, {
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}
export async function saveCampusFacilities(campusId, payload) {
  const res = await fetch(`${API}/api/campus/${campusId}/facilities`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function getCampusDetail(id) {
  const res = await fetch(`${API}/api/campuses/${id}`);
  if (!res.ok) return null;
  return res.json().catch(() => ({}));
}

/**
 * getCampusFilterOptions — returns distinct province + city pairs from live campuses.
 * Used by the homepage filter sidebar so it never needs a hardcoded city list.
 */
export async function getCampusFilterOptions() {
  const res = await fetch(`${API}/api/campuses/filter-options`);
  if (!res.ok) return { provinces: [] };
  return res.json().catch(() => ({}));
}

// ── Campus Hostel Management ─────────────────────────────────────────────────

export async function listCampusHostels(campusId) {
  const res = await fetch(`${API}/api/campus/${encodeURIComponent(campusId)}/hostels`, {
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function addCampusHostel(campusId, formData) {
  const res = await fetch(`${API}/api/campus/${encodeURIComponent(campusId)}/hostels`, {
    method: "POST",
    headers: authHeaders(),   // no Content-Type — multipart handled by FormData
    body: formData,
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function updateCampusHostel(hostelId, payload) {
  const res = await fetch(`${API}/api/campus/hostels/${encodeURIComponent(hostelId)}`, {
    method: "PUT",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function deleteCampusHostel(hostelId) {
  const res = await fetch(`${API}/api/campus/hostels/${encodeURIComponent(hostelId)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function setHostelAvailability(campusId, hostel_available) {
  const res = await fetch(
    `${API}/api/campus/${encodeURIComponent(campusId)}/hostel-availability`,
    {
      method: "PUT",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ hostel_available }),
    }
  );
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export async function deleteCampusHostelPhoto(hostelId, photoId) {
  const res = await fetch(
    `${API}/api/campus/hostels/${encodeURIComponent(hostelId)}/photos/${encodeURIComponent(photoId)}`,
    { method: "DELETE", headers: authHeaders() }
  );
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

/**
 * compareCampuses — fetch full detail for 2-3 campuses in one round-trip.
 * @param {string[]} ids - array of 2 or 3 campus IDs
 * @returns {Promise<object[]>} array of campus detail objects
 */
export async function compareCampuses(ids = []) {
  const qs = ids.join(",");
  const res = await fetch(`${API}/api/campuses/compare?ids=${encodeURIComponent(qs)}`);
  if (!res.ok) throw new Error(`Compare fetch failed: ${res.status}`);
  return res.json().catch(() => ({}));
}
