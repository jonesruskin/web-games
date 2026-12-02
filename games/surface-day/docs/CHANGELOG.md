# Surface Day — Changelog

Newest entry first.

## 0.1.1 — M0 follow-up (2026-12-02)

- Private preview link for playtesting without GitHub (`pnpm --filter surface-day build:preview`).
- GDD rev. 1: radiation years and opening dose corrected to match the D(t) formula. Ring 2 stays just after Handover 1 (year 25.4) as a reward straight after the pause.

## 0.1.0 — M0 Foundations (2026-12-01)

- New studio workspace: pnpm monorepo, strict TypeScript, ESLint, CI on every push and pull request.
- `packages/core`: fixed 10 Hz step clock, seeded random numbers and versioned save migrations, proven identical at 60, 144 and 165 Hz.
- `packages/platform`: CrazyGames SDK v3 wrapper with a local mock, autosaving versioned saves, an ads manager that follows the GDD's ad rules, and locale loading with English fallback.
- Surface Day placeholder screen: a riso-style shelter cutaway and a live surface-dose dial (dose, next-halving countdown, game year, next goal), using the real radiation formula from GDD Section 5.
- Progress is saved every 30 seconds and when the tab is hidden, and restored on reload.
- Automated screenshot tests at 800×450, 1080×607 and 1920×1080 check that text is readable, unclipped and non-overlapping.
- The built game opens straight from its unzipped folder (double-click `index.html`).
