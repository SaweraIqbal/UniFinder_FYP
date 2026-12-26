import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  fetchTestScores: vi.fn(),
  createTestScore: vi.fn(),
  updateTestScore: vi.fn(),
  deleteTestScore: vi.fn(),
  fetchProfileForEdit: vi.fn(),
  saveProfile: vi.fn(),
  uploadAvatar: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@client-src/features/profile/api/studentProfile.js", () => ({
  fetchTestScores: mocks.fetchTestScores,
  createTestScore: mocks.createTestScore,
  updateTestScore: mocks.updateTestScore,
  deleteTestScore: mocks.deleteTestScore,
  fetchProfileForEdit: mocks.fetchProfileForEdit,
  saveProfile: mocks.saveProfile,
  uploadAvatar: mocks.uploadAvatar,
}));

vi.mock("@client-src/features/auth/AuthContext.jsx", () => ({
  useAuth: () => ({ updateUser: vi.fn() }),
}));

vi.mock("@client-src/shared/api/client", () => ({ API: "" }));
vi.mock("react-toastify", () => ({
  toast: { error: mocks.toastError },
}));

import EntryTestSection from "@client-src/features/profile/components/sections/EntryTestSection.jsx";
import PersonalInfoSection from "@client-src/features/profile/components/sections/PersonalInfoSection.jsx";
import UploadDropzone from "@client-src/features/profile/components/UploadDropzone.jsx";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchTestScores.mockResolvedValue({
    ok: true,
    data: [{ id: "test-1", test_type: "ECAT", score: 0, percentile: 0 }],
  });
  mocks.fetchProfileForEdit.mockResolvedValue({ ok: true, data: { full_name: "Original Name" } });
});

describe("student profile flows", () => {
  it("renders a zero percentile", async () => {
    render(<EntryTestSection targetLevel="BS" />);
    expect(await screen.findByText(/0%ile/)).toBeInTheDocument();
  });

  it("Cancel discards unsaved personal-information edits", async () => {
    render(<PersonalInfoSection profile={{ full_name: "Original Name" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const nameInput = await screen.findByPlaceholderText("As on CNIC");
    fireEvent.change(nameInput, { target: { value: "Unsaved Name" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByPlaceholderText("As on CNIC")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Original Name")).toBeInTheDocument();
    expect(screen.queryByText("Unsaved Name")).not.toBeInTheDocument();
  });

  it("surfaces failed test-score saves without crashing the editor", async () => {
    mocks.createTestScore.mockResolvedValue({
      ok: false,
      data: { message: "Test score could not be saved" },
    });
    const { container } = render(<EntryTestSection targetLevel="BS" />);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Add test score" }));
    fireEvent.change(container.querySelector("select"), { target: { value: "ECAT" } });
    fireEvent.click(screen.getByRole("button", { name: "Add", exact: true }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith("Test score could not be saved");
    });
    expect(screen.getByText("Test Type")).toBeInTheDocument();
  });

  it("shows upload backend errors and stays mounted", async () => {
    const uploadFn = vi.fn().mockResolvedValue({
      ok: false,
      data: { message: "Document storage is unavailable" },
    });
    const { container } = render(<UploadDropzone label="Score Card" uploadFn={uploadFn} />);
    const file = new File(["score"], "score.pdf", { type: "application/pdf" });
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [file] },
    });

    expect(await screen.findByText("Document storage is unavailable")).toBeInTheDocument();
    expect(screen.getByText("Score Card")).toBeInTheDocument();
  });
});
