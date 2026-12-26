import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { AuthProvider, useAuth } from "@client-src/features/auth/AuthContext.jsx";

function AuthConsumer() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div>loading-state</div>;
  return (
    <div>
      <div data-testid="user-email">{user?.email ?? "guest"}</div>
      <div data-testid="user-role">{user?.role ?? "none"}</div>
      <button type="button" onClick={logout}>
        Logout
      </button>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    sessionStorage.clear();
    global.fetch = vi.fn();
  });

  it("reads sessionStorage user + token and restores session", async () => {
    sessionStorage.setItem("token", "valid-jwt-token");
    sessionStorage.setItem(
      "user",
      JSON.stringify({ id: "u-1", email: "student@example.com", role: "student", name: "Ali" }),
    );
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: "u-1",
        name: "Ali Khan",
        username: "ali",
        assigned_id: "STU-001",
        avatar_url: null,
      }),
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("student@example.com");
    });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/user/u-1"),
      expect.objectContaining({
        headers: { Authorization: "Bearer valid-jwt-token" },
      }),
    );
    expect(JSON.parse(sessionStorage.getItem("user")).name).toBe("Ali Khan");
  });

  it("clears sessionStorage when token is missing", async () => {
    sessionStorage.setItem("user", JSON.stringify({ id: "u-1", email: "stale@example.com" }));
    sessionStorage.setItem("userId", "u-1");

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("guest");
    });
    expect(sessionStorage.getItem("user")).toBeNull();
    expect(sessionStorage.getItem("userId")).toBeNull();
  });

  it("cleans up token and user from sessionStorage on logout", async () => {
    sessionStorage.setItem("token", "active-token");
    sessionStorage.setItem("userId", "u-1");
    sessionStorage.setItem(
      "user",
      JSON.stringify({ id: "u-1", email: "student@example.com", role: "student" }),
    );
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: "u-1", name: "Ali", username: "ali" }),
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("student@example.com");
    });

    fireEvent.click(screen.getByRole("button", { name: /logout/i }));

    expect(screen.getByTestId("user-email")).toHaveTextContent("guest");
    expect(sessionStorage.getItem("token")).toBeNull();
    expect(sessionStorage.getItem("user")).toBeNull();
    expect(sessionStorage.getItem("userId")).toBeNull();
  });

  it("clears sessionStorage when backend returns 401 on refresh", async () => {
    sessionStorage.setItem("token", "expired-token");
    sessionStorage.setItem(
      "user",
      JSON.stringify({ id: "u-1", email: "expired@example.com", role: "student" }),
    );
    global.fetch.mockResolvedValueOnce({ ok: false, status: 401 });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-email")).toHaveTextContent("guest");
    });
    expect(sessionStorage.getItem("token")).toBeNull();
    expect(sessionStorage.getItem("user")).toBeNull();
  });
});
