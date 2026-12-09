import { defineConfig, devices } from "@playwright/test";

/**
 * One worker, two projects run one after the other: the desktop scenarios at 1440x900 and the
 * phone scenarios at 390x844. Each scenario is one continuous recording at the viewport's size,
 * slowed a little so every step can be followed.
 */
const common = {
  baseURL: process.env.WEB_URL ?? "http://localhost:3000",
  locale: "ar-SA",
  launchOptions: { slowMo: 250 },
  trace: "on" as const,
  screenshot: "on" as const,
  actionTimeout: 20_000,
  navigationTimeout: 60_000,
};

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
  projects: [
    {
      name: "desktop",
      testMatch: /desktop\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        ...common,
        viewport: { width: 1440, height: 900 },
        video: { mode: "on", size: { width: 1440, height: 900 } },
      },
    },
    {
      name: "phone",
      testMatch: /phone\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        ...common,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        video: { mode: "on", size: { width: 390, height: 844 } },
      },
    },
  ],
});
