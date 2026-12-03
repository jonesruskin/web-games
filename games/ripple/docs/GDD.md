# Ripple: Game Design Document

Working title: **Ripple** (trademark check in R4). The studio's second game and the first of three
time-travel games; Epoch Dash and Afterimage Arena follow.

> **Rebuilt after the M0 playtest.** M0 had the player place one nudge per letter and watch, which
> was a one-move toy whose causes stayed invisible. The owner rejected it. The rebuild keeps the
> realistic island and the time-travel premise and replaces the game itself. Milestones are now
> R1–R4 (Section 13).

## 1. Pitch

*Found a village in 1900 and guide it to 2100. When disaster comes, rewind time and do it better.
The future you build pays for the past.*

A hands-on, cozy-strategic **time-travel village builder with a roguelite meta loop**. Builders and
tycoons hold players for long sessions on CrazyGames. Our twist is that time is a resource you
can spend.

- **Foresight:** you see disasters coming.
- **Rewind:** you undo the decade that went wrong.
- **Echoes:** ghost outlines show the timeline you erased.

## 2. Platform requirements (CrazyGames, studio rules)

- **Gameplay starts immediately.** The village's dock and the first letter are on screen at load,
  and the tutorial pill points at the first plot to tap.
- **Readable at 800×450 and 1080×607:** text at least 14 px, tap targets at least 44 px.
  Playwright checks this.
- **Same at 60, 144 and 165 Hz.** The sim runs at a fixed 10 ticks per second. Rendering only
  interpolates between ticks, and a long frame stall is capped (`maxFrameSeconds`).
- **PEGI 12, no violence.** Families leave on a boat; floods ruin buildings; nobody dies on screen.
- **English required. Ads never interrupt play.** The SDK is called only through
  `packages/platform`. We report gameplay start and stop around pauses and the end screen, and send
  `happytime` on an era-up.

## 3. Tone

Cozy, quiet and wondrous. The island looks **as real as possible**: a sculpted heightfield, CC0
scanned textures, a shader sea and a physical sky. The tiny villagers are the life of the picture.
The hex grid is never drawn; only the selected plot glows.

## 4. Moment to moment

- **Time runs live.** One year lasts 40 ticks, which is 4 s at 1×. Speeds are pause, 1×, 2× and
  4× (keys Space, 1, 2, 3). Winter settles at tick 36 of each year.
- **Tap a plot to build.** The build menu shows cost or the reason a building can't go there, and
  closes at the edges of the bars.
- **Construction is visible.** A placed building starts as a scaffold. Villagers haul its materials
  there and then work on it, and it rises with progress.
- **Villagers are visible.** They walk BFS paths and do every job on screen:
  - woodcutters fell a *specific* tree, which topples and leaves a stump, then carry the log home;
  - foresters plant saplings that grow smoothly;
  - farmers work fields, fishers fish;
  - jobless adults forage berries or deadwood;
  - well-walked ground wears into footpaths.
- **Every change in the world has a visible cause.** Trees appear only when they seed or are
  planted, and vanish only when felled or flooded. A unit test enforces this.
- **Status badges** explain stalls: "No trees", "No workers", "No room". Chips in the top bar show
  idle villagers, free beds and the coming winter's needs.

## 5. Economy

- **Resources:** wood, food and stone. Stone comes in the Village era.
- **Population:**
  - Houses hold 4 people. Families have children, and children grow into workers.
  - When there are free beds and people are happy, a newcomer family arrives at the dock.
- **Winter** takes food per person and firewood per lived-in house; *harsh winters* double both.
- **Happiness:** a hungry, cold or homeless winter costs happiness. Below the threshold, the
  hungriest family leaves. Happiness then resets to the threshold, so one bad winter costs one
  family, not a cascade.
- **Floods:** these land on fixed years per island (Thimble Isle: 1931, 1957, 1984, 2012, 2046,
  2079). They ruin unprotected buildings within 1 tile of the river and drown trees there.
  - Farms on the flood plain get a **silt bonus** (+50%), which is the temptation.
  - A **levee** protects the river tiles near it.

### Buildings (R1: 10 plus the dock)

| Era | Building | Cost | Does |
| --- | --- | --- | --- |
| Settlement | House | 10 wood | 4 beds |
| | Woodcutter | 8 wood | 2 workers fell trees nearby for logs |
| | Forester | 8 wood | Plants saplings nearby |
| | Farm | 6 wood | 2 farmers; silt bonus on the flood plain |
| | Fisher's hut | 8 wood | Shore only; 2 fishers |
| | Storehouse | 16 wood | Raises storage limits |
| | Levee | 12 wood | River only; stops floods nearby |
| Village | Quarry | 12 wood | Rock only; stone |
| | Windmill | 20 wood, 10 stone | Boosts farm food |
| | Well | 4 wood, 8 stone | Happiness |

**The Village era** opens at 14 people and 4 houses. It plays a fanfare, shows a banner, unlocks
buildings and sends a `happytime`.

## 6. Time travel is the core verb

- **Foresight:**
  - The timeline shows disaster marks (floods and harsh winters) up to 15 years ahead. Marks
    further out show as "?". The *Far sight* upgrade extends the range.
  - Two years before a flood, the threatened tiles glow blue on the island.
- **Rewind:**
  - The sim keeps a snapshot every year. A **Chrono charge** rewinds 5, 10 or 25 years by
    restoring the snapshot and the RNG state, so a deterministic sim replays the same past.
  - Each run starts with 1 charge; flood letters and the *Pocket watch* upgrade give more.
  - When a flood ruins buildings or a family leaves, the rewind button nudges the player.
- **Echoes:** after a rewind, ghost outlines show buildings from the erased timeline.
- **Letters that fail fade, and come back after a rewind.** Changing the past revives them.

## 7. Letters from the future (quests)

There are 19 letters, 3 active at a time, written by named descendants: Otto Hale, Mae Orr and
others. Goals:

- build N of a building;
- reach N people;
- reach the Village era;
- keep the island *flood-safe* through a flood year;
- keep the *Hale family* on the island to 2000, and then to 2100.

Each letter pays Chrono (1–8). Some also give a rewind charge. The first three letters are the
tutorial (house, woodcutter, farm), with a pointer to a suggested plot.

## 8. The run and the meta loop

- **End of the run.** It ends at 2100, when everyone has left, or when the player retires.
  - **Legacy** = 10 × people + 4 × buildings + 25 × families + 30 × letters, + 100 for reaching
    2100.
  - **Chrono** = legacy ÷ 25 + the Chrono that letters paid.
- **The Chrono workshop:** 6 permanent upgrades, 707 Chrono in total, about 5 good runs.

  | Upgrade | Effect | Costs |
  | --- | --- | --- |
  | Pocket watch | +1 rewind per run | 20 / 50 / 100 |
  | Better supplies | +15 starting wood and food | 12 / 30 / 70 |
  | Quick feet | Villagers walk 15% faster | 15 / 40 / 80 |
  | Far sight | +15 years of foresight | 25 / 60 |
  | Green thumb | Trees +25%, farms +15% | 15 / 40 / 80 |
  | Welcoming shores | More newcomers | 20 / 50 |

- **Save v2** holds meta progress (Chrono, upgrades, best legacy, runs, mute, tutorial) and the
  run in progress. A v1 save migrates to an empty v2 save.

## 9. Pacing targets (checked by `tools/balance`)

| Moment | Target | R1 bot result (30 runs, p50) |
| --- | --- | --- |
| First house | < 1 min | ~6 s (bots tap instantly) |
| Village era | ≤ 5 min (CI limit) | 1.3 min |
| 20 villagers | 3 min | 2.4 min |
| Run reaches 2100 (steady bot) | almost always | 100% |
| Greedy flood-plain play loses more to floods | yes | yes |
| Chrono per finished run | 40–250 | ~134 |

A full run lasts about 13 minutes at 1×. The CrazyGames launch benchmark is 10+ minutes average
playtime.

## 10. Art

Everything is made in code plus CC0 Poly Haven textures (see `CREDITS.md`). The R1 additions:

- villagers in family colours, with carried logs, sacks and stones;
- scaffolds, stumps and falling trees;
- footpaths from wear, forest floor under live trees, and farmland;
- flood pools, the blue foresight glow, translucent echoes;
- a desaturating "rewinding" filter.

## 11. Audio

All synthesised with Web Audio in `src/audio/synth.ts`:

- chops and hammering, coins and harvests;
- chimes when a building is finished or a letter is answered;
- the era fanfare, a flood rush, a winter wind;
- a tape-rewind sweep.

Each sound has a minimum gap, so busy villages don't roar.

## 12. Monetisation (R3)

- Rewarded ads: an extra rewind charge, and double Chrono at the end of a run.
- One midgame ad between runs only, never during play.
- Nothing in R1.

## 13. Milestones

- **R1, the core loop (this build):** the live sim, 10 buildings in 2 eras, winters and floods,
  foresight, rewind and echoes, letters, speeds, sound, legacy and 6 upgrades, save v2, the balance
  bots, tests.
- **R2, depth:**
  - Town and City eras, about 16 buildings, production chains (wheat → mill → bakery, tools);
  - storms, blight and fire;
  - the Chronicle codex, about 15 upgrades.
- **R3, retention:** more islands, a daily seeded island, achievements, rewarded ads.
- **R4, polish and compliance:** a juice pass, low-end performance, the thumbnail, the trademark
  check.
