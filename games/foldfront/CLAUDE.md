# Foldfront.io

A team multiplayer origami arena game for the CrazyGames portal. Fold, haul your paper chain home, tear down
enemy Forts.

**The design document is the source of truth: `docs/GDD.md`.** If code and GDD disagree, the GDD wins. If the
GDD is unclear, ask the owner.

## How we work

- One milestone at a time (GDD Section 13). Plan in `docs/milestones/M<n>.md`, update it at the end with what
  was built, deviations, known issues and playtest steps. Keep `docs/CHANGELOG.md` (newest first).

## Stack

- TypeScript (strict) + Vite. Canvas 2D renderer (no engine: small bundle, fast start). Plain DOM HUD.
- Web Audio synthesis only. Vitest for logic, Playwright for screenshots.
- Server: Node 22 + `ws` (the only runtime dependency; WebSocket server).

## Folder layout

```
src/sim/       pure simulation: world, crafts, chains, crumples, forts, abilities, bots. NO DOM, no Date, no timers.
src/content/   balance.ts, forms.ts (all numbers), locale/en.json (all text)
src/net/       binary protocol, Room (sim + crews + bots + snapshots), transports (local, websocket)
src/client/    renderer, HUD, input, audio, interpolation and prediction
src/platform/  glue to packages/platform (boot, room data, ads)
server/        Node entry: rooms over WebSocket
tests/         unit tests and screenshot tests
```

## Hard rules

1. `src/sim/` is pure and deterministic (seeded RNG from `@studio/core`, fixed 30 Hz step). Lint enforces it.
2. Every gameplay number lives in `src/content/` (`balance.ts`, `forms.ts`). No magic numbers in `src/sim/`.
3. All player-facing text goes through `src/content/locale/en.json`.
4. The CrazyGames SDK is only called from `packages/platform/`.
5. The server is authoritative. Clients send inputs and commands only.
6. No free-text chat without moderation (CrazyGames requirement). Show platform usernames.
7. Ads: rewarded only when the player taps the offer; midgame only between matches.

## Commands

```
pnpm --filter foldfront dev          # client with local bot arena (http://localhost:5173)
pnpm --filter foldfront server       # build + run the multiplayer server (ws://localhost:8787)
# then open http://localhost:5173/?server=ws://localhost:8787
pnpm --filter foldfront test
pnpm --filter foldfront test:e2e
pnpm --filter foldfront sim          # headless bot matches: pacing and balance report
```

## Ask the owner before

- Changing design decisions in the GDD; hosting or any paid service; anything about the CrazyGames account.
