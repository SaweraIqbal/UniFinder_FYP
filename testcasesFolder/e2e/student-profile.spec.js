import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { createVerifiedE2EUser, cleanupE2EUsers, seedSessionInBrowser } from "./helpers/dbHelper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VALID_PDF = path.resolve(__dirname, "fixtures/test-doc.pdf");
const INVALID_EXE = path.resolve(__dirname, "fixtures/invalid-file.exe");

test.describe("Student Profile Lifecycle", () => {
  let student;

  test.beforeAll(async () => {
    student = await createVerifiedE2EUser({ role: "student", name: "E2E Profile Student" });
  });

  test.afterAll(async () => {
    await cleanupE2EUsers();
  });

  test("full student profile: personal info, academic records, entry tests (0 values), preferences, and file upload", async ({ page }) => {
    test.setTimeout(90_000);
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await seedSessionInBrowser(page, student);
    await page.goto("/profile");
    await expect(page.locator("#personal")).toBeVisible();
    await expect(page.locator("#academic")).toBeVisible();
    await expect(page.locator("#tests")).toBeVisible();
    await expect(page.locator("#preferences")).toBeVisible();

    // ── 1. Personal Info: validation, save, reload persistence ──────────────
    const personal = page.locator("#personal");
    await personal.getByRole("button", { name: "Edit" }).click();

    // Wait for background fetchProfileForEdit to finish so inputs are enabled
    await expect(personal.locator('input[placeholder="12345-1234567-1"]')).toBeEnabled();

    // Trigger CNIC & mobile validation errors
    await personal.locator('input[placeholder="12345-1234567-1"]').fill("12345-BAD");
    await personal.locator('input[placeholder="03XX-XXXXXXX"]').first().fill("051-1234567");
    await personal.getByRole("button", { name: "Save" }).click();

    await expect(personal.getByText("Format: 12345-1234567-1")).toBeVisible();
    await expect(personal.getByText("Format: 03XX-XXXXXXX")).toBeVisible();

    // Fill all required fields + valid CNIC & mobile
    await personal.locator('input[placeholder="As on CNIC"]').fill("Ali Raza E2E");
    await personal.locator('input[placeholder="Father / Guardian name"]').fill("Tariq Mehmood");
    await personal.locator('input[placeholder="DD / MM / YYYY"]').fill("15052003");
    await personal.locator("h2").click();
    await personal.locator("select").first().selectOption("Male");
    await personal.locator('input[placeholder="12345-1234567-1"]').fill("35202-1234567-1");
    await personal.locator('input[placeholder="03XX-XXXXXXX"]').first().fill("0300-1234567");
    await personal.locator("select").nth(1).selectOption("Punjab");
    await personal.locator('input[placeholder="District"]').fill("Lahore");
    await personal.locator('input[placeholder="Current city"]').fill("Lahore");
    await personal.locator('textarea[placeholder="Permanent address"]').fill("123 Model Town, Lahore");

    // ── Document Upload inside Personal Info ────────────────────────────────
    const cnicFileInput = personal.locator('input[type="file"]').nth(1);
    await cnicFileInput.setInputFiles(INVALID_EXE);
    await expect(personal.getByText(/Only PDF, JPG, and PNG files are allowed/i)).toBeVisible();

    await cnicFileInput.setInputFiles(VALID_PDF);
    await expect(personal.locator(".bg-green-50")).toBeVisible({ timeout: 10_000 });

    await personal.getByRole("button", { name: "Save" }).click();
    await expect(personal.getByText("Saved")).toBeVisible();

    // Reload to verify DB persistence + masked CNIC
    await page.reload();
    await expect(page.locator("#personal")).toContainText("Ali Raza E2E");
    await expect(page.locator("#personal")).toContainText("XXXXX-XXXXXXX-1");

    // ── 2. Academic Records: numeric 0, edit, reload, delete ────────────────
    const academic = page.locator("#academic");
    await academic.getByRole("button", { name: "Edit" }).click();
    await academic.getByRole("button", { name: /Add academic record/i }).click();

    await academic.locator("select").first().selectOption("Matric");
    await academic.locator('input[placeholder="School / University name"]').fill("E2E Grammar School");
    await academic.getByLabel("Marks").check();
    await academic.locator('input[placeholder="980"]').fill("0");
    await academic.locator('input[placeholder="1100"]').fill("1100");
    await academic.getByRole("button", { name: "Add", exact: true }).click();

    await expect(academic.getByText("E2E Grammar School")).toBeVisible();
    await expect(academic.getByText("0/1100")).toBeVisible();

    // Edit record (SectionCard's Edit button is hidden while in edit mode, so record's Edit is .first())
    await academic.getByRole("button", { name: "Edit" }).first().click();
    await academic.locator('input[placeholder="School / University name"]').fill("E2E Grammar School Updated");
    await academic.getByRole("button", { name: "Save" }).nth(1).click();
    await expect(academic.getByText("E2E Grammar School Updated")).toBeVisible();

    await page.reload();
    await expect(page.locator("#academic")).toContainText("E2E Grammar School Updated");
    await expect(page.locator("#academic")).toContainText("0/1100");

    // Delete record
    await page.locator("#academic").getByRole("button", { name: "Edit" }).click();
    await page.locator("#academic").getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).last().click();
    await expect(page.locator("#academic")).toContainText("No academic records added yet.");

    // ── 3. Entry Tests: score 0 & percentile 0, cancel unsaved ──────────────
    const tests = page.locator("#tests");
    await tests.getByRole("button", { name: "Edit" }).click();
    await tests.getByRole("button", { name: /Add test score/i }).click();

    await tests.locator("select").first().selectOption("ECAT");
    await tests.locator('input[placeholder="e.g. 1200"]').fill("0");
    await tests.locator('input[placeholder="e.g. 85.5"]').fill("0");
    await tests.getByRole("button", { name: "Add", exact: true }).click();

    await expect(tests.getByText(/Score: 0/)).toBeVisible();

    // Start another add and Cancel -> reverts cleanly
    await tests.getByRole("button", { name: /Add test score/i }).click();
    await tests.locator("select").first().selectOption("NET");
    await tests.getByRole("button", { name: "Cancel" }).nth(1).click();
    await expect(tests.getByText("NET", { exact: true })).not.toBeVisible();

    // ── 4. Admission Preferences: Cancel reverts, Save + reload persists ────
    const prefs = page.locator("#preferences");
    await prefs.getByRole("button", { name: "Edit" }).click();
    await prefs.locator('input[placeholder*="Computer Science"]').fill("Temporary Program");
    await prefs.getByRole("button", { name: "Add", exact: true }).click();
    await expect(prefs.getByText("Temporary Program")).toBeVisible();
    await prefs.getByRole("button", { name: "Cancel" }).click();
    await expect(prefs.getByText("Temporary Program")).not.toBeVisible();

    await prefs.getByRole("button", { name: "Edit" }).click();
    await prefs.locator('input[placeholder*="Computer Science"]').fill("Software Engineering");
    await prefs.getByRole("button", { name: "Add", exact: true }).click();
    await prefs.getByRole("button", { name: "Lahore", exact: true }).click();
    await prefs.getByLabel("On-Campus").check();
    await prefs.getByRole("button", { name: "Save" }).click();
    await expect(prefs.getByText("Saved")).toBeVisible();

    await page.reload();
    await expect(page.locator("#preferences")).toContainText("Software Engineering");
    await expect(page.locator("#preferences")).toContainText("Lahore");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
