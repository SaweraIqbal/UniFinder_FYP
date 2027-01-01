// Single client-side rule for admission status (homepage, university page,
// comparison, campus page and the campus admin preview).
// Keep in sync with server/shared/utils/admissionStatus.js
const CLOSING_SOON_DAYS = 14;
const OVERRIDES = {
  open: "open", closing_soon: "closing_soon", closed: "closed", not_open: "closed",
  upcoming: "upcoming", unknown: "unknown",
};
export const ADMISSION_STATUS_LABEL = {
  open: "Open", closing_soon: "Closing Soon", upcoming: "Opening Soon", closed: "Closed", unknown: "Unknown",
};

const pad = (n) => String(n).padStart(2, "0");
const localDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayOf = (value) => {
  const day = value ? String(value).slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== "0000-00-00" ? day : "";
};

/**
 * { type: open | closing_soon | upcoming | closed | unknown, daysLeft }
 * daysLeft is only set when the dates decide. The closing day itself is still open.
 */
export function getAdmissionStatus(campus, now = new Date()) {
  const override = OVERRIDES[campus?.admission_status_override];
  if (override) return { type: override, daysLeft: null };
  const open = dayOf(campus?.admission_open);
  const close = dayOf(campus?.admission_close);
  if (!open || !close) return { type: "unknown", daysLeft: null };
  const today = localDay(now);
  if (today < open) return { type: "upcoming", daysLeft: null };
  if (today > close) return { type: "closed", daysLeft: null };
  const daysLeft = Math.round((Date.parse(close) - Date.parse(today)) / 86400000);
  return { type: daysLeft <= CLOSING_SOON_DAYS ? "closing_soon" : "open", daysLeft };
}
