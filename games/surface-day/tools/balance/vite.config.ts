import { defineConfig } from "vite";

/** Bundles the harness (and the real simulation it plays) into one Node script. */
export default defineConfig({
  logLevel: "warn",
  build: {
    ssr: "tools/balance/harness.ts",
    outDir: "tools/balance/dist",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rolldownOptions: { output: { entryFileNames: "harness.mjs" } },
  },
  ssr: { noExternal: true },
});
