// Pure rules for the admission procedure and application statuses (no database access).

export const STEP_LEVELS = ["ADP", "UG", "MS_MPhil", "PhD", "Diploma"];
export const STEP_TYPES = [
  "application", "application_fee", "entry_test", "interview", "merit_list", "document_verification",
  "offer_letter", "fee_submission", "admission_confirmed", "orientation", "other",
];
export const APPLICATION_MODES = ["online", "physical", "both"];
export const MAX_STEPS = 20;

const LEVEL_GROUP = {
  ADP: "ADP", Undergraduate: "UG", MS: "MS_MPhil", MPhil: "MS_MPhil", PhD: "PhD", Diploma: "Diploma",
};
const PROFILE_LEVEL = { ADP: "ADP", Undergraduate: "BS", Diploma: "BS", MS: "MS", MPhil: "MPhil", PhD: "PhD" };
/** programs.level -> level used by procedure steps */
export const levelGroup = (level) => LEVEL_GROUP[level] || "UG";
/** programs.level -> target level used by the student profile rules */
export const profileLevel = (level) => PROFILE_LEVEL[level] || "BS";

export const parseJson = (value, fallback) => {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
};

// ── Procedure ────────────────────────────────────────────────────────────────

const levelsOf = (step) => {
  const levels = parseJson(step.applies_to, []);
  return Array.isArray(levels) && levels.length ? levels : STEP_LEVELS;
};
export const stepsForLevel = (steps, group) => steps.filter((s) => levelsOf(s).includes(group));
/** online is the default when the university has not published an application step */
export const applicationMode = (steps, group) =>
  stepsForLevel(steps, group).find((s) => s.step_type === "application")?.application_mode || "online";

export const isRealDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const text = (value) => (typeof value === "string" ? value.trim() : "");

/** Validates the university admin's list. Returns { steps } or { error }. */
export const cleanSteps = (input) => {
  if (!Array.isArray(input)) return { error: "steps must be a list." };
  if (input.length > MAX_STEPS) return { error: `You can add up to ${MAX_STEPS} steps.` };

  const steps = [];
  const applicationLevels = new Set();
  for (const [index, raw] of input.entries()) {
    const label = `Step ${index + 1}`;
    const type = raw?.step_type;
    const title = text(raw?.title);
    const description = text(raw?.description);
    const venue = text(raw?.venue);
    const feeInstructions = text(raw?.fee_instructions);
    const start = raw?.start_date || null;
    const end = raw?.end_date || null;

    if (!STEP_TYPES.includes(type)) return { error: `${label}: choose a valid step type.` };
    if (!title) return { error: `${label}: title is required.` };
    if (title.length > 150) return { error: `${label}: title must be 150 characters or less.` };
    if (description.length > 2000) return { error: `${label}: details must be 2000 characters or less.` };
    if (venue.length > 255) return { error: `${label}: venue must be 255 characters or less.` };
    if (feeInstructions.length > 1000) return { error: `${label}: payment instructions must be 1000 characters or less.` };
    if ((start && !isRealDate(start)) || (end && !isRealDate(end))) return { error: `${label}: date is not valid.` };
    if (start && end && end < start) return { error: `${label}: end date cannot be before the start date.` };

    const given = Array.isArray(raw?.applies_to) ? [...new Set(raw.applies_to)] : [];
    if (given.some((l) => !STEP_LEVELS.includes(l))) return { error: `${label}: choose valid levels.` };
    const appliesTo = given.length === STEP_LEVELS.length ? [] : given;

    if (type === "application") {
      if (!APPLICATION_MODES.includes(raw?.application_mode)) {
        return { error: `${label}: choose online, physical or both.` };
      }
      for (const level of appliesTo.length ? appliesTo : STEP_LEVELS) {
        if (applicationLevels.has(level)) {
          return { error: `${label}: each level can have only one Application step.` };
        }
        applicationLevels.add(level);
      }
    }

    const isFee = type === "application_fee";
    let amount = null;
    if (isFee && raw?.fee_amount !== "" && raw?.fee_amount != null) {
      amount = Number(raw.fee_amount);
      if (!Number.isFinite(amount) || amount < 0 || amount > 9999999) return { error: `${label}: fee amount is not valid.` };
    }
    steps.push({
      step_type: type,
      title,
      description: description || null,
      applies_to: appliesTo.length ? appliesTo : null,
      application_mode: type === "application" ? raw.application_mode : null,
      start_date: start,
      end_date: end,
      venue: venue || null,
      fee_amount: amount,
      fee_instructions: isFee ? feeInstructions || null : null,
      receipt_required: isFee && raw?.receipt_required ? 1 : 0,
    });
  }
  return { steps };
};

// ── Application status ───────────────────────────────────────────────────────

const REVIEWABLE = ["submitted", "under_review", "shortlisted", "waitlisted"];
const DECISIONS = ["under_review", "changes_requested", "shortlisted", "waitlisted", "accepted", "rejected"];
const WITHDRAWABLE = [...REVIEWABLE, "changes_requested"];

export const ACTIVE_STATUSES = [...WITHDRAWABLE, "accepted", "rejected"];
export const EDITABLE_STATUSES = ["draft", "changes_requested"];
export const NOTE_REQUIRED = ["rejected", "changes_requested"];

/** The only place that decides who may move an application from one status to another. */
export const canChangeStatus = (role, from, to) => {
  if (from === to) return false;
  if (role === "student") {
    if (to === "submitted") return EDITABLE_STATUSES.includes(from);
    if (to === "withdrawn") return WITHDRAWABLE.includes(from);
    return false;
  }
  if (role === "campus") {
    if (["accepted", "rejected"].includes(from)) return to === "under_review"; // reopen
    return REVIEWABLE.includes(from) && DECISIONS.includes(to);
  }
  return false;
};
export const isReopen = (from, to) => ["accepted", "rejected"].includes(from) && to === "under_review";
export const nextStatuses = (from) => DECISIONS.filter((to) => canChangeStatus("campus", from, to));
