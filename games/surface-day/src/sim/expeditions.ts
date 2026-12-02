/**
 * Expeditions as Geiger Sweeps (GDD Sections 10 and 23). A scout searches a fogged
 * grid. Each uncovered tile adds radiation dose and may hold loot; hidden hotspots add
 * much more. Uncovered tiles show how many hotspots are next to them. The player banks
 * whenever they like; past 50 dose the scout comes home sick, at 100 they are forced
 * back with a 30% chance of being lost to the storm (GDD rule).
 */
import type { Rng } from "@studio/core";
import { BALANCE } from "../content/balance";
import { ZONES, type LootKind, type ZoneId } from "../content/zones";
import { logEvent, pass } from "./life";
import { addWithinCap, caps, dwellerById, hasTrait, isChild, yearOf } from "./queries";
import { surfaceDose } from "./radiation";
import type { Dweller, Resources, SimState, SweepOutcome, SweepRun, Tile } from "./state";
import { minutesToTicks, TICKS_PER_SECOND } from "./units";

const X = BALANCE.expeditions;
type LootRow = readonly [LootKind, number, number, number];

export type ExpeditionError = "zoneClosed" | "airlockRecharging" | "memberUnavailable" | "expeditionUnderway" | "noRun" | "badTile" | "notReachable";

export function isZoneOpen(s: SimState, zone: ZoneId): boolean {
  const z = ZONES.find((x) => x.id === zone);
  if (!z) return false;
  if (z.threshold === null) return true;
  const t = BALANCE.radiation.thresholds.find((x) => x.id === z.threshold);
  return !!t && surfaceDose(yearOf(s)) <= t.dose;
}

/** Ring check kept for the shelter view's labels. */
export const isRingOpen = (s: SimState, ring: "ring1" | "ring2" | "ring3"): boolean => isZoneOpen(s, ring);

/** Dose for one step into the fog for this scout, right now. */
export function tileDose(doseNow: number, zone: ZoneId, d: Dweller): number {
  let traits = 1;
  if (hasTrait(d, "radHardy")) traits *= X.radHardy;
  if (hasTrait(d, "clumsy")) traits *= X.clumsy;
  if (hasTrait(d, "geigerSense")) traits *= X.geigerSense;
  return doseNow * X.zones[zone].exposure * traits;
}

export function neighbours(i: number, diagonal: boolean): number[] {
  const c = i % X.cols;
  const r = Math.floor(i / X.cols);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if ((dr === 0 && dc === 0) || (!diagonal && dr !== 0 && dc !== 0)) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < X.rows && cc >= 0 && cc < X.cols) out.push(rr * X.cols + cc);
    }
  }
  return out;
}

/** The tile the scout enters from: bottom row, middle. */
const HALF = 0.5;
export const ENTRANCE = (X.rows - 1) * X.cols + Math.floor(X.cols * HALF);

function makeGrid(rng: Rng, zone: ZoneId, scavenger: boolean): Tile[] {
  const z = X.zones[zone];
  const count = X.cols * X.rows;
  // Hotspots never sit on or right next to the entrance, so the first step is a choice, not a trap.
  const safe = new Set([ENTRANCE, ...neighbours(ENTRANCE, false)]);
  const candidates = rng.shuffle(Array.from({ length: count }, (_, i) => i).filter((i) => !safe.has(i)));
  const hot = new Set(candidates.slice(0, z.hotspots));
  const table = z.loot as readonly LootRow[];
  const tiles: Tile[] = [];
  for (let i = 0; i < count; i++) {
    if (hot.has(i)) {
      tiles.push({ kind: "hotspot", loot: "nothing", amount: 0, near: 0, revealed: false });
      continue;
    }
    const row = rng.weighted(table.map((r) => [r, r[1]] as const));
    let amount = row[0] === "nothing" ? 0 : rng.int(row[2], row[3]);
    if (scavenger) amount = Math.round(amount * X.scavengerLoot);
    tiles.push({ kind: "find", loot: i === ENTRANCE ? "nothing" : row[0], amount: i === ENTRANCE ? 0 : amount, near: 0, revealed: false });
  }
  for (let i = 0; i < count; i++) {
    const t = tiles[i];
    if (t) t.near = neighbours(i, true).filter((n) => hot.has(n)).length;
  }
  return tiles;
}

export function startSweep(s: SimState, rng: Rng, zone: ZoneId, scoutId: number): ExpeditionError | null {
  if (s.sweep) return "expeditionUnderway";
  if (!isZoneOpen(s, zone)) return "zoneClosed";
  if (s.tick < s.airlockReadyTick) return "airlockRecharging";
  const d = dwellerById(s, scoutId);
  if (!d || d.away || d.sickness > 0 || isChild(s, d)) return "memberUnavailable";
  d.away = true;
  const tiles = makeGrid(rng, zone, hasTrait(d, "scavenger"));
  const entrance = tiles[ENTRANCE];
  if (entrance) entrance.revealed = true;
  s.sweep = { zone, scout: d.id, tiles, dose: 0, loot: { food: 0, water: 0, scrap: 0, knowledge: 0 }, freeSteps: hasTrait(d, "pathfinder") ? 1 : 0, startTick: s.tick };
  s.stats.expeditions++;
  s.firstExpedition = true;
  s.stats.firstExpeditionTick ??= s.tick;
  return null;
}

/** A tile can be searched if it's hidden and next to one already searched. */
export function canReveal(run: SweepRun, i: number): boolean {
  const t = run.tiles[i];
  return !!t && !t.revealed && neighbours(i, false).some((n) => run.tiles[n]?.revealed);
}

export interface RevealResult {
  readonly tile: Tile;
  readonly dose: number;
  readonly forced: boolean;
}

export function revealTile(s: SimState, rng: Rng, i: number): RevealResult | ExpeditionError {
  const run = s.sweep;
  if (!run) return "noRun";
  const t = run.tiles[i];
  if (!t || t.revealed) return "badTile";
  if (!canReveal(run, i)) return "notReachable";
  const d = dwellerById(s, run.scout);
  if (!d) return "noRun";
  t.revealed = true;
  s.stats.tilesRevealed++;
  const step = tileDose(surfaceDose(yearOf(s)), run.zone, d);
  let dose = run.freeSteps > 0 ? 0 : step;
  if (run.freeSteps > 0) run.freeSteps--;
  if (t.kind === "hotspot") {
    dose += step * X.zones[run.zone].hotspotMultiplier;
    s.stats.hotspotsHit++;
  } else if (t.loot !== "nothing") {
    const key: keyof Resources = t.loot === "cache" ? "scrap" : t.loot;
    run.loot[key] += t.amount;
  }
  run.dose += dose;
  const forced = run.dose >= X.severeFrom;
  if (forced) endSweep(s, rng);
  return { tile: t, dose, forced };
}

/** Bring the scout home with what they found (also called when forced back). */
export function endSweep(s: SimState, rng: Rng): SweepOutcome | ExpeditionError {
  const run = s.sweep;
  if (!run) return "noRun";
  s.sweep = null;
  s.airlockReadyTick = s.tick + X.zones[run.zone].rechargeSeconds * TICKS_PER_SECOND;
  const d = dwellerById(s, run.scout);
  let outcome: SweepOutcome = "fine";
  if (run.dose >= X.severeFrom) outcome = rng.chance(X.severeLostChance) ? "lost" : "severe";
  else if (run.dose >= X.sickFrom) outcome = "sick";
  const banked = outcome !== "lost";
  if (d) {
    d.away = false;
    d.lifetimeDose += run.dose;
    if (outcome === "sick") d.sickness = Math.max(d.sickness, minutesToTicks(X.sickMinutes));
    if (outcome === "severe") d.sickness = Math.max(d.sickness, minutesToTicks(X.severeSickMinutes));
  }
  s.stats.zoneSweeps[run.zone] = (s.stats.zoneSweeps[run.zone] ?? 0) + 1;
  if (banked) {
    // Loot is stored within caps; anything over a cap is lost (build Storage!).
    const c = caps(s);
    s.resources.food = addWithinCap(s.resources.food, run.loot.food, c.food);
    s.resources.water = addWithinCap(s.resources.water, run.loot.water, c.water);
    s.resources.scrap = addWithinCap(s.resources.scrap, run.loot.scrap, c.scrap);
    s.resources.knowledge += run.loot.knowledge;
    s.stats.scrapFromExpeditions += run.loot.scrap;
    s.stats.bestHaul = Math.max(s.stats.bestHaul, run.loot.scrap);
  }
  logEvent(s, { tick: s.tick, type: "expeditionReturned", result: { zone: run.zone, scout: run.scout, loot: banked ? { ...run.loot } : { food: 0, water: 0, scrap: 0, knowledge: 0 }, dose: run.dose, outcome } });
  if (outcome === "lost" && d) {
    s.stats.lostToStorm++;
    logEvent(s, { tick: s.tick, type: "lostToStorm", dweller: d.id });
    pass(s, d, true);
  }
  return outcome;
}
