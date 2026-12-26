import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  listUniversities: vi.fn(),
  getUniversityById: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@client-src/features/university/api/university.js", () => ({
  listUniversities: mocks.listUniversities,
  getUniversityById: mocks.getUniversityById,
}));

vi.mock("@client-src/shared/api/client", () => ({ API: "" }));
vi.mock("react-toastify", () => ({
  toast: { success: mocks.toastSuccess },
}));

import Universities from "@client-src/features/landing/components/Universities.jsx";
import UniversityDetailPage from "@client-src/features/university/pages/UniversityDetailPage.jsx";
import UniversityInfo from "@client-src/features/university/components/universityInfo.jsx";

beforeEach(() => {
  vi.clearAllMocks();
  global.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
  global.fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
});

describe("university search and detail smoke flows", () => {
  it("renders the university search empty state", async () => {
    mocks.listUniversities.mockResolvedValue([]);
    render(
      <MemoryRouter>
        <Universities />
      </MemoryRouter>,
    );

    expect(await screen.findByText("No approved universities found.")).toBeInTheDocument();
  });

  it("opens the campus detail page when a university has exactly one campus", async () => {
    mocks.listUniversities.mockResolvedValue([
      { id: "uni-1", name: "Test University", total_campuses: 1 },
    ]);
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => [{ id: "campus-1" }],
    }));

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Universities />} />
          <Route path="/campus-detail" element={<p>Campus detail route</p>} />
          <Route path="/universities/:id" element={<p>University detail route</p>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "View Details" }));
    expect(await screen.findByText("Campus detail route")).toBeInTheDocument();
  });

  it("keeps the university detail route when it has multiple campuses", async () => {
    mocks.listUniversities.mockResolvedValue([
      { id: "uni-1", name: "Test University", total_campuses: 2 },
    ]);
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => [{ id: "campus-1" }, { id: "campus-2" }],
    }));

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Universities />} />
          <Route path="/campus-detail" element={<p>Campus detail route</p>} />
          <Route path="/universities/:id" element={<p>University detail route</p>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "View Details" }));
    expect(await screen.findByText("University detail route")).toBeInTheDocument();
  });

  it("renders a detail page with missing optional data and no Read More control", async () => {
    mocks.getUniversityById.mockResolvedValue({
      id: "uni-1",
      name: "Test University",
      about_text: "A brief overview.",
    });
    render(
      <MemoryRouter initialEntries={["/universities/uni-1"]}>
        <Routes>
          <Route path="/universities/:id" element={<UniversityDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Test University" })).toBeInTheDocument();
    expect(screen.getByText("A brief overview.")).toBeInTheDocument();
    expect(screen.getByText("Website")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Read More/i })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("No campus information available yet.")).toBeInTheDocument());
  });

  it("expands and collapses additional university description text", () => {
    render(<UniversityInfo university={{ about_text: "Overview", description: "Additional details." }} />);
    const additionalText = screen.getByText("Additional details.");

    expect(additionalText.closest("[aria-hidden='true']")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Read More" }));
    expect(screen.getByRole("button", { name: "Read Less" })).toHaveAttribute("aria-expanded", "true");
    expect(additionalText.closest("[aria-hidden='false']")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Read Less" }));
    expect(screen.getByRole("button", { name: "Read More" })).toHaveAttribute("aria-expanded", "false");
    expect(additionalText.closest("[aria-hidden='true']")).not.toBeNull();
  });
});
