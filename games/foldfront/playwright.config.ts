import { defineConfig } from "@playwright/test";

/** Screenshot and behaviour tests at the required sizes, against the production build and the real server. */
export default defineConfig({
  testDir: "tests/screenshots",
  outputDir: "test-results",
  fullyParallel: true,
  workers: process.env.CI ? 1 : undefined,
  timeout: process.env.CI ? 60_000 : 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4175",
    browserName: "chromium",
    deviceScaleFactor: 1,
  },
  webServer: [
    {
      command: "pnpm exec vite build && pnpm exec vite preview --port 4175 --strictPort",
      url: "http://localhost:4175",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "pnpm build:server && node server/dist/server.mjs",
      url: "http://localhost:8788/health",
      env: { PORT: "8788" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
