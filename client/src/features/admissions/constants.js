import {
  BadgeCheck, Banknote, CircleDot, ClipboardList, FileCheck2, ListOrdered, MailOpen, MessagesSquare, PencilLine,
  Users, Wallet,
} from "lucide-react";

// Ids must match server/features/admissions/admissionRules.js
export const STEP_TYPES = [
  { id: "application",           label: "Application",           Icon: ClipboardList },
  { id: "application_fee",       label: "Application Fee",       Icon: Banknote },
  { id: "entry_test",            label: "Entry Test",            Icon: PencilLine },
  { id: "interview",             label: "Interview",             Icon: MessagesSquare },
  { id: "merit_list",            label: "Merit List",            Icon: ListOrdered },
  { id: "document_verification", label: "Document Verification", Icon: FileCheck2 },
  { id: "offer_letter",          label: "Offer Letter",          Icon: MailOpen },
  { id: "fee_submission",        label: "Fee Submission",        Icon: Wallet },
  { id: "admission_confirmed",   label: "Admission Confirmed",   Icon: BadgeCheck },
  { id: "orientation",           label: "Orientation",           Icon: Users },
  { id: "other",                 label: "Other",                 Icon: CircleDot },
];
export const stepType = (id) => STEP_TYPES.find((t) => t.id === id) || STEP_TYPES[STEP_TYPES.length - 1];
export const STEP_LEVELS = { ADP: "ADP", UG: "Undergraduate", MS_MPhil: "MS / MPhil", PhD: "PhD", Diploma: "Diploma" };
export const APPLICATION_MODES = { online: "Online", physical: "Physical (in person)", both: "Online or physical" };
export const MAX_STEPS = 20;
export const STEP_STATES = {
  pending:   { label: "Pending",   className: "bg-slate-100 text-slate-700" },
  scheduled: { label: "Scheduled", className: "bg-blue-50 text-blue-700" },
  completed: { label: "Completed", className: "bg-green-50 text-green-700" },
  failed:    { label: "Not cleared", className: "bg-red-50 text-red-700" },
  skipped:   { label: "Not needed", className: "bg-slate-100 text-slate-600" },
};

export const APPLICATION_STATUS = {
  draft:             { label: "Draft",             className: "bg-slate-100 text-slate-700" },
  submitted:         { label: "Submitted",         className: "bg-blue-50 text-blue-700" },
  under_review:      { label: "Under Review",      className: "bg-amber-50 text-amber-800" },
  changes_requested: { label: "Changes Requested", className: "bg-orange-100 text-orange-800" },
  shortlisted:       { label: "Shortlisted",       className: "bg-violet-50 text-violet-700" },
  waitlisted:        { label: "Waiting List",      className: "bg-indigo-50 text-indigo-700" },
  accepted:          { label: "Accepted",          className: "bg-green-50 text-green-700" },
  rejected:          { label: "Rejected",          className: "bg-red-50 text-red-700" },
  withdrawn:         { label: "Withdrawn",         className: "bg-slate-100 text-slate-600" },
};
export const WITHDRAWABLE = ["submitted", "under_review", "changes_requested", "shortlisted", "waitlisted"];

export const SEAT_CATEGORIES = {
  open_merit: "Open Merit", hafiz_quran: "Hafiz-e-Quran", sports: "Sports", disability: "Disability", other_quota: "Other Quota",
};
export const QUALIFICATIONS = {
  Matric: "Matric / O-Level", Intermediate: "Intermediate / A-Level", Bachelor: "Bachelor's Degree", MS_MPhil: "MS / MPhil",
};
const LEVEL_GROUP = { ADP: "ADP", Undergraduate: "UG", MS: "MS_MPhil", MPhil: "MS_MPhil", PhD: "PhD", Diploma: "Diploma" };
export const levelGroup = (level) => LEVEL_GROUP[level] || "UG";

export const stepsForLevel = (steps, group) => (steps || []).filter((s) => !s.applies_to?.length || s.applies_to.includes(group));
export const applicationMode = (steps, group) =>
  stepsForLevel(steps, group).find((s) => s.step_type === "application")?.application_mode || "online";

export const formatDay = (value) => {
  if (!value) return "";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
};
export const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
};
export const formatRange = (start, end) =>
  start && end && start !== end ? `${formatDay(start)} to ${formatDay(end)}` : formatDay(start || end);

export const percentageOf = (record) => {
  const [got, total] = record.score_type === "cgpa" ? [record.cgpa, record.cgpa_scale] : [record.marks_obtained, record.marks_total];
  const value = (Number(got) / Number(total)) * 100;
  return got !== "" && Number(total) > 0 && Number.isFinite(value) && value <= 100 ? value.toFixed(2) : "";
};
export const programLabel = (program) => {
  const name = program?.name || program?.details?.original_name || "";
  const degree = program?.degree_type || "";
  return degree && name && !name.toLowerCase().startsWith(degree.toLowerCase()) ? `${degree} ${name}` : name;
};
