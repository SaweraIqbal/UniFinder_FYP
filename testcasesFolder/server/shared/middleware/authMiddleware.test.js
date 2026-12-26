import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { installMocks, resetMocks, setDbHandler, TEST_JWT_SECRET } from "../../testHelpers/mockEnv.js";

installMocks();

const { verifyToken, authorizeRoles } = await import("../../../../server/shared/middleware/authMiddleware.js");
const { signup } = await import("../../../../server/features/auth/controllers/authController.js");

function createMockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("verifyToken rejects missing Authorization header with 401", () => {
  const req = { headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  verifyToken(req, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test("verifyToken rejects non-Bearer and empty Bearer headers with 401", () => {
  for (const header of ["Basic abc", "Bearer ", "token-only"]) {
    const req = { headers: { authorization: header } };
    const res = createMockRes();
    let nextCalled = false;

    verifyToken(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 401, `expected 401 for "${header}"`);
    assert.equal(nextCalled, false);
  }
});

test("verifyToken rejects malformed and wrong-signature tokens with 403", () => {
  const badSecretToken = jwt.sign({ id: "u1", role: "student" }, "wrong-secret");
  for (const token of ["not-a-jwt", "a.b.c", badSecretToken]) {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let nextCalled = false;

    verifyToken(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 403, `expected 403 for malformed/bad token`);
    assert.equal(nextCalled, false);
  }
});

test("verifyToken rejects expired tokens with 403", () => {
  const expired = jwt.sign({ id: "u1", role: "student" }, TEST_JWT_SECRET, { expiresIn: -10 });
  const req = { headers: { authorization: `Bearer ${expired}` } };
  const res = createMockRes();
  let nextCalled = false;

  verifyToken(req, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("verifyToken accepts a valid token and sets req.user", () => {
  const valid = jwt.sign({ id: "u1", email: "s@example.com", role: "student" }, TEST_JWT_SECRET, { expiresIn: "1h" });
  const req = { headers: { authorization: `Bearer ${valid}` } };
  const res = createMockRes();
  let nextCalled = false;

  verifyToken(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(req.user.id, "u1");
  assert.equal(req.user.role, "student");
});

test("authorizeRoles blocks wrong roles (student hitting admin/university) with 403", () => {
  const adminGuard = authorizeRoles("admin");
  const uniGuard = authorizeRoles("university");

  for (const guard of [adminGuard, uniGuard]) {
    const req = { user: { id: "u1", role: "student" } };
    const res = createMockRes();
    let nextCalled = false;

    guard(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  }

  // Missing user object
  const resMissing = createMockRes();
  let nextMissing = false;
  adminGuard({}, resMissing, () => { nextMissing = true; });
  assert.equal(resMissing.statusCode, 403);
  assert.equal(nextMissing, false);
});

test("authorizeRoles allows matching roles and university role aliases", () => {
  const guard = authorizeRoles("university", "admin");

  for (const role of ["university", "uni", "university_admin", "admin"]) {
    const req = { user: { id: "u1", role } };
    const res = createMockRes();
    let nextCalled = false;

    guard(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true, `expected role "${role}" to be allowed`);
  }
});

test("signup PASSWORD_REGEX rejects weak passwords and accepts valid strong passwords", async () => {
  resetMocks();
  const weakPasswords = [
    "short1!",          // < 8 chars
    "alllowercase1!",   // no uppercase
    "ALLUPPERCASE1!",   // no lowercase
    "NoDigitsHere!",    // no digit
    "NoSpecialChar1",   // no special char
    "        ",         // whitespace only
  ];

  for (const password of weakPasswords) {
    const req = {
      body: {
        name: "Test User",
        username: "testuser",
        email: "student@example.com",
        password,
        role: "student",
      },
    };
    const res = createMockRes();
    signup(req, res);

    assert.equal(res.statusCode, 400, `expected weak password "${password}" to return 400`);
    assert.match(res.body.message, /Password must be at least 8 characters/i);
  }

  // Valid strong passwords must pass validation and proceed past PASSWORD_REGEX to the DB check
  const strongPasswords = ["StrongPass1!", "UniFinder@2026", "Abcdef1#"];
  for (const password of strongPasswords) {
    let dbReached = false;
    setDbHandler((sql, _vals, cb) => {
      if (String(sql).includes("SELECT id FROM Student_signup")) {
        dbReached = true;
        // Return existing email (409) so we stop quickly without bcrypt/email work
        return cb(null, [{ id: "existing-id" }]);
      }
      return cb(null, []);
    });

    const req = {
      body: {
        name: "Test User",
        username: "testuser",
        email: "student@example.com",
        password,
        role: "student",
      },
    };
    const res = createMockRes();
    await new Promise((resolve) => {
      const origJson = res.json.bind(res);
      res.json = (payload) => {
        const ret = origJson(payload);
        resolve();
        return ret;
      };
      signup(req, res);
    });

    assert.equal(dbReached, true, `expected strong password "${password}" to pass PASSWORD_REGEX`);
    assert.equal(res.statusCode, 409);
  }
});
