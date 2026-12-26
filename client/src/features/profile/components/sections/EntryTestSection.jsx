/**
 * EntryTestSection
 *
 * Dynamic requirements per target level:
 *   ADP   → Optional (auto-complete; shows all test types)
 *   BS    → Requires ≥1 test from UG_TEST_TYPES (MDCAT, ECAT, LAT, NET, NAT, SAT …)
 *   MS    → Requires ≥1 test from GRAD_TEST_TYPES (GAT General, HAT …)
 *   MPhil → Same as MS
 *   PhD   → Requires ≥1 test from PHD_TEST_TYPES (GAT Subject, GRE …)
 *
 * The dropdown always shows only the test types relevant to the current level.
 * The section reports itself complete via isTestSectionComplete().
 */
import { useState, useEffect } from "react";
import { toast } from "react-toastify";
import SectionCard from "../SectionCard";
import RepeatableRecordEditor from "../RepeatableRecordEditor";
import UploadDropzone from "../UploadDropzone";
import StatusChip from "../StatusChip";
import DatePicker from "../DatePicker";
import {
  fetchTestScores,
  createTestScore,
  updateTestScore as apiUpdate,
  deleteTestScore as apiDelete,
} from "../../api/studentProfile";
import {
  TEST_POLICY,
  getTestTypesForLevel,
  isTestSectionComplete,
  TEST_HINTS,
} from "../../config/profileRequirements";

// ── Helper components ─────────────────────────────────────────────────────────
const Field = ({ label, error, required, children }) => (
  <div>
    <label className="block text-xs font-medium text-slate-600 mb-1">
      {label}{required && <span className="text-orange-500 ml-0.5">*</span>}
    </label>
    {children}
    {error && <p className="mt-0.5 text-xs text-red-600">{error}</p>}
  </div>
);

const TinyInput = ({ error, ...props }) => (
  <input
    {...props}
    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs text-slate-800
      focus:outline-none focus:ring-2 focus:ring-orange-300
      ${error ? "border-red-300 bg-red-50" : "border-slate-200"}`}
  />
);

// ── Form ──────────────────────────────────────────────────────────────────────
function TestForm({ draft, onChange, errors, targetLevel }) {
  // Show only test types relevant to this level; "Other" always present
  const levelTypes = getTestTypesForLevel(targetLevel);

  const isOther   = draft.test_type === "Other";
  const isUnknown = draft.test_type && !levelTypes.includes(draft.test_type);
  const hint      = TEST_HINTS[draft.test_type];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Test Type" required error={errors?.test_type}>
        <select
          value={draft.test_type || ""}
          onChange={(e) => onChange({ test_type: e.target.value, test_name: "" })}
          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs text-slate-800
            focus:outline-none focus:ring-2 focus:ring-orange-300
            ${errors?.test_type ? "border-red-300" : "border-slate-200"}`}
        >
          <option value="">Select test type</option>
          {levelTypes.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
          {/* Keep existing saved values that may not be in the current level group */}
          {isUnknown && (
            <option value={draft.test_type}>{draft.test_type} (saved)</option>
          )}
        </select>
      </Field>

      {isOther && (
        <Field label="Test Name" required error={errors?.test_name}>
          <TinyInput
            value={draft.test_name || ""}
            error={errors?.test_name}
            onChange={(e) => onChange({ test_name: e.target.value })}
            placeholder="Enter test name"
          />
        </Field>
      )}

      <Field label="Score" error={errors?.score}>
        <TinyInput
          type="number"
          step="0.01"
          value={draft.score ?? ""}
          error={errors?.score}
          onChange={(e) => onChange({ score: e.target.value })}
          placeholder="e.g. 1200"
        />
      </Field>

      <Field label="Percentile (optional)">
        <TinyInput
          type="number"
          step="0.1"
          min="0"
          max="100"
          value={draft.percentile ?? ""}
          onChange={(e) => onChange({ percentile: e.target.value })}
          placeholder="e.g. 85.5"
        />
      </Field>

      <Field label="Test Date" error={errors?.test_date}>
        <DatePicker
          value={draft.test_date || ""}
          error={errors?.test_date}
          onChange={(iso) => onChange({ test_date: iso })}
        />
      </Field>

      <Field label="Validity / Expiry Date (optional)">
        <DatePicker
          value={draft.expiry_date || ""}
          onChange={(iso) => onChange({ expiry_date: iso })}
        />
      </Field>

      {hint && (
        <div className="sm:col-span-2 text-xs text-blue-600 bg-blue-50 px-3 py-2 rounded-lg border border-blue-100">
          ℹ {hint}
        </div>
      )}

      <div className="sm:col-span-2">
        <UploadDropzone
          label="Score Card (optional)"
          docType="scorecard"
          currentUrl={draft.scorecard_url}
          onUploaded={(url) => onChange({ scorecard_url: url })}
          onDelete={() => onChange({ scorecard_url: "" })}
        />
      </div>
    </div>
  );
}

// ── Card (read-only row) ──────────────────────────────────────────────────────
function TestCard({ record, onEdit, onDelete }) {
  const isExpired = record.expiry_date && new Date(record.expiry_date) < new Date();
  const name      = record.test_name || record.test_type;

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-slate-800">{name}</span>
          {isExpired
            ? <StatusChip variant="expired" label="Expired" />
            : <StatusChip variant="uploaded" label="Valid" />}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Score: {record.score ?? "—"}
          {record.percentile != null ? ` · ${record.percentile}%ile` : ""}
          {record.test_date  ? ` · ${new Date(record.test_date).toLocaleDateString("en-PK")}` : ""}
          {record.expiry_date ? ` · Expires ${new Date(record.expiry_date).toLocaleDateString("en-PK")}` : ""}
        </p>
      </div>
      <div className="flex gap-2 flex-shrink-0">
        {onEdit   && <button type="button" onClick={onEdit}   className="text-xs text-orange-500 hover:text-orange-700">Edit</button>}
        {onDelete && <button type="button" onClick={onDelete} className="text-xs text-red-400 hover:text-red-600">Delete</button>}
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function EntryTestSection({ targetLevel, onSaved, onEditChange }) {
  const [scores,    setScores]    = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [savedOk,   setSavedOk]   = useState(false);

  useEffect(() => {
    fetchTestScores().then(({ ok, data }) => { if (ok) setScores(data); });
  }, []);

  const policy      = TEST_POLICY[targetLevel] || { required: false };
  const isComplete  = isTestSectionComplete(scores, targetLevel);
  const allowedTypes = getTestTypesForLevel(targetLevel);

  // Count how many saved scores actually satisfy this level
  const validCount = policy.required
    ? scores.filter((s) => allowedTypes.includes(s.test_type)).length
    : scores.length;

  const helperText = !policy.required
    ? "Entry tests are optional for ADP. Add any scores you have."
    : `Requires at least 1 valid test score for ${targetLevel}: ${allowedTypes.slice(0, 4).join(", ")}${allowedTypes.length > 4 ? ", …" : ""}.`;

  // ── Validation before submit ──────────────────────────────────────────────
  const validateDraft = (draft) => {
    const errs = {};
    if (!draft.test_type) errs.test_type = "Select a test type";
    if (draft.test_type === "Other" && !draft.test_name?.trim()) errs.test_name = "Enter the test name";
    return errs;
  };

  const handleAdd = async (draft) => {
    const errs = validateDraft(draft);
    if (Object.keys(errs).length) throw { fieldErrors: errs };
    const { ok, data } = await createTestScore(draft);
    if (!ok) { toast.error(data?.message || "Save failed"); throw data; }
    setScores((p) => [...p, data]);
    setSavedOk(true); setTimeout(() => setSavedOk(false), 4000);
    onSaved?.();
  };

  const handleUpdate = async (id, draft) => {
    const errs = validateDraft(draft);
    if (Object.keys(errs).length) throw { fieldErrors: errs };
    const { ok, data } = await apiUpdate(id, draft);
    if (!ok) { toast.error(data?.message || "Save failed"); throw data; }
    setScores((p) => p.map((r) => r.id === id ? data : r));
    setSavedOk(true); setTimeout(() => setSavedOk(false), 4000);
    onSaved?.();
  };

  const handleDelete = async (id) => {
    const { ok, data } = await apiDelete(id);
    if (!ok) { toast.error(data?.message || "Delete failed"); return; }
    setScores((p) => p.filter((r) => r.id !== id));
    onSaved?.();
  };

  return (
    <SectionCard
      id="tests"
      title="Entry Test & Exam Scores"
      helperText={helperText}
      isComplete={isComplete}
      isEditing={isEditing}
      savedOk={savedOk}
      onEdit={() => setIsEditing(true)}
      onSave={() => setIsEditing(false)}
      onCancel={() => setIsEditing(false)}
      onEditChange={onEditChange}
    >
      {/* Requirement banner — only shown when required + not yet met */}
      {policy.required && !isComplete && (
        <div className="mb-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
          <span className="font-semibold">Required for {targetLevel}:</span>{" "}
          Add at least 1 test from: {allowedTypes.join(", ")}.
        </div>
      )}

      {/* Valid count badge when partially complete */}
      {policy.required && scores.length > 0 && (
        <div className={`mb-3 text-xs font-medium ${isComplete ? "text-green-600" : "text-amber-600"}`}>
          {isComplete
            ? `✓ ${validCount} valid test score${validCount !== 1 ? "s" : ""} added for ${targetLevel}`
            : `${validCount} of 1 required test score${validCount !== 1 ? "s" : ""} added for ${targetLevel}`}
        </div>
      )}

      <RepeatableRecordEditor
        records={scores}
        isEditing={isEditing}
        addLabel="Add test score"
        renderCard={(rec, actions) => (
          <TestCard record={rec} onEdit={actions.onEdit} onDelete={actions.onDelete} />
        )}
        renderForm={(draft, onChange, errors) => (
          <TestForm draft={draft} onChange={onChange} errors={errors} targetLevel={targetLevel} />
        )}
        onAdd={handleAdd}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
        emptyState="No test scores added yet."
      />
    </SectionCard>
  );
}
