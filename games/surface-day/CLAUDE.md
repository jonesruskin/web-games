# Surface Day: Bunker Dynasty

A calm, hopeful bunker-dynasty management game for the CrazyGames web portal. Players raise a family line in a shelter under a small-town library, breed the traits the surface will need, and open the door once the radiation has faded.

**The design document is the source of truth: `docs/GDD.md`.** Read the sections the current milestone needs before writing code. If the code and the GDD disagree, the GDD wins. If the GDD is unclear or contradicts itself, stop and ask the owner. Don't guess.

## How we work

- **Build one milestone at a time** (GDD Section 21: M0 → M5). Never start the next milestone until the owner has playtested the current one and said go.
- At the start of each milestone, write a short plan in `docs/milestones/M<n>.md`: what you'll build, which GDD sections it covers, and how it will be tested. Then build.
- At the end of each milestone, update that file with what was built, what changed from the GDD and why, known issues, and exactly how the owner should playtest it (the commands to run and what to try).
- Keep a `docs/CHANGELOG.md`, newest entry first.
- Small, frequent commits, each with a clear message.

## Stack (GDD Section 19)

- TypeScript (strict mode) + Vite
- PixiJS for the shelter view; Preact + plain HTML/CSS for all UI
- Web Audio API for sound (CC0 samples or synthesis only)
- Vitest for logic tests, Playwright for screenshot tests
- Node scripts for the balancing harness

Don't add other dependencies without a one-line reason in the milestone file. Keep the bundle small: initial download under 5 MB.

## Folder layout

This game lives at `games/surface-day/` in the studio repo. Read the root `CLAUDE.md` too. Paths below are relative to this folder.

```
src/sim/        rules, time, radiation, resources, lineage. NO browser or DOM code.
src/render/     PixiJS scenes, shaders, dweller faces
src/ui/         Preact panels and cards
src/platform/   thin glue to packages/platform (ad moments, save schema for this game)
src/content/    balance.ts and all content data (traits, rooms, events, Lore, story cards)
tools/balance/  this game's harness and bots, built on packages/balance-kit
tests/          unit tests and screenshot tests
docs/           GDD.md, milestones, changelog
```

Shared code this game uses: `packages/core` (fixed-step clock, seeded random numbers, save migrations), `packages/platform` (CrazyGames SDK wrapper, ads manager, saves, locale) and `packages/balance-kit`. Surface Day is the first game, so it builds these packages, keeping them free of anything specific to Surface Day.

## Hard rules

1. **The simulation is pure.** `src/sim/` never imports from render, ui, platform or any browser API. It runs on a fixed 10 Hz step with a seeded random number generator, so the same seed always gives the same result. Rendering reads snapshots; the UI sends commands.
2. **Every number lives in `src/content/balance.ts`.** Rates, costs, thresholds, timings, chances. No numbers hard-coded in logic. The GDD's numbers are starting values and will be tuned.
3. **Content is data, not code.** Traits, rooms, events, Lore, story cards and riddles are typed data entries in `src/content/`.
4. **All player-facing text goes through the locale file** (`src/content/locale/en.json`). English is required; other languages come later.
5. **The CrazyGames SDK is only called from `packages/platform/`.** The game calls that wrapper, so it also runs locally without the SDK (with a mock).
6. **Saves are versioned JSON** with a migration for every version change. Autosave every 30 seconds and when the tab is hidden.
7. **Time model:** 1 game year = 90 s of active play. Offline: 1 game year per 30 real minutes, capped at 8 hours. The run starts at year 0.55. Surface dose: D(t) = 800·2^(−t/1) + 160·2^(−t/8) + 40·2^(−t/30).

## CrazyGames requirements (GDD Sections 2 and 20)

- Gameplay starts immediately: no menu, no start button.
- Readable at 800×450, 1080×607, and desktop windowed/fullscreen. Tap targets at least 44 px; body text at least 14 px at 800×450.
- Same behaviour at 60, 144 and 165 Hz (the fixed step handles this; test it).
- No custom fullscreen button, no links to other games or app stores.
- Ads: rewarded ads the player chooses, plus one midgame ad at the Handover only. Never back-to-back, never in the first 3 minutes unless the player taps an offer. Pause the simulation and mute audio while an ad plays.
- Check SDK function names against the current CrazyGames SDK docs before using them. Don't rely on memory.

## Content and tone rules

- PEGI 12: no violence, weapons, blood or gore. Deaths happen only in old age (a memorial card) or as "lost to the storm" (off-screen).
- Pairing is shown as matchmaking only. Nothing romantic or physical on screen.
- No real nations, leaders, brands or logos. The war is never shown.
- All art is made in code or from CC0 packs; all audio is CC0 or synthesised. Record every outside asset in `CREDITS.md` with its source and licence.
- Keep clear of the TV series Silo: no lies about the outside, no cleaning ritual, no rebellion plot.
- Keep clear of Fallout Shelter: no numbered vaults, no mascot, no combat or raiders.

## Definition of done (every task)

- `pnpm typecheck`, `pnpm lint` and `pnpm test` all pass from the repo root (every game and package, not just this one).
- Screenshot tests pass at the three sizes, and you have looked at the screenshots for clipped or overlapping text.
- From M1 on: `pnpm --filter surface-day balance` has been run after any change to `balance.ts`, and the pacing results are compared with the targets in GDD Section 4 and noted in the milestone file.
- Never say something works without having run it.

## Ask the owner before

- Changing any game design decision in the GDD (not just numbers within tuning).
- Adding a paid service, an account, or anything that needs billing or credentials.
- Anything to do with the CrazyGames developer account, payouts or submission. The owner handles these.
