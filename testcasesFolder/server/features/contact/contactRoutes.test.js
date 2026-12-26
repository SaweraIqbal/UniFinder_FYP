import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { installMocks, resetMocks, startExpressApp } from "../../testHelpers/mockEnv.js";

installMocks();

const { default: contactRoutes } = await import("../../../../server/features/contact/contactRoutes.js");

test("POST /api/contact/university-not-found validates input and rate-limits after 5 requests (429)", async (t) => {
  resetMocks();
  process.env.CONTACT_EMAIL = "admin@unifinder.test";

  const app = express();
  app.use(express.json());
  app.use("/api", contactRoutes);

  const { baseUrl, close } = await startExpressApp(app);
  t.after(close);

  // First 5 requests pass rate limiter (1 invalid payload -> 422, 4 valid -> 200)
  const invalidRes = await fetch(`${baseUrl}/api/contact/university-not-found`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "A", email: "not-an-email", universityName: "X" }),
  });
  assert.equal(invalidRes.status, 422);

  for (let i = 0; i < 4; i++) {
    const res = await fetch(`${baseUrl}/api/contact/university-not-found`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Admin",
        email: "admin@example.edu.pk",
        universityName: "Example University",
        message: "Please add our university.",
      }),
    });
    assert.equal(res.status, 200, `expected 200 on request #${i + 2}`);
  }

  // 6th request exceeds max=5 and must return 429
  const limitedRes = await fetch(`${baseUrl}/api/contact/university-not-found`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test Admin",
      email: "admin@example.edu.pk",
      universityName: "Example University",
    }),
  });
  assert.equal(limitedRes.status, 429);
  assert.match((await limitedRes.json()).message, /Too many requests/i);
});
