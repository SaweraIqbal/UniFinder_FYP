import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  signup: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@client-src/features/auth/AuthContext.jsx", () => ({
  useAuth: () => ({ login: mocks.login }),
}));

vi.mock("@client-src/shared/api/client", () => ({
  API: "",
  signup: mocks.signup,
  resendVerificationEmail: vi.fn(),
}));

vi.mock("@client-src/shared/utils/flash", () => ({ setFlash: vi.fn() }));
vi.mock("react-toastify", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

import Login from "@client-src/features/auth/pages/Login.jsx";
import Signup from "@client-src/features/auth/pages/Signup.jsx";

function renderSignup() {
  return render(
    <MemoryRouter initialEntries={["/signup/student"]}>
      <Routes>
        <Route path="/signup/:role" element={<Signup />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("authentication forms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it("shows login validation errors without making an API request", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Log In" }));

    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("shows login API errors and locks the submit button while loading", async () => {
    let resolveResponse;
    global.fetch.mockReturnValue(new Promise((resolve) => { resolveResponse = resolve; }));
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText("Email address"), {
      target: { value: "student@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Password"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));

    const loadingButton = await screen.findByRole("button", { name: "Logging in…" });
    expect(loadingButton).toBeDisabled();
    resolveResponse({
      ok: false,
      status: 401,
      json: async () => ({ message: "Invalid credentials from API" }),
    });

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Invalid credentials from API"));
    expect(screen.getByRole("button", { name: "Log In" })).toBeEnabled();
  });

  it("validates signup fields, shows server errors, and disables submission while pending", async () => {
    let resolveSignup;
    mocks.signup.mockReturnValue(new Promise((resolve) => { resolveSignup = resolve; }));
    renderSignup();

    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));
    expect(screen.getByText("Name is required")).toBeInTheDocument();
    expect(screen.getByText("Username is required")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Full Name"), {
      target: { value: "Test Student" },
    });
    fireEvent.change(screen.getByPlaceholderText("Username"), {
      target: { value: "test-student" },
    });
    fireEvent.change(screen.getByPlaceholderText("Email address"), {
      target: { value: "student@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.change(screen.getByPlaceholderText("Confirm Password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    const loadingButton = await screen.findByRole("button", { name: "Creating account..." });
    expect(loadingButton).toBeDisabled();
    resolveSignup({
      ok: false,
      status: 409,
      data: { message: "This email already exists on the server" },
    });

    await waitFor(() => {
      expect(screen.getByText("This email already exists on the server")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Create Account" })).toBeEnabled();
  });
});
