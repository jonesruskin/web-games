// One ESLint config for the whole studio repo (flat config).
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Browser globals that the pure simulation must never touch (games/<name>/src/sim/). */
const browserGlobalsForbiddenInSim = [
  "window",
  "document",
  "navigator",
  "localStorage",
  "sessionStorage",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "performance",
  "setTimeout",
  "setInterval",
  "fetch",
  "Date",
].map((name) => ({
  name,
  message: "src/sim/ is pure: no browser APIs or wall-clock time. Pass data in through commands.",
}));

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/dist-*/**",
      "**/coverage/**",
      "**/test-results/**",
      "**/playwright-report/**",
      "**/tests/screenshots/output/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      eqeqeq: ["error", "always"],
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // Hard rule 1 (games/<name>/CLAUDE.md): the simulation is pure.
    files: ["games/*/src/sim/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/render/**", "**/ui/**", "**/platform/**", "@studio/platform", "pixi.js", "preact", "preact/*"],
              message: "src/sim/ is pure: it may not import render, ui, platform or browser libraries.",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...browserGlobalsForbiddenInSim],
      // Hard rule 2: every number lives in src/content/balance.ts.
      "no-magic-numbers": ["error", { ignore: [0, 1, -1], ignoreArrayIndexes: true, ignoreDefaultValues: true }],
    },
  },
);
