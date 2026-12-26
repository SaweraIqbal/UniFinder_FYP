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

const { default: studentProfileRoutes } = await import("../../../../server/features/auth/studentProfileRoutes.js");

function makeStudentHeaders(id = "student-1") {
  const token = jwt.sign({ id, role: "student" }, TEST_JWT_SECRET, { expiresIn: "1h" });
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/student", studentProfileRoutes);
  return app;
}

test("PUT /api/student/profile rejects malformed CNIC and mobile formats with 400", async (t) => {
  resetMocks();
  setDbHandler((_sql, _vals, cb) => cb(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const badCnic = await fetch(`${baseUrl}/api/student/profile`, {
    method: "PUT",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ cnic: "12345-ABC" }),
  });
  assert.equal(badCnic.status, 400);
  assert.match((await badCnic.json()).message, /CNIC/i);

  const badMobile = await fetch(`${baseUrl}/api/student/profile`, {
    method: "PUT",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ mobile: "051-1234567" }),
  });
  assert.equal(badMobile.status, 400);
  assert.match((await badMobile.json()).message, /mobile/i);
});

test("PUT /api/student/profile handles non-string CNIC/mobile safely without leaking errors (flags 500 bug if unhandled)", async (t) => {
  resetMocks();
  setDbHandler((_sql, _vals, cb) => cb(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const res = await fetch(`${baseUrl}/api/student/profile`, {
    method: "PUT",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ cnic: 1234567890123 }),
  });
  const body = await res.json();

  // Never leak raw JS stack traces or SQL details
  assert.doesNotMatch(JSON.stringify(body), /TypeError|replace is not a function|SELECT|ER_/i);
  assert.equal(res.status, 400, `expected 400 for non-string CNIC, got ${res.status}: ${JSON.stringify(body)}`);
});

test("PUT /api/student/profile rejects oversized full_name/address cleanly without DB error", async (t) => {
  resetMocks();
  setDbHandler((sql, _vals, cb) => {
    if (String(sql).includes("INSERT INTO Student_Profile")) {
      const err = new Error("ER_DATA_TOO_LONG: Data too long for column 'full_name' at row 1");
      err.code = "ER_DATA_TOO_LONG";
      return cb(err);
    }
    return cb(null, []);
  });
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const res = await fetch(`${baseUrl}/api/student/profile`, {
    method: "PUT",
    headers: makeStudentHeaders(),
    body: JSON.stringify({
      full_name: "A".repeat(1000),
      address: "B".repeat(5000),
    }),
  });
  const body = await res.json();

  // Must NEVER leak raw MySQL error text or column names
  assert.doesNotMatch(JSON.stringify(body), /ER_DATA_TOO_LONG|Data too long|full_name|SELECT|INSERT/i);
  assert.equal(res.status, 400, `expected 400 for oversized profile input, got ${res.status}: ${JSON.stringify(body)}`);
});

test("PUT /api/student/profile never leaks raw DB error details on unexpected DB failure", async (t) => {
  resetMocks();
  setDbHandler((_sql, _vals, cb) => {
    const err = new Error("ER_ACCESS_DENIED_ERROR: Access denied for user 'root'@'localhost'");
    err.code = "ER_ACCESS_DENIED_ERROR";
    return cb(err);
  });
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const res = await fetch(`${baseUrl}/api/student/profile`, {
    method: "PUT",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ full_name: "Valid Name" }),
  });
  const body = await res.json();

  assert.equal(res.status, 500);
  assert.equal(body.message, "Server error");
  assert.doesNotMatch(JSON.stringify(body), /ER_ACCESS_DENIED|root@localhost|SELECT|INSERT/i);
});

test("academic record and test score validation rejects invalid ranges with 400", async (t) => {
  resetMocks();
  setDbHandler((_sql, _vals, cb) => cb(null, []));
  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const badMarks = await fetch(`${baseUrl}/api/student/academic-records`, {
    method: "POST",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ level_type: "Matric", marks_obtained: 1200, marks_total: 1100 }),
  });
  assert.equal(badMarks.status, 400);

  const badYears = await fetch(`${baseUrl}/api/student/academic-records`, {
    method: "POST",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ level_type: "Matric", start_year: 2024, end_year: 2020 }),
  });
  assert.equal(badYears.status, 400);

  const badCgpa = await fetch(`${baseUrl}/api/student/academic-records`, {
    method: "POST",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ level_type: "Bachelor", cgpa: 4.5, cgpa_scale: 4.0 }),
  });
  assert.equal(badCgpa.status, 400);

  const badTestDates = await fetch(`${baseUrl}/api/student/test-scores`, {
    method: "POST",
    headers: makeStudentHeaders(),
    body: JSON.stringify({ test_type: "ECAT", test_date: "2024-05-10", expiry_date: "2024-05-01" }),
  });
  assert.equal(badTestDates.status, 400);
});
