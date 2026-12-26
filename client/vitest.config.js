import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const resolveClientNodeModules = () => ({
  name: "resolve-client-node-modules",
  resolveId(source, importer) {
    if (
      importer &&
      importer.replace(/\\/g, "/").includes("/testcasesFolder/client/") &&
      !source.startsWith(".") &&
      !source.startsWith("/") &&
      !source.startsWith("@client-src/") &&
      !source.startsWith("node:")
    ) {
      return this.resolve(source, path.resolve(__dirname, "package.json"), { skipSelf: true });
    }
  },
});

export default defineConfig({
  plugins: [react(), resolveClientNodeModules()],
  resolve: {
    alias: {
      "@client-src": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    fs: {
      allow: [path.resolve(__dirname, "..")],
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["../testcasesFolder/client/src/**/*.test.{js,jsx}"],
    setupFiles: [path.resolve(__dirname, "../testcasesFolder/client/src/test/setup.js")],
    clearMocks: true,
    restoreMocks: true,
  },
});
