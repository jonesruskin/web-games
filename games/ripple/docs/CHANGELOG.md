# Ripple changelog

Newest first.

## R4 (first pass): polish and performance (2026-12-04)

- Finished buildings spring up; reaching an era swings the camera round the island.
- Weak GPUs also get a smaller shadow map once resolution is at its floor.
- R3 polish: the tutorial plot takes taps before villagers; the end card pins "New timeline";
  Fernholm's river meanders; toasts show proper text; the villager card's close button is 44 px.
- The play-through is split in two; on CI the city half runs as its own job on a separate runner.

## R3 — retention: islands, the daily island, achievements, rewarded ads (2026-12-03)

- Two new islands, Fernholm (gentle) and Cinder Key (harsh), with unlocks; letters now refer to an
  island's nth disaster so they fit every island.
- The daily island: one island, seed, boon and bane per day for everyone; streak bonus Chrono.
- 16 achievements; the journal (Timelines, Achievements, Chronicle); an island picker on the end
  screen.
- Rewarded ads (a spare rewind when out of charges; double Chrono at the end) and a midgame ad
  only between timelines, all through `AdsManager`.
- Fixes: construction no longer stalls when every villager has a job; workshops and markets keep
  a winter reserve and the workshop stops at 40 tools; R2 parts that shipped without CSS (villager
  card, journal) are styled; unforeseen timeline marks are dots.
- Save v4; R3 unit tests; a longer Playwright play-through; `balance --island`.

## R2 — depth: four eras, production chains, disasters with counterplay (2026-12-03)

- Town and City eras (era requirements shown as a checklist); 9 new buildings in 4 build-menu tabs:
  bakery, workshop, market, school, harbour, sea wall, lighthouse, clock tower, Great Orrery.
- Production chains: bread, tools (faster work, wear each winter) and gold; townhouse upgrade.
- Storms, fires and blight on fixed years, each with a first-era counter, glow colour, timeline
  mark, toast and sound; "protects N" in the build menu.
- The paradox (writers erased when their family leaves; rewind warns about newcomer families),
  tap-a-villager cards with a follow camera, the Chronicle codex, 12 upgrades, 29 letters.
- Save v3 (keeps R1 meta progress). New R2 unit tests, a longer Playwright play-through, and
  harness targets for the Town era, City era and Orrery.

## R1 — rebuild as a time-travel village builder (2026-12-03)

- Replaced the one-nudge diorama (M0) after the owner's playtest. Ripple is now a live village
  builder: visible villagers who walk, chop, plant, farm, fish and haul; individual trees that fall
  and leave stumps; construction on scaffolds; 10 buildings in 2 eras; winters and floods.
- Time travel as the core verb: foresight marks and flood glow, rewind 5/10/25 years with yearly
  snapshots, ghost echoes of the erased timeline, letters that fade and return.
- 19 letters from the future (3 tutorial), legacy score, Chrono workshop with 6 upgrades.
- Web Audio synthesised sound, speed controls and shortcuts, save v2 (meta progress and the run in
  progress).
- New `tools/balance` bot harness (replaces the solver) and bot pacing tests; new unit and
  Playwright play-through tests. Removed the history precompute, commissions, ledger and reveal.

## M0 — foundations and first playable (2026-12-03)

- Pure, deterministic island simulation (forests, beavers and dams, floods, settlers, firewood,
  farms, mill, bakery), precomputed for all 201 years.
- Time dial, Plant and Move nudges, undo, start over, five-second fast-forward reveal with ripple
  glow, ledger of consequences, stars, three letters on Thimble Isle.
- Realistic three.js renderer: sculpted heightfield island with CC0 scanned textures, shader sea with
  surf, flowing river, physical sky, sun shadows, swaying fir forests, grass and flowers, wheat
  fields, cottages, windmill, pier, dams and ponds, chimney smoke; adaptive resolution.
  (Replaced the first greybox hex-plate renderer after owner feedback.)
- Saves (v1), CrazyGames platform boot via `packages/platform`, solver, unit and screenshot tests.
