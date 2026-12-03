# Surface Day — Changelog

Newest entry first.

## 0.3.1 — Opening timing fix (2026-12-03)

- The cold-open captions and the first hint now count rendered time instead of wall-clock time. On a slow device (or CI's software renderer at 1920×1080) the first caption used to run out while the shelter was still loading, so it was never seen. A hidden tab now also pauses the cold open.
- While the opening hint points at Mira she stands still, so the "tap Mira" beat (GDD Section 3, 0:15) is a target the player can catch. She walks again once tapped, or after the 12-second hint.
- This fixes the 1920×1080 screenshot tests that failed on CI: both read the screen and then acted on it after it had already moved on.

## 0.3.0 — M1 Simulation and harness (2026-12-02)

- The game's engine: resources, power, morale, shortages and illness, ageing and passing, pairing and births, building, digging, upgrades, festivals and a core expedition loop. All of it is pure, deterministic code with every number in `balance.ts`.
- The opening's birth reveal is now simulated: Ana and Theo's daughter Iris (Steady Hands, Scholar, Spark) arrives at 1:37.
- Saves now store the whole shelter (format v2), and M0 saves upgrade automatically.
- New `@studio/balance-kit` package and a Surface Day harness that plays 10,000 simulated players in about 1.5 minutes. Early pacing matches every GDD Section 4 target.
- Tuning from the harness: fertility ages 18–45 and conception 1.0 per year (the GDD values made the family line die out), and boosts above morale 70 fade by 1 a minute.
- CI now runs the harness and attaches a pacing report to every build.

## 0.2.0 — M0 owner feedback round 1 (2026-12-02)

- Cold open: the Long Hour story in three one-line captions, then the blast door slams shut ("6 people. 1 door. The surface will heal, in time."). Tap to skip; new runs only.
- The shelter now looks like a bunker: concrete shell, access shaft and ladder, blast door, air vent, layered soil, and five furnished, labelled rooms plus undug rock.
- The six founders, drawn from face parts, walk about their rooms. Tap one to see their GDD card (life before, three traits). A hint points at Mira first.
- The surface tells the story: falling ash, an empty town, bare trees and a dim sun. The three rings are landmarks on the horizon with lock labels that open as the dose falls.
- New top bar (generation, year, dwellers, surface dose, Geiger lamp, next halving) and a Next goal card with a progress bar and a live countdown to the next ring.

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
