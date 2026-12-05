# web-games

The studio repository for our browser games, built for the [CrazyGames](https://www.crazygames.com) portal. Every game lives here, alongside the shared code they all reuse.

## Layout

```
packages/platform/     CrazyGames SDK wrapper (with a local mock), ads manager, saves, locale loading
packages/core/         fixed-step clock, seeded random numbers, versioned save migrations
packages/balance-kit/  framework for headless balancing harnesses and bots
games/<name>/          one game: its CLAUDE.md, docs, src, tools, tests
```

Studio-wide rules are in [`CLAUDE.md`](CLAUDE.md). Each game has its own `CLAUDE.md` too.

## Games

- **Surface Day: Bunker Dynasty** — see the design document at [`games/surface-day/docs/GDD.md`](games/surface-day/docs/GDD.md).
- **Foldfront.io**: a team multiplayer origami arena. See [`games/foldfront/docs/GDD.md`](games/foldfront/docs/GDD.md).

## Licence

Copyright (c) 2026. All rights reserved.

This code is proprietary. No licence is granted to use, copy, modify or distribute it.
