import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MapPin, Navigation } from "lucide-react";
import { toast } from "react-toastify";
import { API, authHeaders } from "../../../shared/api/client";
import CampusRegShell from "../../campusRegistration/components/CampusRegShell";
import UploadTile from "../../campusRegistration/components/UploadTile";
import GoogleMapPicker from "../../../shared/components/GoogleMapPicker";
import GoogleMapPreview from "../../../shared/components/GoogleMapPreview";

const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png";

function parseCoordinates(value) {
  const parts = String(value || "").split(",").map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => !part)) return null;
  const coordinates = parts.map(Number);
  return coordinates.every(Number.isFinite) ? coordinates : null;
}

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const labelClass = "mb-1 block text-xs font-medium text-slate-600";

function Section({ title, children }) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      {children}
    </section>
  );
}

export default function HostelRegistrationPage() {
  const { role } = useParams();
  const navigate = useNavigate();
  const user = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  }, []);
  const campusHostel = role === "campus_hostel";
  const [campuses, setCampuses] = useState([]);
  const [campusesLoading, setCampusesLoading] = useState(campusHostel);
  const [campusesError, setCampusesError] = useState("");
  const [form, setForm] = useState({
    campus_id: "",
    name: "",
    address: "",
    gps: "",
    gender: "boys",
    contact_phone: "",
  });
  const [documents, setDocuments] = useState({
    campus_authorization: null,
    owner_cnic: null,
    utility_bill: null,
    ownership_proof: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!user || !["hostel", "campus_hostel"].includes(user.role) || !["hostel", "campus_hostel"].includes(role)) {
      navigate("/login", { replace: true });
      return;
    }
    if (!campusHostel) return;

    fetch(`${API}/api/campuses`)
      .then(async (response) => {
        const data = await response.json().catch(() => []);
        if (!response.ok) throw new Error(data.message || "Could not load campuses.");
        setCampuses(Array.isArray(data) ? data : data.campuses || []);
      })
      .catch((error) => setCampusesError(error.message))
      .finally(() => setCampusesLoading(false));
  }, [campusHostel, navigate, role, user]);

  const setField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Current location is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setForm((current) => ({
        ...current,
        gps: `${coords.latitude.toFixed(7)}, ${coords.longitude.toFixed(7)}`,
      })),
      (error) => toast.error(error.message || "Could not get your current location."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!confirmed) {
      toast.error("Confirm that the hostel information and documents are accurate.");
      return;
    }
    if (campusHostel && !form.campus_id) {
      toast.error("Select the campus first.");
      return;
    }
    const coordinates = parseCoordinates(form.gps);
    if (!coordinates || coordinates[0] < -90 || coordinates[0] > 90 || coordinates[1] < -180 || coordinates[1] > 180) {
      toast.error("Enter valid GPS coordinates as latitude, longitude, or use your current location.");
      return;
    }
    if (!form.name.trim() || !form.contact_phone.trim()) {
      toast.error("Enter the hostel name and contact number.");
      return;
    }
    if (!campusHostel && !form.address.trim()) {
      toast.error("Enter the hostel address.");
      return;
    }

    const requiredDocuments = campusHostel
      ? ["campus_authorization"]
      : ["owner_cnic", "utility_bill", "ownership_proof"];
    if (requiredDocuments.some((key) => !documents[key]?._file)) {
      toast.error("Upload each required verification document.");
      return;
    }

    setSubmitting(true);
    try {
      const body = new FormData();
      body.append("name", form.name.trim());
      body.append("gender", form.gender);
      body.append("contact_phone", form.contact_phone.trim());
      body.append("lat", String(coordinates[0]));
      body.append("lng", String(coordinates[1]));
      if (campusHostel) {
        body.append("campus_id", form.campus_id);
        body.append("campus_authorization", documents.campus_authorization._file);
      } else {
        body.append("address", form.address.trim());
        body.append("owner_cnic", documents.owner_cnic._file);
        body.append("utility_bill", documents.utility_bill._file);
        body.append("ownership_proof", documents.ownership_proof._file);
      }

      const response = await fetch(`${API}/api/hostels/register`, {
        method: "POST",
        headers: authHeaders(),
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Hostel registration failed.");

      // If the owner already has an approved hostel, go back to the dashboard
      // and let it show the pending-approval notice. Otherwise go to the status page.
      try {
        const mineRes = await fetch(`${API}/api/hostels/mine`, { headers: authHeaders() });
        const mineData = await mineRes.json().catch(() => ({}));
        const existing = Array.isArray(mineData.hostels) ? mineData.hostels : [];
        const hasOtherApproved = existing.some(
          (h) => h.id !== data.hostelId && h.status === "approved"
        );
        if (hasOtherApproved) {
          navigate("/hostel/dashboard", {
            replace: true,
            state: { newHostelName: form.name.trim() },
          });
          return;
        }
      } catch { /* fall through to status page */ }
      navigate("/hostel/registration-status", { replace: true, state: { hostelId: data.hostelId } });
    } catch (error) {
      toast.error(error.message || "Could not submit hostel registration.");
    } finally {
      setSubmitting(false);
    }
  };

  const upload = (key, label, hint) => (
    <UploadTile
      label={label}
      hint={hint}
      file={documents[key]}
      onChange={(file) => setDocuments((current) => ({ ...current, [key]: file }))}
      accept={DOCUMENT_ACCEPT}
      allowedTypes={DOCUMENT_TYPES}
      required
    />
  );

  return (
    <CampusRegShell panelLabel="Hostel Registration">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="rounded-2xl border border-slate-100 bg-white px-5 py-5 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-800">
            {campusHostel ? "Register a Campus Hostel" : "Register an Independent Hostel"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter the basic hostel details and upload clear verification documents.
          </p>
        </div>

        <Section title={campusHostel ? "Campus and hostel details" : "Independent hostel details"}>
          {campusHostel && (
            <div>
              <label className={labelClass} htmlFor="campus_id">Campus</label>
              <select
                id="campus_id"
                name="campus_id"
                value={form.campus_id}
                onChange={setField}
                className={inputClass}
                disabled={campusesLoading || !!campusesError}
              >
                <option value="">{campusesLoading ? "Loading campuses..." : "Select campus"}</option>
                {campuses.map((campus) => (
                  <option key={campus.id} value={campus.id}>
                    {[campus.name, campus.university_name, campus.city].filter(Boolean).join(" - ")}
                  </option>
                ))}
              </select>
              {campusesError && <p className="mt-1 text-xs text-red-500">{campusesError}</p>}
              {!campusesLoading && !campusesError && campuses.length === 0 && (
                <p className="mt-1 text-xs text-amber-700">No campuses are available to select yet.</p>
              )}
            </div>
          )}

          <div>
            <label className={labelClass} htmlFor="name">Hostel name</label>
            <input id="name" name="name" value={form.name} onChange={setField} className={inputClass} maxLength={255} required />
          </div>

          {!campusHostel && (
            <div>
              <label className={labelClass} htmlFor="address">Full hostel address</label>
              <textarea id="address" name="address" value={form.address} onChange={setField} className={`${inputClass} resize-y`} rows={3} maxLength={2000} required />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="gender">Accommodation</label>
              <select id="gender" name="gender" value={form.gender} onChange={setField} className={inputClass}>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="contact_phone">Contact number</label>
              <input id="contact_phone" name="contact_phone" type="tel" value={form.contact_phone} onChange={setField} className={inputClass} maxLength={50} required />
            </div>
          </div>
        </Section>

        <Section title="Hostel location">
          {(() => {
            const rawParts = parseCoordinates(form.gps) || [];
            const hasValidCoords = rawParts.length === 2;
            return (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className={labelClass} htmlFor="gps">GPS coordinates (latitude, longitude)</label>
                  {hasValidCoords && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                      <MapPin size={11} /> Pin saved ({rawParts[0].toFixed(4)}, {rawParts[1].toFixed(4)})
                    </span>
                  )}
                </div>
                <input id="gps" name="gps" value={form.gps} onChange={setField} className={inputClass} placeholder="31.5204, 74.3587" required />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-600 transition-colors"
                  >
                    <MapPin size={14} />
                    {hasValidCoords ? "Adjust pin on map" : "Pick location on map"}
                  </button>
                  <button
                    type="button"
                    onClick={useCurrentLocation}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Navigation size={14} />
                    Use current location
                  </button>
                </div>

                {hasValidCoords && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 shadow-xs">
                    <GoogleMapPreview
                      lat={rawParts[0]}
                      lng={rawParts[1]}
                      title={form.name ? `${form.name} location` : "Hostel location"}
                      className="h-56 w-full"
                    />
                    <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500 border-t border-slate-100">
                      <span>Live pin: {rawParts[0].toFixed(5)}, {rawParts[1].toFixed(5)}</span>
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
                <p className="text-xs text-slate-500">Drop a pin directly on the interactive map, enter coordinates manually, or use your device GPS.</p>
              </div>
            );
          })()}

          {pickerOpen && (() => {
            const rawParts = parseCoordinates(form.gps) || [];
            const hasValidCoords = rawParts.length === 2;
            return (
              <GoogleMapPicker
                lat={hasValidCoords ? rawParts[0] : ""}
                lng={hasValidCoords ? rawParts[1] : ""}
                onConfirm={(la, ln) => {
                  setForm((current) => ({ ...current, gps: `${la}, ${ln}` }));
                  setPickerOpen(false);
                }}
                onClose={() => setPickerOpen(false)}
              />
            );
          })()}
        </Section>

        <Section title="Verification documents">
          {campusHostel ? (
            <div>
              <p className="mb-3 text-sm text-slate-500">Upload the university authorization or campus hostel NOC.</p>
              {upload("campus_authorization", "Campus authorization / NOC", "PDF, JPG or PNG - max 10 MB")}
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-500">Upload the owner's CNIC, a recent utility bill, and proof of ownership (registry) or lease.</p>
              <div className="grid grid-cols-1 gap-4">
                {upload("owner_cnic", "Owner CNIC", "PDF, JPG or PNG - max 10 MB")}
                {upload("utility_bill", "Recent utility bill", "PDF, JPG or PNG - max 10 MB")}
                {upload("ownership_proof", "Property registry or lease", "PDF, JPG or PNG - max 10 MB")}
              </div>
            </>
          )}
        </Section>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            required
            className="mt-0.5 accent-orange-500"
          />
          <span>I confirm that the hostel information and uploaded documents are accurate and authorized for verification.</span>
        </label>

        <button
          type="submit"
          disabled={submitting || (campusHostel && (campusesLoading || campuses.length === 0))}
          className="w-full rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit for verification"}
        </button>
      </form>
    </CampusRegShell>
  );
}
