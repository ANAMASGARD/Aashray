import { defineConfig } from "@playwright/test";
const isolated = !!process.env.TEST_DATABASE_URL;
const baseURL = isolated ? "http://127.0.0.1:3101" : "http://localhost:3000";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    launchOptions: { args: ["--use-fake-device-for-media-stream"] },
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: isolated ? "node tests/fixture.mjs" : "npm run dev",
    url: baseURL,
    timeout: 120000,
    reuseExistingServer: !isolated,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
  },
});
