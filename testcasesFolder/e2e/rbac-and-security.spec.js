import { test, expect } from "@playwright/test";
import { API_URL, createVerifiedE2EUser, cleanupE2EUsers, seedSessionInBrowser } from "./helpers/dbHelper.js";

test.describe("RBAC & Security (Real Browser)", () => {
  let student;

  test.beforeAll(async () => {
    student = await createVerifiedE2EUser({ role: "student", name: "E2E RBAC Student" });
  });

  test.afterAll(async () => {
    await cleanupE2EUsers();
  });

  test("logged-out user visiting protected routes is redirected to /login", async ({ page }) => {
    const protectedUrls = [
      "/profile",
      "/search?program=Computer%20Science",
      "/university/dashboard",
      "/campus/dashboard",
      "/admin/dashboard",
    ];

    for (const url of protectedUrls) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/login$/, { timeout: 10_000 });
    }
  });

  test("logged-in student navigating to university, campus, or admin dashboards is blocked/redirected", async ({ page }) => {
    await seedSessionInBrowser(page, student);

    for (const url of ["/university/dashboard", "/campus/dashboard", "/admin/dashboard"]) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/homepage$/);
    }
  });

  test("API enforces 401 unauthenticated, 403 cross-user, and 404 on private/document static paths", async ({ page, request }) => {
    // Unauthenticated -> 401
    for (const endpoint of [
      "/api/student/applications",
      "/api/universities/me/application-counts",
      "/api/campus/any-uid/profile",
      "/api/university/any-uid/profile",
      "/api/student/profile",
    ]) {
      const res = await request.get(`${API_URL}${endpoint}`);
      expect(res.status(), `expected 401 for ${endpoint}`).toBe(401);
    }

    // Seed student JWT in sessionStorage
    const token = await seedSessionInBrowser(page, student);

    // Cross-role / cross-user -> 403
    const campusStatsRes = await request.get(`${API_URL}/api/campus/victim-campus/overview-stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(campusStatsRes.status()).toBe(403);

    const uniProfileRes = await request.get(`${API_URL}/api/university/victim-uni/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(uniProfileRes.status()).toBe(403);

    // Direct public static access to sensitive /uploads paths -> 404
    for (const blockedPath of [
      "/uploads/hostels/documents/secret.pdf",
      "/uploads/hostels/students/cnic.jpg",
      "/uploads/sample.pdf",
    ]) {
      const res = await request.get(`${API_URL}${blockedPath}`);
      expect(res.status(), `expected 404 for ${blockedPath}`).toBe(404);
    }
  });
});
