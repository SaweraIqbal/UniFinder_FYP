import { createContext, useContext, useState, useEffect } from "react";
import { API, fileUrl } from "../../shared/api/client";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = sessionStorage.getItem("user");
    const token = sessionStorage.getItem("token");
    if (!storedUser || !token) {
      sessionStorage.removeItem("user");
      sessionStorage.removeItem("userId");
      setLoading(false);
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(storedUser);
      setUser(parsed);
    } catch (err) {
      console.error("Error parsing stored user:", err);
      sessionStorage.removeItem("user");
      setLoading(false);
      return;
    }

    // Bug 4 fix: keep loading=true until the background refresh resolves so
    // ProtectedRoute never renders with potentially stale/expired auth data.
    if (parsed?.id) {
      fetch(`${API}/api/auth/user/${parsed.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((response) => {
          if (response.status === 401 || response.status === 403) {
            setUser(null);
            sessionStorage.removeItem("user");
            sessionStorage.removeItem("userId");
            sessionStorage.removeItem("token");
            return null;
          }
          if (!response.ok) throw new Error("Failed to restore user session");
          return response.json();
        })
        .then((u) => {
          if (!u || !u.id) return;
          const merged = {
            ...parsed,
            name: u.name ?? parsed.name,
            username: u.username ?? parsed.username,
            assigned_id: u.assigned_id ?? parsed.assigned_id,
            avatar: u.avatar_url
              ? fileUrl(u.avatar_url)
              : fileUrl(parsed.avatar),
          };
          setUser(merged);
          sessionStorage.setItem("user", JSON.stringify(merged));
        })
        .catch((error) => {
          console.error("Error restoring user session:", error);
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (userData, token) => {
    if (token) sessionStorage.setItem("token", token);
    const sessionToken = token || sessionStorage.getItem("token");

    try {
      if (!sessionToken) throw new Error("Missing authentication token");
      const userRes = await fetch(
        `${API}/api/auth/user/${userData.id}`,
        { headers: { Authorization: `Bearer ${sessionToken}` } },
      );
      if (!userRes.ok) throw new Error("Failed to fetch user profile");
      const completeUser = await userRes.json();

      const finalUser = {
        id: userData.id,
        email: userData.email,
        role: userData.role,
        name: completeUser.name,
        username: completeUser.username,
        assigned_id: completeUser.assigned_id,
        avatar: fileUrl(completeUser.avatar_url),
      };

      setUser(finalUser);
      sessionStorage.setItem("user", JSON.stringify(finalUser));
    } catch (err) {
      console.error("Error fetching user data:", err);
      setUser(userData);
      sessionStorage.setItem("user", JSON.stringify(userData));
    }
  };

  const logout = () => {
    setUser(null);
    sessionStorage.removeItem("user");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("token");
  };


  const updateUser = (patch) => {
    setUser((prev) => {
      const next = { ...(prev || {}), ...patch };
      sessionStorage.setItem("user", JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
