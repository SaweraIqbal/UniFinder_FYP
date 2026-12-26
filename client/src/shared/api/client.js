export const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const authHeaders = () => {
  const token = sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};
export const fileUrl = (p) => {
  if (!p) return null;

  const url = new URL(p, `${API}/`);
  const apiUrl = new URL(API);
  if (
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    !["localhost", "127.0.0.1"].includes(apiUrl.hostname)
  ) {
    url.protocol = apiUrl.protocol;
    url.host = apiUrl.host;
  }
  return url.toString();
};

export async function signup(payload) {
  const res = await fetch(`${API}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function resendVerificationEmail(email) {
  const res = await fetch(`${API}/api/auth/resend-verification`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function login(email, password) {
  const res = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function reportMissingUniversity(payload) {
  const res = await fetch(`${API}/api/contact/university-not-found`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
