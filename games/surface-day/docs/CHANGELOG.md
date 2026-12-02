# Surface Day — Changelog

Newest entry first.

## 0.5.0 — Fun pass: every minute counts (2026-12-02)

- **Rush tapping:** tap a working room for an instant burst. Each room holds 6 charges that refill, and quick taps build a combo up to ×2. Pops, particles and sound.
- **Geiger Sweep** replaces timed expeditions: a push-your-luck run on a fogged map. Read the hotspot counts, bank your loot, and walk home before the dose gets too high. The Library Stacks are open from the first minute.
- **Goals:** a chain of 28 short goals with progress bars and Claim fanfares; the first ones teach the game.
- **Idle scaling:** rooms go to level 10; costs grow with each room of a type and each floor.
- **Synth sound** for every action, plus a Geiger ticker that follows the real dose. Mute button; the portal's mute always wins.
- **Birth reveal:** centre-stage card with parents, baby and traits turning over with a rarity glow.
- **Quiet Years:** time away runs on (1 year per 30 min, up to 8 h). The welcome-back screen tells you who was born and how far the dose fell, scouts bring home a haul, and there's an optional "Double it" ad.
- **Daily Radio gift** from Wren, growing with a 7-day streak.
- **Trait codex:** first-time traits are stamped NEW and pay scrap; all 30 slots are in the Archive.
- Dweller and room cards now open on a long press (a tap rushes).
- GDD rev. 2 adds Section 23 (the fun pass). Save format v5; older saves upgrade automatically.

## 0.4.0 — M2 Shelter view and art: first playable build (2026-12-02)

- The shelter is drawn live from the game: 11 furnished room types, staffed rooms glow and empty ones go grey, builds show progress, and the shelter grows downward and scrolls as you dig.
- Dwellers have inherited faces (6 heads, 12 hairstyles, 8 skin tones, 6 eye styles, 4 accessories) and family crests. Families look alike.
- New top bar (food, water, power, morale, scrap, dose dial, Gen · Year, with animated numbers) and bottom bar (Build, Family, Surface, Archive, next goal).
- Play it: drag people to work, build and dig, upgrade, host festivals, introduce couples, send scouts with honest dose readings, and see births and memorials as moment cards.
- Save format v3; older saves upgrade automatically.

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
