import { defineConfig, devices } from "@playwright/test";

/** One browser, one worker: the scenarios share the admin's cookies. */
export default defineConfig({
  testDir: "./tests",
  // Long: the scenario waits out the API rate limit (60 calls a minute) before list screenshots.
  timeout: 900_000,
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
    video: "on",
    trace: "on",
    screenshot: "on",
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
});
