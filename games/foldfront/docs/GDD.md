# Foldfront.io — Game Design Document

Version 1.0 · 2026-12-05 · Status: M1 (playable vertical slice)

## 1. Pitch

**Three paper armies. One table. Fold, haul, and tear down their fort.**

Foldfront is a team multiplayer arena game for the browser. You pilot an origami craft over a vast sheet of
night-blue paper. Shoot drifting *crumples* (balled-up paper) to shred them into *scraps*. Every scrap you
catch links onto a **paper chain that trails behind your craft** — your cargo is visible, physical, and
stealable. Haul the chain home to your team's **Fort** to bank it. Banked scraps (called **folds**) refold your
craft into stronger origami forms along a branching tree, and feed your Fort so it grows turrets and armour.
When the ceasefire lifts, push across the table and tear an enemy Fort down. A team that loses its Fort is not
kicked out: its crews **defect** to the team that tore it down, so nobody sits out a round.

### 1.1 What we take from the genre, and what is ours

We borrow only the broad genre loop common to team space-arena io games: mine → upgrade along a tree → fight
other teams → destroy their base. Everything else is our own:

| Genre convention | Foldfront |
|---|---|
| Space, ships, gems, stations | Origami crafts on a paper table, crumples, scraps, Forts |
| Cargo is an invisible number | **The Haul Chain**: cargo trails behind you as a paper chain that enemies can *snip*; cut links scatter as loose scraps anyone can grab |
| Upgrades unlock by holding cargo | Folds are only earned when you **bank** at your Fort: every trip home is a risk decision |
| Ship tree is a straight ladder | **Fold lattice**: tier 4 forms are reachable from two neighbouring tier 3 forms, so paths cross |
| Weapons only | Every form has one **signature fold** (ability) — dash-snips, veils, shells, blinks, turrets, healing |
| Eliminated teams spectate | **Defection**: a fallen Fort's crews join the team that tore it down |

No names, art, sounds, ship designs, numbers or UI from any existing game are used. All art is drawn in code.

## 2. Platform targets

- CrazyGames portal, desktop and mobile browsers. Gameplay starts immediately: the page opens straight into
  a live match (online room if a server is configured, otherwise a local arena with bot crews).
- Readable at 800×450 and 1080×607; consistent at 60/144/165 Hz (30 Hz fixed simulation step).
- PEGI 12 at most; in practice the tone is cartoon paper-craft. Crafts "unfold" (no blood, no explosions
  of people). Words used: *unfold, tear, snip, crumple*.
- English required. All text in `src/content/locale/en.json`.
- No free-text chat in v1 (avoids the CrazyGames moderation requirement). Usernames from the CrazyGames SDK
  are shown above crafts.

## 3. Core loop (minute by minute)

- **0:00** Spawn inside your Fort's dock ring as a **Dart** (tier 1). Hint: *WASD to fly, aim and hold mouse to fire.*
- **0:05** Shoot the nearest crumple. It splits; scraps pop out; you fly through them and your chain grows.
- **0:20** Chain near full, you slow down a little. Hint: *Fly home to bank your chain.* Banking plays a
  rising pentatonic arpeggio, link by link. +folds.
- **0:40** First refold (50 folds): choose **Swallow / Junk / Crane**.
- **1:40** Ceasefire ends: Forts can be damaged. Enemy raiders start snipping chains in the middle.
- **3:00–6:00** Tier 3 forms; a Golden Crumple drifts in the centre; teams clash over it.
- **6:00–15:00** Tier 4 forms, Forts at level 3–5, pushes on enemy Forts. A Fort falls: its crews defect.
- **≤15:00** Match ends when one team holds the table, or the timer runs out (highest Fort health % wins).
  12 s results screen, then a new match starts in the **same room** with balanced teams.

## 4. The table (map)

- Square sheet, 6000×6000 units, centre (0,0). Soft edge: crafts are pushed back near the border.
- Three Forts on a triangle, 2300 units from the centre.
- Crumples drift slowly and bounce off the edge. Density rises toward the centre; **Golden Crumples**
  (worth much more) spawn only in the central zone (radius 1100).

## 5. Crafts and the fold lattice

Tier 1: **Dart**. Tier 2: **Swallow** (speed), **Junk** (hauler), **Crane** (gunner).
Tier 3: Swallow → **Swift**, **Moth** · Junk → **Tortoise**, **Ark** · Crane → **Frog**, **Heron**.
Tier 4 lattice — each is reachable from the two tier-3 forms beside it in the ring
Swift · Moth · Tortoise · Ark · Frog · Heron · (back to Swift):

| Tier 4 | From | Role | Signature fold |
|---|---|---|---|
| **Bat** | Swift, Moth | Night raider | *Night Dive*: snipping dash, then veiled |
| **Lantern** | Moth, Tortoise | Support | *Glow*: heals self and nearby allies |
| **Whale** | Tortoise, Ark | Juggernaut hauler | *Ram*: shielded charge, smashes crafts and Forts |
| **Lotus** | Ark, Frog | Zone control | *Bloom*: plants an auto-firing paper lotus |
| **Dragon** | Frog, Heron | Heavy gunner | *Streamer*: a cone of confetti |
| **Phoenix** | Heron, Swift | Strike fighter | *Swarm*: homing darts |

Lower-tier signature folds: Dart/Swallow *Boost*, Junk/Ark *Magnet*, Crane *Volley*, Swift *Snip*,
Moth *Veil*, Tortoise *Shell*, Frog *Leap*, Heron *Lance*. Exact stats live in `src/content/forms.ts`.

Refold costs (folds, spent from your wallet): tier 2 = 50, tier 3 = 160, tier 4 = 400.

### 5.1 Creases (small upgrades)

Four tracks, five levels each, bought with folds, kept across refolds and deaths within a match:
**Hull** (+health, +repair), **Darts** (+damage, +fire rate), **Wings** (+speed), **Chain** (+3 links capacity).
Cost per level: 15 / 30 / 55 / 90 / 140. This creates the core spending tension: crease now, or save for the
next refold.

## 6. The Haul Chain

- Each caught scrap adds one link (gold scraps are worth 4 folds per link).
- Capacity depends on form and the Chain crease. When full, scraps are not caught.
- A long chain slows you: speed × (1 − drag × length/capacity). Haulers have low drag.
- **Snipping**: an enemy dart that hits a link cuts the chain there. That link and every link behind it
  scatter as loose scraps that anyone can catch. Snip-dash abilities cut on contact.
- **Banking**: fly into your Fort's dock ring. Links are banked one at a time from the craft outward.
  Each fold banked goes to your wallet **and** (matched, not deducted) to your Fort's fund.
- Unfolding (death) scatters your whole chain plus a bounty of scraps.

## 7. Combat

- Twin-stick: move with WASD/arrows (left stick on touch), aim with mouse (right stick), hold to fire.
- Signature fold: Space or right mouse (button on touch). Creases: keys 1–4. Refold: R or the glowing card.
- Health regenerates slowly after 4 s without damage.
- Unfold → 3 s → respawn at your Fort as your current form's **parent** (one tier down). Creases and wallet
  are kept. Optional rewarded ad: *Keep your form* (respawn without losing the tier).
- Spawn shield: 3 s invulnerable after respawn.
- Kill bounty: killer gets folds straight to wallet by victim tier (10/20/35/55) plus the victim's chain scatters.

## 8. Forts

- Heart (radius 80), dock ring (radius 210), turrets on an orbit (radius 130).
- Level by fund: 0 / 150 / 450 / 900 / 1600 → levels 1–5. Each level adds health, one turret and turret damage.
- Ceasefire: Forts cannot be damaged for the first 100 s.
- Regenerate 1%/s after 8 s untouched.
- When a Fort falls, its crews defect to the team that dealt the final hit. Their crafts respawn at the new
  team's Fort. Last Fort standing wins.

## 9. Teams, rooms, bots

- 3 teams: **Ember** (vermilion), **Tide** (teal), **Sun** (amber).
- Room size 30. Each room keeps 24 crews filled with bots; humans replace bots as they join.
- Bots are honest: they carry a small paper-clip mark in the leaderboard.
- Matches loop in the same room forever (CrazyGames: keep the group together across rounds).

## 10. Networking

- Authoritative server (Node + `ws`), 30 Hz simulation, 15 Hz binary snapshots with interest management.
- Client: snapshot interpolation (~110 ms buffer) for everything; own craft movement predicted and reconciled.
- Chains are not sent link-by-link: server and client run the same rope-follow on the craft's track; the server
  sends chain length and snip events.
- The same `Room` class runs in the browser for the local arena, through the same binary protocol, so the
  network path is always exercised.

## 11. Monetisation (CrazyGames ads)

- Rewarded: *Keep your form* on the unfold screen (player-initiated only).
- Midgame: at most once per match, only on the results screen between matches, never in the first 3 minutes.
- Audio muted while an ad plays.

## 12. Art and audio direction

- Night paper: deep indigo sheet with a faint origami **crease-pattern** grid; warm lamp vignette.
- Crafts: flat faceted polygons in team colour, light/dark faces and white crease lines.
- Crumples: kraft and off-white faceted blobs with crumple lines; golden ones shimmer.
- Chains: alternating team-colour and white loops.
- Audio: fully synthesised (Web Audio): papery *fwip* shots, crinkles, banking arpeggio, snap twang, tear.

## 13. Milestones

- **M1 (this)**: full loop playable vs bots locally and online via the Node server; 16 forms; HUD; touch; audio;
  CrazyGames room data; tests.
- **M2**: hosting (owner decision), region select, party/invite UX, bot difficulty tuning from telemetry.
- **M3**: cosmetic paper patterns (rewarded/unlocks), seasonal events, more forms (tier 5).
