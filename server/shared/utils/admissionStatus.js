// Single server-side rule for admission status.
// Keep in sync with client/src/shared/utils/admissionStatus.js
export const CLOSING_SOON_DAYS = 14;
const OVERRIDES = {
  open: "open", closing_soon: "closing_soon", closed: "closed", not_open: "closed",
  upcoming: "upcoming", unknown: "unknown",
};

const pad = (n) => String(n).padStart(2, "0");
export const localDay = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayOf = (value) => {
  if (!value) return "";
  const day = value instanceof Date ? localDay(value) : String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== "0000-00-00" ? day : "";
};

/** open | closing_soon | upcoming | closed | unknown. The closing day itself is still open. */
export const getAdmissionStatus = (campus, now = new Date()) => {
  const override = OVERRIDES[campus?.admission_status_override];
  if (override) return override;
  const open = dayOf(campus?.admission_open);
  const close = dayOf(campus?.admission_close);
  if (!open || !close) return "unknown";
  const today = localDay(now);
  if (today < open) return "upcoming";
  if (today > close) return "closed";
  const daysLeft = Math.round((Date.parse(close) - Date.parse(today)) / 86400000);
  return daysLeft <= CLOSING_SOON_DAYS ? "closing_soon" : "open";
};

export const canApplyNow = (campus, now) =>
  !["closed", "upcoming"].includes(getAdmissionStatus(campus, now));
