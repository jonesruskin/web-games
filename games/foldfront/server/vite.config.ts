import { defineConfig } from "vite";

/** Bundles the multiplayer server (and the simulation it hosts) into one Node script. */
export default defineConfig({
  logLevel: "warn",
  build: {
    ssr: "server/main.ts",
    outDir: "server/dist",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rolldownOptions: { output: { entryFileNames: "server.mjs" } },
  },
  ssr: { noExternal: ["@studio/core"], external: ["ws"] },
});
