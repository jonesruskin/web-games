# Fun pass: from "waiting well" to "every minute counts"

Owner feedback on the M2 build (2026-12-02): *"this doesn't feel like a game and most of the time is
just the player waiting… Either we should build the best game out there or else we shouldn't
bother."* The owner asked for thorough research, the necessary design changes, and a quality loop
that keeps iterating until the game is genuinely engaging.

## 1. Research: what CrazyGames rewards

**The platform's own scoring** (docs.crazygames.com, read 2026-12-02):
- Basic Launch lasts 7–21 days and needs 500 plays.
- Games are judged on **average play time** (successful titles: 10+ minutes), **Day-1 retention**
  (strong games: 10–15%) and **conversion** (the share of page visits that turn into a play of at
  least 1 minute; top titles: 80%+).
- Since 23 Nov 2026, also **click-through rate**.
- Simulation games in the top set average about 14 minutes and 7.4% D1. Strategy games average
  about 17 minutes and 7.5% D1.
- The FAQ's recipe for success: players decide in the first few minutes; fast load; **a clear
  goal**; polished, good-feeling mechanics; onboarding that has you playing within the first minute.
- The quality guidelines warn against "overly repetitive or boring tasks".
- For D1 retention the docs name meaningful progression (levels, unlocks, upgrades), **daily
  hooks** (login bonuses, daily quests), and saved progress.

**What the most popular idle and management games share:**
- Leek Factory Tycoon: 9.3 from about 243k votes. Mage Castle Idle Defense: 8.9 from about 71k.
  Firestone Idle RPG: 8.4.
- **Something to click from second one**, then automation as a reward ("automation is the key").
- **Constant upgrades and unlocks.**
- **Offline income** ("keeps growing even while away").
- **Daily and weekly quests.**
- **Tiered loot** (chest rarities).
- Leaderboards.
- Tags such as "Deep progress" and "Can't stop playing".

**Design literature (idle and casual):**
- The idle loop is earn → reinvest → earn faster, with rules that make it rewarding both to stay and
  to come back.
- Timed mechanics bring players back.
- Prestige must feel like acceleration.
- "Juice" (particles, shake, sound, animated numbers) is what makes casual actions feel good.
- Rewards are most compelling when some of them are *variable* (a surprise roll).

## 2. Honest critique of the M2 build

| Player-time | What happens | Verdict |
| --- | --- | --- |
| 0:00–0:15 | Story captions, door slams | Fine, atmospheric |
| 0:15–1:00 | Everyone already works; one affordable build (Quarters, 30 scrap) | Nothing meaningful to do |
| 1:00–5:00 | Numbers creep (+1.8 food/min); Storage unlocks but costs more than you have | **Dead air**: the player leaves here |
| 5:00–7:00 | Send a scout, wait 2 minutes | A button press, then more waiting |
| 7:00+ | ~25 scrap per trip; the next build is minutes away | Slow trickle, no surprises |

Root causes:
1. **No moment-to-moment verb.** The player's hands are idle for minutes at a time.
2. **No short-term goals.** The only goal is "Ring 2 in 30 minutes".
3. **No variable rewards.** Loot is a flat 20–30 scrap; births happen in the background.
4. **No juice or sound.** Actions don't *feel* like anything.
5. **Starved economy.** The first meaningful purchase is about 7 minutes in.
6. **No reason to come back** (offline income and daily rewards were planned for M5).

## 3. The new design (keeps the world, story, family line and decay clock)

New pillar 1: **Time heals — and you make every minute count.** The decay clock still frames
the run (the rings still open as the dose falls), but there's always something to *do*.

1. **Rush tapping (moment-to-moment verb).**
   - Tap a staffed production room to rush it: an instant burst of its output, with a pop, rising
     numbers and particles flying to the top bar.
   - Each room holds a few charges that refill over time.
   - Tapping quickly builds a **combo** (up to ×2).
   - Fresh charges are always coming back, so there's always a reason to tap.
2. **Geiger Sweep (the expedition becomes a game).**
   - Scouts don't wait out a 2-minute timer. You play a 20–60 second push-your-luck run on a
     fogged map of the zone.
   - Every tile you uncover gives loot and adds radiation dose. Hidden **hotspots** add a lot.
   - Uncovered tiles show how many hotspots are next to them (Geiger clicks), so reading the
     clicks is a skill.
   - Bank and walk home whenever you like. Push past 50 dose and the scout comes home sick; reach
     100 and they're forced back, with a real chance of being lost to the storm (GDD rule).
   - **A safe zone is open from the first minute** (the Library Stacks), so there's play long
     before Ring 1 opens. Rings 1–3 add bigger hotspots and much better loot.
   - Loot has rarities, so finds vary: scrap, tins of food, water, and rare finds.
   - Suits need time to recharge between runs, which makes the sweep a timed loop.
3. **Missions (clear goals and frequent payouts).**
   - A chain of short goals is always on screen, each with a progress bar and a **Claim** button
     that pays out with a fanfare. Examples: rush Hydroponics 10 times, build Storage, complete a
     sweep, welcome a baby, upgrade a room.
   - Early missions take 20–60 seconds each and teach the game as you go (onboarding through doing).
4. **Juice and sound everywhere.**
   - Animated numbers, particles to the top bar, combo pitch rises, a screen shake on hotspots and
     big events.
   - All sound is synthesised in code (no outside audio): taps, chimes, a music-box phrase for
     births, a Geiger ticker that follows the real dose, and a hotspot alarm.
   - A mute button (sound obeys the CrazyGames mute setting).
5. **A big birth reveal.** Births become a centre-stage card: both parents, the baby, and traits
   flipping in one by one with a rarity glow. This is the GDD's "every child is a surprise" made
   visible.
6. **Economy retune.** The first purchase lands in under 30 seconds, and something new can be
   afforded or unlocked about every minute in the first 10 minutes.

Second iteration, depending on the self-review:
- welcome-back offline earnings ("while you were away", the Quiet Years) and a daily gift;
- a trait collection book;
- more room levels.

## 4. The quality loop

Every iteration ends with the same checks:
- **Measured (harness bots playing like an engaged player):**
  - time to the first purchase;
  - the longest stretch with nothing meaningful to do in the first 10 minutes;
  - rewards per minute (mission claims, finds, births, unlocks);
  - actions available per minute.
- **Targets for the first 10 minutes:**
  - first purchase under 30 s;
  - no dead stretch longer than 20 s;
  - at least 6 reward moments a minute while actively playing;
  - a new unlock or affordable upgrade at least every 90 s.
- **Played (me, scripted sessions plus screenshots):** does every minute have a decision, a
  reward, and something to look forward to? Would I keep playing past 10 minutes and come back
  tomorrow? If the answer is no, iterate.

## 5. Quality loop results

### Iteration A: rush, Geiger Sweep, goals, juice, sound, birth reveal

Harness, 600–1,200 simulated players per run. Bots sweep at a human pace (3 sim steps per decision):

| Measure (first 10 minutes) | M2 build | Iteration A | Target |
| --- | --- | --- | --- |
| First purchase | about 7 min | 0.1 min (median) | < 30 s |
| First sweep or expedition | 5+ min | 0.0 min (median) | < 1 min |
| Progress moments in 10 min | about 6 | 52 (median) | ≥ 60 |
| Longest gap between moments | 3+ min | 45 s (median, measured in 5 s steps) | ≤ 20 s |
| Goals claimed by 90 min | — | 27 of 28 | — |
| Shortages | none | none | none |

Bugs and balance problems the loop caught along the way:
- Instant bot sweeps inflated the economy to 8.7k scrap. Fixed with human pacing and cost scaling.
- The goal chain stalled on a full grid. The dig cost was cut from 120 to 25 × floor.
- 60–75 s gaps. Fixed with festival goals, a cheapest-upgrade fallback and shorter recharges.
- Tapping a room opened a dweller's card. Fixed: cards now open on a long press.

**Gap note.** The 45 s figure counts only *progress* moments: purchases, claims, births, sweeps.
Rush taps are always available (6 charges, refilling one every 5 s), so a player's hands are
never idle; between progress moments they're tapping for rewards. Even so, the target isn't met
yet, and I report it as missed.

### Iteration B: reasons to come back

- **Quiet Years welcome-back:**
  - time away runs as the GDD's offline years;
  - the screen tells the night's story (babies by name, coming-of-age, the dose drop);
  - an optional rewarded "Double it".
- First playthrough of the screen: 8 hours away paid **+1 food, +68 water and +2 knowledge**. A let-down
  where idle games give a jackpot. Two causes:
  - no starting room makes scrap;
  - every store was capped.
- **Fix:** "expeditions continue" while away (48 safe trips in 8 hours). The haul may go over the
  caps.
- After the fix, 8 hours pays about **+400 food, +400 water, +2,100 scrap and +240 knowledge**,
  which can then be doubled.
- **Bug found:** the half-rate rule also halved the generators. The power shortfall then slowed
  every room a second time. Power is now exempt.
- **Daily Radio gift with a 7-day streak:**
  - a small card in the goals stack, never a blocking pop-up;
  - the first version wrapped to five lines at 800×450, so I shortened it.
- **Trait codex:**
  - a trait seen for the first time is stamped NEW in the birth reveal and pays scrap;
  - the Archive shows all 30 slots;
  - Iris's Spark (a Gift) is the first discovery, at 1:37, worth +80 scrap.

### My verdict as a player (honest)

What now works:
- **The first minute.** Tap, tap, combo, claim, build: there's always a verb, and every action
  answers with sound, numbers and particles.
- **The Geiger Sweep is the hook.** Reading the clicks and deciding "one more tile?" is a real
  push-your-luck decision. A hotspot jolt is a genuine "oh no".
- **The come-back loop is real now.** A night away gives a story, a big haul and a gift that
  grows with the streak. That's the D1 hook the platform asks for.
- **Births are events.** A rare or Gift trait, or a NEW stamp, gives a real dopamine hit.

What still falls short:
- **Gaps between progress moments are still about 45 s** against my 20 s target. The next lever
  is more mid-tier goals and a cheaper second Storage.
- **Mid-game variety (30+ minutes)** leans on the same verbs. It needs M3's real inheritance and
  M4's research tree, both in the GDD roadmap.
- **No music yet** (M5).
- Bots aren't people. The owner's playtest is the real test.

Would I come back tomorrow? **Yes**: the overnight haul, the streak, and the chance of a NEW
trait are three reasons. Would I play past 10 minutes? **Yes**, mainly for sweeps and births.
It isn't yet "the best game out there". It's now a game, with real hooks, and the remaining gaps
are named above.
