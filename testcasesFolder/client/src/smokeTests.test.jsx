import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Hostels from "@client-src/features/landing/components/Hostels.jsx";
import ProfileSummaryCard from "@client-src/features/profile/components/ProfileSummaryCard.jsx";
import AcademicRecordsSection from "@client-src/features/profile/components/sections/AcademicRecordsSection.jsx";
import EntryTestSection from "@client-src/features/profile/components/sections/EntryTestSection.jsx";
import ActivityLogSection from "@client-src/features/universityAdmin/components/ActivityLogSection.jsx";

vi.mock("@client-src/features/auth/AuthContext.jsx", () => ({
  useAuth: () => ({ updateUser: vi.fn(), user: { id: "s1", role: "student" }, loading: false }),
}));

vi.mock("@client-src/features/profile/api/studentProfile", () => ({
  uploadAvatar: vi.fn(),
  fetchAcademicRecords: vi.fn(async () => ({
    ok: true,
    data: [
      {
        id: "rec-1",
        level_type: "Matric",
        institution: "Test School",
        score_type: "marks",
        marks_obtained: 0,
        marks_total: 1100,
        is_olevel: 0,
      },
      {
        id: "rec-2",
        level_type: "Bachelor",
        institution: "Test Uni",
        score_type: "cgpa",
        cgpa: 0,
        cgpa_scale: 4.0,
        is_olevel: 0,
      },
    ],
  })),
  createAcademicRecord: vi.fn(),
  updateAcademicRecord: vi.fn(),
  deleteAcademicRecord: vi.fn(),
  fetchTestScores: vi.fn(async () => ({
    ok: true,
    data: [
      {
        id: "t-1",
        test_type: "ECAT",
        score: 0,
        percentile: 0,
      },
    ],
  })),
  createTestScore: vi.fn(),
  updateTestScore: vi.fn(),
  deleteTestScore: vi.fn(),
}));

let mockActivityState = { activityLog: [], loadingActivity: false };
vi.mock("@client-src/features/universityAdmin/components/UniversityAdminContext", () => ({
  useUniversityAdmin: () => mockActivityState,
}));

describe("Frontend smoke tests (empty / missing / zero data)", () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  it("Landing Hostels renders empty state and handles campus/private/missing hostel types", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ hostels: [] }),
    });

    const { unmount } = render(
      <MemoryRouter>
        <Hostels />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText(/No approved hostels yet/i)).toBeInTheDocument();
    });
    unmount();

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hostels: [
          { id: "h1", name: "Campus Hall", hostel_type: "campus", rent_min: 0, amenities: null },
          { id: "h2", name: "University Residency", hostel_type: "university", gender: "girls", rent_min: 12000 },
          { id: "h3", name: "City Hostel", hostel_type: undefined, gender: undefined, rent_min: null },
        ],
      }),
    });

    render(
      <MemoryRouter>
        <Hostels />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText("Campus Hall")).toBeInTheDocument();
    });
    expect(screen.getByText("University Residency")).toBeInTheDocument();
    expect(screen.getByText("City Hostel")).toBeInTheDocument();
    expect(screen.getAllByText(/Rent on request/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Student Hostel")).toHaveLength(2);
    expect(screen.getByText("Girls Hostel")).toBeInTheDocument();
  });

  it("Student Profile components render numeric 0 values without crashing", async () => {
    render(
      <ProfileSummaryCard
        profile={{ full_name: "Zero Student", signup_email: "z@example.com", profile_completeness: 0 }}
        completeness={{
          percentage: 0,
          sections: { personal: 0, academic: 0, tests: 0, preferences: 0 },
        }}
        activeLevel="BS"
        onLevelChange={vi.fn()}
        onAvatarSaved={vi.fn()}
      />,
    );
    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.getByText("(0/35)")).toBeInTheDocument();
    expect(screen.getByText("(0/50)")).toBeInTheDocument();
    expect(screen.getByText("Tests (Optional)")).toBeInTheDocument();

    render(<AcademicRecordsSection targetLevel="BS" onSaved={vi.fn()} onEditChange={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText("0/1100")).toBeInTheDocument();
    });
    expect(screen.getByText("CGPA 0/4")).toBeInTheDocument();

    render(<EntryTestSection targetLevel="BS" onSaved={vi.fn()} onEditChange={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText(/Score: 0/)).toBeInTheDocument();
    });
  });

  it("University Admin ActivityLogSection searches cleanly when descriptions/actors are null or empty", () => {
    mockActivityState = {
      loadingActivity: false,
      activityLog: [
        { id: "a1", action: "profile_updated", actor_name: null, description: null, created_at: "2026-01-10T10:00:00Z" },
        { id: "a2", action: "logo_uploaded", actor_name: "Admin Ali", description: "", created_at: "2026-01-11T10:00:00Z" },
        { id: "a3", action: "banner_uploaded", actor_name: "", description: "Updated campus banner", created_at: "2026-01-12T10:00:00Z" },
      ],
    };

    render(<ActivityLogSection />);
    expect(screen.getByText("Showing 3 of 3 entries")).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search description or actor/i);
    fireEvent.change(searchInput, { target: { value: "banner" } });
    expect(screen.getByText("Showing 1 of 3 entries")).toBeInTheDocument();
    expect(screen.getByText("Updated campus banner")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "ali" } });
    expect(screen.getByText("Showing 1 of 3 entries")).toBeInTheDocument();
    expect(screen.getByText("Admin Ali")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "nonexistent-query" } });
    expect(screen.getByText(/No entries match your filters/i)).toBeInTheDocument();
  });
});
