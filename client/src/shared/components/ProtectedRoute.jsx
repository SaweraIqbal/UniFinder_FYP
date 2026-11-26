import { Navigate } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";

const ROLE_HOME = {
  admin: "/admin/dashboard",
  university: "/university/dashboard",
  campus: "/campus/dashboard",
  hostel: "/hostel/dashboard",
  campus_hostel: "/hostel/dashboard",
  student: "/homepage",
};

export const PublicOnlyRoute = ({ children, allowStudent = false }) => {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (user && !(allowStudent && user.role === "student")) {
    return <Navigate to={ROLE_HOME[user.role] ?? "/homepage"} replace />;
  }

  return children;
};

const ProtectedRoute = ({ children, role }) => {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user) {
    return <Navigate to="/login" replace />;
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
