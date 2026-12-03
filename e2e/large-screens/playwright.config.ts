import { defineConfig, devices } from "@playwright/test";

/** One browser, one worker: the pages share one seeded business account. */
export default defineConfig({
  testDir: "./tests",
  timeout: 900_000,
  expect: { timeout: 30_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 1,
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
    video: "off",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
});
