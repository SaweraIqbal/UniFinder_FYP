import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { safeReturnTo } from "../utils/returnTo";

const ROLE_HOME = {
  admin: "/admin/dashboard",
  university: "/university/dashboard",
  campus: "/campus/dashboard",
  hostel: "/hostel/dashboard",
  campus_hostel: "/hostel/dashboard",
  student: "/homepage",
};

// Bug 5 fix: show a spinner instead of blank null during auth loading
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

export const PublicOnlyRoute = ({ children, allowStudent = false }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;

  if (user && !(allowStudent && user.role === "student")) {
    return <Navigate to={safeReturnTo(location.state?.from, user.role) || (ROLE_HOME[user.role] ?? "/homepage")} replace />;
  }

  return children;
};

const ProtectedRoute = ({ children, role }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (role !== undefined) {
    const allowedRoles = Array.isArray(role) ? role : [role];
    if (!allowedRoles.includes(user.role)) {
      return <Navigate to={ROLE_HOME[user.role] ?? "/login"} replace />;
    }
  }

  return children;
};

export default ProtectedRoute;
