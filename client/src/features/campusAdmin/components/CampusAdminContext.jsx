import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { toast } from "react-toastify";
import {
  getMyCampus,
  listCampusImages,
  listCampusPrograms,
} from "../../campus/api/campus";
import { API, authHeaders } from "../../../shared/api/client";
import { getApplicants } from "../../admissions/api";

const CampusAdminContext = createContext(null);

function initialsFrom(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "CA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function CampusAdminProvider({
  children,
  ownerUid,
  adminName: propAdminName = "Campus Admin",
  adminEmail: propAdminEmail = "",
  onLogout,
}) {
  const [currentPage, setCurrentPage] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);

  const [campus, setCampus] = useState(null);
  const [images, setImages] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [loadingCampus, setLoadingCampus] = useState(true);
  const [hostelRequestCount, setHostelRequestCount] = useState(0);
  const [applicantCount, setApplicantCount] = useState(0);

  const [drawer, setDrawer] = useState(null); // { title, content }

  const [isDirty, setIsDirty] = useState(false);

  const addToast = useCallback((message, type = "success") => {
    if (type === "error") toast.error(message);
    else if (type === "info") toast.info(message);
    else toast.success(message);
  }, []);

  const fetchCampus = useCallback(async () => {
    if (!ownerUid) return;
    setLoadingCampus(true);
    try {
      const data = await getMyCampus(ownerUid);
      setCampus(data);

      if (data?.id) {
        try {
          const [imgs, progs] = await Promise.all([
            listCampusImages(data.id),
            listCampusPrograms(data.id),
          ]);
          setImages(Array.isArray(imgs) ? imgs : []);
          setPrograms(Array.isArray(progs) ? progs : []);
        } catch {
          // Keep the campus dashboard usable when optional images or programs fail to load.

        }
      }
    } catch {
      setCampus(null);
    } finally {
      setLoadingCampus(false);
    }
  }, [ownerUid]);

  // Bug 10 fix: removed fetchedRef guard — it never reset when ownerUid changed,
  // so re-mounting with a new ownerUid would skip the fetch entirely.
  // fetchCampus changes identity when ownerUid changes, so this effect runs correctly.
  useEffect(() => {
    fetchCampus();
  }, [fetchCampus]);

  const refreshHostelRequestCount = useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/hostels/review-queue`, { headers: authHeaders() });
      if (!response.ok) return;
      const data = await response.json();
      setHostelRequestCount((data.hostels || []).filter((hostel) => String(hostel.status || "").startsWith("pending_")).length);
    } catch { /* badge refresh is non-blocking */ }
  }, []);

  // Bug 19 fix: include ownerUid in the dependency array so the polling
  // interval is restarted when the provider remounts with a different ownerUid.
  // refreshHostelRequestCount reads authHeaders() which uses the current session,
  // so tying it to ownerUid ensures it always polls for the right user.
  useEffect(() => {
    if (!ownerUid) return;
    refreshHostelRequestCount();
    const interval = setInterval(refreshHostelRequestCount, 15000);
    return () => clearInterval(interval);
  }, [refreshHostelRequestCount, ownerUid]);

  // Badge and bell: applications the campus has not looked at yet.
  const campusId = campus?.id;
  const refreshApplicantCount = useCallback(async () => {
    if (!campusId) return;
    const { ok, data } = await getApplicants(campusId, { status: "submitted" });
    if (ok) setApplicantCount(data.counts.submitted);
  }, [campusId]);

  useEffect(() => {
    refreshApplicantCount();
    const interval = setInterval(refreshApplicantCount, 30000);
    return () => clearInterval(interval);
  }, [refreshApplicantCount]);

  const refetch = useCallback(() => {
    fetchCampus();
  }, [fetchCampus]);

  const navigateTo = useCallback((page) => {
    setCurrentPage(page);
    setNotificationOpen(false);
    setSidebarOpen(false);
    setIsDirty(false);
  }, []);

  const openDrawer = useCallback((content) => setDrawer(content), []);
  const closeDrawer = useCallback(() => setDrawer(null), []);

  const adminName = propAdminName || campus?.admin_name || "Campus Admin";
  const adminEmail = propAdminEmail || campus?.admin_email || "";

  return (
    <CampusAdminContext.Provider
      value={{

        currentPage,
        navigateTo,
        sidebarOpen,
        setSidebarOpen,
        notificationOpen,
        setNotificationOpen,
        onLogout,

        campus,
        images,
        programs,
        loadingCampus,
        hostelRequestCount,
        setHostelRequestCount,
        applicantCount,
        refreshApplicantCount,
        refetch,
        ownerUid,

        adminName,
        adminEmail,
        adminInitials: initialsFrom(adminName),

        drawer,
        openDrawer,
        closeDrawer,

        isDirty,
        setIsDirty,

        addToast,
      }}
    >
      {children}
    </CampusAdminContext.Provider>
  );
}

export function useCampusAdmin() {
  const ctx = useContext(CampusAdminContext);
  if (!ctx) throw new Error("useCampusAdmin must be inside CampusAdminProvider");
  return ctx;
}
