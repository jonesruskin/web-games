import { defineConfig } from "@playwright/test";

/** Screenshot tests at the three sizes from GDD Section 9, against the production build. */
export default defineConfig({
  testDir: "tests/screenshots",
  outputDir: "test-results",
  fullyParallel: true,
  // Headless browsers render WebGL in software. Locally one test at a time; CI runners have four
  // cores, so the two halves of the play-through run side by side there.
  workers: process.env.CI ? 2 : 1,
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
