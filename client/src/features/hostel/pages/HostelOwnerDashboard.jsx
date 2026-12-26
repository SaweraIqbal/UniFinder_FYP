
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { setFlash } from "../../../shared/utils/flash";
import { toast } from "react-toastify";

import HostelOwnerLayout, {
  NAV_ITEMS,
} from "../owner/HostelOwnerLayout";

import OverviewSection from "../owner/OverviewSection";
import ProfileSection from "../owner/ProfileSection";
import ListingSection from "../owner/ListingSection";
import ListingPreviewSection from "../owner/ListingPreviewSection";
import { API } from "../../../shared/api/client";

const emptyDetails = { profile: {}, rooms: [], listing: null, photos: [] };

export default function HostelOwnerDashboard() {
  const [active, setActive] = useState("overview");
  const [hostels, setHostels] = useState([]);         // approved only — used for dashboard sections
  const [allHostels, setAllHostels] = useState([]);   // all statuses — used for the dropdown
  const [selectedHostelId, setSelectedHostelId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [details, setDetails] = useState(emptyDetails);
  const [completion, setCompletion] = useState(null);
  const [campusVisibility, setCampusVisibility] = useState(null);
  const [campuses, setCampuses] = useState([]);
  const [ownerName, setOwnerName] = useState("Hostel Owner");

  const navigate = useNavigate();
  const location = useLocation();
  const { logout: authLogout } = useAuth();
  const user = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
    catch { return {}; }
  }, []);
  const registrationRole = user.role === "campus_hostel" ? "campus_hostel" : "hostel";
  const campusHostel = registrationRole === "campus_hostel";

  const title =
    NAV_ITEMS.find((n) => n.id === active)?.label ?? "Overview";

  // Show a toast when redirected back after adding a new hostel
  useEffect(() => {
    if (location.state?.newHostelName) {
      toast.info(
        `"${location.state.newHostelName}" was submitted — approval is pending.`,
        { autoClose: 6000 }
      );
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const loadHostels = async () => {
      try {
        setLoading(true);
        setError("");

        const token = sessionStorage.getItem("token");

        if (!token) {
          throw new Error("Please login again.");
        }

        const response = await fetch(`${API}/api/hostels/mine`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to load hostels"
          );
        }

        const fetchedHostels = Array.isArray(data.hostels)
          ? data.hostels
          : [];

        // campus_hostel role owns hostels with type "university".
        // Also guard legacy rows where type may be stored as "campus" (old data).
        // hostel role owns "private" hostels.
        const isCampusType = (h) =>
          // h.hostel_type === "university" || h.hostel_type === "campus";
        h.hostel_type === "campus";
        const roleHostels = fetchedHostels.filter((hostel) =>
          campusHostel ? isCampusType(hostel) : hostel.hostel_type === "private"
        );
        // Fallback: if type filter still yields nothing but the account has
        // approved hostels of any type, use the full list to avoid a wrong
        // redirect to the registration page.
        const list = roleHostels.length > 0 ? roleHostels : fetchedHostels;

        const approvedList = list.filter((hostel) => hostel.status === "approved");
        if (!approvedList.length) {
          navigate(
            list.length ? "/hostel/registration-status" : `/hostel/register/${registrationRole}`,
            { replace: true }
          );
          return;
        }

        setAllHostels(list);
        setHostels(approvedList);

        setSelectedHostelId((previousId) => {
          const stillExists = approvedList.some(
            (hostel) => hostel.id === previousId
          );

          return stillExists
            ? previousId
            : approvedList[0]?.id || "";
        });
      } catch (err) {
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    loadHostels();
    fetch(`${API}/api/campuses`).then((res) => res.json()).then((data) => {
      setCampuses(Array.isArray(data) ? data : data.campuses || []);
    }).catch(() => {});
  }, [campusHostel, navigate, registrationRole]);

  const selectedHostel = hostels.find(
    (hostel) => hostel.id === selectedHostelId
  );

  useEffect(() => {
    if (!selectedHostel) return;

    let cancelled = false;
    const token = sessionStorage.getItem("token");
    const headers = { Authorization: `Bearer ${token}` };
    const base = `${API}/api/hostels/${selectedHostel.id}`;

    const loadDetails = async () => {
      try {
        const fetchJson = async (url) => {
          const response = await fetch(url, { headers });
          if (!response.ok) return {};
          return response.json().catch(() => ({}));
        };
        const [profileRes, roomsRes, listingRes, photosRes, completionRes, nearbyRes] =
          await Promise.all([
            fetchJson(`${base}/profile`),
            fetchJson(`${base}/rooms`),
            fetchJson(`${base}/listing`),
            fetchJson(`${base}/photos`),
            fetchJson(`${base}/completion`),
            campusHostel
              ? Promise.resolve(null)
              : fetch(`${base}/nearby-campuses`, { headers }).then((res) =>
                  res.ok ? res.json() : null
                ).catch(() => null),
          ]);

        if (cancelled) return;

        const profile = profileRes.profile || {};
        setOwnerName(profile.owner_name || user.name || user.full_name || "Hostel Owner");
        setDetails({
          profile,
          rooms: Array.isArray(roomsRes.rooms) ? roomsRes.rooms : [],
          listing: listingRes.listing || null,
          photos: Array.isArray(photosRes.photos) ? photosRes.photos : [],
        });
        setCompletion(completionRes.completion || null);
        if (!campusHostel && nearbyRes) {
          setCampusVisibility(nearbyRes);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load dashboard details.");
      }
    };

    loadDetails();
    return () => { cancelled = true; };
  }, [active, selectedHostel, user, campusHostel]);

  const effectiveCompletion = completion || selectedHostel?.completion || null;
  const overview = {
    status: effectiveCompletion?.displayStatus || "pending_approval",
    approvalStatus:
      effectiveCompletion?.approvalStatus || selectedHostel?.status || "pending_admin",
    reviewerLabel:
      (effectiveCompletion?.approvalStatus || selectedHostel?.status) ===
      "pending_campus"
        ? `the campus admin of ${selectedHostel?.campus_name || "your campus"}`
        : "the UniFinder super admin",
    rejectionReason: selectedHostel?.review_reason || "",
    completeness: effectiveCompletion?.completeness ?? 0,
    profileCompleteness: effectiveCompletion?.profileCompleteness ?? 0,
    listingCompleteness: effectiveCompletion?.listingCompleteness ?? 0,
    counts: effectiveCompletion?.counts || {},
    missing: effectiveCompletion?.missing || [],
    totalChecks:
      (effectiveCompletion?.profileChecks?.length || 0) +
      (effectiveCompletion?.listingChecks?.length || 0),
    hostelType: campusHostel ? "campus" : "private",
    campusName: selectedHostel?.campus_name || "",
  };

  const handleSignOut = () => {
    const name = (user.name || user.full_name || "").split(" ")[0];
    authLogout();
    sessionStorage.clear();
    setFlash(name ? `Thanks ${name}, see you soon!` : "Thanks for visiting — see you soon!");
    navigate("/login", { replace: true });
  };

  return (
    <HostelOwnerLayout
      active={active}
      onNavigate={setActive}
      onSignOut={handleSignOut}
      owner={{ name: ownerName, hostelName: selectedHostel?.name || (campusHostel ? "Campus Hostel" : "Independent Hostel") }}
      title={`${campusHostel ? "Campus Hostel" : "Independent Hostel"} · ${title}`}
      status={overview.status}
      approvalStatus={overview.approvalStatus}
    >
      {loading && (
        <p className="mb-4 text-sm text-slate-500">
          Loading hostels...
        </p>
      )}

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 p-4 text-red-600">
          {error}
        </p>
      )}

      {!loading && !error && !selectedHostel && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-600">
            This account has no hostel yet. Register one to start listing rooms, photos and amenities.
          </p>
          <button
            type="button"
            onClick={() => navigate(`/hostel/register/${registrationRole}`, { replace: true })}
            className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 active:scale-95 transition-all"
          >
            Register hostel
          </button>
        </div>
      )}

      {!loading && !error && selectedHostel && (
        <>
          {allHostels.length > 0 && (
            <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <label
                  htmlFor="selected-hostel"
                  className="text-sm font-medium text-slate-700"
                >
                  Select Hostel
                </label>
                <button
                  type="button"
                  onClick={() => navigate(`/hostel/register/${registrationRole}`)}
                  className="rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 active:scale-95 transition-all"
                >
                  + Add Hostel
                </button>
              </div>

              <select
                id="selected-hostel"
                value={selectedHostelId}
                onChange={(e) => {
                  const picked = allHostels.find((h) => h.id === e.target.value);
                  if (picked && picked.status !== "approved") {
                    toast.info(
                      `"${picked.name}" is awaiting approval and not yet accessible.`,
                      { autoClose: 5000 }
                    );
                    return; // keep the current approved hostel selected
                  }
                  setSelectedHostelId(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-200 p-3"
              >
                {allHostels.map((hostel) => (
                  <option key={hostel.id} value={hostel.id}>
                    {hostel.name}
                    {hostel.status !== "approved"
                      ? hostel.status === "rejected"
                        ? " — Rejected"
                        : " — Approval pending"
                      : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {active === "overview" ? (
            <OverviewSection
              data={overview}
              onNavigate={setActive}
              campusVisibility={campusHostel ? null : campusVisibility}
            />
          ) : active === "profile" ? (
            selectedHostel ? (
              <ProfileSection
                key={selectedHostel.id}
                hostelId={selectedHostel.id}
                initial={{ verification: "approved", gender: "boys", ownership: campusHostel ? "campus" : "private", campusId: "", owner: {}, warden: {} }}
                campuses={campuses}
                hostelRole={registrationRole}
              />
            ) : (
              <p className="rounded-xl bg-amber-50 p-4 text-amber-800">
                No hostel records found for this account.
              </p>
            )
          ) : active === "listing" ? (
            selectedHostel ? (
              <ListingSection
                key={selectedHostel.id}
                hostelId={selectedHostel.id}
              />
            ) : (
              <p className="rounded-xl bg-amber-50 p-4 text-amber-800">
                No hostel records found for this account.
              </p>
            )
          ) : (
            <ListingPreviewSection
              hostel={selectedHostel}
              completion={effectiveCompletion}
              listing={details.listing}
              photos={details.photos}
              onNavigate={setActive}
            />
          )}
        </>
      )}
    </HostelOwnerLayout>
  );
}
