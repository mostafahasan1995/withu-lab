import { defineConfig, devices } from "@playwright/test";

/** One browser, one worker: the scenarios share the banners and the footer. */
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
    baseURL: process.env.ADMIN_URL ?? "http://localhost:3001",
    viewport: { width: 1440, height: 900 },
    locale: "ar-SA",
    // One continuous recording per scenario, at the viewport's size, slowed a little so
    // every step can be followed.
    video: { mode: "on", size: { width: 1440, height: 900 } },
    launchOptions: { slowMo: 500 },
    trace: "on",
    screenshot: "on",
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
});
