/**
 * CampusRegisterPage.jsx  —  /campus/register
 *
 * Sections A–D: campus affiliation, identity, verification, and declaration.
 * Map picker removed. Phone accepts 03XXXXXXXXX or +923XXXXXXXXX.
 * Universities fetched live from GET /api/universities/approved.
 * Submit → POST /api/campus-registrations (FormData + optional PDF).
 * Resubmit → POST /api/campus-registrations/:id/resubmit.
 * Server 400 field errors mapped directly onto form fields.
 * Server 409 duplicate shown under University select.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate }  from "react-router-dom";
import { Check, ChevronDown, Search, X, AlertTriangle, Loader2, MapPin } from "lucide-react";
import { toast }        from "react-toastify";

import CampusRegShell              from "../components/CampusRegShell";
import UploadTile                  from "../components/UploadTile";
import { useCampusRegistration }   from "../CampusRegistrationContext";
import { API, authHeaders }        from "../../../shared/api/client";
import { CAMPUS_TYPES, PROVINCES, DESIGNATIONS } from "../constants";
import GoogleMapPicker             from "../../../shared/components/GoogleMapPicker";
import GoogleMapPreview            from "../../../shared/components/GoogleMapPreview";

const PHONE_RE_LOCAL = /^03\d{9}$/;
const PHONE_RE_INTL  = /^\+923\d{9}$/;
const EMAIL_RE       = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidPhone(raw) {
  const s = (raw || "").replace(/[\s\-()]/g, "");
  return PHONE_RE_LOCAL.test(s) || PHONE_RE_INTL.test(s);
}
function phonePreview(raw) {
  const s = (raw || "").replace(/[\s\-()]/g, "");
  if (PHONE_RE_LOCAL.test(s)) return `+92${s.slice(1)}`;
  if (PHONE_RE_INTL.test(s))  return s;
  return null;
}

function Label({ children, required }) {
  return (
    <label className="block text-xs font-medium text-slate-600 mb-1">
      {children}
      {required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
  );
}
function FieldErr({ msg }) {
  if (!msg) return null;
  return (
    <p className="mt-1 text-xs text-red-500 flex items-center gap-1">
      <span className="w-1 h-1 rounded-full bg-red-500 shrink-0" />
      {msg}
    </p>
  );
}
const inputCls = (err) =>
  `w-full border rounded-lg px-3 py-2 text-sm text-slate-700 placeholder-slate-400 bg-white
   transition-colors focus:outline-none focus:ring-2 focus:ring-orange-300
   ${err ? "border-red-400" : "border-gray-200 focus:border-orange-500"}`;
const selectCls = (err) =>
  `w-full border rounded-lg px-3 py-2 text-sm text-slate-700 bg-white
   transition-colors focus:outline-none focus:ring-2 focus:ring-orange-300
   ${err ? "border-red-400" : "border-gray-200 focus:border-orange-500"}`;

function Section({ letter, title, children }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div className="flex items-center gap-2.5 mb-5">
        <span className="w-6 h-6 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {letter}
        </span>
        <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function UniversitySelect({ value, onChange, error }) {
  const [open, setOpen]       = useState(false);
  const [query, setQuery]     = useState("");
  const [unis, setUnis]       = useState(null);
  const [fetching, setFetching] = useState(false);
  const [fetchErr, setFetchErr] = useState(null);
  const containerRef = useRef(null);
  const inputRef     = useRef(null);

  const load = useCallback(async () => {
    setFetching(true);
    setFetchErr(null);
    try {
      const res = await fetch(`${API}/api/universities/approved`);
      if (!res.ok) throw new Error("Could not load universities.");
      const data = await res.json();
      setUnis(Array.isArray(data) ? data : []);
    } catch (e) {
      setFetchErr(e.message);
    } finally {
      setFetching(false);
    }
  }, []);

  const handleOpen = () => {
    setOpen((o) => !o);
    if (unis === null && !fetching) load();
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  useEffect(() => {
    const h = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const selected = (unis || []).find((u) => u.id === value);
  const filtered = (unis || []).filter(
    (u) =>
      u.name.toLowerCase().includes(query.toLowerCase()) ||
      (u.city || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleOpen}
        className={`w-full flex items-center justify-between border rounded-lg px-3 py-2 text-sm bg-white
          transition-colors focus:outline-none focus:ring-2 focus:ring-orange-300
          ${error ? "border-red-400" : "border-gray-200 hover:border-orange-400"}`}
      >
        {selected
          ? <span className="text-slate-700 text-left truncate">{selected.name}</span>
          : <span className="text-slate-400">Select a university…</span>}
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute z-30 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">

          <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              placeholder="Search universities…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 text-sm outline-none placeholder-slate-400 text-slate-700"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="text-slate-400 hover:text-slate-600">
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <ul className="max-h-56 overflow-y-auto py-1">
            {fetching && (

              [1, 2, 3].map((n) => (
                <li key={n} className="px-4 py-3 flex flex-col gap-1.5 animate-pulse">
                  <div className="h-3.5 bg-gray-100 rounded w-3/4" />
                  <div className="h-2.5 bg-gray-100 rounded w-1/3" />
                </li>
              ))
            )}

            {fetchErr && (
              <li className="px-4 py-3 text-sm text-red-500 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {fetchErr}
                <button
                  type="button"
                  onClick={load}
                  className="ml-auto text-xs text-orange-600 hover:underline font-medium"
                >
                  Retry
                </button>
              </li>
            )}

            {!fetching && !fetchErr && unis !== null && unis.length === 0 && (
              <li className="px-4 py-4 text-sm text-slate-400 text-center">
                No approved universities available yet. Please check back later.
              </li>
            )}

            {!fetching && !fetchErr && filtered.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => { onChange(u.id, u.name); setOpen(false); setQuery(""); }}
                  className={`w-full text-left px-4 py-2.5 hover:bg-orange-50 transition-colors
                    ${u.id === value ? "bg-orange-50" : ""}`}
                >
                  <p className="text-sm font-medium text-slate-800">{u.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {u.sector} · {u.city}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          <div className="px-4 py-2.5 border-t border-gray-100">
            <p className="text-xs text-slate-400">
              Only approved universities are listed. University not listed? It must
              register on UniFinder first.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function buildForm(prefill) {
  return {
    universityId:   prefill?.universityId   || "",
    campusType:     prefill?.campusType     || "",
    officialName:   prefill?.officialName   || "",
    province:       prefill?.province       || "Punjab",
    city:           prefill?.city           || "",
    address:        prefill?.address        || "",
    lat:            prefill?.lat != null ? String(prefill.lat) : "",
    lng:            prefill?.lng != null ? String(prefill.lng) : "",
    registrantName: prefill?.registrantName || "",
    designation:    prefill?.designation    || "",
    phone:          prefill?.phone          || "",
    officialEmail:  prefill?.officialEmail  || "",
    document:       prefill?.document       || null,
    declaration:    false,
  };
}

function validate(f) {
  const e = {};
  if (!f.universityId)                   e.universityId   = "Please select a university.";
  if (!f.campusType)                     e.campusType     = "Please select a campus type.";
  if (!f.officialName.trim())            e.officialName   = "Campus name is required.";
  if (f.officialName.trim().length < 3)  e.officialName   = "Must be at least 3 characters.";
  if (!f.province)                       e.province       = "Please select a province.";
  if (!f.city.trim())                    e.city           = "City is required.";
  if (!f.registrantName.trim())          e.registrantName = "Full name is required.";
  if (f.registrantName.trim().length < 3) e.registrantName = "Must be at least 3 characters.";
  if (!f.designation)                    e.designation    = "Please select a designation.";
  if (!f.phone.trim())                   e.phone          = "Contact number is required.";
  else if (!isValidPhone(f.phone))       e.phone          = "Enter a valid number: 03XXXXXXXXX or +92 3XX XXXXXXX";
  if (f.officialEmail.trim() && !EMAIL_RE.test(f.officialEmail.trim()))
                                         e.officialEmail  = "Enter a valid email address.";
  if (!f.declaration)                    e.declaration    = "You must confirm the declaration.";
  return e;
}

const FIELD_ORDER = [
  "universityId","campusType","officialName","province","city",
  "registrantName","designation","phone","officialEmail",
  "declaration",
];

export default function CampusRegisterPage() {
  const navigate = useNavigate();
  const { registration, status, refresh, STATUSES } = useCampusRegistration();

  const isResubmission =
    status === STATUSES.REJECTED || status === STATUSES.RESUBMISSION_REQUESTED;

  const [form,       setForm]       = useState(() => buildForm(isResubmission ? registration : null));
  const [errors,     setErrors]     = useState({});
  const [touched,    setTouched]    = useState({});
  const [dupError,   setDupError]   = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedUniName, setSelectedUniName] = useState(registration?.universityName || "");

  const fieldRefs = useRef({});
  const reg       = (name) => (el) => { if (el) fieldRefs.current[name] = el; };

  useEffect(() => {
    if (isResubmission && registration) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Load saved registration values into the form.
      setForm(buildForm(registration));
      setSelectedUniName(registration.universityName || "");
    }
  }, [isResubmission, registration]);

  const set = (field) => (val) => {
    setForm((f) => ({ ...f, [field]: val }));
    setTouched((t) => ({ ...t, [field]: true }));
    setErrors((e) => { const n = { ...e }; delete n[field]; return n; });
    if (field === "universityId" || field === "city") setDupError("");
  };
  const setE  = (field) => (e) => set(field)(e.target.value);
  const blur  = (field) => () => {
    if (!touched[field]) return;
    const errs = validate(form);
    setErrors((prev) => ({ ...prev, [field]: errs[field] }));
  };

  const preview = isValidPhone(form.phone) ? phonePreview(form.phone) : null;

  // We store the name separately once chosen so it survives dropdown close
  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    setTouched(FIELD_ORDER.reduce((a, k) => { a[k] = true; return a; }, {}));

    if (Object.keys(errs).length) {
      for (const key of FIELD_ORDER) {
        if (errs[key] && fieldRefs.current[key]) {
          fieldRefs.current[key].scrollIntoView({ behavior: "smooth", block: "center" });
          fieldRefs.current[key].focus?.();
          break;
        }
      }
      return;
    }

    setSubmitting(true);
    setDupError("");

    try {

      const fd = new FormData();
      fd.append("universityId",    form.universityId);
      fd.append("campusType",      form.campusType);
      fd.append("officialName",    form.officialName.trim());
      fd.append("province",        form.province);
      fd.append("city",            form.city.trim());
      fd.append("address",         form.address.trim());
      if (form.lat) fd.append("lat", form.lat);
      if (form.lng) fd.append("lng", form.lng);
      fd.append("registrantName",  form.registrantName.trim());
      fd.append("designation",     form.designation);
      fd.append("phone",           form.phone.trim());
      fd.append("officialEmail",   form.officialEmail.trim());
      fd.append("declarationAccepted", "true");
      if (form.document?._file) {

        fd.append("document", form.document._file);
      }
      const isResub  = isResubmission && registration?.id;
      const endpoint = isResub
        ? `${API}/api/campus-registrations/${registration.id}/resubmit`
        : `${API}/api/campus-registrations`;

      const res = await fetch(endpoint, {
        method:  "POST",
        headers: authHeaders(),
        body:    fd,
      });

      const body = await res.json().catch(() => ({}));

      if (res.status === 400) {

        const serverErrors = body.errors || {};
        setErrors(serverErrors);
        const firstKey = FIELD_ORDER.find((k) => serverErrors[k]);
        if (firstKey && fieldRefs.current[firstKey]) {
          fieldRefs.current[firstKey].scrollIntoView({ behavior: "smooth", block: "center" });
          fieldRefs.current[firstKey].focus?.();
        }
        return;
      }

      if (res.status === 409) {
        setDupError(body.message || "A registration for this university in this city already exists.");
        fieldRefs.current.universityId?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      if (!res.ok) {
        toast.error(body.message || "Something went wrong. Try again.");
        return;
      }

      toast.success(isResub ? "Request resubmitted successfully." : "Request submitted successfully.");
      await refresh();
      navigate("/campus/registration-status");
    } catch {
      toast.error("Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const requiredDocs = registration?.resubmission?.requiredDocs || [];

  return (
    <CampusRegShell>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">

        {isResubmission && (
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 mt-1.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800">
                {status === STATUSES.RESUBMISSION_REQUESTED
                  ? "Resubmission requested by University Admin — please provide:"
                  : "Your request was rejected. Correct the issues below and resubmit."}
              </p>
              {requiredDocs.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {requiredDocs.map((d) => (
                    <li key={d} className="text-sm text-amber-700 flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-amber-500 shrink-0" />
                      {d}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm px-6 py-5">
          <h2 className="text-lg font-semibold text-slate-800">
            {isResubmission ? "Update & Resubmit Campus Request" : "Register a Campus"}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Choose the university and your campus details. The request goes to that
            university's admin for approval.
          </p>
        </div>

        <Section letter="A" title="Campus Affiliation">
          <div ref={reg("universityId")}>
            <Label required>University</Label>
            <UniversitySelect
              value={form.universityId}
              onChange={(id, name) => { set("universityId")(id); setSelectedUniName(name); setDupError(""); }}
              error={!!(errors.universityId && touched.universityId)}
            />
            {dupError
              ? <p className="mt-1.5 text-xs text-red-500 flex items-start gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />{dupError}
                </p>
              : <FieldErr msg={touched.universityId ? errors.universityId : ""} />}
          </div>

          <div ref={reg("campusType")}>
            <Label required>Campus Type</Label>
            <select
              value={form.campusType}
              onChange={setE("campusType")}
              onBlur={blur("campusType")}
              className={selectCls(touched.campusType && errors.campusType)}
            >
              <option value="">Select campus type…</option>
              {CAMPUS_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
            {touched.campusType && <FieldErr msg={errors.campusType} />}
          </div>
        </Section>

        <Section letter="B" title="Campus Identity & Location">
          <div ref={reg("officialName")}>
            <Label required>Official Campus Name</Label>
            <input
              type="text"
              value={form.officialName}
              onChange={setE("officialName")}
              onBlur={blur("officialName")}
              placeholder="As per HEC records"
              className={inputCls(touched.officialName && errors.officialName)}
            />
            <p className="mt-1 text-xs text-slate-400">Must match the HEC recognized campuses list.</p>
            {touched.officialName && <FieldErr msg={errors.officialName} />}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div ref={reg("province")}>
              <Label required>Province</Label>
              <select
                value={form.province}
                onChange={setE("province")}
                onBlur={blur("province")}
                className={selectCls(touched.province && errors.province)}
              >
                <option value="">Select province…</option>
                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              </select>
              {touched.province && <FieldErr msg={errors.province} />}
            </div>
            <div ref={reg("city")}>
              <Label required>City</Label>
              <input
                type="text"
                value={form.city}
                onChange={setE("city")}
                onBlur={blur("city")}
                placeholder="e.g. Lahore"
                className={inputCls(touched.city && errors.city)}
              />
              {touched.city && <FieldErr msg={errors.city} />}
            </div>
          </div>

          <div>
            <Label>Full Address</Label>
            <textarea
              value={form.address}
              onChange={setE("address")}
              rows={2}
              placeholder="Street, area, city, province"
              className={`${inputCls(false)} resize-y`}
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <div>
                <Label>Campus Coordinates &amp; Map</Label>
                <p className="text-[11px] text-slate-400">
                  Pick the campus location pin on Google Maps or input coordinates manually.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-orange-600 transition-colors"
              >
                <MapPin size={13} />
                {form.lat && form.lng ? "Adjust map pin" : "Pick on Google Maps"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 mb-1 block">Latitude</span>
                <input
                  type="number"
                  step="any"
                  value={form.lat}
                  onChange={setE("lat")}
                  placeholder="e.g. 31.5204"
                  className={inputCls(false)}
                />
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 mb-1 block">Longitude</span>
                <input
                  type="number"
                  step="any"
                  value={form.lng}
                  onChange={setE("lng")}
                  placeholder="e.g. 74.3587"
                  className={inputCls(false)}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <GoogleMapPreview
                lat={form.lat}
                lng={form.lng}
                query={form.lat && form.lng ? "" : [form.officialName, form.address, form.city, form.province].filter(Boolean).join(", ")}
                title={form.officialName ? `${form.officialName} map` : "Campus map preview"}
                className="w-full h-48"
              />
              <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-t border-slate-100 text-xs text-slate-500">
                <span>
                  {form.lat && form.lng
                    ? `✓ Coordinates pinned: ${parseFloat(form.lat).toFixed(4)}, ${parseFloat(form.lng).toFixed(4)}`
                    : [form.city, form.province].filter(Boolean).join(", ") || "Location preview on map"}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="font-semibold text-orange-600 hover:text-orange-700"
                >
                  {form.lat && form.lng ? "Change pin" : "Open Map Picker"}
                </button>
              </div>
            </div>
          </div>
        </Section>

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

        <Section letter="C" title="Verification Details">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div ref={reg("registrantName")}>
              <Label required>Registrant Full Name</Label>
              <input
                type="text"
                value={form.registrantName}
                onChange={setE("registrantName")}
                onBlur={blur("registrantName")}
                placeholder="Your full name"
                className={inputCls(touched.registrantName && errors.registrantName)}
              />
              {touched.registrantName && <FieldErr msg={errors.registrantName} />}
            </div>
            <div ref={reg("designation")}>
              <Label required>Designation</Label>
              <select
                value={form.designation}
                onChange={setE("designation")}
                onBlur={blur("designation")}
                className={selectCls(touched.designation && errors.designation)}
              >
                <option value="">Select designation…</option>
                {DESIGNATIONS.map((d) => <option key={d}>{d}</option>)}
              </select>
              {touched.designation && <FieldErr msg={errors.designation} />}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div ref={reg("phone")}>
              <Label required>Contact Number</Label>
              <input
                type="tel"
                value={form.phone}
                onChange={setE("phone")}
                onBlur={blur("phone")}
                placeholder="+92 3XX XXXXXXX"
                className={inputCls(touched.phone && errors.phone)}
              />
              <p className="mt-1 text-xs text-slate-400">+92 3XX XXXXXXX</p>
              {touched.phone && errors.phone
                ? <FieldErr msg={errors.phone} />
                : touched.phone && preview && (
                    <p className="mt-1 text-xs text-green-600">Will be saved as {preview}</p>
                  )}
            </div>
            <div ref={reg("officialEmail")}>
              <Label>Official Email <span className="text-slate-400 font-normal">(optional)</span></Label>
              <input
                type="email"
                value={form.officialEmail}
                onChange={setE("officialEmail")}
                onBlur={blur("officialEmail")}
                placeholder="campus@university.edu.pk"
                className={inputCls(touched.officialEmail && errors.officialEmail)}
              />
              {touched.officialEmail && <FieldErr msg={errors.officialEmail} />}
            </div>
          </div>

          <div>
            <Label>
              Supporting Document{" "}
              <span className="text-slate-400 font-normal">
                {isResubmission ? "" : "(optional)"}
              </span>
            </Label>

            <UploadTile
              label="HEC Campus Recognition Letter OR University Authorization / NOC"
              hint="PDF only · max 10 MB · Optional, but speeds up verification"
              file={form.document}
              onChange={set("document")}
              highlight={status === STATUSES.RESUBMISSION_REQUESTED}
            />
          </div>
        </Section>

        <Section letter="D" title="Declaration">
          <div ref={reg("declaration")}>
            <label className="flex items-start gap-3 cursor-pointer group">
              <div className="relative mt-0.5 shrink-0">
                <input
                  type="checkbox"
                  checked={form.declaration}
                  onChange={(e) => {
                    set("declaration")(e.target.checked);
                    setTouched((t) => ({ ...t, declaration: true }));
                  }}
                  className="sr-only"
                />
                <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors
                  ${form.declaration
                    ? "bg-orange-500 border-orange-500"
                    : "bg-white border-gray-300 group-hover:border-orange-400"}`}
                >
                  {form.declaration && (
                    <Check className="w-3 h-3" strokeWidth={2} color="white" />
                  )}
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                I certify that I am authorized by{" "}
                <span className="font-semibold text-slate-800">
                  {selectedUniName || "[selected university]"}
                </span>{" "}
                to register this campus, and the information provided matches official records.
                False information may lead to permanent rejection.
              </p>
            </label>
            {touched.declaration && <FieldErr msg={errors.declaration} />}
          </div>
        </Section>

        <div className="sticky bottom-0 bg-white border-t border-gray-200 -mx-6 px-6 py-3
                        flex items-center justify-between z-10">
          <p className="text-xs text-slate-400 hidden sm:block">
            All fields marked <span className="text-red-500">*</span> are required.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600
                       active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed
                       text-white font-semibold text-sm px-6 py-2.5 rounded-xl
                       transition-all duration-150 focus:outline-none focus:ring-2
                       focus:ring-orange-400 focus:ring-offset-2 ml-auto"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting…
              </>
            ) : isResubmission ? "Resubmit Request" : "Submit Request"}
          </button>
        </div>
      </form>
    </CampusRegShell>
  );
}
