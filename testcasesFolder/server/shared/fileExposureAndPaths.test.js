import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveStoredFile } from "../../../server/shared/paths.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.resolve(__dirname, "../../../server/server.js");
const preloadPath = path.resolve(__dirname, "../testHelpers/preload.js");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on("error", reject);
  });
}

async function waitForServer(url, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error(`Server did not start listening at ${url} within ${timeoutMs}ms`);
}

test("server blocks public static exposure of hostel docs, student docs, and PDFs under /uploads/", async (t) => {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  const child = spawn(
    process.execPath,
    ["--import", pathToFileURL(preloadPath).href, serverEntry],
    {
      env: {
        ...process.env,
        PORT: String(port),
        JWT_SECRET: "unifinder-test-jwt-secret-key-32-chars-min",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let stderrBuf = "";
  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString();
  });

  t.after(() => {
    child.kill("SIGTERM");
  });

  try {
    await waitForServer(`${baseUrl}/uploads/sample.pdf`);
  } catch (err) {
    throw new Error(`${err.message}\nChild stderr:\n${stderrBuf}`);
  }

  const blockedPaths = [
    "/uploads/hostels/documents/secret.pdf",
    "/uploads/hostels/documents/license.png",
    "/uploads/hostels/students/cnic.jpg",
    "/uploads/hostels/students/transcript.pdf",
    "/uploads/sample.pdf",
    "/uploads/verification.PDF",
    "/uploads/students/user-123/transcript.pdf",
    "/uploads/students/user-123/documents/cnic.png",
  ];

  for (const p of blockedPaths) {
    const res = await fetch(`${baseUrl}${p}`);
    assert.equal(res.status, 404, `expected 404 for ${p}, got ${res.status}`);
  }
});

test("resolveStoredFile resolves valid files and blocks path traversal outside baseDir", (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "unifinder-paths-test-"));
  t.after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const baseDir = path.join(tmpRoot, "private_docs");
  const siblingDir = path.join(tmpRoot, "other_secret");
  fs.mkdirSync(baseDir, { recursive: true });
  fs.mkdirSync(siblingDir, { recursive: true });

  const validFile = path.join(baseDir, "doc-123.pdf");
  const secretFile = path.join(siblingDir, "secret.pdf");
  const rootSecret = path.join(tmpRoot, "root-secret.pdf");
  fs.writeFileSync(validFile, "valid");
  fs.writeFileSync(secretFile, "secret");
  fs.writeFileSync(rootSecret, "root-secret");

  // Direct valid file inside baseDir resolves properly
  assert.equal(resolveStoredFile(validFile, baseDir), path.resolve(validFile));

  // Basename fallback inside baseDir resolves moved file
  assert.equal(resolveStoredFile("C:\\old-pc\\uploads\\doc-123.pdf", baseDir), path.resolve(validFile));

  // Path traversal attempts pointing outside baseDir must return null
  assert.equal(resolveStoredFile(path.join(baseDir, "..", "root-secret.pdf"), baseDir), null);
  assert.equal(resolveStoredFile(path.join(baseDir, "..", "other_secret", "secret.pdf"), baseDir), null);
  assert.equal(resolveStoredFile("../root-secret.pdf", baseDir), null);
  assert.equal(resolveStoredFile("../../etc/passwd", baseDir), null);
  assert.equal(resolveStoredFile(secretFile, baseDir), null);

  // Even when a filename collision exists inside baseDir, it must never resolve to the outside secret file
  const sameNameInside = path.join(baseDir, "secret.pdf");
  fs.writeFileSync(sameNameInside, "safe-inside-copy");
  const resolved = resolveStoredFile(path.join(baseDir, "..", "other_secret", "secret.pdf"), baseDir);
  assert.equal(resolved, path.resolve(sameNameInside));
  assert.notEqual(resolved, path.resolve(secretFile));

  // Invalid / empty inputs
  assert.equal(resolveStoredFile("", baseDir), null);
  assert.equal(resolveStoredFile(null, baseDir), null);
  assert.equal(resolveStoredFile(".", baseDir), null);
  assert.equal(resolveStoredFile("..", baseDir), null);
  assert.equal(resolveStoredFile(validFile, ""), null);
});
