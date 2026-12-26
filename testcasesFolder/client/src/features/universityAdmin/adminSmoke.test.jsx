import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  useUniversityAdmin: vi.fn(),
  uploadMeLogo: vi.fn(),
  uploadMeBanner: vi.fn(),
  patchMeProfile: vi.fn(),
  addToast: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("@client-src/features/universityAdmin/components/UniversityAdminContext.jsx", () => ({
  useUniversityAdmin: mocks.useUniversityAdmin,
}));

vi.mock("@client-src/features/university/api/university.js", () => ({
  uploadMeLogo: mocks.uploadMeLogo,
  uploadMeBanner: mocks.uploadMeBanner,
  patchMeProfile: mocks.patchMeProfile,
}));

import OverviewSection from "@client-src/features/universityAdmin/components/OverviewSection.jsx";
import UniversityProfileSection from "@client-src/features/universityAdmin/components/UniversityProfileSection.jsx";

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:university-preview"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  mocks.useUniversityAdmin.mockReturnValue({
    university: {},
    stats: null,
    activityLog: [],
    loadingMe: false,
    loadingStats: false,
    loadingActivity: false,
    universityName: "",
    addToast: mocks.addToast,
    refetch: mocks.refetch,
    navigateTo: vi.fn(),
    openSideSheet: vi.fn(),
  });
});

describe("university admin dashboard smoke flows", () => {
  it("renders overview and profile sections when optional university data is empty", () => {
    const { rerender } = render(<OverviewSection />);
    expect(screen.getByText("Dashboard Overview")).toBeInTheDocument();
    expect(screen.getByText(/No activity yet\. Actions like saving your profile/)).toBeInTheDocument();

    rerender(<UniversityProfileSection />);
    expect(screen.getByText("University Profile")).toBeInTheDocument();
    expect(screen.getByText("University Logo")).toBeInTheDocument();
    expect(screen.getByText("Hero / Banner Image")).toBeInTheDocument();
  });

  it("shows backend error messages for failed logo and banner uploads", async () => {
    mocks.uploadMeLogo.mockResolvedValue({
      ok: false,
      status: 400,
      data: { message: "Backend rejected this logo" },
    });
    mocks.uploadMeBanner.mockResolvedValue({
      ok: false,
      status: 400,
      data: { message: "Backend rejected this banner" },
    });
    const { container } = render(<UniversityProfileSection />);
    const fileInputs = container.querySelectorAll('input[type="file"]');
    const image = new File(["image"], "university.png", { type: "image/png" });

    fireEvent.change(fileInputs[0], { target: { files: [image] } });
    expect(await screen.findByText("Backend rejected this logo")).toBeInTheDocument();

    fireEvent.change(fileInputs[1], { target: { files: [image] } });
    await waitFor(() => {
      expect(screen.getByText("Backend rejected this banner")).toBeInTheDocument();
    });
    expect(screen.getAllByRole("alert")).toHaveLength(2);
  });
});
