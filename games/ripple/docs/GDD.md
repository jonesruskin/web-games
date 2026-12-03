# Ripple: Game Design Document

Working title: **Ripple** (trademark check in M5). Second game of the studio, first of three
time-travel games (then Epoch Dash, then Afterimage Arena).

## 1. Pitch

*A tiny island town, a dial covering 200 years, and one small nudge. Rewind to 1900, plant a
single seed, and watch a century unfold in five seconds.*

Most time-travel games on the web are "record a clone and replay it" puzzles, or "time moves when
you move" shooters. None lets you **see the butterfly effect**: change one small thing in the past
and watch a whole century rearrange itself because of it. Ripple is built around that moment.

## 2. Platform requirements (CrazyGames, studio rules)

- Gameplay starts immediately: the first letter is open and the island is on screen at load.
- Readable at 800×450 and 1080×607 (text at least 14 px, tap targets at least 44 px at 800×450).
- Same behaviour at 60, 144 and 165 Hz: the reveal runs on `FixedStepClock`; the simulation does not
  depend on frame time at all (it is precomputed).
- PEGI 12: no violence. People leave, families sail on, houses fall to ruin. Nobody dies on screen.
- English required. Ads never interrupt play (Section 12). SDK only through `packages/platform`.

## 3. Tone

Wondrous, quiet, a little funny. You are the island's unseen Keeper of Years. The island looks
**as real as possible**: a sculpted island in a living sea, under a physical sky, like a drone shot
of a real Atlantic islet. Wonder comes from realism plus time-lapse, not from cartoon styling.

## 4. Core loop (90 s to 4 min per letter)

1. **A letter arrives from 2100.** "The Hales landed here in 1903. They ran out of firewood and left,
   so I was never born. Give them a reason to stay?"
2. **Watch the untouched century.** Drag the time dial 1900 ↔ 2100; the island rewinds and replays
   live: forests spread and are felled, settlers land, fields and a mill appear, floods ruin houses.
3. **Nudge.** Pick a year, tap a place, spend a charge. M0 verbs: **Plant** (a seed on open meadow)
   and **Move** (roll a boulder one tile; into the river it makes a dam and a pond). Later: Gift,
   Whisper, Rain (M1).
4. **Fast-forward.** A five-second time-lapse from the nudge to 2100. A golden ripple spreads from
   each changed tile as it changes. The letter writer's portrait flickers "Rewriting history…".
5. **The ledger.** A short chain of dated moments tells *why*: "1905 You plant a seed → 1911 Your
   seedling is a grown tree → 1967 The dam is never built → 1983 A mill is built → 2100 The Hale
   family is still here."
6. **Stars.** ★ letter answered; ★★ at or under par nudges. (★★★ hidden bonus wish: M3.)

Undo and Start over are free and instant, so "one more try" has no dead time.

### Signature twist: the writer must still exist

The person asking is a product of the timeline. Change too much and Ada Pell of 2100 is never born:
her family is gone by 2100 and the letter fails, however well the wishes are met. Later letters
build on this: two writers with opposite wishes, an ancestor you must protect.

## 5. The reveal and the ledger

- **Reveal**: duration = 5 s × (span / 200 years), at least 1.5 s; smoothstep easing so the start
  and the end linger. A long frame stall cannot skip it (`maxFrameSeconds`).
- **Ripple glow**: each tile glows gold for 14 years from the first year it differs from the
  untouched history (`firstDivergence`), plus an expanding ring from the nudge itself.
- **Ledger**: the difference between the moments of the untouched and the new history. Moments are
  recorded events (plant, move, dam, arrive, sail on, mill, bakery) plus derived ones (a family's
  last household leaves; a seedling grows up; the writer's family is here in 2100). A new and a lost
  moment of the same kind within 3 years are the same moment moved, and are dropped. At most 6
  lines, the writer's family and landmarks first, always including the nudges and the outcome.

## 6. The island and its simulation

A hex island (13×11, odd-r offset) of meadow, forest, rock, sand, a river from a spring to the sea,
and a dock. One step = one year, 1900 to 2100. The whole history is precomputed (about 4 ms).

Each year, in order:
1. **Floods** (fixed years per island): every house, farm, mill and bakery next to the river below the
   lowest dam becomes a ruin; flooded-out households rebuild near the dock or leave.
2. **Nature**: open meadow next to mature forest sprouts trees (4% with one mature neighbour, 12% with
   two or more); rare wild seeds elsewhere (0.6%); trees age; ruins crumble after 6 years.
3. **Beavers**: a river tile with 3 or more mature forest neighbours for 4 years gets a dam, which backs
   the river up into a pond and protects everything downstream from floods.
4. **People**: arriving families settle near the dock if there is a meadow with wood in range, or
   sail on. Every 10 years each household needs a mature tree within 3 tiles for firewood, or
   leaves and its house falls to ruin. Grown children (every 26 years) found households nearby.
5. **Buildings**: 2+ houses make farms; 3+ farms and wood make a mill; 5+ houses near a mill make a
   bakery. Each building costs trees, so the town eats its forest.

All randomness is a stateless hash `noise(seed, year, tile, channel)`, so a nudge changes only the
dice it actually touches. That keeps cause and effect readable and learnable.

## 7. Commissions (letters)

A commission is: island, writer (name and family), wishes (forest, building, family, households),
charges, par and allowed verbs. Judged in 2100: writer's family present and every wish met. M0 has
three on Thimble Isle, from easy to hard (checked by the solver):

| Letter | Wish | Charges / par | Idea |
| --- | --- | --- | --- |
| Otto Hale | the Hales stay | 1 / 1 | plant a seed near their house so they never run out of firewood |
| Ida Tamsin | a mill, and the Tamsins exist | 2 / 1 | a forest early on gives the town wood for a mill and room for the Tamsins |
| Ada Pell | 6 households, and the Pells exist | 2 / 1 | grow the town without crowding out the Pells' landing |

## 8. Art direction: realistic 3D

- **Terrain**: one continuous sculpted heightfield (no visible tiles). Tiles set target heights that
  are blended with Gaussian falloff, then fractal noise, ridged rock crags and a river channel carved
  along a smooth spline. A splat shader mixes CC0 scanned grass, sand, rock, soil and forest-floor
  textures by height, slope and land use. A live overlay paints farmland, forest floor, trodden
  paths and the ripple glow.
- **Water**: a custom shader with travelling waves, a fresnel sky reflection, sun glints, depth colour
  from a baked depth map, and surf that laps at the shore; a flowing river ribbon; ponds behind dams.
- **Sky and light**: a physical sky model also used as the environment light; a warm shadow-casting
  sun; ACES tone mapping; distance fog.
- **Life**: instanced fir trees with alpha needle cards that sway in the wind; grass tufts and wild
  flowers; wheat fields; plaster cottages with clay or thatch roofs; a windmill whose sails turn; a
  bakery; a pier; ruins; stumps where trees were felled; beaver dams; chimney smoke.
- **Grid**: never visible, except the soft selection ring around a tapped tile.
- **Budget**: initial download under 5 MB (M0: 3.3 MB, mostly 512 px JPEG textures). Resolution adapts
  on slow GPUs.

## 9. Controls and layout

Mouse or touch. Drag to orbit and tilt (limited), wheel or pinch to zoom. Tap the island to open the
nudge menu beside the tapped place. The time dial runs along the bottom with flood marks and nudge
pins, and a big Fast-forward / Watch button. The letter card sits top-left; the island is framed
beside it so nothing hides under the HUD. Sizes tested: 800×450, 1080×607, 1920×1080.

## 10. Tools

- **Solver** (`tools/solver`): tries every allowed nudge (in year steps) for a letter and reports the
  solutions and the share of nudges that solve it (difficulty). Unit tests keep every letter
  unsolved untouched and solvable at par.
- **Texture fetcher** (`tools/assets/fetch_textures.py`): downloads the CC0 textures and records their
  sources.

## 11. Retention (M3–M4)

The Chronicle (a codex of about 60 cause → effect links to discover); the Daily Island (seeded, the
same for everyone, fewest nudges, local streak); the Garden of Years (sandbox with unlimited nudges
and rare Wonders that unlock island themes); an endless Commission Board generated from the rules.

## 12. Monetisation (M4)

Rewarded ads only when the player asks: *Glimpse* (preview a nudge's outcome) and *Extra charge*.
One midgame ad, only between islands, never in the first 3 minutes, never back to back; sound and
reveal pause during the ad.

## 13. Milestones

- **M0** (this): foundations, minimal sim, dial, Plant and Move, reveal, ledger, 3 letters, realistic
  renderer, tests.
- **M1**: full system web (bees and orchards, storms, trades and children's dreams), all 5 verbs.
- **M2**: juice: camera swoop on reveal, causality thread animation, synthesised audio, seasons.
- **M3**: campaign of 5 islands × 6 letters, the Chronicle, three-star bonus wishes.
- **M4**: Daily Island, Garden of Years and Wonders, rewarded and midgame ads.
- **M5**: polish, trademark check, full CrazyGames compliance pass.
