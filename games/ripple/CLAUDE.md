# Ripple

A time-travel village builder for the CrazyGames web portal. Found a village in 1900 and guide it
to 2100; when disaster comes, rewind time (spend a Chrono charge) and do it better. The run's legacy
becomes Chrono energy that buys permanent upgrades for the next run.

**The design document is the source of truth: `docs/GDD.md`.** If code and GDD disagree, the GDD
wins. If the GDD is unclear, ask the owner. Read the root `CLAUDE.md` too.

## How we work

- One milestone at a time (GDD Section 13: R1 → R4; M0 was the abandoned first design; R4 (polish) is current). Don't start the next until the owner has
  playtested the current one and said go.
- Each milestone has `docs/milestones/R<n>.md`: plan first, then what was built, deviations, known
  issues and exact playtest steps. Keep `docs/CHANGELOG.md`, newest first.

## Folder layout

```
src/sim/        pure live sim: island, state, world (villagers, trees, buildings, chains, winters, disasters),
                commands (build/demolish/suggestSite), quests, legacy, sim.ts (ticks, snapshots,
                rewind, echoes). No DOM.
src/content/    balance.ts (every number), buildings, quests, upgrades, islands, daily, achievements,
                chronicle, locale/en.json
src/render/     three.js diorama: heightfield terrain painted from live state, water, sky, props,
                villagers, scaffolds, echoes, flood pools
src/ui/         Preact HUD (App.tsx) and the Game controller (game.ts: time, menus, rewind, meta)
src/audio/      synth.ts: every sound synthesised with Web Audio
src/platform/   boot + save schema (v4), glue to packages/platform
tools/balance/  headless bots (steady, greedy, rewinder): `pnpm --filter ripple balance --players 30`
                writes tools/balance/out/report.html
tools/assets/   fetch_textures.py: downloads the CC0 Poly Haven textures into public/textures
tests/unit      Vitest; tests/screenshots: Playwright at 800×450, 1080×607, 1920×1080 + play-through
```

## Hard rules

1. **The simulation is pure and deterministic.** `src/sim/` never imports render, ui, platform or
   browser APIs (ESLint enforces it). All randomness comes from the run's seeded `Rng`; same seed
   and same commands at the same ticks give the same state.
2. **Rewind = restore a yearly snapshot plus the RNG state.** Charges and echoes live outside the
   snapshot. Never add sim state that a snapshot does not capture.
3. **Every visible change has a cause.** Trees appear only when seeded or planted and vanish only
   when felled or flooded (unit-tested). Rendering only interpolates sim state; it never invents it.
4. **Every number lives in `src/content/balance.ts`** (no-magic-numbers is on for `src/sim/`).
5. **All player-facing text goes through `src/content/locale/en.json`** (a test checks coverage).
6. **Pacing is checked by the balance bots** (`tests/unit/balance.test.ts`). Run the harness after
   any balance or rule change and record the numbers in the milestone doc.
7. **Art is realistic, made in code plus CC0 textures** (GDD Section 10). Never show the hex grid
   except as the selection glow. Record every texture in `CREDITS.md` and `SOURCES.json`.
8. **Rendering cost:** instanced kits, no per-frame allocations in hot loops; the scene lowers its
   pixel ratio on slow GPUs (`?hq` turns that off for screenshots).
9. The game must be served over http (textures don't load from `file://`). CrazyGames does this.

## Testing

- `pnpm --filter ripple typecheck`, `lint`, `test`, and `test:e2e` (builds, then screenshots into
  `tests/screenshots/output/`). Headless Chromium renders WebGL on the CPU, so e2e runs take minutes.
- Look at the screenshots after any visual change.
