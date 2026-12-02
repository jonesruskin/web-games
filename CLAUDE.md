# Web games studio

One repository for all of our browser games, built for the CrazyGames portal. Each game lives in `games/<name>/`. Code that every game reuses lives in `packages/`.

**When working on a game, read that game's own `games/<name>/CLAUDE.md` and its `docs/GDD.md` first.** This file holds only the rules that apply to every game.

## Layout

```
packages/platform/     CrazyGames SDK wrapper (with a local mock), ads manager, saves, locale loading
packages/core/         fixed-step clock, seeded random numbers, versioned save migrations
packages/balance-kit/  framework for headless balancing harnesses and bots
games/<name>/          one game: its CLAUDE.md, docs, src, tools, tests
```

## Tooling

- pnpm workspaces. Run a game's scripts with `pnpm --filter <name> <script>`, e.g. `pnpm --filter surface-day dev`.
- TypeScript (strict) everywhere. Vite for game builds. Vitest and Playwright for tests.
- GitHub Actions runs typecheck, lint and tests for every package and game on each push, and builds each game's upload zip as a downloadable artifact.

## Shared-code rules

1. **Only move code into `packages/` once it is truly game-agnostic**: it mentions no game's rules, content or names. When in doubt, keep it in the game. Don't build shared abstractions for games that don't exist yet.
2. The CrazyGames SDK is only ever called from `packages/platform/`. Games call our wrapper, so they run locally without the SDK.
3. A change to `packages/` must keep every existing game's tests passing. Run the full test suite, not just one game's.
4. Shared packages carry no game content and no game balance numbers.

## Studio-wide requirements

- Every game meets the CrazyGames requirements (gameplay starts immediately, readable at 800×450 and 1080×607, consistent at 144 and 165 Hz, PEGI 12, English required, ads never interrupt play). Check SDK function names against the current CrazyGames docs; don't rely on memory.
- All art is made in code or from CC0 packs; all audio is CC0 or synthesised. Each game keeps a `CREDITS.md`.
- No secrets, keys or account details are ever committed.
- Never say something works without having run it.

## Ask the owner before

- Starting a new game folder, or changing a game's design decisions.
- Adding a paid service, an account, or anything that needs billing or credentials.
- Anything involving the CrazyGames developer account, payouts or submission. The owner handles these.
