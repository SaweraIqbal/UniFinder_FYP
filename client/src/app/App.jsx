import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Outlet, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { AuthProvider } from "../features/auth/AuthContext";
import { showFlashOnce } from "../shared/utils/flash";

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────
// Each page is now a separate JS chunk loaded only when the user navigates to it.
// This cuts the initial bundle from 1.6 MB down to ~200 KB for first-time visitors.

const Layout                      = lazy(() => import("../shared/components/Layout"));
const LandingPage                 = lazy(() => import("../features/landing/pages/landing"));
const Login                       = lazy(() => import("../features/auth/pages/Login"));
const Signup                      = lazy(() => import("../features/auth/pages/Signup"));
const ResetPassword               = lazy(() => import("../features/auth/pages/ResetPassword"));
const VerifyEmail                 = lazy(() => import("../features/auth/pages/VerifyEmail"));
const ProgramSearchResults        = lazy(() => import("../features/search/pages/ProgramSearchResults"));
const HomePage                    = lazy(() => import("../features/home/pages/homepage.jsx"));
const StudentProfile              = lazy(() => import("../features/profile/pages/StudentProfile.jsx"));
const ApplyPage                   = lazy(() => import("../features/admissions/pages/ApplyPage.jsx"));
const MyApplicationsPage          = lazy(() => import("../features/admissions/pages/MyApplicationsPage.jsx"));
const ApplicationDetailPage       = lazy(() => import("../features/admissions/pages/ApplicationDetailPage.jsx"));
const PrintApplicationPage        = lazy(() => import("../features/admissions/pages/PrintApplicationPage.jsx"));
const UniversityDetailPage        = lazy(() => import("../features/university/pages/UniversityDetailPage.jsx"));
const CampusDetailPage            = lazy(() => import("../features/campus/pages/CampusDetailPage.jsx"));
const CompareCampusesPage         = lazy(() => import("../features/campus/pages/CompareCampusesPage.jsx"));
const HostelOwnerDashboard        = lazy(() => import("../features/hostel/pages/HostelOwnerDashboard"));
const HostelRegistrationPage      = lazy(() => import("../features/hostel/pages/HostelRegistrationPage.jsx"));
const HostelRegistrationStatusPage = lazy(() => import("../features/hostel/pages/HostelRegistrationStatusPage.jsx"));
const HostelDetailPage            = lazy(() => import("../features/hostel/pages/HostelDetailPage.jsx"));
const HostelListingPage           = lazy(() => import("../features/hostel/pages/HostelListingPage.jsx"));
const CampusRegisterPage          = lazy(() => import("../features/campusRegistration/pages/CampusRegisterPage.jsx"));
const CampusRegistrationStatusPage = lazy(() => import("../features/campusRegistration/pages/CampusRegistrationStatusPage.jsx"));
const AdminDashboard              = lazy(() => import("../features/admin/pages/AdminDashboard.jsx"));
const UniversityDashboard         = lazy(() => import("../features/university/pages/UniversityDashboard.jsx"));
const CampusDashboard             = lazy(() => import("../features/campusAdmin/pages/CampusDashboard.jsx"));

// ProtectedRoute and PublicOnlyRoute are used in every route so import them eagerly
import ProtectedRouteEager, { PublicOnlyRoute } from "../shared/components/ProtectedRoute";
import { CampusRegistrationProvider } from "../features/campusRegistration/CampusRegistrationContext.jsx";

// ─── Page loading fallback ────────────────────────────────────────────────────
function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-400">Loading…</p>
      </div>
    </div>
  );
}

function FlashToaster() {
  const location = useLocation();
  useEffect(() => {
    showFlashOnce();
  }, [location.pathname]);
  return null;
}

function CampusRegLayout() {
  return (
    <CampusRegistrationProvider>
      <Outlet />
    </CampusRegistrationProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ToastContainer position="top-right" autoClose={2500} />
        <FlashToaster />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <Login />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/signup"
              element={
                <PublicOnlyRoute>
                  <Signup />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/signup/:role"
              element={
                <PublicOnlyRoute>
                  <Signup />
                </PublicOnlyRoute>
              }
            />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="/verify-email/:token" element={<VerifyEmail />} />
            <Route
              path="/search"
              element={
                <ProtectedRouteEager role="student">
                  <ProgramSearchResults />
                </ProtectedRouteEager>
              }
            />
            <Route
              path="/university/dashboard"
              element={
                <ProtectedRouteEager role="university">
                  <UniversityDashboard />
                </ProtectedRouteEager>
              }
            />
            <Route
              path="/hostel/registration-status"
              element={
                <ProtectedRouteEager role={["hostel", "campus_hostel"]}>
                  <HostelRegistrationStatusPage />
                </ProtectedRouteEager>
              }
            />
            <Route
              path="/campus/dashboard"
              element={
                <ProtectedRouteEager role="campus">
                  <CampusDashboard />
                </ProtectedRouteEager>
              }
            />

            <Route element={<CampusRegLayout />}>
              <Route
                path="/campus/register"
                element={
                  <ProtectedRouteEager role="campus">
                    <CampusRegisterPage />
                  </ProtectedRouteEager>
                }
              />
              <Route
                path="/campus/registration-status"
                element={
                  <ProtectedRouteEager role="campus">
                    <CampusRegistrationStatusPage />
                  </ProtectedRouteEager>
                }
              />
            </Route>

            <Route
              path="/hostel/register/:role"
              element={
                <ProtectedRouteEager role={["hostel", "campus_hostel"]}>
                  <HostelRegistrationPage />
                </ProtectedRouteEager>
              }
            />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRouteEager role="admin">
                  <AdminDashboard />
                </ProtectedRouteEager>
              }
            />

            <Route element={
              <Suspense fallback={<PageLoader />}>
                <Layout />
              </Suspense>
            }>
              <Route
                path="/"
                element={
                  <PublicOnlyRoute allowStudent>
                    <LandingPage />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRouteEager role="student">
                    <StudentProfile />
                  </ProtectedRouteEager>
                }
              />
              <Route path="/apply/:campusId" element={<ProtectedRouteEager role="student"><ApplyPage /></ProtectedRouteEager>} />
              <Route path="/applications" element={<ProtectedRouteEager role="student"><MyApplicationsPage /></ProtectedRouteEager>} />
              <Route path="/applications/:id" element={<ProtectedRouteEager role="student"><ApplicationDetailPage /></ProtectedRouteEager>} />
              {/* ── Guest browsing enabled (mandatory login DISABLED — comment
                  back in to re-enable) ──────────────────────────────────────
                  Guest users can now browse campuses, university profiles and
                  comparisons without logging in. To re-enable the mandatory
                  student login, restore each ProtectedRouteEager wrapper
                  exactly as shown below. ───────────────────────────────── */}
              <Route
                path="/universities/:id"
                element={
                  // <ProtectedRouteEager role="student">
                  //   <UniversityDetailPage />
                  // </ProtectedRouteEager>
                  <UniversityDetailPage />
                }
              />
              <Route
                path="/campus-detail"
                element={
                  // <ProtectedRouteEager role="student">
                  //   <CampusDetailPage />
                  // </ProtectedRouteEager>
                  <CampusDetailPage />
                }
              />
              <Route
                path="/compare-campuses"
                element={
                  // <ProtectedRouteEager role="student">
                  //   <CompareCampusesPage />
                  // </ProtectedRouteEager>
                  <CompareCampusesPage />
                }
              />
              <Route
                path="/homepage"
                element={
                  // <ProtectedRouteEager role="student">
                  //   <HomePage />
                  // </ProtectedRouteEager>
                  <HomePage />
                }
              />
              <Route path="/hostels" element={<HostelListingPage />} />
              <Route path="/hostels/:id" element={<HostelDetailPage />} />
            </Route>

            {/* Outside Layout, so the printed form has no navbar or footer */}
            <Route path="/applications/:id/print" element={<ProtectedRouteEager role="student"><PrintApplicationPage /></ProtectedRouteEager>} />

            <Route
              path="/hostel/dashboard"
              element={
                <ProtectedRouteEager role={["hostel", "campus_hostel"]}>
                  <HostelOwnerDashboard />
                </ProtectedRouteEager>
              }
            />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
