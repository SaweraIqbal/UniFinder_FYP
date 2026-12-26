import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import {
  installMocks,
  resetMocks,
  setDbHandler,
  startExpressApp,
  TEST_JWT_SECRET,
} from "../testHelpers/mockEnv.js";
import { PRIVATE_UPLOADS_DIR } from "../../../server/shared/paths.js";

installMocks();

const { default: universityRoutes } = await import("../../../server/features/university/universityRoutes.js");
const { default: hostelRoutes } = await import("../../../server/features/hostel/hostelModuleRoutes.js");
const { default: registrationRoutes } = await import("../../../server/features/campus/registrationRoutes.js");

function authHeaders(id, role) {
  const token = jwt.sign({ id, role }, TEST_JWT_SECRET, { expiresIn: "1h" });
  return { Authorization: `Bearer ${token}` };
}

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", universityRoutes);
  app.use("/api/hostels", hostelRoutes);
  app.use("/api", registrationRoutes);
  return app;
}

test("private university, hostel, and campus-registration documents enforce ownership and allow admins", async (t) => {
  resetMocks();
  const suffix = uuidv4();
  const files = [
    { path: path.join(PRIVATE_UPLOADS_DIR, "university-verification", `${suffix}-uni.pdf`), content: "university-doc" },
    { path: path.join(PRIVATE_UPLOADS_DIR, "hostels", "documents", `${suffix}-hostel.pdf`), content: "hostel-doc" },
    { path: path.join(PRIVATE_UPLOADS_DIR, "campus-registrations", `${suffix}-campus.pdf`), content: "campus-doc" },
  ];
  for (const file of files) {
    fs.mkdirSync(path.dirname(file.path), { recursive: true });
    fs.writeFileSync(file.path, file.content);
  }
  t.after(() => files.forEach(({ path: filePath }) => fs.rmSync(filePath, { force: true })));

  setDbHandler((sql, _values, callback) => {
    const query = String(sql);
    if (query.includes("FROM university_verification")) {
      return callback(null, [{ user_uid: "uni-owner" }]);
    }
    if (query.includes("SELECT id, owner_uid, hostel_type FROM hostels")) {
      return callback(null, [{ id: "hostel-1", owner_uid: "hostel-owner", hostel_type: "private" }]);
    }
    if (query.includes("FROM hostel_documents")) {
      return callback(null, [{ file_path: files[1].path, original_name: "hostel.pdf" }]);
    }
    if (query.includes("FROM campus_registrations")) {
      return callback(null, [{
        registrantUserId: "campus-owner",
        universityId: "uni-1",
        document_storedPath: files[2].path,
        document_originalName: "campus.pdf",
      }]);
    }
    return callback(null, []);
  });

  const { baseUrl, close } = await startExpressApp(buildTestApp());
  t.after(close);

  const cases = [
    {
      path: `/api/university/documents/${path.basename(files[0].path)}`,
      owner: authHeaders("uni-owner", "university"),
      admin: authHeaders("admin-1", "admin"),
      nonOwner: authHeaders("other-uni", "university"),
      content: files[0].content,
    },
    {
      path: `/api/hostels/hostel-1/documents/document-1/download`,
      owner: authHeaders("hostel-owner", "hostel"),
      admin: authHeaders("admin-1", "admin"),
      nonOwner: authHeaders("other-hostel", "hostel"),
      content: files[1].content,
    },
    {
      path: "/api/campus-registrations/registration-1/document",
      owner: authHeaders("campus-owner", "campus"),
      admin: authHeaders("admin-1", "admin"),
      nonOwner: authHeaders("other-campus", "campus"),
      content: files[2].content,
    },
  ];

  for (const route of cases) {
    const unauthenticated = await fetch(`${baseUrl}${route.path}`);
    assert.equal(unauthenticated.status, 401, `${route.path} must reject unauthenticated access`);

    const forbidden = await fetch(`${baseUrl}${route.path}`, { headers: route.nonOwner });
    assert.equal(forbidden.status, 403, `${route.path} must reject a non-owner`);

    for (const headers of [route.owner, route.admin]) {
      const allowed = await fetch(`${baseUrl}${route.path}`, { headers });
      assert.equal(allowed.status, 200, `${route.path} must allow the owner and admin`);
      assert.equal(await allowed.text(), route.content);
    }
  }
});
