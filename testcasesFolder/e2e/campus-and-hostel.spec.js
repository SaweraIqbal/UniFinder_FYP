import { test, expect } from "@playwright/test";
import { loginViaUi } from "./helpers/dbHelper.js";

const CAMPUS_EMAIL = process.env.E2E_CAMPUS_EMAIL;
const CAMPUS_PASS = process.env.E2E_CAMPUS_PASSWORD;
const HOSTEL_EMAIL = process.env.E2E_HOSTEL_EMAIL;
const HOSTEL_PASS = process.env.E2E_HOSTEL_PASSWORD;

test.describe("Campus & Hostel Flows", () => {
  test("public /hostels listing page renders without errors", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/hostels");
    await expect(page.locator("body")).toBeVisible();
    await expect(page.getByText(/Hostel/i).first()).toBeVisible({ timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  });

  test("campus dashboard loads overview stats, programs, facilities, and societies", async ({ page }) => {
    test.skip(
      !CAMPUS_EMAIL || !CAMPUS_PASS,
      "Env-gated: set E2E_CAMPUS_EMAIL and E2E_CAMPUS_PASSWORD to run Campus Dashboard E2E tests.",
    );

    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginViaUi(page, { email: CAMPUS_EMAIL, password: CAMPUS_PASS });
    await expect(page).toHaveURL(/\/campus\/dashboard$/);

    for (const label of ["Overview", "Program Offerings", "Facilities & Environment", "Societies"]) {
      await page.getByRole("button", { name: label }).first().click();
    }

    expect(pageErrors).toEqual([]);
  });

  test("hostel owner dashboard renders without errors", async ({ page }) => {
    test.skip(
      !HOSTEL_EMAIL || !HOSTEL_PASS,
      "Env-gated: set E2E_HOSTEL_EMAIL and E2E_HOSTEL_PASSWORD to run Hostel Dashboard E2E tests.",
    );

    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginViaUi(page, { email: HOSTEL_EMAIL, password: HOSTEL_PASS });
    await expect(page).toHaveURL(/\/hostel\/dashboard$/);
    expect(pageErrors).toEqual([]);
  });
});
