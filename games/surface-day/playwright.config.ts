import { defineConfig } from "@playwright/test";

/** Screenshot tests at the three sizes from GDD Section 19, against the production build. */
export default defineConfig({
  testDir: "tests/screenshots",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4173",
    browserName: "chromium",
    deviceScaleFactor: 1,
  },
  webServer: {
    command: "pnpm exec vite build && pnpm exec vite preview",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
