import { defineConfig, devices } from "@playwright/test";

/** One browser, one worker: the scenarios share the three site pages. */
export default defineConfig({
  testDir: "./tests",
  timeout: 600_000,
  expect: { timeout: 20_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.ADMIN_URL ?? "http://localhost:3001",
    viewport: { width: 1440, height: 900 },
    locale: "ar-SA",
    // Full-size video (the viewport), one continuous file per scenario; slowMo keeps each step visible.
    video: { mode: "on", size: { width: 1440, height: 900 } },
    launchOptions: { slowMo: 250 },
    trace: "on",
    screenshot: "on",
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
});
