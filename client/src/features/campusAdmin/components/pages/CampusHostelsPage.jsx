/**
 * CampusHostelsPage
 * ─────────────────
 * Campus-admin page for managing hostels that belong to this campus.
 * Features:
 *   • List campus hostels with live distance badge (MapPin) and distance filter
 *   • Add / edit a hostel via a slide-in form
 *   • Client-side coordinate + distance validation mirroring backend rules
 *   • Distance auto-fills from Haversine when coordinates are entered
 *   • Delete a hostel (with confirmation)
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  BedDouble,
  Edit2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  Card,
  ConfirmModal,
  EmptyState,
  FilterChip,
  FormInput,
  FormSelect,
  IconBtn,
  PrimaryBtn,
  SaveButton,
  SecondaryBtn,
  SectionTitle,
  DotPill,
  Toggle,
} from "../ui";
import { useCampusAdmin } from "../CampusAdminContext";
import GoogleMapPicker from "../../../../shared/components/GoogleMapPicker";
import GoogleMapPreview from "../../../../shared/components/GoogleMapPreview";
import {
  addCampusHostel,
  deleteCampusHostel,
  listCampusHostels,
  setHostelAvailability,
  updateCampusHostel,
} from "../../../campus/api/campus";

// ── Haversine (client-side preview only — server always re-validates) ─────────
const toRad = (v) => (v * Math.PI) / 180;
const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const toNum = (v) => {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ── Distance filter chips ─────────────────────────────────────────────────────
const DIST_FILTERS = [
  { id: "all",    label: "All" },
  { id: "under1", label: "< 1 km" },
  { id: "under3", label: "< 3 km" },
  { id: "under5", label: "< 5 km" },
];

const GENDER_OPTIONS = ["Boys", "Girls", "Mixed"];
const TYPE_OPTIONS   = ["Campus Hostel", "Private Hostel", "Affiliated Hostel"];
const STATUS_VARIANT = { live: "success", approved: "success", pending: "pending", rejected: "rejected" };

// ── Empty form template ───────────────────────────────────────────────────────
const EMPTY_FORM = {
  name: "",
  hostel_type: "Campus Hostel",
  gender: "Boys",
  rooms: "",
  rent_min: "",
  walk_dist: "",
  address: "",
  contact: "",
  latitude: "",
  longitude: "",
  distance_km: "",
};

function validateForm(form, campusLat, campusLng) {
  const errs = {};

  if (!form.name.trim()) errs.name = "Hostel name is required.";

  const lat = toNum(form.latitude);
  const lng = toNum(form.longitude);
  const dist = toNum(form.distance_km);

  if (form.latitude !== "" && (lat == null || lat < -90 || lat > 90))
    errs.latitude = "Latitude must be between -90 and 90.";
  if (form.longitude !== "" && (lng == null || lng < -180 || lng > 180))
    errs.longitude = "Longitude must be between -180 and 180.";
  if ((form.latitude !== "") !== (form.longitude !== ""))
    errs.coordinates = "Both latitude and longitude must be entered together.";

  if (dist !== null && (dist < 0 || dist > 5))
    errs.distance_km = "Distance must be between 0 and 5 km.";

  // Client-side proximity check (informational — server enforces it too)
  if (lat != null && lng != null && campusLat != null && campusLng != null) {
    const km = haversineKm(campusLat, campusLng, lat, lng);
    if (km > 5)
      errs.coordinates = `This location is ${km.toFixed(1)} km from campus. Must be within 5 km.`;
  }

  return errs;
}

// ── Distance badge ─────────────────────────────────────────────────────────────
function DistanceBadge({ distKm }) {
  if (distKm == null) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 bg-orange-50 border border-orange-100 rounded-full px-2 py-0.5">
      <MapPin size={10} strokeWidth={2.5} />
      {distKm} km from campus
    </span>
  );
}

// ── Live-distance preview ──────────────────────────────────────────────────────
function CoordPreview({ form, campusLat, campusLng }) {
  const lat  = toNum(form.latitude);
  const lng  = toNum(form.longitude);
  const manualDist = toNum(form.distance_km);

  if (lat == null || lng == null) return null;
  if (campusLat == null || campusLng == null)
    return (
      <p className="text-[11px] text-slate-400 mt-1">
        Campus coordinates not set — distance cannot be previewed.
      </p>
    );

  const km = haversineKm(campusLat, campusLng, lat, lng);
  const tooFar = km > 5;

  return (
    <p className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${tooFar ? "text-red-500" : "text-emerald-600"}`}>
      {tooFar
        ? <><TriangleAlert size={11} strokeWidth={2} /> {km.toFixed(1)} km — exceeds 5 km campus radius</>
        : <><MapPin size={11} strokeWidth={2} /> {km.toFixed(1)} km from campus{manualDist === null ? " (will auto-save)" : ""}</>}
    </p>
  );
}

// ── Add / Edit slide-in form ───────────────────────────────────────────────────
function HostelForm({ hostel, campusLat, campusLng, onSave, onCancel, busy }) {
  const isEdit = !!hostel?.id;

  const [form, setForm] = useState(() =>
    hostel
      ? {
          name:        hostel.name         ?? "",
          hostel_type: hostel.hostel_type  ?? "Campus Hostel",
          gender:      hostel.gender
            ? hostel.gender.charAt(0).toUpperCase() + hostel.gender.slice(1)
            : "Boys",
          rooms:       hostel.rooms        != null ? String(hostel.rooms) : "",
          rent_min:    hostel.rent_min     != null ? String(hostel.rent_min) : "",
          walk_dist:   hostel.walk_dist    ?? "",
          address:     hostel.address      ?? "",
          contact:     hostel.contact      ?? hostel.phone ?? "",
          latitude:    hostel.latitude     != null ? String(hostel.latitude) : "",
          longitude:   hostel.longitude    != null ? String(hostel.longitude) : "",
          distance_km: hostel.distance_km  != null ? String(hostel.distance_km) : "",
        }
      : { ...EMPTY_FORM }
  );
  const [errs, setErrs] = useState({});
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrs((prev) => ({ ...prev, [k]: undefined, coordinates: undefined }));
  };

  const handleSubmit = () => {
    const validation = validateForm(form, campusLat, campusLng);
    if (Object.keys(validation).length) { setErrs(validation); return; }
    onSave(form);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end">
      {/* backdrop */}
      <div className="absolute inset-0 bg-slate-900/40" onClick={onCancel} />

      <div className="relative z-10 h-full w-full max-w-lg bg-white shadow-2xl flex flex-col overflow-hidden">
        {/* header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-slate-800">
            {isEdit ? "Edit Hostel" : "Add Hostel"}
          </h2>
          <IconBtn onClick={onCancel}><X size={16} /></IconBtn>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* Basic info */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">Basic Info</p>
            <div className="space-y-3">
              <FormInput
                label="Hostel Name *"
                value={form.name}
                onChange={set("name")}
                placeholder="e.g. Boys Hostel Block A"
                error={errs.name}
              />
              <div className="grid grid-cols-2 gap-3">
                <FormSelect label="Type" value={form.hostel_type} onChange={set("hostel_type")}>
                  {TYPE_OPTIONS.map((o) => <option key={o}>{o}</option>)}
                </FormSelect>
                <FormSelect label="Gender" value={form.gender} onChange={set("gender")}>
                  {GENDER_OPTIONS.map((o) => <option key={o}>{o}</option>)}
                </FormSelect>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormInput
                  label="Rooms"
                  type="number"
                  min="0"
                  value={form.rooms}
                  onChange={set("rooms")}
                  placeholder="e.g. 50"
                />
                <FormInput
                  label="Min Rent (Rs)"
                  value={form.rent_min}
                  onChange={set("rent_min")}
                  placeholder="e.g. 8000"
                />
              </div>
              <FormInput
                label="Address / Location note"
                value={form.address}
                onChange={set("address")}
                placeholder="e.g. Near Main Gate"
              />
              <FormInput
                label="Walking distance note"
                value={form.walk_dist}
                onChange={set("walk_dist")}
                placeholder="e.g. 5 min walk"
              />
              <FormInput
                label="Contact"
                value={form.contact}
                onChange={set("contact")}
                placeholder="+92 3XX XXXXXXX"
              />
            </div>
          </div>

          {/* GPS + Distance + Map */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                GPS Coordinates &amp; Map
              </p>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors"
              >
                <MapPin size={12} /> Pick on Google Maps
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mb-3">
              Drop a pin on the map or enter coordinates to auto-calculate campus distance.
            </p>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FormInput
                  label="Latitude"
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={set("latitude")}
                  placeholder="-90 to 90"
                  error={errs.latitude}
                />
                <FormInput
                  label="Longitude"
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={set("longitude")}
                  placeholder="-180 to 180"
                  error={errs.longitude}
                />
              </div>

              {errs.coordinates && (
                <p className="text-xs text-red-500">{errs.coordinates}</p>
              )}

              {toNum(form.latitude) != null && toNum(form.longitude) != null && (
                <div className="rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <GoogleMapPreview
                    lat={form.latitude}
                    lng={form.longitude}
                    title={form.name ? `${form.name} location` : "Campus hostel map"}
                    className="w-full h-44"
                  />
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
                    <span>Pin: {toNum(form.latitude).toFixed(5)}, {toNum(form.longitude).toFixed(5)}</span>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="font-medium text-orange-600 hover:text-orange-700"
                    >
                      Change pin
                    </button>
                  </div>
                </div>
              )}

              <CoordPreview form={form} campusLat={campusLat} campusLng={campusLng} />

              <FormInput
                label="Distance from campus (km) — optional"
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={form.distance_km}
                onChange={set("distance_km")}
                placeholder="Leave blank to auto-calculate from coordinates"
                helper="0 – 5 km. Leave blank to let the server calculate it from GPS coordinates."
                error={errs.distance_km}
              />
            </div>
          </div>
        </div>

        {pickerOpen && (
          <GoogleMapPicker
            lat={toNum(form.latitude) != null ? String(form.latitude) : campusLat != null ? String(campusLat) : ""}
            lng={toNum(form.longitude) != null ? String(form.longitude) : campusLng != null ? String(campusLng) : ""}
            onConfirm={(la, ln) => {
              setForm((f) => {
                const updated = { ...f, latitude: String(la), longitude: String(ln) };
                if (campusLat != null && campusLng != null) {
                  const dist = haversineKm(campusLat, campusLng, toNum(la), toNum(ln));
                  if (Number.isFinite(dist)) updated.distance_km = String(Number(dist.toFixed(2)));
                }
                return updated;
              });
              setErrs((prev) => ({ ...prev, latitude: undefined, longitude: undefined, coordinates: undefined }));
              setPickerOpen(false);
            }}
            onClose={() => setPickerOpen(false)}
          />
        )}

        {/* footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-3 bg-white">
          <SecondaryBtn onClick={onCancel} disabled={busy}>Cancel</SecondaryBtn>
          <SaveButton onClick={handleSubmit} busy={busy} saved={false} />
        </div>
      </div>
    </div>
  );
}

// ── Hostel card ────────────────────────────────────────────────────────────────
function HostelCard({ hostel, onEdit, onDelete }) {
  const amenities = Array.isArray(hostel.amenities) ? hostel.amenities : [];
  return (
    <div className="bg-white border border-gray-100 rounded-xl shadow-sm p-4 flex flex-col gap-2 group hover:border-orange-200 hover:shadow-md transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-slate-800 truncate">{hostel.name}</h4>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <DotPill
              variant={STATUS_VARIANT[hostel.status] || "draft"}
              label={hostel.status || "draft"}
            />
            {hostel.gender && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-500 rounded-full px-2 py-0.5">
                {hostel.gender}
              </span>
            )}
            {hostel.hostel_type && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-orange-50 text-orange-500 rounded-full px-2 py-0.5">
                {hostel.hostel_type}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <IconBtn title="Edit hostel" onClick={() => onEdit(hostel)}><Edit2 size={14} /></IconBtn>
          <IconBtn danger title="Delete hostel" onClick={() => onDelete(hostel)}><Trash2 size={14} /></IconBtn>
        </div>
      </div>

      <DistanceBadge distKm={hostel.distance_km != null ? Number(hostel.distance_km) : null} />

      <div className="flex flex-wrap gap-3 text-xs text-slate-500">
        {hostel.rooms != null && (
          <span className="flex items-center gap-1">
            <BedDouble size={12} className="text-slate-400 shrink-0" />
            {hostel.rooms} rooms
          </span>
        )}
        {hostel.rent_min && (
          <span className="flex items-center gap-1">
            <Banknote size={12} className="text-slate-400 shrink-0" />
            Rs {Number(hostel.rent_min).toLocaleString("en-PK")}/mo
          </span>
        )}
        {hostel.address && (
          <span className="flex items-center gap-1">
            <MapPin size={12} className="text-slate-400 shrink-0" />
            {hostel.address}
          </span>
        )}
        {hostel.contact && (
          <span className="flex items-center gap-1">
            <Phone size={12} className="text-slate-400 shrink-0" />
            {hostel.contact}
          </span>
        )}
      </div>

      {amenities.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {amenities.slice(0, 4).map((a, i) => (
            <span key={i} className="text-[10px] bg-gray-50 border border-gray-100 rounded px-1.5 py-0.5 text-slate-500">
              {typeof a === "string" ? a : a?.name}
            </span>
          ))}
          {amenities.length > 4 && (
            <span className="text-[10px] text-orange-500 font-semibold">+{amenities.length - 4}</span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function CampusHostelsPage() {
  const { campus } = useCampusAdmin();
  const campusId = campus?.id;
  const campusLat = toNum(campus?.lat);
  const campusLng = toNum(campus?.lng);

  const [hostels,     setHostels]     = useState([]);
  const [available,   setAvailable]   = useState(true);
  const [loading,     setLoading]     = useState(false);
  const [busy,        setBusy]        = useState(false);
  const [formOpen,    setFormOpen]    = useState(false);
  const [editTarget,  setEditTarget]  = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [distFilter,  setDistFilter]  = useState("all");

  // ── Load ───────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    if (!campusId) return;
    setLoading(true);
    try {
      const { ok, data } = await listCampusHostels(campusId);
      if (!ok) throw new Error(data?.message || "Failed to load hostels.");
      setHostels(Array.isArray(data.hostels) ? data.hostels : []);
      setAvailable(data.hostel_available !== false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [campusId]);

  useEffect(() => { load(); }, [load]);

  // ── Availability toggle ────────────────────────────────────────────────────
  const toggleAvailability = async (val) => {
    setAvailable(val);
    try {
      const { ok, data } = await setHostelAvailability(campusId, val);
      if (!ok) throw new Error(data?.message || "Failed to update.");
    } catch (e) {
      toast.error(e.message);
      setAvailable(!val);
    }
  };

  // ── Save (add or edit) ────────────────────────────────────────────────────
  const handleSave = async (form) => {
    setBusy(true);
    try {
      let result;
      if (editTarget?.id) {
        result = await updateCampusHostel(editTarget.id, {
          name:        form.name.trim(),
          hostel_type: form.hostel_type,
          gender:      form.gender,
          rooms:       form.rooms !== "" ? form.rooms : null,
          rent_min:    form.rent_min  || null,
          walk_dist:   form.walk_dist || null,
          address:     form.address   || null,
          contact:     form.contact   || null,
          latitude:    form.latitude  !== "" ? form.latitude  : null,
          longitude:   form.longitude !== "" ? form.longitude : null,
          distance_km: form.distance_km !== "" ? form.distance_km : null,
        });
      } else {
        const fd = new FormData();
        const fields = {
          name: form.name.trim(), hostel_type: form.hostel_type, gender: form.gender,
          rooms: form.rooms, rent_min: form.rent_min, walk_dist: form.walk_dist,
          address: form.address, contact: form.contact,
          latitude: form.latitude, longitude: form.longitude, distance_km: form.distance_km,
        };
        for (const [k, v] of Object.entries(fields)) {
          if (v !== "" && v != null) fd.append(k, v);
        }
        result = await addCampusHostel(campusId, fd);
      }

      if (!result.ok) throw new Error(result.data?.message || "Save failed.");
      toast.success(editTarget?.id ? "Hostel updated." : "Hostel added.");
      setFormOpen(false);
      setEditTarget(null);
      await load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const { ok, data } = await deleteCampusHostel(deleteTarget.id);
      if (!ok) throw new Error(data?.message || "Delete failed.");
      toast.success("Hostel deleted.");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  // ── Filter ─────────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    if (distFilter === "all") return hostels;
    return hostels.filter((h) => {
      const d = h.distance_km != null ? Number(h.distance_km) : null;
      if (d == null) return false;
      if (distFilter === "under1") return d < 1;
      if (distFilter === "under3") return d < 3;
      if (distFilter === "under5") return d < 5;
      return true;
    });
  }, [hostels, distFilter]);

  const hasDistance = hostels.some((h) => h.distance_km != null);

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <SectionTitle title="Campus Hostels" />
          <div className="flex items-center gap-3">
            <Toggle
              checked={available}
              onChange={toggleAvailability}
              label="Hostel available"
              disabled={busy}
            />
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-slate-400 disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <PrimaryBtn
              onClick={() => { setEditTarget(null); setFormOpen(true); }}
              disabled={busy}
            >
              <Plus size={14} /> Add Hostel
            </PrimaryBtn>
          </div>
        </div>

        {/* Distance filter chips — only shown when any hostel has a distance */}
        {hasDistance && (
          <div className="flex flex-wrap gap-2 mb-4">
            {DIST_FILTERS.map((f) => (
              <FilterChip
                key={f.id}
                label={f.label}
                active={distFilter === f.id}
                onClick={() => setDistFilter(f.id)}
              />
            ))}
          </div>
        )}

        {loading ? (
          <div className="text-center py-14 text-sm text-slate-400">Loading hostels…</div>
        ) : hostels.length === 0 ? (
          <EmptyState icon={BedDouble} message="No hostels added yet. Click Add Hostel to get started." />
        ) : filtered.length === 0 ? (
          <div className="text-center py-10 text-sm text-slate-400">No hostels match this distance filter.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((h) => (
              <HostelCard
                key={h.id}
                hostel={h}
                onEdit={(target) => { setEditTarget(target); setFormOpen(true); }}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}
      </Card>

      {/* Add / Edit form */}
      {formOpen && (
        <HostelForm
          hostel={editTarget}
          campusLat={campusLat}
          campusLng={campusLng}
          onSave={handleSave}
          onCancel={() => { setFormOpen(false); setEditTarget(null); }}
          busy={busy}
        />
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <ConfirmModal
          title={`Delete "${deleteTarget.name}"?`}
          message="This will permanently remove the hostel and all its photos."
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

export function CampusHostelsActions() {
  return null; // placeholder for future header actions
}
