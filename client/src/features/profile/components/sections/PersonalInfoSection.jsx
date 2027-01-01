/**
 * PersonalInfoSection
 * Required for all levels. Masks CNIC and mobile after save.
 */
import { useState } from "react";
import { toast } from "react-toastify";
import { MapPin } from "lucide-react";
import SectionCard from "../SectionCard";
import UploadDropzone from "../UploadDropzone";
import DatePicker from "../DatePicker";
import { fetchProfileForEdit, saveProfile, uploadAvatar } from "../../api/studentProfile";
import {
  PERSONAL_REQUIRED_FIELDS,
  PERSONAL_FIELD_LABELS,
} from "../../config/profileRequirements";
import { fileUrl } from "../../../../shared/api/client";
import { useAuth } from "../../../auth/AuthContext.jsx";
import GoogleMapPicker from "../../../../shared/components/GoogleMapPicker";
import GoogleMapPreview from "../../../../shared/components/GoogleMapPreview";

const PAKISTAN_PROVINCES = [
  "Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan",
  "Islamabad Capital Territory", "Azad Kashmir", "Gilgit-Baltistan",
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const Field = ({ label, error, required, children }) => (
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-1">
      {label}
      {required && <span className="text-orange-500 ml-0.5">*</span>}
    </label>
    {children}
    {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
  </div>
);

const Input = ({ error, ...props }) => (
  <input
    {...props}
    className={`w-full px-3 py-2 rounded-xl border text-sm text-slate-800
      focus:outline-none focus:ring-2 focus:ring-orange-300 transition
      ${error ? "border-red-300 bg-red-50" : "border-slate-200 bg-white"}
      disabled:bg-slate-50 disabled:text-slate-400`}
  />
);

export default function PersonalInfoSection({ profile, onProfileSaved, onEditChange }) {
  const { updateUser } = useAuth();
  const [isEditing,    setIsEditing]    = useState(false);
  const [isSaving,     setIsSaving]     = useState(false);
  const [savedOk,      setSavedOk]      = useState(false);
  const [fetchingEdit, setFetchingEdit] = useState(false);
  const [form,         setForm]         = useState({});
  const [errors,       setErrors]       = useState({});
  const [pickerOpen,   setPickerOpen]   = useState(false);
  const [today] = useState(() => new Date());

  /** Build a form object from any profile-shaped data source */
  const buildForm = (src) => ({
    full_name:         src.full_name         || "",
    father_name:       src.father_name       || "",
    dob:               src.dob ? src.dob.split("T")[0] : "",
    gender:            src.gender            || "",
    cnic:              src.cnic              || "",
    mobile:            src.mobile            || "",
    nationality:       src.nationality       || "Pakistani",
    domicile_province: src.domicile_province || "",
    domicile_district: src.domicile_district || "",
    city:              src.city              || "",
    address:           src.address           || "",
    lat:               src.lat               || "",
    lng:               src.lng               || "",
    religion:          src.religion          || "",
    blood_group:       src.blood_group       || "",
    disability_notes:  src.disability_notes  || "",
    guardian_contact:  src.guardian_contact  || "",
    whatsapp:          src.whatsapp          || "",
    father_cnic:       src.father_cnic       || "",
    father_occupation: src.father_occupation || "",
    mailing_address:   src.mailing_address   || "",
    photo_url:         src.photo_url         || "",
    cnic_doc_url:      src.cnic_doc_url      || "",
    username:          src.username          || "",
  });

  const startEdit = async () => {
    setErrors({});

    // Step 1 — open the form immediately using whatever data is already in memory.
    // The read-only view already has this data so the user sees something instantly.
    if (profile) {
      setForm(buildForm(profile));
    }
    setIsEditing(true);

    // Step 2 — fetch the unmasked version in the background to replace CNIC/mobile
    // placeholders (XXXXX-XXXXXXX-8 → real value).
    setFetchingEdit(true);
    try {
      const { ok, data } = await fetchProfileForEdit();
      if (ok && data) {
        setForm(buildForm(data));
      }
    } catch {
      // Network error — masked values stay; user can still edit all other fields.
    } finally {
      setFetchingEdit(false);
    }
  };

  const cancel = () => { setIsEditing(false); setErrors({}); };

  const set = (k, v) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrors((p) => { const n = { ...p }; delete n[k]; return n; });
  };

  // Derive age from DOB for display — never sent to server
  const derivedAge = form.dob
    ? Math.floor((today.getTime() - new Date(form.dob)) / (365.25 * 24 * 3600 * 1000))
    : null;

  const validate = () => {
    const errs = {};
    if (!form.full_name?.trim()) errs.full_name = "Required";
    if (!form.father_name?.trim()) errs.father_name = "Required";
    if (!form.dob) errs.dob = "Required";
    else if (derivedAge < 10 || derivedAge > 70) errs.dob = "Date of birth seems invalid";
    if (!form.gender) errs.gender = "Required";
    if (!form.cnic?.trim()) {
      errs.cnic = "Required";
    } else {
      const cnicClean = form.cnic.replace(/-/g, "");
      if (!/^\d{13}$/.test(cnicClean)) errs.cnic = "Format: 12345-1234567-1";
    }
    if (!form.mobile?.trim()) {
      errs.mobile = "Required";
    } else {
      const mob = form.mobile.replace(/[-\s]/g, "");
      if (!/^03\d{9}$/.test(mob)) errs.mobile = "Format: 03XX-XXXXXXX";
    }
    if (!form.nationality?.trim())       errs.nationality       = "Required";
    if (!form.domicile_province?.trim()) errs.domicile_province = "Required";
    if (!form.domicile_district?.trim()) errs.domicile_district = "Required";
    if (!form.address?.trim())           errs.address           = "Required";
    if (!form.city?.trim())              errs.city              = "Required";
    if (form.father_cnic && !form.father_cnic.startsWith("X") && !/^\d{13}$/.test(form.father_cnic.replace(/-/g, ""))) errs.father_cnic = "Format: 12345-1234567-1";
    return errs;
  };

  const handleSave = async () => {
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setIsSaving(true);
    try {
      const { ok, data } = await saveProfile(form);
      if (!ok) {
        toast.error(data?.message || "Save failed");
        return;
      }
      setIsEditing(false);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 4000);
      onProfileSaved?.();
    } catch {
      toast.error("Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Avatar upload — uses the dedicated /upload/avatar endpoint so the file
   * lands in /uploads/students/{id}/avatar/ (publicly served, no auth header needed).
   * Also syncs the navbar via AuthContext.
   */
  const handlePhotoUploaded = (url) => {
    set("photo_url", url);
    updateUser({ avatar: fileUrl(url) });
  };

  // ── Upload function passed to the photo UploadDropzone ───────────────────
  // Wraps uploadAvatar to match the (file, docType, onProgress) signature
  const avatarUploadFn = (file, _docType, onProgress) => uploadAvatar(file, onProgress);

  // Check completeness from displayed (masked) profile
  const isComplete = PERSONAL_REQUIRED_FIELDS.every((f) => Boolean(profile?.[f]));

  return (
    <SectionCard
      id="personal"
      title="Personal Information"
      helperText="Your details as they appear on your CNIC. Required fields are marked with an orange asterisk."
      isComplete={isComplete}
      isEditing={isEditing}
      isSaving={isSaving || fetchingEdit}
      savedOk={savedOk}
      onEdit={startEdit}
      onSave={handleSave}
      onCancel={cancel}
      onEditChange={onEditChange}
    >
      {isEditing ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Row 1 */}
          <Field label={PERSONAL_FIELD_LABELS.full_name} required error={errors.full_name}>
            <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)}
              placeholder="As on CNIC" error={errors.full_name} />
          </Field>
          <Field label={PERSONAL_FIELD_LABELS.father_name} required error={errors.father_name}>
            <Input value={form.father_name} onChange={(e) => set("father_name", e.target.value)}
              placeholder="Father / Guardian name" error={errors.father_name} />
          </Field>

          {/* Row 2 */}
          <Field label={PERSONAL_FIELD_LABELS.dob} required error={errors.dob}>
            <DatePicker
              value={form.dob}
              onChange={(iso) => set("dob", iso)}
              error={errors.dob}
              max={new Date().toISOString().split("T")[0]}
              disablePast={false}
            />
            {derivedAge !== null && !errors.dob && (
              <p className="mt-0.5 text-xs text-slate-400">Age: {derivedAge}</p>
            )}
          </Field>
          <Field label={PERSONAL_FIELD_LABELS.gender} required error={errors.gender}>
            <select value={form.gender} onChange={(e) => set("gender", e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border text-sm text-slate-800
                focus:outline-none focus:ring-2 focus:ring-orange-300
                ${errors.gender ? "border-red-300" : "border-slate-200"}`}>
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </Field>

          {/* Row 3 */}
          <Field label={PERSONAL_FIELD_LABELS.cnic} required error={errors.cnic}>
            <div className="relative">
              <Input
                value={form.cnic}
                onChange={(e) => set("cnic", e.target.value)}
                placeholder="12345-1234567-1"
                error={errors.cnic}
                disabled={fetchingEdit}
              />
              {fetchingEdit && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <svg className="w-3.5 h-3.5 animate-spin text-slate-400" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                  </svg>
                </span>
              )}
            </div>
          </Field>
          <Field label={PERSONAL_FIELD_LABELS.mobile} required error={errors.mobile}>
            <div className="relative">
              <Input
                value={form.mobile}
                onChange={(e) => set("mobile", e.target.value)}
                placeholder="03XX-XXXXXXX"
                error={errors.mobile}
                disabled={fetchingEdit}
              />
              {fetchingEdit && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <svg className="w-3.5 h-3.5 animate-spin text-slate-400" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                  </svg>
                </span>
              )}
            </div>
          </Field>

          {/* Row 4 */}
          <Field label={PERSONAL_FIELD_LABELS.nationality} required error={errors.nationality}>
            <Input value={form.nationality} onChange={(e) => set("nationality", e.target.value)}
              error={errors.nationality} />
          </Field>
          <Field label={PERSONAL_FIELD_LABELS.domicile_province} required error={errors.domicile_province}>
            <select value={form.domicile_province} onChange={(e) => set("domicile_province", e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border text-sm text-slate-800
                focus:outline-none focus:ring-2 focus:ring-orange-300
                ${errors.domicile_province ? "border-red-300" : "border-slate-200"}`}>
              <option value="">Select province</option>
              {PAKISTAN_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>

          {/* Row 5 */}
          <Field label={PERSONAL_FIELD_LABELS.domicile_district} required error={errors.domicile_district}>
            <Input value={form.domicile_district} onChange={(e) => set("domicile_district", e.target.value)}
              placeholder="District" error={errors.domicile_district} />
          </Field>
          <Field label={PERSONAL_FIELD_LABELS.city} required error={errors.city}>
            <Input value={form.city} onChange={(e) => set("city", e.target.value)}
              placeholder="Current city" error={errors.city} />
          </Field>

          {/* Optional: used to fill the admission form */}
          <Field label="Father's CNIC (optional)" error={errors.father_cnic}>
            <Input value={form.father_cnic} onChange={(e) => set("father_cnic", e.target.value)}
              placeholder="12345-1234567-1" error={errors.father_cnic} disabled={fetchingEdit} />
          </Field>
          <Field label="Father's Occupation (optional)">
            <Input value={form.father_occupation} onChange={(e) => set("father_occupation", e.target.value)} />
          </Field>
          <Field label="WhatsApp Number (optional)">
            <Input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
          </Field>
          <Field label="Mailing Address (optional)">
            <Input value={form.mailing_address} onChange={(e) => set("mailing_address", e.target.value)}
              placeholder="If different from permanent address" />
          </Field>

          {/* Full-width address & Map Pin */}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">
                {PERSONAL_FIELD_LABELS.address} <span className="text-orange-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors"
              >
                <MapPin size={12} /> {form.lat && form.lng ? "Adjust map pin" : "Pin location on map"}
              </button>
            </div>
            <textarea
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              rows={2}
              placeholder="Permanent address"
              className={`w-full px-3 py-2 rounded-xl border text-sm text-slate-800
                focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none
                ${errors.address ? "border-red-300 bg-red-50" : "border-slate-200"}`}
            />
            {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}

            {(form.address || (form.lat && form.lng)) && (
              <div className="mt-2.5 rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <GoogleMapPreview
                  lat={form.lat}
                  lng={form.lng}
                  query={form.lat && form.lng ? "" : [form.address, form.city, form.domicile_province].filter(Boolean).join(", ")}
                  title="Permanent Address Map"
                  className="w-full h-36"
                />
                <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-50 border-t border-slate-100 text-xs text-slate-500">
                  <span>
                    {form.lat && form.lng
                      ? `✓ Pinned coordinates: ${parseFloat(form.lat).toFixed(4)}, ${parseFloat(form.lng).toFixed(4)}`
                      : [form.city, form.domicile_province].filter(Boolean).join(", ") || "Location on map"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="font-semibold text-orange-600 hover:text-orange-700"
                  >
                    Change pin
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Optional fields */}
          <Field label="Religion (optional)">
            <Input value={form.religion} onChange={(e) => set("religion", e.target.value)} placeholder="e.g. Islam" />
          </Field>
          <Field label="Blood Group (optional)">
            <select value={form.blood_group} onChange={(e) => set("blood_group", e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800
                focus:outline-none focus:ring-2 focus:ring-orange-300">
              <option value="">Select</option>
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>

          <div className="sm:col-span-2">
            <Field label="Disability / Special Needs (optional)">
              <Input value={form.disability_notes}
                onChange={(e) => set("disability_notes", e.target.value)}
                placeholder="Leave blank if not applicable" />
            </Field>
          </div>

          <Field label="Guardian Contact Number (optional)">
            <Input value={form.guardian_contact}
              onChange={(e) => set("guardian_contact", e.target.value)}
              placeholder="03XX-XXXXXXX" />
          </Field>

          {/* Uploads */}
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <UploadDropzone
              label="Profile Photo"
              accept=".jpg,.jpeg,.png,.webp"
              docType="photo"
              required
              uploadFn={avatarUploadFn}
              currentUrl={form.photo_url}
              onUploaded={(url) => handlePhotoUploaded(url)}
              onDelete={() => set("photo_url", "")}
            />
            <UploadDropzone
              label="CNIC / B-Form Copy"
              accept=".pdf,.jpg,.jpeg,.png"
              docType="cnic_doc"
              required
              currentUrl={form.cnic_doc_url}
              onUploaded={(url) => set("cnic_doc_url", url)}
              onDelete={() => set("cnic_doc_url", "")}
            />
          </div>
        </div>
      ) : (
        /* Read-only view */
        <div className="space-y-4">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {[
              ["Full Name",         profile?.full_name],
              ["Father / Guardian", profile?.father_name],
              ["Date of Birth",     profile?.dob ? new Date(profile.dob).toLocaleDateString("en-PK") : null],
              ["Gender",            profile?.gender],
              ["CNIC",              profile?.cnic],
              ["Mobile",            profile?.mobile],
              ["Nationality",       profile?.nationality],
              ["Province",          profile?.domicile_province],
              ["District",          profile?.domicile_district],
              ["City",              profile?.city],
              ["Address",           profile?.address],
              ["Religion",          profile?.religion],
              ["Blood Group",       profile?.blood_group],
            ].map(([label, val]) => val ? (
              <div key={label}>
                <dt className="text-xs text-slate-400 font-medium">{label}</dt>
                <dd className="text-slate-700 mt-0.5">{val}</dd>
              </div>
            ) : null)}
          </dl>

          {(profile?.address || profile?.city || profile?.lat) && (
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Address Location Map</span>
                <a
                  href={profile?.lat && profile?.lng
                    ? `https://www.google.com/maps?q=${profile.lat},${profile.lng}`
                    : `https://www.google.com/maps/search/${encodeURIComponent([profile?.address, profile?.city, "Pakistan"].filter(Boolean).join(" "))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
                >
                  View on Google Maps ↗
                </a>
              </div>
              <div className="rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <GoogleMapPreview
                  lat={profile?.lat}
                  lng={profile?.lng}
                  query={profile?.lat && profile?.lng ? "" : [profile?.address, profile?.city, profile?.domicile_province].filter(Boolean).join(", ")}
                  title="Student permanent location map"
                  className="w-full h-40"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {pickerOpen && (
        <GoogleMapPicker
          lat={form.lat}
          lng={form.lng}
          onConfirm={(la, ln) => {
            setForm((f) => ({ ...f, lat: String(la), lng: String(ln) }));
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </SectionCard>
  );
}

