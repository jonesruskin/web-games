# Surface Day: Bunker Dynasty — Game Design Document

Version: Dec 2, 2026 (rev. 1: radiation years and opening dose corrected to match the D(t) formula; rev. 2: the fun pass, Section 23, approved by the owner on 2026-12-02)

## 1. Vision

Surface Day is a calm, hopeful bunker-dynasty game for CrazyGames: raise a family line underground, breed the skills the outside will need, and open the door when the radiation has truly faded. It is built in TypeScript by Claude Code, ships as a light HTML5 build, and is tuned to win CrazyGames' two-week Basic Launch on playtime and return visits.

**Pitch (store text).** A nuclear winter has sealed six strangers beneath a small-town library. Raise a family line, breed the skills the outside will need, and watch the radiation fade, until the day your great-grandchildren open the door.

**Pillars**

1. **Time heals.** The tension is waiting well, not fighting. A real decay clock (Section 5) drives everything.
2. **Every child is a surprise.** Inheritance produces a small reveal every few minutes (Section 6).
3. **The door is always there.** Going up early is tempting; holding back is a choice with a cost (Sections 9–10).

**Target player.** Ages 13+, browser and mobile, plays 10–30 minutes a session, likes idle, tycoon and management games, and has never seen a family-line mechanic in a web game.

**Tone.** Quiet, warm and hopeful, never grimdark. No combat, no gore, no villains. The enemy is time and scarcity.

**What success means**

- Passes Basic Launch and reaches Full Launch on the first submission.
- First Surface Day lands in 2–3 hours of play, usually on day 3. This is faster than the 4–6 hours I first suggested: web players drift away fast, so the big payoff has to arrive before they do. The prestige loop then carries long-term play.
- Becomes the shared code base (SDK, saves, ad manager, balancing harness) for every later game.

## 2. Platform fit (CrazyGames)

Every CrazyGames rule that shapes the game has a design answer below. Check them against the [live requirements](https://docs.crazygames.com/requirements/intro/) again before submitting, since the docs change.

| Platform rule or fact | Design answer |
| --- | --- |
| Basic Launch (about 2 weeks) judges average playtime, the share of visitors who start playing, and retention | No menu: play starts on frame one. A scripted first 10 minutes (Section 3). Offline progress and a daily broadcast bring players back. |
| Players land in gameplay immediately, or within one click at most | The game opens on the bunker cutaway. Settings sit behind a corner icon. |
| PEGI 12, audience 13+ | No combat or gore. Deaths happen only in old age or as "lost to the storm", always off-screen. Pairing is framed as matchmaking. |
| English required; other languages must be accurate | English at launch. All strings go in one locale file, ready for later translations. The SDK locale is read, with English as the fallback. |
| Readable at 800×450 (phone), 1080×607 (tablet), and desktop windowed and fullscreen | 44 px minimum tap targets. Automated screenshot tests at every required size. |
| Physics consistent at 144–165 Hz | The simulation runs on a fixed 10 Hz step, separate from rendering. |
| No custom fullscreen button; no cross-promotion; no app-store links in game | None of these are built. |
| Initial load ≤ 50 MB, total ≤ 250 MB, < 1,500 files | Target: under 5 MB initial, under 15 MB total. |
| Ads must not interrupt play, run back-to-back, or be prompted deceptively | Rewarded ads only, player-initiated, plus one midgame ad at the Handover pause (Section 16). |
| Names, assets and content must be original | Original title, art made in code, CC0 audio only, original lore. |
| Multiplayer games retain about 2× better | v1 is single-player. The weekly seeded challenge gives a shared, competitive layer without servers. |
| Revenue: ad share (about 60%, per 2026 jam terms; not officially published); in-game purchases are invite-only through Xsolla | Design around rewarded ads. Cosmetic purchases are designed but switched off until invited. |

## 3. First session script (first 10 minutes)

The first 10 minutes teach every core system through doing, with no text box longer than one line and no menu. The clock starts at game year 0.55, so the first radiation halving lands at 40 seconds.

| Time | On screen | Player does | Teaches |
| --- | --- | --- | --- |
| 0:00 | Cutaway of the shelter under Merriwell Library. The blast door slams shut. Text: *"6 people. 1 door. The surface will heal, in time."* | Nothing yet | Setting |
| 0:03 | The Geiger counter ticks fast. A dial: **Surface dose 726 · next halving 0:37** | Looks | The clock |
| 0:06 | The water recycler pulses | Taps it; water flows; +5 water pops | Resources |
| 0:15 | Mira glows, with a hint arrow to Hydroponics | Drags Mira in. Her card flips: **Green Thumb, food ×1.5** | Traits matter |
| 0:28 | The lights flicker red | Taps the generator; Joss is auto-assigned | Power |
| 0:40 | **First halving:** the dial drops, the ticking slows, a soft chime. *"Ring 1 opens at 200."* | Watches | The goal |
| 0:52 | *"Ana & Theo are expecting · 0:45"* | Taps the heart | Births |
| 1:10 | The build menu opens, with 2 choices: Quarters or Storage | Picks one, places it | Building |
| 1:37 | **Birth reveal:** both parents' cards slide in, their traits flow into the baby, and a third slot spins. Scripted outcome: Steady Hands + Scholar + a Gift, Spark (the only scripted Gift in the game) | Names the baby, or keeps the suggested name | The hook |
| 2:30 | Kit's Surface Fever bar fills. *"Kit wants to see the sky."* | Picks Calm (a festival) | Fever choice |
| 3:30 | A food shortfall warning | Moves a worker | Balance |
| 5:10 | **Ring 1 opens.** The airlock lights up | Sends Kit + one other out: a 2-minute expedition | Expeditions |
| 7:10 | Scouts return with scrap, a blueprint and a story card (*"Note in a lunchbox"*) | Reads the card; the first rewarded offer appears: *"Double the haul"* | Loot, story, ads |
| 8:00 | The Archive unlocks | Picks the first research node | Research |
| 10:00 | Goals panel: *"Raise the second generation · Open Ring 2 · Year 25"* | Plays on | Long goal |

**Rules for the opening.** No forced failure states before minute 5. Every scripted beat has a 6-second auto-advance if the player ignores it. Only one interstitial-style element ever appears in the first session: the rewarded offer, which the player chooses.

## 4. Core loops and pacing

The game runs five loops on five clocks, from 30 seconds to a whole run. Each one feeds the next, so there's always something happening now and something to come back for.

**Core loops (text version of the diagram)**

1. Tend the shelter (every 30 s): assign workers, collect food and water, fix small problems, answer event cards.
2. A life moment (every 2 to 5 min): a birth reveal, a coming-of-age, a scout returns, a room upgrade finishes.
3. Come back to the Quiet Years (every day): kids grew up overnight, scouts are home, the dose dropped, Wren is on the radio.
4. The Handover (every ~37 min of play): a new family leads with its Creed, elders leave Lore, Rings 2 and 3 open.
5. Surface Day and a new shelter (every 2 to 3 hours): settlers found a settlement, Legacy buys perks, the next site starts stronger. This loops back to step 1 in a new shelter.

The faster loops keep a session busy; the slower ones are why players return. Surface Day closes the last loop and starts the next run with Legacy perks.

**Pacing targets (one engaged player, about 45 minutes a day)**

| Milestone | Game year | Active play |
| --- | --- | --- |
| First halving | 1 | 40 s |
| First birth reveal | 1.6 | 1.5 min |
| Ring 1 opens; first expedition | 4 | \~5 min |
| First child of the shelter comes of age | \~18 | \~26 min |
| Ring 2 opens; Wanderers can appear | \~25.4 (just after Handover 1) | \~37 min |
| Handover 1 | 25 | \~37 min |
| Ring 3 opens | 50 | end of day 1 or early day 2 |
| Surface Day checklist appears | 50 | same |
| First Surface Day (typical) | \~85 | 2–3 h total, usually day 3 |

The balancing harness (Section 19) checks these targets against 10,000 simulated players after every economy change.

## 5. Time model and radiation decay

The surface dose is the sum of three isotope groups with half-lives of 1, 8 and 30 game years, modelled on real fallout: short-lived isotopes that vanish in weeks, mid-lived ones, and caesium-137, whose real half-life is about 30 years. That shape gives fast early wins, a patient middle, and a long tail that research and good breeding shorten.

**Surface dose by game year (text version of the chart; values from the formula below)**

| Year | 0 | 1 | 2 | 3 | 4 | 6 | 8 | 10 | 15 | 20 | 25 | 30 | 40 | 50 | 60 | 75 | 90 | 105 | 120 | 130 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dose | 1000 | 586 | 373 | 261 | 200 | 142 | 116 | 100 | 72 | 53 | 41 | 32 | 21 | 15 | 11 | 7.3 | 5.1 | 3.6 | 2.5 | 2.0 |

Thresholds: Ring 1 opens at dose 200 (year 4); Ring 2 at 40 (year 25.4, about 34 seconds after Handover 1, so the new generation's first act is opening a new ring); Ring 3 at 15 (year 49.4); Surface Day fully researched at raw dose 10 (year 63); Surface Day with no research at raw dose 2 (year 130).

```latex
D(t) = 800 \cdot 2^{-t/1} + 160 \cdot 2^{-t/8} + 40 \cdot 2^{-t/30}
```

**Clocks**

| Clock | Rate | Notes |
| --- | --- | --- |
| Active play | 1 game year = 90 s | Simulation on a fixed 10 Hz step |
| Offline (Quiet Years) | 1 game year = 30 min | Capped at 8 h = 16 game years |
| Run start | Year 0.55 | So the first halving lands 40 s into the first session |

**What the player sees.** The dose dial shows the current dose, the next threshold by name, and a *"next halving"* countdown for whichever isotope group currently dominates. Early on that's a 90-second countdown; late in the run it's a slow one, which tells players when research matters more than waiting.

**Effective dose for Surface Day.** Settlers need an effective dose of 2 or less, where effective dose = raw dose × Decon Shower (0.5) × Shielded Homesteads (0.5) × Rad-Hardy majority (0.8, when at least half the settlers have it). So:

| Preparation | Raw dose needed | Surface Day year | Active play at that year\* |
| --- | --- | --- | --- |
| No research | ≤ 2 | \~130 | \~3.2 h |
| Both Surface research nodes | ≤ 8 | \~71.5 | \~1.8 h |
| Both nodes + Rad-Hardy majority | ≤ 10 | \~63 | \~1.6 h |

\*Offline Quiet Years cover some of these years, so real play time is lower; a typical player reaches Surface Day around year 85 on day 3.

**Why real physics.** The timing is predictable once a player understands it, so learning the clock is itself a skill. It's also quietly educational, which helps the game stay welcome on a platform with a large teen audience.

## 6. Dwellers, lineage and traits

Each dweller carries 3 trait slots, a face and a family name, and passes all three to their children. That makes every birth a reveal, and planned matches a long-term strategy.

**Life stages (1 game year = 90 s of active play)**

| Stage | Age (years) | Active time | What they do |
| --- | --- | --- | --- |
| Child | 0–15 | 0–22 min | Learns in the School; no work |
| Adult | 16–59 | 24–90 min | Works, pairs, raises children (fertile 20–40), scouts |
| Elder | 60–death | 90 min+ | Teaches (Teacher ×2), half work rate, leaves Lore when they pass |
| Passing | 72–80 (random) | — | A peaceful memorial card; one Lore is left behind |

**Pairing.** Any two adults can become a couple. The game treats children as raised by two guardians and draws inheritance from both; there is no biology simulation.

- Compatibility starts at 50. It goes up 10 for a shared hobby (one of 6 cosmetic hobbies), 10 for living in the same quarters, and 10 for both having morale over 70.
- The player taps **Introduce**, and the pair bond over 2 years (3 min).
- A couple forms at 60 or more.
- Pregnancy lasts 0.5 years (45 s). Each couple waits 3 years between children, with a soft cap of 4 children.

**Inheritance rules**

1. Slot 1: a random trait from guardian A.
2. Slot 2: a random trait from guardian B, never a copy of slot 1 unless the *Strong* rule applies.
3. Slot 3: 60% another parental trait; 25% a random pool trait (Common 70%, Uncommon 25%, Rare 5%); 15% a **Gift** roll.
4. **Strong bloodline:** if both guardians carry the same trait, the child gets the *Strong* version, which has 1.5× the effect. Strong + Strong gives *Rooted*, at 2×. That's the payoff for planned matches.
5. **Flaws are recessive:** if either guardian carries a flaw, there's a 10% chance it fills slot 3. Hidden carrier status shows only after the *Family Records* research.
6. Faces inherit too: head shape, hair and skin tone come from either guardian, so families visibly look alike.

**New blood.** Wanderers (Section 10) join from Ring 2 and Ring 3 with surface traits. That's the main way to get Rare surface traits, and it keeps the gene pool from going stale.

**Full trait list (30 at launch)**

| Trait | Type | Rarity | Effect |
| --- | --- | --- | --- |
| Green Thumb | Work | Common | Hydroponics output ×1.5 |
| Waterwise | Work | Common | Water Recycler output ×1.5 |
| Tinkerer | Work | Common | Workshop output ×1.5 |
| Steady Hands | Work | Common | Clinic healing ×1.5; gear crafting −20% time |
| Wireheart | Work | Uncommon | Generator output ×1.5 |
| Scholar | Work | Uncommon | Archive knowledge ×1.5 |
| Teacher | Work | Uncommon | Apprentices learn 2× faster from them |
| Warm Heart | Social | Common | +5 morale to everyone in their room |
| Restless | Social | Common | Surface Fever builds 2× faster; works +20% while restless |
| Storyteller | Social | Uncommon | Commons events +50% morale; leaves 2 Lore instead of 1 |
| Peacemaker | Social | Uncommon | No quarrels in their room |
| Matchmaker | Social | Uncommon | Couples in their room bond 2× faster |
| Leader | Social | Rare | +15% output for everyone in their room |
| Hearty | Body | Common | Eats 30% less food |
| Night Owl | Body | Common | Their room runs at full rate offline (others 50%) |
| Long-Lived | Body | Uncommon | +8 years of lifespan |
| Rad-Hardy | Body | Rare | Radiation dose taken −40% |
| Twin-Line | Body | Rare | 25% chance of twins |
| Scavenger | Surface | Common | +40% scrap from expeditions |
| Pathfinder | Surface | Uncommon | Expeditions 30% faster |
| Builder | Surface | Uncommon | Settlement construction 1.5×; needed for Surface Day |
| Sky-Reader | Surface | Rare | Expedition event risk −50% |
| Open-Field Farmer | Surface | Rare | Needed for Surface Day; no use underground |
| Geiger Sense | Gift | Gift | Dose −70%; reveals hotspots on the ring map |
| Old Soul | Gift | Gift | Born holding one random ancestor Lore |
| Spark | Gift | Gift | Any room they work in +40% |
| Founder's Blood | Gift | Gift | Counts as 2 settlers on Surface Day |
| Frail | Flaw | Common | Lifespan −15 years |
| Glum | Flaw | Common | −5 morale to their room |
| Clumsy | Flaw | Common | Dose taken +25%; room output −10% |

Gifts pass to children at 50% instead of through the normal slot rules. A dweller can never hold two flaws.

**The founders**

| Name | Age | Traits | Role in the story |
| --- | --- | --- | --- |
| Mira Okafor | 34 | Green Thumb, Warm Heart, Hearty | Allotment gardener |
| Joss Varga | 41 | Tinkerer, Wireheart, Glum | Bus mechanic |
| Ana Lindqvist | 29 | Steady Hands, Peacemaker, Long-Lived | Night-shift nurse |
| Theo Park | 38 | Scholar, Storyteller, Night Owl | The librarian who opened the shelter |
| Rosa Mendes | 52 | Teacher, Matchmaker, Frail | Primary-school teacher |
| Kit Halloran | 17 | Restless, Scavenger, Pathfinder | Teen courier who ran in at the last second |

## 7. Resources and economy

Four survival resources (food, water, power, morale) plus two progress currencies (scrap and knowledge) keep the screen readable on a phone. All rates below are per real minute of active play and are starting values for the balancing harness to tune (Section 19).

| Resource | Kind | Start | Cap | Comes from | Goes to |
| --- | --- | --- | --- | --- | --- |
| Food | Stock | 80 | 150 (+250 per Storage) | Hydroponics: 3 per worker | 1 per adult, 0.5 per child |
| Water | Stock | 80 | 150 (+250 per Storage) | Water Recycler: 3 per worker | 1 per adult, 0.5 per child |
| Power | Balance | +4 | — | Generator: 4 per worker | 1 per Quarters, 2 per other room |
| Morale | 0–100 per dweller | 70 | 100 | Commons, family, full stores, Warm Heart | Shortages, crowding, losses, refused Fever |
| Scrap | Stock | 60 | 200 (+300 per Storage) | Expeditions, Workshop: 1 per worker | Building, upgrades, gear, Pioneer Kit |
| Knowledge | Stock | 0 | None | Archive: 2 per worker; elders: +1 each | Research (Section 12) |

**Room upgrades.** Each level up costs 2.5× the previous build cost. It gives ×1.6 output and one more worker slot. Level 3 is the maximum.

**Shortages are soft.** Nobody dies of hunger in Surface Day; that would turn the calm tone sour.

- At zero food or water, every dweller loses 2 morale a minute and works 25% slower.
- After 3 minutes at zero, the weakest dweller falls ill and needs the Clinic.
- A power deficit slows every room in proportion to supply over demand.

**Morale bands**

| Morale | Effect |
| --- | --- |
| 80–100 | Inspired: +15% output |
| 30–79 | Normal |
| 15–29 | Low: −30% output |
| 0–14 | Despair: stops working until morale recovers past 20 |

**Offline progress ("Quiet Years")**

- Time runs at 1 game year per 30 real minutes, 3× slower than active play.
- The cap is 8 hours, which is 16 game years. A child can grow up overnight, which is the best welcome-back moment in the game.
- Production runs at 50% (Night Owl rooms at 100%).
- Births and expeditions continue. Surface Fever and shortage penalties pause.
- The welcome-back screen shows: years passed, births, comings-of-age, the radiation drop, and resources collected, with an optional "Double it" rewarded ad that doubles the resources only, never the time.

## 8. Rooms

The shelter is a cutaway grid three rooms wide that grows downward. It starts with 2 floors and 5 rooms already built. v1 has 11 room types, up from the 8 I first suggested, because Storage and the Archive both turned out to be needed.

**Digging.** A new floor costs 40 scrap × the floor number (floor 3 costs 120). Deep Dig research cuts this by 40%. Rooms take 30 seconds to build; there's no build-speed ad, on purpose.

| Room | Unlock | Build cost (scrap) | Workers (L1/L2/L3) | Output at L1 | Notes |
| --- | --- | --- | --- | --- | --- |
| Airlock | Pre-built | — | Expedition party of 1/2/3 | Expeditions | Upgrades add party slots and a suit rack |
| Quarters | Pre-built | 30 | 4 beds / 6 / 8 | Homes; couples bond here | More people than beds: −5 morale each |
| Hydroponics | Pre-built | 40 | 2/3/4 | 3 food per worker | Green Thumb ×1.5 |
| Water Recycler | Pre-built | 40 | 2/3/4 | 3 water per worker | Waterwise ×1.5 |
| Generator | Pre-built | 50 | 2/3/4 | 4 power per worker | Wireheart ×1.5 |
| Storage | Minute 1 | 35 | 0 | Raises stock caps | No workers needed |
| Commons | Minute 2 | 50 | 1/2/3 hosts | Festivals, library | Host a festival: 20 food, +15 morale shelter-wide, 3-min cooldown |
| School | First birth | 60 | 1/2/3 teachers | Children gain a Skill level (×1.1 per level, max 3) for one inherited trait | Elders teach at full rate |
| Archive | Minute 8 | 60 | 2/3/4 | 2 knowledge per worker | Also stores Lore and story cards |
| Clinic | First expedition | 60 | 1/2/3 | Heals rad sickness in 3 min (L1) | Elder comfort: +3 years for elders who rest here |
| Workshop | Minute 8 | 70 | 2/3/4 | 1 scrap per worker; crafts gear | Crafts suits and the Pioneer Kit |

**Gear crafted in the Workshop**

| Gear | Cost | Time | Effect |
| --- | --- | --- | --- |
| Scout Suit Mk1 | Starts with 2 | — | Dose ×1.0 |
| Scout Suit Mk2 | 60 scrap | 2 min | Dose ×0.6 (needs research) |
| Scout Suit Mk3 | 150 scrap + 1 Filter Core (Ring 2) | 4 min | Dose ×0.35 (needs research) |
| Med Kit | 25 scrap | 1 min | Cures rad sickness in the field, once |
| Pioneer Kit | 300 scrap + Seed Vault (Ring 3) + 2 Filter Cores | 6 min | Required for Surface Day |

## 9. Morale and Surface Fever

Surface Fever is the honest version of "keep people from going outside". Young adults grow restless, restlessness makes them work harder, and at its peak they ask to go up, which forces a choice. Nobody lies to them: the dose dial is on every screen.

**What moves morale (per dweller)**

| Source | Change |
| --- | --- |
| Festival in the Commons | +15 shelter-wide |
| Child born in the family | +10 to family members |
| Warm Heart roommate | +5 while they share a room |
| Stores above 50% | +2 a minute, up to 70 |
| Crowded quarters | −5 per extra person |
| Food or water at zero | −2 a minute |
| Fever refused | −15 to that dweller's room |
| A death in the family | −20, recovering over 5 min |
| Glum roommate | −5 |

**Surface Fever (adults aged 16–34 only)**

- Each dweller has a Fever bar from 0 to 100. It rises 10 a year (Restless: 25 a year), so about 6 minutes from 0 to 100 for Restless dwellers and 15 minutes for everyone else. That caps the asks at roughly one every 1–2 minutes in a busy shelter.
- At 50 or more they are **Eager**: +20% work output. The bar is useful, not just a threat.
- At 100 they ask to go up. Three choices:
  1. **Grant:** they join the next expedition. Fever resets to 0. The risk is real dose.
  2. **Calm:** a festival or library night (20 food). Fever −40.
  3. **Refuse:** free, but −15 morale to their room, and a 10% chance they slip out at night alone (they return sick 75% of the time, or are lost to the storm 25% of the time).
- The Commons library slows Fever by 30% for everyone in that room.
- **Late-game twist:** once Ring 3 opens, any dweller who reaches 100 Fever becomes a **Pioneer**: +25% settlement build speed on Surface Day. The thing you held back for generations becomes your best asset.

## 10. Surface rings and expeditions

The surface opens in three rings as the dose falls. Each expedition is a timed trip that trades radiation dose for scrap, blueprints, story cards and, from Ring 2, new people.

| Ring | Opens at surface dose | Typical year | Trip length | Hotspot factor | Suit needed to stay under 50 dose |
| --- | --- | --- | --- | --- | --- |
| 1. Merriwell Town | ≤ 200 | \~4 | 2 min | ×1 | Mk1 |
| 2. The Old Highway and Ashwood | ≤ 40 | \~25 | 5 min | ×2.5 | Mk2 |
| 3. Calder City | ≤ 15 | \~50 | 10 min | ×6 | Mk3 |

**Dose per trip**

```latex
\text{dose} = D(t) \times \text{minutes} \times \text{hotspot} \times \text{suit} \times \text{traits} \times 0.1
```

Worked example: on the day Ring 1 opens, 200 × 2 × 1 × 1.0 × 1 × 0.1 = 40 dose, which is safe. Waiting two more game years (3 minutes) cuts it to about 28. Waiting is always the safer choice, never the faster one.

| Dose on a trip | Result |
| --- | --- |
| 0–49 | Fine |
| 50–99 | Rad sickness: Clinic for 3 min, no work |
| 100+ | 30% lost to the storm; otherwise severe sickness (6 min) |

Lifetime dose also matters: every 25 points a dweller collects across their life costs them 1 year of lifespan. That's a quiet cost to sending the same favourite scout again and again.

**Loot per trip (base)**

| Ring | Scrap | Blueprint chance | Special finds | Wanderer chance |
| --- | --- | --- | --- | --- |
| 1 | 20–30 | 10% | Seed packets, old radios | 0% |
| 2 | 50–80 | 20% | Filter Cores (15%), medicine | 10% |
| 3 | 120–180 | 30% | Seed Vault (once, guaranteed by trip 5), Filter Cores (25%) | 20% |

Every trip also brings back one story card (Section 15).

**Wanderers.** A survivor found outside, with 3 traits, of which at least one is a Surface trait (Rare weighting doubled). The player chooses: welcome them in (they need 2 min in the Clinic for decontamination), or give them supplies and send them on (+10 morale, a Lore-style "good deed" bonus).

**Expedition event cards (one per trip, from a pool of 24; samples)**

| Ring | Card | Choice A | Choice B |
| --- | --- | --- | --- |
| 1 | The pharmacy's back door is jammed | Force it: +1 Med Kit, +10 dose | Leave it: nothing |
| 1 | A dog follows the scouts home | Take her in: +5 morale, eats 0.5 food | Leave food for her |
| 2 | A storm front on the highway | Shelter in a tunnel: trip +2 min | Push on: +15 dose |
| 2 | Ashwood's trees are budding | Take a cutting: Green Thumb roll for the next child | Mark the map: +1 story card |
| 3 | A sealed hospital wing | Search: +1 Filter Core, +20 dose | Note it for later |
| 3 | Lights in a tower window | Signal back: the Wren storyline moves forward | Stay hidden: safe |

Sky-Reader shows the outcome odds on each card. Geiger Sense marks which choice carries extra dose.

## 11. Generations, Handover and Lore

Every 25 game years (about 37 minutes of active play), the shelter holds a Handover: the eldest leader steps down and the player picks which family leads next. Elders who pass away leave Lore, permanent bonuses for the rest of the run. Together they make each generation feel different from the last.

**Generation numbering.** Founders are Generation 1. A child is one generation after their older guardian. The top bar shows the youngest adult generation, e.g. *"Gen 3 · Year 58"*.

**The Handover (years 25, 50, 75, 100…)**

1. A short, unhurried scene: the outgoing leader's portrait, years served, and births during their time.
2. The three largest families are shown, each with a **Creed** that comes from the trait type most common in that family.
3. The player picks one. That Creed applies until the next Handover.
4. This is the one natural pause in the game, so the optional midgame ad plays here (Section 16).

| Creed | Family's main trait type | Bonus until the next Handover |
| --- | --- | --- |
| Industry | Work | +10% output in every room |
| Kinship | Social | Couples bond 2× faster; +5 morale for everyone |
| Endurance | Body | +5 years of lifespan for everyone born under it |
| Horizon | Surface | Expedition dose −20% |
| Bright | Holds a Gift | Gift chance at birth rises from 15% to 20% |

**Lore.** When an elder passes, they leave one Lore card (a Storyteller leaves two), drawn from the 12 below and weighted by that elder's traits. A repeated card ranks it up (I → II → III; ranks II and III add half the base effect each). On Surface Day the player keeps one Lore as an **Heirloom** for future runs.

| Lore | Most likely from | Effect (rank I) |
| --- | --- | --- |
| Grandmother's Seed Bank | Green Thumb | +10% food |
| The Mechanic's Notebook | Wireheart, Tinkerer | +10% power |
| Night-Nurse Remedies | Steady Hands | Clinic heals 25% faster |
| Library Hours | Scholar | +10% knowledge |
| Songs from Before | Storyteller, Warm Heart | Festivals +5 morale |
| The Courier's Map | Pathfinder, Scavenger | Ring 1 trips 20% shorter |
| A Patient Proverb | Peacemaker, Teacher | Surface Fever rises 10% slower |
| Mended Things | Tinkerer | +10% Workshop output |
| The Lullaby | Matchmaker, Teacher | Newborns start with 1 Skill level |
| The Long Table | Hearty, Leader | Shortage penalties −25% |
| Weather Eye | Sky-Reader | Expedition event risk −10% |
| The Founders' Promise | Any founder | +5 to every dweller's morale cap |

**The memorial wall.** Every passed dweller gets a small plaque in the Commons: name, years, traits and their Lore. Tapping it shows their family line. It costs almost nothing to build, and it's the emotional anchor players will screenshot.

## 12. Research tree

The Archive turns knowledge into 15 upgrades across three branches of 5. Tiers cost 20, 40, 80, 160 and 320 knowledge, and a tier needs the one before it in the same branch. The Surface branch is the skill lever: full research roughly halves the wait for Surface Day (Section 5).

| Branch | Tier 1 (20) | Tier 2 (40) | Tier 3 (80) | Tier 4 (160) | Tier 5 (320) |
| --- | --- | --- | --- | --- | --- |
| Shelter | Efficient Lights: power demand −20% | Hydro Racks: food +25% | Closed Loop: water +25% | Deep Dig: digging −40% | Bunk Design: +2 beds per Quarters |
| People | Family Records: shows carriers and a compatibility preview | Apprenticeship: School 2× faster | Midwifery: pregnancy −30%, twins +5% | Festivals: festival morale +50%, cooldown −1 min | Elder Care: +5 years of lifespan |
| Surface | Field Radio: event cards show one extra outcome; Wren's signals unlock | Suit Mk2 | Decon Shower: trip dose −20%; Surface Day effective dose ×0.5 | Suit Mk3 | Shielded Homesteads: Surface Day effective dose ×0.5 |

All three branches together cost 1,860 knowledge. A typical shelter earns 8–12 knowledge a minute by mid-game, so a focused player finishes the Surface branch (620) in about an hour, and everything in about 3 hours across the run. Players have to choose what to research first, and that order is where strategy lives.

## 13. Events and radio broadcasts

Shelter events break up the routine about every 4 minutes with a small two-choice card. A daily radio broadcast gives players one reason to open the game every day. All events are quick to read, never punish someone who doesn't respond (the default choice auto-picks after 20 seconds), and are written for a 13+ audience.

**Shelter events (pool of 20 at launch; samples)**

| Event | Trigger | Choice A | Choice B |
| --- | --- | --- | --- |
| Burst pipe | Random, Recycler level 1 | Fix now: −15 scrap | Patch it: −20% water for 3 min |
| Quarrel in Quarters | Two Glum or low-morale roommates | Move one out | Hold a talk: −10 food, +10 morale |
| A birthday | A child turns 10 | Small party: −5 food, +5 family morale | A handmade gift: +1 Skill level |
| Mould in Hydroponics | Random | Scrub: room offline 1 min | Ignore: −10% food until fixed |
| Old film reel found | Archive level 2 | Movie night: +10 morale | Study it: +20 knowledge |
| Ghost in the vents | Random, children present | Investigate: it's a stray cat, +5 morale | Tell a story about it: +1 story card |
| Generator hum | Power deficit for 2+ min | Overclock: +50% power for 2 min, then 1 min off | Ration lights: −5 morale |
| First words | A newborn turns 1 | Record them in the family book | — (always +3 morale) |
| A proposal | A couple's bond reaches 90 | Small ceremony: +10 morale shelter-wide | Quiet promise: no cost |
| Time capsule | Every Handover | Seal one Lore inside for the next run (picks the Heirloom early) | Open the last one |

**The daily broadcast.** On the first open of each calendar day (device time), the radio crackles and Wren, the voice from the Waystation, reads one item:

- **Weather:** *"Storm front from the east."* Expeditions +15 dose today, or a Sky-Reader avoids it.
- **A request:** *"Anyone with spare filters, leave them at the river marker."* Give 1 Filter Core for 30 Legacy later.
- **A riddle:** solving it gives knowledge. A pool of 60 written riddles, which suits the library setting.
- **A song dedication:** +10 morale for the day.
- **A clue:** moves the Wren storyline forward (Section 15).

Watching the broadcast gives a small free gift (20 scrap). An optional rewarded ad gives a *Bonus Signal* (a second item).

## 14. Surface Day, settlements and the world map

Surface Day ends a run: the door opens, settlers walk into a green world, and their settlement is placed on a map of the Reach. The run's score becomes Legacy, which makes the next shelter stronger. Over many runs the player repopulates the region, the OpenFront-style expansion feeling without combat.

**Surface Day requirements (all five)**

1. Effective surface dose ≤ 2 (raw dose × Decon × Homesteads × the Rad-Hardy share; Section 5).
2. At least 20 adult settlers (Founder's Blood counts as 2).
3. At least 3 Open-Field Farmers.
4. At least 2 Builders.
5. A Pioneer Kit crafted (Section 8).

A checklist panel shows all five from Year 50, so the long goal is always visible.

**The Surface Day moment.** The Geiger counter stops. The palette turns fully green. The first birdsong plays. Settlers walk out in family order, eldest first, while their names roll past. The settlement is named after the leading family (*"Okafor's Rest"*). This is the moment to call the SDK's "happy time" celebration (Section 16).

**Settlement score → Legacy**

| Part | Points |
| --- | --- |
| Each settler | 10 |
| Each distinct trait among settlers | 15 |
| Each Lore rank held | 20 |
| Each Pioneer | 10 |
| Speed bonus | 5 × (150 − Surface Day year), if positive |

Legacy earned = score ÷ 10. A typical first run scores about 1,100 (24 settlers, 20 traits, 8 Lore ranks, 4 Pioneers, Surface Day in year 85), which gives about 110 Legacy: enough for 2–3 perks.

**The world map (the Reach).** v1 has 19 hex sites. Each new run picks an empty site, and the site's modifier changes how the shelter plays:

| Site | Modifier |
| --- | --- |
| Library (run 1 only) | Balanced; the tutorial site |
| Mountain Vault | Power +30%; water −30% |
| Riverbank | Water +30%; flood events |
| Old Mine | Scrap +30%; dose +15% |
| Coastal Station | Storm events; fish gives a second food source |
| Orchard Cellar | Food +30%; a smaller starting shelter |

Neighbouring settlements form **trade routes** automatically. Each settlement produces 5 Legacy a day, and each route 2 more, collected on the first open of the day. That's a passive reason to come back even between runs.

**Legacy tree (12 perks, bought with Legacy)**

| Perk | Cost | Effect |
| --- | --- | --- |
| Head Start | 20 | +50 scrap and +40 food at the start |
| Heirloom Seeds | 30 | One founder always has Green Thumb |
| Old Maps | 40 | Ring thresholds 20% easier |
| Founder's Choice | 50 | Pick one trait for one founder |
| Second Archive | 60 | Start with knowledge 60 |
| Kind Strangers | 60 | Wanderer chance +5% |
| Deep Roots | 80 | Start with 3 floors |
| Heirloom Box | 80 | Carry 2 Heirlooms instead of 1 |
| Bright Line | 100 | Gift chance +3% |
| Seasoned Scouts | 100 | All trips −15% dose |
| Founding Seven | 150 | Start with 7 founders |
| The Long Memory | 200 | All Lore starts at rank II |

Later runs are faster but not trivial. Site modifiers and the weekly challenge keep them fresh.

## 15. World bible and story cards

The story is small and human: no nations, no villains, no hidden truth. What happened outside is never in doubt. The mystery is a kind one: who is Wren, the voice on the radio who has been reading the weather for longer than one person could live?

**What happened.** One evening, a war between powers that are never named ended within an hour, and everyone in the game calls it the Long Hour. Merriwell, a small town in a region called the Reach, wasn't a target, but fallout and a long winter followed. Theo Park, the town librarian, had quietly restored a forgotten civil-defence shelter under the library, as a hobby nobody took seriously. Six people made it inside.

**Places**

| Place | What it is |
| --- | --- |
| Merriwell Library Shelter | The first shelter; its Archive started as Theo's book stacks |
| Merriwell Town (Ring 1) | Main street, the school, the bus depot where Joss worked |
| The Old Highway and Ashwood (Ring 2) | The road to the city, and woods that are the first place to turn green |
| Calder City (Ring 3) | The hospital, the tower, the seed vault in the old university |
| The Waystation | A radio relay on Calder Hill: Wren's home |

**The Wren arc (beats tied to progress)**

1. **Year 2:** the first broadcast. A calm voice reads a weather report and a short poem, then signs off: *"Keep the lamp lit."*
2. **Ring 1:** scouts find a frequency card pinned to the bus depot noticeboard, in neat handwriting.
3. **Ring 2:** a supply drop at the river marker, with a note signed *"Wren (the second)"*. Players realise Wren is a name passed down, not a person: another family line, like theirs.
4. **Ring 3:** lights in the Calder tower window. Signalling back opens two-way messages in the daily broadcast.
5. **Surface Day:** Wren's people walk down the hill with bread, and the two settlements become the first trade route on the map. In later runs, each new site is a new chapter of the Wren family's story.

**Names.** A generator mixes first names and surnames from many cultures, so shelters feel like real towns. A child takes either guardian's surname; the player can change it.

**Story cards.** v1 has 60 cards, one from every expedition. Collecting 10 gives 10 Legacy. They are short, everyday and quietly sad-then-hopeful. All are original writing. Samples:

| Card | Found in | Text |
| --- | --- | --- |
| Note in a lunchbox | Ring 1 | *"Mum, gone to Gran's. Took the dog. Love you. P."* |
| Bus timetable, circled | Ring 1 | The 7:40 to Calder. It never ran. |
| Library return slip | Ring 1 | Overdue since the Long Hour. Fine waived, "under the circumstances", in Theo's handwriting. |
| Shopping list | Ring 1 | *"Milk. Batteries. More batteries."* |
| Child's drawing | Ring 1 | A sun with legs, walking over a house. |
| Garden plan | Ring 2 | Tomatoes by the fence. Marked: "next spring". |
| Postcard from the coast | Ring 2 | *"Weather's lovely. Wish you were here."* |
| Seed packet | Ring 2 | Ashwood Runner Beans, sealed and still good. |
| Hospital whiteboard | Ring 3 | *"All patients moved to the hill. Follow the blue line."* |
| Waystation radio log | Ring 3 | *"Day 400. Still listening. Still reading the forecast, in case."* |
| Wren's sign-off card | Ring 3 | *"Keep the lamp lit. Someone is always listening."* |
| University seed register | Ring 3 | A ledger of 4,000 varieties, the last page signed by three students. |

## 16. Monetization

All revenue in v1 comes from CrazyGames ad share: rewarded ads the player chooses, plus one midgame ad at the Handover pause. The target is 3–4 rewarded views per daily player without the game ever feeling pushy. Every reward is something nice to have, never something the player needs to progress.

| Moment | Offer | Type | Cooldown |
| --- | --- | --- | --- |
| Couple expecting | The baby arrives now | Rewarded | Once per pregnancy |
| Scout leaving | Extra protective gear: dose −50% on this trip | Rewarded | 3 min |
| Scout returning | Double the haul | Rewarded | 3 min |
| Welcome back (offline) | Double the Quiet Years resources | Rewarded | Once per return |
| Rare roll at birth | Re-roll this child's slot 3, once | Rewarded | 10 min |
| Daily broadcast | Bonus Signal (a second item) | Rewarded | Daily |
| Sick dweller | Instant recovery | Rewarded | 5 min |
| The Handover | — | Midgame (skippable per SDK rules) | Every 25 game years (\~37 min) |

**Rules**

- An offer appears as a small button beside the moment, never as a pop-up. Ignoring it costs nothing.
- Never two ads in a row, and no ad in the first 3 minutes except an offer the player taps.
- No offer can rescue a run the player would otherwise lose. There's no ad-to-revive on a lost scout, which keeps the stakes honest.
- If an ad fails to load or is blocked, no reward is given and the button quietly disappears, with no error pop-up.
- Audio mutes and the simulation pauses while an ad plays.

**CrazyGames SDK hooks** (names to be checked against the SDK docs at build time): loading start/stop around the first load; gameplay start/stop around play, pauses, menus and ads; midgame and rewarded ad requests; the "happy time" celebration on Surface Day, a Gift birth, and a Strong or Rooted birth; the data module for cloud saves; and the user module to show the player's name in the Family Tree.

**In-game purchases (designed, switched off).** If CrazyGames invites the game to its purchase program through Xsolla: cosmetic-only shelter themes, family crest packs and portrait frames. Never resources, speed-ups or traits.

## 17. Retention and live ops

Players come back for four reasons, each on its own clock: something finished while they were away (hours), the daily broadcast and settlement Legacy (daily), the weekly challenge (weekly), and new runs and updates (monthly). Each one is built into v1 or planned for the first two updates.

| Clock | Hook | In v1? |
| --- | --- | --- |
| Hours | Quiet Years: kids grew up, scouts returned, the dose dropped | Yes |
| Hours | A pregnancy or coming-of-age timer shown when the player leaves | Yes |
| Daily | Wren's broadcast + 20 free scrap | Yes |
| Daily | Settlement and trade-route Legacy | Yes |
| Weekly | **Shelter Challenge:** the same seed, founders and site for everyone; ranked by the earliest Surface Day year | Update 1 |
| Monthly | New site types, traits and story chapters | Updates 1–3 |
| Seasonal | Lantern Night (late October), Midwinter Feast (December): cosmetic decorations and a themed event card set | Update 2 |

**Shareable moments.** Players naturally share three things, so each gets a one-tap image export:

1. The Family Tree, rendered as a print-style poster with every generation.
2. A Rooted-trait birth card.
3. The Surface Day card: settlement name, year, generations and number of settlers.

**Cloud saves.** Logged-in CrazyGames players get their save synced through the SDK data module, so they can switch between phone and laptop. Guests save on the device, with a gentle prompt after the first Surface Day to log in and keep their dynasty safe.

**Achievements (24 in v1, shown in game; samples):** *Long Line (reach Gen 7*), *Family Gift (a Rooted* trait), *Long Wait* (Surface Day with no research), *Everyone Home* (no one lost in a run), *Wren's Friend* (finish the Wren arc).

## 18. Art, UI and audio direction

The look is a living risograph print: a 3-colour cutaway of the shelter, like a civil-defence poster brought to life, with green slowly entering the palette as the world heals. Everything is drawn in code (vectors, shaders, particles), so it is cheap to make, tiny to download, and unlike anything else on CrazyGames.

**Palette (starting values)**

| Role | Colour | Hex | When |
| --- | --- | --- | --- |
| Ink | Deep teal | #1F4E5A | Always: outlines, text |
| Warning | Riso red | #D9483B | Always: alarms, dose |
| Paper | Cream | #F2E8D5 | Always: background |
| Healing | Fern green | #6A994E | Fades in as the dose falls below 200, then 40, then 15 |
| Surface Day | Sunrise gold | #E9B44C | Only after the door opens |

**Riso tricks that make it distinct**

- Each colour layer is shifted 1–2 px from the others, the slight misregistration of real risograph prints.
- A paper-grain shader over everything.
- Halftone dot shading instead of gradients.
- Rooms glow softly in their colour when staffed, and go grey when empty.

**Dwellers.** Small rounded figures, about 40 px tall on desktop.

- Faces are assembled from parts: 6 head shapes, 12 hairstyles, 8 skin tones, 6 eye styles and 4 accessories. These are inherited, so families look alike.
- Each family gets a generated crest (shape + symbol + colour) shown on their quarters door and in the Family Tree.

**UI rules**

- Tap targets at least 44 px. Body text at least 14 px at 800×450.
- One persistent top bar: food, water, power, morale, scrap, the dose dial, and "Gen · Year".
- The bottom bar has 4 buttons: Build, Family, Surface, Archive.
- Every number that changes animates (counts up or down), so progress always feels alive.
- Landscape only at launch. Portrait would need a second layout; it's on the roadmap.

**Audio**

- **The Geiger counter is the soundtrack's heartbeat.** Ticks per second = surface dose ÷ 100, clamped between 0.2 and 8. Players hear the world heal.
- Lo-fi radio-style ambient music, built from CC0 loops and Web Audio synthesis, never unlicensed tracks.
- Short, soft UI sounds: a chime for halvings, a music-box phrase for births.
- Surface Day is silent for 2 seconds, then the first birdsong.
- Mute and volume controls, and audio stops whenever an ad plays or the tab is hidden.

## 19. Tech architecture (built with Claude Code)

The whole game is code, so Claude Code can write, test and tune every part of it. One pure simulation core holds every rule, and the renderer, UI, tests and balancing harness all sit around it.

**Architecture (text version of the diagram)**

- Simulation core (pure TypeScript): deterministic, seeded random numbers, fixed 10 Hz step; owns every rule and number in this document. No browser or drawing code.
- Renderer (PixiJS): reads state snapshots from the core and draws the shelter, dwellers and riso shaders at the screen's frame rate.
- UI layer (Preact + HTML/CSS): panels, cards, Family Tree, menus; sends every player action to the core as a command and reads snapshots back.
- Balancing harness (Node): runs the core headless with 10,000 bot players per change.
- Test suite: Vitest unit tests drive the core; Playwright screenshots at 3 sizes.
- Platform adapter: CrazyGames SDK for ads, saves, events and locale; talks to the core for save, load and pause.

Because the core never touches the browser, the same code that players run is the code the harness plays 10,000 times overnight.

**Stack**

| Layer | Choice | Why |
| --- | --- | --- |
| Language and build | TypeScript, Vite | Typed code Claude Code writes reliably; fast, small static builds |
| Rendering | PixiJS | Fast 2D WebGL with a canvas fallback; shaders for the riso look |
| UI | Preact + plain HTML/CSS | Menus and panels stay crisp and readable on phones; about 4 KB |
| Audio | Web Audio API, small CC0 sample set | Geiger ticks and ambience synthesised, so tiny files |
| Saves | Versioned JSON; local storage plus the SDK data module | Autosave every 30 s and when the tab is hidden; migrations by version number |
| Tests | Vitest (logic), Playwright (screenshots at 800×450, 1080×607, 1920×1080) | Catches rule bugs and unreadable text before CrazyGames QA does |
| Balancing | Node scripts with 3 bot styles (greedy, cautious, random) | Outputs pacing charts against the targets in Section 4 |

**Folder layout**

```
src/sim/        rules, numbers, time, radiation, lineage (no browser code)
src/render/     PixiJS scenes, shaders, dweller faces
src/ui/         Preact panels and cards
src/platform/   CrazyGames SDK wrapper, ads manager, saves, locale
src/content/    traits, rooms, events, Lore, story cards, riddles (data files)
tools/balance/  headless harness and bots
tests/          unit tests and screenshot tests
```

**Rules for the build**

- Every number in this document lives in one `src/content/balance.ts` file, so tuning never touches logic.
- All content (traits, events, cards) is data, not code, so new content in updates is just new entries.
- The platform adapter is written once and reused as-is for game #2 (Rising Tide.io).

## 20. Compliance checklist

Tick every box before submitting to CrazyGames. Each item is a pass/fail check the build can be tested against.

**CrazyGames requirements**

- [ ] Gameplay starts with no click (or at most one)
- [ ] Readable at 800×450, 1080×607, desktop windowed and fullscreen (automated screenshots pass)
- [ ] Same behaviour at 60, 144 and 165 Hz (fixed-step simulation test passes)
- [ ] English strings complete; SDK locale read with English fallback
- [ ] No custom fullscreen button, no cross-promotion, no app-store links
- [ ] Initial download under 50 MB (target: under 5 MB), under 1,500 files
- [ ] SDK integrated: loading, gameplay start/stop, midgame and rewarded ads, happy time, data module
- [ ] Ads never interrupt play, never back-to-back, never deceptive
- [ ] Audio stops during ads and when the tab is hidden
- [ ] Cover images, description and controls text ready for the Developer Portal

**PEGI 12 and audience**

- [ ] No violence, blood or weapons anywhere
- [ ] Deaths are old age (memorial card) or "lost to the storm" (off-screen), no other kind
- [ ] Pairing shown as matchmaking only; no romance scenes
- [ ] No real nations, leaders or brands; the war is never depicted
- [ ] Trait and tier names reviewed for unfortunate meanings (e.g. no "pure blood")

**Staying clear of Silo (Apple TV+)**

- [ ] No single giant silo: a small shelter under a library
- [ ] No lies about the outside: the dose is shown honestly on every screen, with a periscope camera view of the surface
- [ ] No cleaning ritual, no forbidden-word rules, no rebellion or founders' conspiracy
- [ ] Going out is a choice the player makes, never a punishment

**Staying clear of Fallout Shelter**

- [ ] No numbered vaults, no retro-futurist mascot, no raiders or combat
- [ ] Core loop is family-line inheritance and a real decay clock, neither of which it has

**Originality and licensing**

- [ ] Every image made in code or from CC0 packs, with a credits file listing sources
- [ ] Every sound CC0 or synthesised, listed in the credits file
- [ ] All writing original (lore, story cards, riddles)
- [ ] Final trademark search on "Surface Day" before launch

## 21. V1 scope, roadmap and build milestones

v1 is one complete loop, from the sealed door to the first settlement plus the prestige run. It's built in six weekly milestones, aiming to submit on January 18 and reach Full Launch around February 10, 2027. The dates are targets: the real pace is set by how fast each playtest comes back.

**Build timeline (text version; target dates)**

| Milestone | Dates |
| --- | --- |
| M0 Foundations | Dec 7 to Dec 13, 2026 |
| M1 Simulation and harness | Dec 14 to Dec 20 |
| M2 Shelter view and art | Dec 21 to Dec 27 |
| M3 Lineage and expeditions | Dec 28 to Jan 3, 2027 |
| M4 Generations and meta | Jan 4 to Jan 10 |
| M5 Ads, polish, checklist | Jan 11 to Jan 17 |
| Submit to CrazyGames | Jan 18 |
| Basic Launch window | Jan 20 to Feb 3 |
| Full Launch target | Feb 10 |

Each milestone ends with the owner's playtest on a phone and a laptop before the next starts.

**What each milestone delivers**

1. **M0 Foundations:** project setup, CrazyGames SDK wrapper, save system, fixed-step clock, test setup.
2. **M1 Simulation and harness:** resources, rooms, radiation, life stages, all as pure logic. First pacing charts from the harness.
3. **M2 Shelter view and art:** riso renderer, cutaway, dwellers with inherited faces, top and bottom bars. *First playable build for you.*
4. **M3 Lineage and expeditions:** pairing, inheritance, the trait list, Fever, rings, event cards, Wanderers, story cards.
5. **M4 Generations and meta:** Handover, Creeds, Lore, research, Surface Day, world map, Legacy tree, Wren arc.
6. **M5 Ads, polish, checklist:** rewarded and midgame ads, Quiet Years screen, audio, achievements, the full Section 20 checklist.

**In v1:** 11 rooms, 30 traits, 3 rings, 15 research nodes, 12 Lore, 20 shelter events, 24 expedition cards, 60 story cards, 6 sites, 12 Legacy perks, the daily broadcast, cloud saves, 24 achievements.

**Later updates**

| Update | Timing | Contents |
| --- | --- | --- |
| 1 | \~4 weeks after Full Launch | Weekly Shelter Challenge with a leaderboard, 2 new sites, 10 new traits, more Ring 3 cards |
| 2 | \~8 weeks after | Seasonal events (Lantern Night, Midwinter Feast), portrait mode for phones, Family Tree poster export |
| 3 | \~12 weeks after | Deeper world map: settlements grow, trade routes carry goods, Wren's family chapters |
| Maybe later | Only if invited | Cosmetic purchases through Xsolla |

## 22. KPIs, risks and open decisions

CrazyGames doesn't publish its Basic Launch thresholds, so these targets are our own, set high enough to make passing likely. They are checked in the Developer Portal during the two-week window.

| KPI | Target | Why it matters |
| --- | --- | --- |
| Share of visitors who start playing | ≥ 90% | No menu, so almost everyone should |
| Average playtime per player | ≥ 15 min | One full scripted opening plus the first expedition loop |
| Day-1 return | ≥ 20% | Quiet Years and the broadcast exist for this |
| Day-7 return | ≥ 8% | The first Surface Day lands around day 3 |
| Rewarded ad views per daily player | 3–4 | The main revenue driver |
| Players reaching Surface Day (of those who play 30+ min) | ≥ 40% | Proves the pacing works |

**Risks and what we do about them**

| Risk | Likelihood | Fallback |
| --- | --- | --- |
| Strategy feels slow in the first minute, so players leave | Medium | Scripted opening with something happening every 10–15 s; measure drop-off by second in testing |
| Too much on screen for phones | Medium | 4-resource limit, a single top bar, big targets, phone screenshots tested on every build |
| Pacing off: Surface Day too fast or too slow | High at first | The balancing harness runs 10,000 simulated players per change; numbers in this document are starting values |
| Players miss that waiting is the strategy | Medium | The dose dial is always visible; the next threshold is always named; the Geiger sound changes |
| Pairing reads as creepy | Low | Matchmaking framing, compatibility based on hobbies and mood, nothing physical shown |
| A trait or name has an unfortunate meaning | Low | Name review before launch (Section 20) |
| Gets compared to Fallout Shelter | Medium | Lead every store image with the Family Tree and the dose dial, the two things it doesn't have |
| Fails Basic Launch | Medium | Fix the weakest metric and resubmit; meanwhile, the shared base speeds up game #2 |

**Open decisions for you**

- [ ] Approve the pacing change: first Surface Day in 2–3 hours (around day 3), instead of the 4–6 hours I first suggested
- [ ] Approve 11 room types and 30 traits (up from the 8 and 24 in the first outline)
- [ ] Approve the subtitle "Bunker Dynasty" for search
- [ ] Set up the CrazyGames developer account and payout details (yours to do; it needs payment information)
- [ ] Playtest each milestone build on a real phone and laptop

## 23. Fun pass (rev. 2)

The owner's playtest of M2 found that the player mostly waited. The owner asked for the changes
needed to make the game exciting and addictive, so this section adds a moment-to-moment layer on
top of the decay clock. **Where this section and an earlier one disagree, this section wins.**
The research and the critique behind it are in `docs/design/fun-pass.md`.

**Pillar change.** Pillar 1 becomes *"Time heals, and you make every minute count."* The rings
still open as the dose falls, but there's always something to do.

**Rush tapping.**
- Tap a staffed production room (Hydroponics, Water Recycler, Workshop, Archive) for an instant
  burst: 0.25 minutes of that room's output. Generators can't be rushed.
- Each room holds 6 charges, refilled one every 5 s.
- Quick taps build a combo: +10% per tap, up to ×2, while taps come within 1.6 s.

**Geiger Sweep** (replaces Section 10's timed expeditions).
- Pick a scout and a zone; they explore a fogged 5×4 grid from the entrance.
- Each tile uncovered pays loot and adds dose. Hidden hotspots add a lot more.
- Uncovered tiles show how many hotspots are next to them.
- Walk home whenever you like:
  - past 50 dose the scout comes home sick;
  - past 100 they're forced home, with a 30% chance of being lost to the storm.
- Zones:
  - **Library Stacks**, open from the start: tiny dose, small finds;
  - **Rings 1–3**, opening at the Section 5 thresholds: more hotspots, much better loot.
- The airlock's suits recharge between sweeps: 15 / 30 / 45 / 60 s by zone.
- Radiation-Hardy, Clumsy, Geiger Sense and Scavenger keep their Section 6 meanings.

**Goals (missions).**
- Two short goals are always on screen, each with a progress bar and a Claim button that pays out.
- The chain has 28 goals; the first ones teach rushing, sweeping and building.

**Idle-style scaling.**
- Rooms go to level 10, each level giving ×1.35 output; upgrades cost ×1.8 per level.
- Worker and bed counts stop growing after level 3.
- Each extra room of a type costs ×1.35 more.
- A floor costs 25 × floor × 1.3^(floor − 3).

**Juice and sound.**
- Rewards pop with rising numbers and particles that fly to the top bar; the screen shakes on
  hotspots and big events.
- All sound is synthesised in code. It follows the player's mute button and always obeys the
  portal's mute setting.

**Birth reveal and trait codex.**
- Every birth is a centre-stage card: both parents, the baby, and traits turning over one by one
  with a rarity glow.
- The codex records every trait the shelter has seen.
- A trait seen for the first time is stamped NEW and pays scrap: common 10, uncommon 20, rare 40,
  Gift 80.

**Quiet Years additions** (Section 7 stands, with these details):
- Power isn't halved, so the shelter doesn't slow down twice. People eat and drink at the same
  half rate.
- "Expeditions continue": one safe scavenging trip per 10 minutes away, into the furthest open
  zone, paying that zone's average loot for 8 tiles.
- That haul, and "Double it", arrive as a bundle that may go over the storage caps until it's
  spent.
- Absences under 3 minutes catch up silently.

**Daily gift** (Section 13's broadcast, first part).
- A Radio card appears once a day (after 4 minutes of play for a brand-new shelter). It plays one
  of Wren's lines and gives 20 scrap plus 3 minutes of scrap income.
- Each day in a row adds 25%, up to day 7. Missing a day resets the streak.
- The broadcast's other items (weather, requests, riddles, clues) arrive with Section 13's full
  build.

