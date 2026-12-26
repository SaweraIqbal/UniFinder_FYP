import { test, expect } from "@playwright/test";
import { createVerifiedE2EUser, cleanupE2EUsers, loginViaUi } from "./helpers/dbHelper.js";

test.describe("Authentication & Session", () => {
  let student;

  test.beforeAll(async () => {
    student = await createVerifiedE2EUser({ role: "student", name: "E2E Auth Student" });
  });

  test.afterAll(async () => {
    await cleanupE2EUsers();
  });

  test("invalid login shows real error message and stays on /login", async ({ page }) => {
    await page.goto("/login");
    await page.locator('input[name="email"]').fill(student.email);
    await page.locator('input[name="password"]').fill("WrongPassword99!");
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText(/incorrect password/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    const token = await page.evaluate(() => sessionStorage.getItem("token"));
    expect(token).toBeNull();
  });

  test("signup form enforces client validation for email, weak password, and mismatch", async ({ page }) => {
    await page.goto("/signup/student");

    await page.locator('input[name="fullName"]').fill("E2E Signup Check");
    await page.locator('input[name="username"]').fill("e2esignup");
    await page.locator('input[name="email"]').fill("not-an-email");
    await page.locator('input[name="password"]').fill("weak");
    await page.locator('input[name="confirmPassword"]').fill("different");
    await page.locator('button[type="submit"]').click();

    // Native email validation or custom error keeps user on /signup/student
    await expect(page).toHaveURL(/\/signup\/student$/);
    const emailInvalid = await page.locator('input[name="email"]').evaluate((el) => !el.validity.valid);
    expect(emailInvalid).toBe(true);

    // Fix email so React validate() runs for weak password & mismatch
    await page.locator('input[name="email"]').fill("valid.check@example.com");
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText(/Password must be at least 8 characters/i)).toBeVisible();
    await expect(page.getByText(/Passwords do not match/i)).toBeVisible();
    await expect(page).toHaveURL(/\/signup\/student$/);
  });

  test("valid student login stores sessionStorage token, persists across reload, and logout clears session", async ({ page }) => {
    await loginViaUi(page, { email: student.email, password: student.password });
    await expect(page).toHaveURL(/\/homepage$/);

    const sessionBeforeReload = await page.evaluate(() => ({
      token: sessionStorage.getItem("token"),
      user: sessionStorage.getItem("user"),
    }));
    expect(sessionBeforeReload.token).toBeTruthy();
    expect(JSON.parse(sessionBeforeReload.user).email).toBe(student.email);

    // Reload and verify session persists
    await page.reload();
    await expect(page).toHaveURL(/\/homepage$/);
    const tokenAfterReload = await page.evaluate(() => sessionStorage.getItem("token"));
    expect(tokenAfterReload).toBeTruthy();

    // Logout via Navbar avatar dropdown
    await page.locator('header button:has(img[alt="Profile"])').click();
    await page.getByRole("button", { name: /Log Out/i }).click();

    await expect(page).toHaveURL(/\/$/);
    const sessionAfterLogout = await page.evaluate(() => ({
      token: sessionStorage.getItem("token"),
      user: sessionStorage.getItem("user"),
      userId: sessionStorage.getItem("userId"),
    }));
    expect(sessionAfterLogout.token).toBeNull();
    expect(sessionAfterLogout.user).toBeNull();
    expect(sessionAfterLogout.userId).toBeNull();

    // Revisiting protected URL after logout redirects to /login
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login$/);
  });
});
