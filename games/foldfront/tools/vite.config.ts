import { defineConfig } from "vite";

/** Bundles the headless match report (and the real simulation) into one Node script. */
export default defineConfig({
  logLevel: "warn",
  build: {
    ssr: "tools/sim-report.ts",
    outDir: "tools/dist",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rolldownOptions: { output: { entryFileNames: "sim-report.mjs" } },
  },
  ssr: { noExternal: true },
});
