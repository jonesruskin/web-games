# Ripple

A butterfly-effect diorama for the CrazyGames web portal. A citizen of 2100 writes to you; you
rewind their island to 1900, place one small nudge (plant a seed, roll a boulder) and watch the
century replay in five seconds. Their family must still exist at the end, or they were never born.

**The design document is the source of truth: `docs/GDD.md`.** If code and GDD disagree, the GDD
wins. If the GDD is unclear, ask the owner. Read the root `CLAUDE.md` too.

## How we work

- One milestone at a time (GDD Section 13: M0 → M5). Don't start the next until the owner has
  playtested the current one and said go.
- Each milestone has `docs/milestones/M<n>.md`: plan first, then what was built, deviations, known
  issues and exact playtest steps. Keep `docs/CHANGELOG.md`, newest first.

## Folder layout

```
src/sim/        pure rules: island, nature, people, buildings, nudges, history precompute. No DOM.
src/content/    balance.ts (every number), islands, commissions, locale/en.json
src/render/     three.js diorama: heightfield terrain, water, sky, instanced props
src/ui/         Preact HUD and the Game controller (modes, reveal, results)
src/platform/   boot + save schema, glue to packages/platform
tools/solver/   brute-force commission solver: `npx tsx tools/solver/cli.ts [id|all] [yearStep]`
tools/assets/   fetch_textures.py: downloads the CC0 Poly Haven textures into public/textures
tests/unit      Vitest; tests/screenshots: Playwright at 800×450, 1080×607, 1920×1080
```

## Hard rules

1. **The simulation is pure and deterministic.** `src/sim/` never imports render, ui, platform or
   browser APIs (ESLint enforces it). Randomness is `noise(seed, year, tile, channel)`, a stateless
   hash, so a nudge only changes dice rolls it actually touches.
2. **History is precomputed.** `computeHistory` runs all 201 years (~4 ms) into snapshots; scrubbing
   and the reveal only read snapshots. Nudges at year Y apply after `stepYear(Y)`, before the
   snapshot is recorded, so the player changes what they saw.
3. **Every number lives in `src/content/balance.ts`** (no-magic-numbers is on for `src/sim/`).
4. **All player-facing text goes through `src/content/locale/en.json`.**
5. **Every commission is checked by the solver**: not complete untouched, solvable at par. Add its
   known solution to `tests/unit/commissions.test.ts`.
6. **Art is realistic, made in code plus CC0 textures** (GDD Section 8). Never show the hex grid
   except as the selection ring. Record every texture in `CREDITS.md` and `SOURCES.json`.
7. **Rendering cost:** props are re-placed only when the shown moment changes; the scene lowers its
   pixel ratio on slow GPUs (`?hq` turns that off for screenshots).
8. The game must be served over http (textures don't load from `file://`). CrazyGames does this.

## Testing

- `pnpm --filter ripple typecheck`, `lint`, `test`, and `test:e2e` (builds, then screenshots into
  `tests/screenshots/output/`). Headless Chromium renders WebGL on the CPU, so e2e runs take minutes.
- Look at the screenshots after any visual change.
