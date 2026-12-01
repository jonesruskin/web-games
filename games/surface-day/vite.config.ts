import type { Plugin } from "vite";
import { defineConfig } from "vite";

/**
 * Build the game as one classic (non-module) script so the built index.html also
 * opens straight from disk (file://), e.g. after unzipping the CI artifact.
 * Browsers block module scripts from file:// but allow classic ones.
 */
function classicScriptForFileProtocol(): Plugin {
  return {
    name: "classic-script-for-file-protocol",
    apply: "build",
    enforce: "post",
    transformIndexHtml(html) {
      return html.replace(/<script type="module" crossorigin src=/g, "<script defer src=");
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [classicScriptForFileProtocol()],
  build: {
    target: "es2020",
    outDir: "dist",
    assetsInlineLimit: 0,
    modulePreload: false,
    reportCompressedSize: true,
    // PixiJS alone is ~500 kB minified; our budget is 5 MB initial download (CLAUDE.md).
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      onwarn(warning, warn) {
        // With everything in one classic script, Vite's preload helper never resolves
        // relative URLs, so its `import.meta.url` becoming `{}` is harmless.
        if (warning.code === "EMPTY_IMPORT_META") return;
        warn(warning);
      },
      output: {
        format: "iife",
        codeSplitting: false,
      },
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
