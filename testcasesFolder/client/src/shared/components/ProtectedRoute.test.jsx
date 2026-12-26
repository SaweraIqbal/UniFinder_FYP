import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "@client-src/shared/components/ProtectedRoute.jsx";

let mockAuthState = { user: null, loading: false };

vi.mock("@client-src/features/auth/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

function renderWithRoutes({ role, initialPath = "/protected" } = {}) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/homepage" element={<div>Student Home</div>} />
        <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
        <Route path="/university/dashboard" element={<div>University Dashboard</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute role={role}>
              <div>Secret Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  it("redirects unauthenticated users to /login", () => {
    mockAuthState = { user: null, loading: false };
    renderWithRoutes({ role: "admin" });
    expect(screen.getByText("Login Page")).toBeInTheDocument();
    expect(screen.queryByText("Secret Content")).not.toBeInTheDocument();
  });

  it("blocks wrong roles and redirects to user role home", () => {
    mockAuthState = { user: { id: "s1", role: "student" }, loading: false };
    renderWithRoutes({ role: "admin" });
    expect(screen.getByText("Student Home")).toBeInTheDocument();
    expect(screen.queryByText("Secret Content")).not.toBeInTheDocument();
  });

  it("allows matching role (including array of allowed roles)", () => {
    mockAuthState = { user: { id: "u1", role: "university" }, loading: false };
    renderWithRoutes({ role: ["university", "admin"] });
    expect(screen.getByText("Secret Content")).toBeInTheDocument();
  });

  it("shows loading indicator while auth state is resolving", () => {
    mockAuthState = { user: null, loading: true };
    renderWithRoutes({ role: "student" });
    expect(screen.getByText(/Loading/i)).toBeInTheDocument();
  });
});
