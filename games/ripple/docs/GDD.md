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

- **Resources:** wood, food, stone, tools and gold. Stone comes in the Village era, tools and gold
  in the Town era.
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

### Buildings (R2: 19 plus the dock, in 4 build-menu tabs)

The build menu has tabs: Homes, Food, Industry and Defence. Exact costs live in
`src/content/buildings.ts`.

| Era | Building | Does |
| --- | --- | --- |
| Settlement | House | 4 beds; becomes a **townhouse** (8 beds) in the Town era for 8 wood + 12 stone |
| | Woodcutter | 2 workers fell trees nearby for logs |
| | Forester | Plants saplings nearby |
| | Farm | 2 farmers; silt bonus on the flood plain; blight hits farms that touch |
| | Fisher's hut | Shore only; 2 fishers |
| | Storehouse | Raises storage limits |
| | Levee | River only; stops floods nearby |
| | Well | Happiness; no fire starts or spreads within 2 tiles |
| | Sea wall | Shore only; shelters the coast within 2 tiles from storms |
| Village | Quarry | Rock only; 3 workers cut stone |
| | Windmill | Boosts farm food |
| | Bakery | Next to a windmill: turns 3 food into 7 and makes winters happier |
| Town | Workshop | Wood + stone → **tools**; tools in store make every job 35% faster, and wear out each winter |
| | Market | Sells surplus wood, food or stone for **gold** |
| | School | Every job 15% faster |
| | Harbour | Shore only; food from the sea and more newcomers |
| City | Lighthouse | Shelters the coast within 4 tiles from storms |
| | Clock tower | +1 rewind charge and +15 years of foresight |
| | **Great Orrery** (the Wonder) | A huge late-game project: +400 legacy |

**Eras** open from people and buildings, never from the calendar. Each era-up plays a fanfare,
shows a banner, unlocks buildings and sends a `happytime`.

| Era | Opens at |
| --- | --- |
| Village | 14 people, 4 houses |
| Town | 30 people, a windmill and a bakery |
| City | 55 people, a school and a market |

The letters panel shows the next era's requirements as a checklist.

### Disasters and their counters (R2)

Every disaster lands on fixed years per island, shows on the timeline, and has a counter you can
build in the first era. Storms, fires and blight make the late game harder: they come more often
after 2000.

| Disaster | Thimble Isle years | What it does | Counter |
| --- | --- | --- | --- |
| Flood | 1931, 1957, 1984, 2012, 2046, 2079, 2094 | Ruins buildings on the flood plain | Levees; don't farm the river |
| Storm | 1938, 1976, 2003, 2027, 2058, 2084, 2097 | Each unsheltered coastal building has a 60% chance to be ruined; trees topple | Sea walls, the lighthouse |
| Fire | 1952, 1991, 2017, 2041, 2071 | Starts in a building away from any well and spreads to neighbours | Wells; spacing |
| Blight | 1964, 2008, 2037, 2062, 2091 | Farms with another farm next door lose the year's harvest | Keep farms apart |
| Harsh winter | 9 years | Double food and firewood | Stockpiles, bakeries |

The build menu shows "protects N" for a defence, so the counterplay is readable before it is
needed. Defences and the dock are never ruined.

## 6. Time travel is the core verb

- **Foresight:**
  - The timeline shows disaster marks (floods, storms, fires, blight and harsh winters) up to 15
    years ahead; the clock tower adds 15 more. Marks
    further out show as "?". The *Far sight* upgrade extends the range.
  - Two years before a disaster, the threatened tiles glow on the island: blue for floods, pale
    blue-grey for storms, orange for fire, ochre for blight.
- **Rewind:**
  - The sim keeps a snapshot every year. A **Chrono charge** rewinds 5, 10 or 25 years by
    restoring the snapshot and the RNG state, so a deterministic sim replays the same past.
  - Each run starts with 1 charge; flood letters and the *Pocket watch* upgrade give more.
  - When a flood ruins buildings or a family leaves, the rewind button nudges the player.
- **Echoes:** after a rewind, ghost outlines show buildings from the erased timeline.
- **Letters that fail fade, and come back after a rewind.** Changing the past revives them.
- **The paradox (R2).** Every letter is written by a descendant of a family on the island. If that
  family leaves, the writer is never born: the letter shows "erased in <year>", and only a rewind
  to before that year can bring it back. The other side of the coin: a rewind to before a newcomer
  family arrived may mean they never come, so the rewind menu names the families each rewind
  puts at risk.

### Villagers have names (R2)

Tap a villager to open their card: name, family, age, job, what they carry, whether they have a
home, and how many of their family live here and since when. "Follow" keeps the camera on
them. Families are the island's named lines (Hale, Orr, Pell…), the same families that write the
letters.

### The Chronicle (R2)

A codex of discoveries kept across runs: every building built, the townhouse, each era, each
disaster survived with no losses, the first rewind, the first paradox and the first finished run.
Each new entry pays 1 Chrono. The end screen shows what this run discovered.

## 7. Letters from the future (quests)

There are 29 letters, 3 active at a time, written by named descendants: Otto Hale, Mae Orr and
others. Goals:

- build N of a building;
- reach N people;
- reach the Village era;
- keep the island *safe* through a flood, storm, fire or blight year;
- keep the *Hale family* on the island to 2000, and then to 2100.

Each letter pays Chrono (1–8). Some also give a rewind charge. The first three letters are the
tutorial (house, woodcutter, farm), with a pointer to a suggested plot.

## 8. The run and the meta loop

- **End of the run.** It ends at 2100, when everyone has left, or when the player retires.
  - **Legacy** = 10 × people + 4 × buildings + 25 × families + 30 × letters, + 100 for reaching
    2100, + 400 for the Great Orrery.
  - **Chrono** = legacy ÷ 25 + the Chrono that letters paid.
- **The Chrono workshop:** 12 permanent upgrades, 1,355 Chrono in total, about 8 good runs.

  | Upgrade | Effect | Costs |
  | --- | --- | --- |
  | Pocket watch | +1 rewind per run | 20 / 50 / 100 |
  | Better supplies | +15 starting wood and food | 12 / 30 / 70 |
  | Quick feet | Villagers walk 15% faster | 15 / 40 / 80 |
  | Far sight | +15 years of foresight | 25 / 60 |
  | Green thumb | Trees +25%, farms +15% | 15 / 40 / 80 |
  | Welcoming shores | More newcomers | 20 / 50 |
  | Master builders | Construction 20% faster | 18 / 45 / 90 |
  | Root cellars | +40 storage | 15 / 40 |
  | Hardy folk | Winters cost 12% less | 20 / 50 / 100 |
  | Tinker's kit | Start with 6 tools | 25 / 60 |
  | Fair trade | +50% gold per sale | 30 / 70 |
  | Bucket brigade | Wells reach 1 tile further | 25 / 60 |

- **Save v4 (R3)** adds the best era, the islands finished, achievements and the daily streak to
  the meta, and the day, rewinds used and ad charge to the run. Older saves keep their meta
  progress; their run restarts.
- **Save v3** held meta progress (Chrono, upgrades, best legacy, runs, mute, tutorial, Chronicle)
  and the run in progress. A v1 save migrates to an empty save; a v2 (R1) save keeps its meta
  progress, gains an empty Chronicle, and restarts its run.

### Islands (R3)

Three islands, each with its own map, river, dock and fixed century of disasters. Letters about
disasters point at "the island's first flood", "its second storm" and so on, so every letter works on
every island.

| Island | Character | Unlocks |
| --- | --- | --- |
| Thimble Isle | Balanced: every disaster, evenly spaced | From the start |
| Fernholm | Gentle: deep woods, wide meadows, frequent floods and harsh winters | After any finished run (win or lose) |
| Cinder Key | Harsh: scarce timber, rich stone, storms and fires all century | After reaching the City era anywhere |

The game always starts straight into play on the last island played (Thimble Isle on a first visit).
Switching islands saves the new run and rebuilds the 3D scene for the new island in place, with no page reload.

### The daily island (R3)

Every calendar day picks one island, one seed, one **boon** and one **bane** (for example "Early
spring: trees grow 40% faster" with "Short days: build 20% slower"). It is the same for every player
that day and is played with the player's own upgrades.

- Reaching 2100 on the daily island extends the **streak** (consecutive days) and pays
  10 Chrono × the streak, capped at 7 days.
- The day's best legacy is kept.
- The daily island can be played from the start, even on a locked island: a preview of what is ahead.

### Achievements (R3)

16 long-term goals across runs, each paying 10–40 Chrono once:
- reach 2100; reach the City era, or reach it before 1980;
- 100 villagers; 15 families; 10 townhouses; 150 gold;
- the Great Orrery; reach 2100 with no rewind, or with no building lost to disaster;
- reach 2100 on Fernholm, on Cinder Key, and on every island;
- finish a daily island, and a 3-day streak;
- 20 Chronicle entries.

### The journal (R3)

The book button opens the journal, with three tabs:
- **Timelines:** today's daily island and the island picker. Starting a new timeline mid-run banks
  this run first.
- **Achievements.**
- **Chronicle.**

The end screen shows the same picker under the Chrono workshop.

## 9. Pacing targets (checked by `tools/balance`)

| Moment | Target | R3 bot result on Thimble Isle (30 runs, p50) |
| --- | --- | --- |
| First house | < 1 min | ~6 s (bots tap instantly) |
| Village era | ≤ 5 min (CI limit) | 1.1 min |
| 20 villagers | 3 min | 1.9 min |
| Town era | ~6 min | 4.5 min (100% of runs) |
| City era | ~9 min | 7.7 min (100%) |
| Great Orrery built | a stretch goal | 10.9 min (43%) |
| Run reaches 2100 | almost always | 97% |
| Greedy flood-plain play loses more to floods | yes | yes (p90 77 buildings) |
| Chrono per finished run | 40–250 | ~168 |

Per island (`pnpm --filter ripple balance --island <id>`, 30 runs):

| Island | City era | Orrery | Reached 2100 | Families that left (p50) |
| --- | --- | --- | --- | --- |
| Thimble Isle | 100% | 43% | 97% | 0 |
| Fernholm (gentle) | 97% | 47% | 100% | 0 |
| Cinder Key (harsh) | 67% | 20% | 80% | 8 |

The bots know every disaster year and react perfectly. A first-time human is much slower and
misses counters, so they should lose buildings and families and need rewinds; the target is that
about half of first runs reach 2100 without a rewind.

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

Built in R3, always through `packages/platform`'s `AdsManager`:

- **Rewarded ads.** Always the player's choice and clearly marked with a ▶.
  - A spare rewind: offered beside the Rewind button only when no charges are left, once per run.
  - The run's Chrono again: on the end screen, once per run.
  - A reward is given only when the ad finishes.
- **Midgame ad.** Only between timelines, when the player starts a new one from the end screen,
  never during play. The manager's rules apply: nothing in the first 3 minutes of a session, and
  never two ads within 30 s.
- Time freezes and sound mutes while an ad plays.

## 13. Milestones

- **R1, the core loop (done):** the live sim, 10 buildings in 2 eras, winters and floods,
  foresight, rewind and echoes, letters, speeds, sound, legacy and 6 upgrades, save v2, the balance
  bots, tests.
- **R2, depth (done):**
  - Town and City eras, 19 buildings in 4 tabs, production chains (bakery, tools, gold), the
    townhouse upgrade and the Great Orrery;
  - storms, blight and fire, each with a first-era counter;
  - the paradox, named villagers with a follow camera, the Chronicle codex, 12 upgrades.
- **R3, retention (this build):** Fernholm and Cinder Key, the daily island with streaks, 16
  achievements, the journal, rewarded ads and the between-runs midgame ad, save v4.
- **R4, polish and compliance:** a juice pass, low-end performance, the thumbnail, the trademark
  check.
