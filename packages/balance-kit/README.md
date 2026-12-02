# @studio/balance-kit (placeholder)

Empty on purpose. It gets built in **Surface Day M1** ("Simulation and harness", GDD Section 21).

## What will live here

A game-agnostic framework for **headless balancing harnesses**: run a game's pure simulation
in Node, thousands of times, driven by bots, and report how long players take to reach each pacing
milestone.

Planned pieces (to be confirmed when M1 starts):

- **Runner** — runs N simulated players in parallel (worker threads), each with its own seed from
  `@studio/core`'s `Rng`, so every run is reproducible.
- **Bot interface** — `decide(snapshot) → commands`, called on a fixed cadence. Games supply their
  own bots (Surface Day plans three styles: greedy, cautious, random; GDD Section 19).
- **Milestone probes** — a game declares "milestone X happened at tick T" checks; the kit collects
  them per run.
- **Reports** — percentiles (p10/p50/p90) per milestone versus the game's targets, as a console
  table plus JSON/CSV for charts.

## Rules

- No game content, names or balance numbers here (root `CLAUDE.md`, shared-code rules 1 and 4).
- Each game keeps its own harness in `games/<name>/tools/balance/`, built on this kit.
