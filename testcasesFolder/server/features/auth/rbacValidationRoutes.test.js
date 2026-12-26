import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import {
  installMocks,
  resetMocks,
  setDbHandler,
  startExpressApp,
  TEST_JWT_SECRET,
} from "../../testHelpers/mockEnv.js";

installMocks();

const { default: authRoutes } = await import("../../../../server/features/auth/authRoutes.js");
const { default: universityRoutes } = await import("../../../../server/features/university/universityRoutes.js");

function headers(id, role, contentType = "application/json") {
  return {
    Authorization: `Bearer ${jwt.sign({ id, role }, TEST_JWT_SECRET, { expiresIn: "1h" })}`,
    "Content-Type": contentType,
  };
}

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use("/api/auth", authRoutes);
  app.use("/api", universityRoutes);
  return app;
}

test("legacy Student_Profile validation rejects malformed fields before database access", async (t) => {
  resetMocks();
  setDbHandler((_sql, _values, callback) => callback(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const malformedCnic = await fetch(`${baseUrl}/api/auth/Student_profile`, {
    method: "POST",
    headers: headers("student-1", "student"),
    body: JSON.stringify({ cnic: 1234567890123 }),
  });
  assert.equal(malformedCnic.status, 400);

  const oversizedName = await fetch(`${baseUrl}/api/auth/Student_profile`, {
    method: "POST",
    headers: headers("student-1", "student"),
    body: JSON.stringify({ full_name: "A".repeat(151) }),
  });
  assert.equal(oversizedName.status, 400);
});

test("university account and invitation password validation reject invalid email and weak password", async (t) => {
  resetMocks();
  setDbHandler((_sql, _values, callback) => callback(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const invalidEmail = await fetch(`${baseUrl}/api/university/account`, {
    method: "PUT",
    headers: headers("uni-owner", "university"),
    body: JSON.stringify({ user_uid: "uni-owner", email: "not-an-email" }),
  });
  assert.equal(invalidEmail.status, 400);

  const weakAccountPassword = await fetch(`${baseUrl}/api/university/account`, {
    method: "PUT",
    headers: headers("uni-owner", "university"),
    body: JSON.stringify({ user_uid: "uni-owner", password: "weak" }),
  });
  assert.equal(weakAccountPassword.status, 400);

  const weakInvitationPassword = await fetch(`${baseUrl}/api/university/invitation/invite-token`, {
    method: "POST",
    headers: headers("any-user", "student", "application/x-www-form-urlencoded"),
    body: new URLSearchParams({ password: "weak" }),
  });
  assert.equal(weakInvitationPassword.status, 400);
  assert.match(await weakInvitationPassword.text(), /Password not accepted/);
});

test("non-admin users cannot approve or reject admin-managed requests", async (t) => {
  resetMocks();
  setDbHandler((_sql, _values, callback) => callback(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);
  const nonAdmin = headers("student-1", "student");

  const routes = [
    "/api/admin/verifications/request-1/approve",
    "/api/admin/verifications/request-1/reject",
    "/api/admin/program-requests/request-1/approve",
    "/api/admin/program-requests/request-1/reject",
  ];
  for (const route of routes) {
    const response = await fetch(`${baseUrl}${route}`, {
      method: "PUT",
      headers: nonAdmin,
      body: JSON.stringify({ reason: "test" }),
    });
    assert.equal(response.status, 403, `${route} should be admin-only`);
  }
});
