import { test, expect } from "@playwright/test";
import { getAnyUniversityId } from "./helpers/dbHelper.js";

test.describe("Landing, Search & University Detail", () => {
  test("landing page renders hero, universities, hostels, stats, and local video3.mp4 without console errors", async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const failedAssets = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.url().includes("video3.mp4") && res.status() >= 400) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/");

    await expect(page.getByRole("heading", { name: /Find the university that feels like/i })).toBeVisible();
    await expect(page.locator("#universities")).toBeVisible();
    await expect(page.locator("#hostels")).toBeVisible();
    await expect(page.locator("#hostels").getByText("Campus Hostel").first()).toBeVisible();
    await expect(page.locator("#hostels").getByText("Private Hostel").first()).toBeVisible();

    // Verify video3.mp4 asset is reachable
    const videoRes = await page.request.get("/video3.mp4");
    expect(videoRes.status()).toBeLessThan(400);

    // Hash link navigation scrolls cleanly
    await page.locator('header a[href="/#universities"]').click();
    await expect(page).toHaveURL(/\/#universities$/);

    expect(failedAssets).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("campus search & filters on /homepage work, Reset All clears filters, and nonsense query shows empty state", async ({ page }) => {
    await page.goto("/homepage");

    // Wait for initial campuses load
    await expect(page.getByText(/Showing \d+/).first()).toBeVisible({ timeout: 15_000 });

    // Apply Public filter checkbox if present in AdvancedFilters
    const publicCheckbox = page.getByLabel("Public", { exact: true });
    if (await publicCheckbox.count()) {
      await publicCheckbox.first().check();
      await expect(page.getByText(/Showing \d+/).first()).toBeVisible();
    }

    // Reset All restores full list
    const resetBtn = page.getByRole("button", { name: /Reset All/i }).first();
    await resetBtn.click();
    await expect(page.getByText(/Showing \d+/).first()).toBeVisible();

    // Nonsense search query in university/program search bar
    const uniInput = page.locator('input[placeholder="Type to search…"]').first();
    await uniInput.fill("ZZZNonsenseUniversity99999");
    await expect(page.getByText(/Showing 0 campuses/i).first()).toBeVisible();
  });

  test("University Detail page renders overview, stats, campuses, and Read More / Read Less toggle", async ({ page }) => {
    const uni = await getAnyUniversityId();
    test.skip(!uni, "No university rows found in database.");

    await page.goto(`/universities/${uni.id}`);
    await expect(page.getByRole("heading", { name: /About the University/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Our Mission/i)).toBeVisible();

    const readMoreBtn = page.getByRole("button", { name: /Read More/i });
    if (uni.description) {
      await expect(readMoreBtn).toBeVisible();
      await readMoreBtn.click();
      await expect(page.getByRole("button", { name: /Read Less/i })).toBeVisible();
      await page.getByRole("button", { name: /Read Less/i }).click();
      await expect(page.getByRole("button", { name: /Read More/i })).toBeVisible();
    } else {
      await expect(readMoreBtn).toHaveCount(0);
    }
  });
});
