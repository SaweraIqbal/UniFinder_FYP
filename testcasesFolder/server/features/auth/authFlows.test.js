import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcryptjs";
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

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use("/api/auth", authRoutes);
  return app;
}

const jsonRequest = (baseUrl, path, body) => fetch(`${baseUrl}${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

test("signup rejects duplicate email and weak password, then creates a valid account", async (t) => {
  resetMocks();
  let duplicateSignup = true;
  setDbHandler((sql, _values, callback) => {
    if (String(sql).includes("SELECT id FROM Student_signup")) {
      return callback(null, duplicateSignup ? [{ id: "existing" }] : []);
    }
    return callback(null, []);
  });
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const validSignup = {
    name: "Test Student",
    username: "test-student",
    email: "student@example.com",
    password: "StrongPass1!",
    role: "student",
  };

  const duplicate = await jsonRequest(baseUrl, "/api/auth/signup", validSignup);
  assert.equal(duplicate.status, 409);

  duplicateSignup = false;
  const weak = await jsonRequest(baseUrl, "/api/auth/signup", { ...validSignup, password: "weak" });
  assert.equal(weak.status, 400);

  const success = await jsonRequest(baseUrl, "/api/auth/signup", validSignup);
  assert.equal(success.status, 201);
  assert.equal((await success.json()).verificationRequired, true);
});

test("login distinguishes missing account and wrong password, and returns a verifiable token", async (t) => {
  resetMocks();
  const passwordHash = await bcrypt.hash("StrongPass1!", 4);
  setDbHandler((_sql, values, callback) => {
    if (values[0] === "missing@example.com") return callback(null, []);
    return callback(null, [{
      id: "student-1",
      email: "student@example.com",
      name: "Test Student",
      username: "test-student",
      role: "student",
      email_verified: 1,
      password: passwordHash,
    }]);
  });
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const missing = await jsonRequest(baseUrl, "/api/auth/login", {
    email: "missing@example.com",
    password: "StrongPass1!",
  });
  assert.equal(missing.status, 404);

  const wrongPassword = await jsonRequest(baseUrl, "/api/auth/login", {
    email: "student@example.com",
    password: "WrongPass1!",
  });
  assert.equal(wrongPassword.status, 401);

  const valid = await jsonRequest(baseUrl, "/api/auth/login", {
    email: "student@example.com",
    password: "StrongPass1!",
  });
  assert.equal(valid.status, 200);
  const body = await valid.json();
  assert.equal(jwt.verify(body.token, TEST_JWT_SECRET).id, "student-1");
  assert.equal(body.user.role, "student");
});

test("forgot/reset password endpoints reject malformed email, missing token, and weak password", async (t) => {
  resetMocks();
  setDbHandler((_sql, _values, callback) => callback(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const badEmail = await jsonRequest(baseUrl, "/api/auth/forgot-password", { email: "not-an-email" });
  assert.equal(badEmail.status, 400);

  const missingToken = await jsonRequest(baseUrl, "/api/auth/reset-password", {
    password: "StrongPass1!",
  });
  assert.equal(missingToken.status, 400);

  const weakPassword = await jsonRequest(baseUrl, "/api/auth/reset-password", {
    token: "reset-token",
    password: "weak",
  });
  assert.equal(weakPassword.status, 400);
});
