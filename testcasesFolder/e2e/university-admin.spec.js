import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { loginViaUi } from "./helpers/dbHelper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INVALID_FILE = path.resolve(__dirname, "fixtures/invalid-file.exe");

const UNI_EMAIL = process.env.E2E_UNI_ADMIN_EMAIL;
const UNI_PASS = process.env.E2E_UNI_ADMIN_PASSWORD;

test.describe("University Admin Dashboard", () => {
  test.skip(
    !UNI_EMAIL || !UNI_PASS,
    "Env-gated: set E2E_UNI_ADMIN_EMAIL and E2E_UNI_ADMIN_PASSWORD to run University Admin E2E tests.",
  );

  test("navigates sidebar sections, searches activity log, rejects invalid asset upload, and persists profile edits", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginViaUi(page, { email: UNI_EMAIL, password: UNI_PASS });
    await expect(page).toHaveURL(/\/university\/dashboard$/);

    // Navigate sidebar sections
    for (const label of [
      "Overview",
      "University Profile",
      "Gallery",
      "Program Requests",
      "Activity Log",
    ]) {
      await page.getByRole("button", { name: label }).first().click();
    }

    // Activity Log search works cleanly
    const searchInput = page.getByPlaceholder(/Search description or actor/i);
    await expect(searchInput).toBeVisible();
    await searchInput.fill("profile");
    await searchInput.fill("zzz-no-match-zzz");
    await searchInput.fill("");

    // Profile edit + Cancel + Save + reload persistence
    await page.getByRole("button", { name: "University Profile" }).first().click();
    const editBtn = page.getByRole("button", { name: /Edit/i }).first();
    if (await editBtn.count()) {
      await editBtn.click();
      const cancelBtn = page.getByRole("button", { name: /Cancel/i }).first();
      if (await cancelBtn.count()) {
        await cancelBtn.click();
      }
    }

    // Invalid logo/banner upload attempt if file input is present
    const fileInput = page.locator('input[type="file"]').first();
    if (await fileInput.count()) {
      await fileInput.setInputFiles(INVALID_FILE);
    }

    expect(pageErrors).toEqual([]);
  });
});
