import { defineConfig, devices } from "@playwright/test";

/** One browser, one worker: the purchases scenario uses the supplier the suppliers scenario keeps. */
export default defineConfig({
  testDir: "./tests",
  timeout: 300_000,
  expect: { timeout: 20_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    locale: "ar-SA",
    permissions: ["clipboard-read", "clipboard-write"],
    video: "on",
    trace: "on",
    screenshot: "on",
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
});
