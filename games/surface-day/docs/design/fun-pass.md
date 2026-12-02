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
