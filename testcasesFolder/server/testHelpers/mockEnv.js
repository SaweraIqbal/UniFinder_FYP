import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, "../../../server/shared/db.js").replace(/\\/g, "/");
const EMAIL_PATH = path.resolve(__dirname, "../../../server/shared/email/emailService.js").replace(/\\/g, "/");
const SERVER_PKG_URL = pathToFileURL(path.resolve(__dirname, "../../../server/package.json")).href;

export const TEST_JWT_SECRET = "unifinder-test-jwt-secret-key-32-chars-min";

const defaultDbHandler = (_sql, _vals, cb) => {
  if (typeof _vals === "function") {
    return _vals(null, []);
  }
  if (typeof cb === "function") {
    return cb(null, []);
  }
};

export function resetMocks() {
  globalThis.__unifinderMockDb = {
    handler: defaultDbHandler,
    calls: [],
  };
  globalThis.__unifinderMockEmail = {
    sent: [],
    notifications: [],
    shouldFail: false,
  };
}

export function setDbHandler(handler) {
  globalThis.__unifinderMockDb.handler = handler;
}

export function getDbCalls() {
  return globalThis.__unifinderMockDb.calls;
}

export function getEmailState() {
  return globalThis.__unifinderMockEmail;
}

export function installMocks() {
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
  }
  if (!globalThis.__unifinderMockDb) {
    resetMocks();
  }
  if (globalThis.__unifinderHooksInstalled) {
    return;
  }
  globalThis.__unifinderHooksInstalled = true;

  const dbMockSource = `
    const db = {
      query(sql, values, callback) {
        const state = globalThis.__unifinderMockDb;
        const actualValues = typeof values === "function" ? [] : values;
        const actualCb = typeof values === "function" ? values : callback;
        state.calls.push({ sql: String(sql), values: actualValues });
        return state.handler(sql, actualValues, actualCb);
      },
      getConnection(cb) {
        cb(null, { release() {} });
      },
      promise() {
        return {
          query: (sql, values) =>
            new Promise((resolve, reject) =>
              db.query(sql, values, (err, rows) => (err ? reject(err) : resolve([rows]))),
            ),
        };
      },
      end(cb) {
        if (cb) cb();
      },
    };
    export const dbReady = new Promise(() => {});
    export const createTransactionConnection = () => ({
      query: db.query,
      beginTransaction: (cb) => cb && cb(null),
      commit: (cb) => cb && cb(null),
      rollback: (cb) => cb && cb(null),
      end: () => {},
    });
    export default db;
  `;

  const emailMockSource = `
    export const emailClientUrl = "http://localhost:5173";
    export const emailApiUrl = "http://localhost:5000";
    export async function sendEmail(payload) {
      const state = globalThis.__unifinderMockEmail;
      if (state.shouldFail) throw new Error("Simulated SMTP failure");
      state.sent.push(payload);
      return { messageId: "mock-id" };
    }
    export async function sendNotification(payload) {
      const state = globalThis.__unifinderMockEmail;
      state.notifications.push(payload);
    }
    export default sendNotification;
  `;

  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      let resolved;
      if (
        !specifier.startsWith(".") &&
        !specifier.startsWith("/") &&
        !specifier.startsWith("node:") &&
        !specifier.startsWith("file:") &&
        context.parentURL?.includes("/testcasesFolder/server/")
      ) {
        resolved = nextResolve(specifier, { ...context, parentURL: SERVER_PKG_URL });
      } else {
        resolved = nextResolve(specifier, context);
      }
      if (resolved.url.startsWith("file://")) {
        const normalized = fileURLToPath(resolved.url).replace(/\\/g, "/");
        if (normalized === DB_PATH) {
          return { url: "unifinder-mock:db", shortCircuit: true };
        }
        if (normalized === EMAIL_PATH) {
          return { url: "unifinder-mock:email", shortCircuit: true };
        }
      }
      return resolved;
    },
    load(url, context, nextLoad) {
      if (url === "unifinder-mock:db") {
        return { format: "module", source: dbMockSource, shortCircuit: true };
      }
      if (url === "unifinder-mock:email") {
        return { format: "module", source: emailMockSource, shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
}

export async function startExpressApp(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
    server.on("error", reject);
  });
}

export { pathToFileURL };
