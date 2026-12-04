import { defineConfig } from "@playwright/test";

/** The second half of the play-through (tests/screenshots/play.spec.ts). */
const CITY_TEST = /raise a city/;

/** Screenshot tests at the three sizes from GDD Section 9, against the production build. */
export default defineConfig({
  testDir: "tests/screenshots",
  outputDir: "test-results",
  fullyParallel: true,
  // Headless browsers render WebGL in software: one test at a time, with headroom.
  workers: 1,
  // CI runs the long city play-through on its own runner (RIPPLE_E2E_PART=city) beside the rest
  // (RIPPLE_E2E_PART=main). Unset, every test runs.
  grep: process.env.RIPPLE_E2E_PART === "city" ? CITY_TEST : undefined,
  grepInvert: process.env.RIPPLE_E2E_PART === "main" ? CITY_TEST : undefined,
  timeout: process.env.CI ? 60_000 : 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4174",
    browserName: "chromium",
    deviceScaleFactor: 1,
  },
  webServer: {
    command: "pnpm exec vite build && pnpm exec vite preview",
    url: "http://localhost:4174",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
