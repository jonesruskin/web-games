# Surface Day balancing harness

Plays the real Surface Day simulation headless, thousands of times, with three bot styles
(GDD Section 19), and compares pacing with the targets in GDD Section 4.

```bash
pnpm --filter surface-day balance
```

```bash
pnpm --filter surface-day balance --players 600 --minutes 60 --seed my-run --workers 4
```

Defaults: 10,000 players, 90 minutes of active play each, all CPU cores. Output goes to `out/`
(git-ignored): `report.html` (pacing charts), `report.json` and `report.txt`.

- `bots.ts`: **greedy** and **cautious** planners, plus **random** (legal moves at random).
  Their strategy knobs belong to the bots, not to game balance.
- `play.ts`: one simulated player, the milestone probes (GDD Section 4), the run-health
  metrics and the per-minute series.
- `harness.ts`: the command-line entry. Runs players on worker threads via
  `@studio/balance-kit` and writes the reports.
- `vite.config.ts`: bundles the harness and the simulation into one Node script (`dist/`).

Run it after every change to `src/content/balance.ts`, and note the results in the current
milestone file (games/surface-day/CLAUDE.md, Definition of done).
