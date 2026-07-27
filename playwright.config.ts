import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/home/hef/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const libraryPath = "/home/hef/.local/browser-libs/root/usr/lib/x86_64-linux-gnu";
const launchEnv = existsSync(libraryPath) ? { LD_LIBRARY_PATH: [libraryPath, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") } : undefined;
const launchOptions = existsSync(executablePath)
  ? { executablePath, args: ["--no-sandbox"], env: launchEnv }
  : { args: ["--no-sandbox"] };

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  expect: { timeout: 5_000 },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5187 --strictPort",
    url: "http://127.0.0.1:5187/",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  use: {
    baseURL: "http://127.0.0.1:5187/",
    launchOptions,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
});
