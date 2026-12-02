/**
 * Three bot styles that play Surface Day headless (GDD Section 19): greedy,
 * cautious and random. They only use the simulation's public command API.
 * Strategy knobs here are the bots' own, not game balance.
 */
import { Rng } from "@studio/core";
import type { Bot } from "@studio/balance-kit";
import { BALANCE } from "../../src/content/balance";
import { ROOM_TYPES, type RoomType } from "../../src/content/rooms";
import type { Command } from "../../src/sim/commands";
import { canReveal, isZoneOpen, neighbours, tileDose } from "../../src/sim/expeditions";
import { rushResource } from "../../src/sim/rush";
import { activeMissions, isMissionDone } from "../../src/sim/missions";
import { ZONES } from "../../src/content/zones";
import { compatibility } from "../../src/sim/life";
import {
  bedsIn,
  buildCost,
  totalBeds,
  digCost,
  isChild,
  isReady,
  isUnlocked,
  related,
  roomAt,
  upgradeCost,
  workerSlots,
  workersIn,
} from "../../src/sim/queries";
import { surfaceDose } from "../../src/sim/radiation";
import type { Simulation } from "../../src/sim/simulation";
import type { Dweller, Room, SimState, SweepRun } from "../../src/sim/state";
import { yearAtTick } from "../../src/sim/time";

export const STYLES = ["greedy", "cautious", "random"] as const;
export type Style = (typeof STYLES)[number];

interface Knobs {
  /** Scrap kept back when building. */
  readonly scrapReserve: number;
  /** Highest per-member dose accepted on a trip. */
  readonly maxTripDose: number;
  /** Host a festival when average morale is below this. */
  readonly festivalBelow: number;
  /** Share of available rush charges tapped each decision. */
  readonly rushShare: number;
  /** Highest estimated hotspot risk accepted for the next sweep step. */
  readonly maxRisk: number;
  /** Introduce couples only when food and water stores are at least this full (0 = always). */
  readonly pairWhenStoresAbove: number;
}

const KNOBS: Record<Exclude<Style, "random">, Knobs> = {
  greedy: { scrapReserve: 0, maxTripDose: 49, festivalBelow: 60, pairWhenStoresAbove: 0, rushShare: 1, maxRisk: 0.34 },
  cautious: { scrapReserve: 20, maxTripDose: 35, festivalBelow: 70, pairWhenStoresAbove: 0.4, rushShare: 0.5, maxRisk: 0.2 },
};

const ZONES_BY_REWARD = [...ZONES].reverse().map((z) => z.id);

/** Tap every charged production room up to `share` of its charges (an engaged player). */
function rushRooms(sim: Simulation, share: number): void {
  for (const r of sim.state.rooms) {
    if (!rushResource(r)) continue;
    const taps = Math.floor(r.charge * share);
    for (let i = 0; i < taps; i++) if (!sim.command({ type: "rush", room: r.id }).ok) break;
  }
}

/** Risk that a hidden tile is a hotspot, from the Geiger counts of explored neighbours. */
function hotspotRisk(run: SweepRun, i: number): number {
  let worst = 0;
  for (const n of neighbours(i, true)) {
    const t = run.tiles[n];
    if (!t?.revealed || t.kind === "hotspot") continue;
    const hidden = neighbours(n, true).filter((m) => !run.tiles[m]?.revealed).length;
    if (t.near === 0) return 0;
    worst = Math.max(worst, hidden > 0 ? t.near / hidden : 0);
  }
  return worst;
}

/** Steps a human makes per bot decision (5 s): about one tile every 1.7 s. */
const STEPS_PER_DECISION = 3;

/** Play part of a sweep: step onto the least risky reachable tile while the dose budget allows. */
function playSweep(sim: Simulation, budget: number, maxRisk: number): void {
  const s = sim.state as SimState;
  for (let step = 0; step <= STEPS_PER_DECISION && s.sweep; step++) {
    if (step === STEPS_PER_DECISION) return; // keep going next decision
    const run = s.sweep;
    const scout = s.dwellers.find((d) => d.id === run.scout);
    if (!scout) break;
    const stepDose = tileDose(surfaceDose(yearAtTick(s.tick)), run.zone, scout);
    const options = run.tiles.map((_, i) => i).filter((i) => canReveal(run, i));
    if (options.length === 0 || run.dose + stepDose > budget) break;
    const best = options.map((i) => [i, hotspotRisk(run, i)] as const).sort((a, b) => a[1] - b[1])[0];
    if (!best || best[1] > maxRisk) break;
    sim.command({ type: "reveal", tile: best[0] });
  }
  if (s.sweep) sim.command({ type: "returnHome" });
}

function freeCell(s: SimState): { floor: number; col: number } | null {
  for (let floor = 0; floor < s.floors; floor++) {
    for (let col = 0; col < BALANCE.building.gridWidth; col++) if (!roomAt(s, floor, col)) return { floor, col };
  }
  return null;
}

function availableAdults(s: SimState): Dweller[] {
  return s.dwellers.filter((d) => !isChild(s, d) && !d.away && d.sickness <= 0);
}

function roomsWithSpace(s: SimState, type: RoomType): Room[] {
  return s.rooms.filter((r) => r.type === type && isReady(r) && workersIn(s, r.id).length < workerSlots(r));
}

/** Try to build a room (digging a floor first if needed). Returns true if something was spent. */
function tryBuild(sim: Simulation, type: RoomType, reserve: number): boolean {
  const s = sim.state as SimState;
  if (!isUnlocked(s, type)) return false;
  // Don't add a room the generators can't power (unless it is a generator).
  const d = sim.derived;
  if (type !== "generator" && d.powerSupply - d.powerDemand < BALANCE.rooms[type].powerDemand) return false;
  if (s.resources.scrap - reserve < buildCost(s, type)) return false;
  let cell = freeCell(s);
  if (!cell) {
    if (s.resources.scrap - reserve < digCost(s) + buildCost(s, type)) return false;
    if (!sim.command({ type: "dig" }).ok) return false;
    cell = freeCell(s);
    if (!cell) return false;
  }
  return sim.command({ type: "build", room: type, floor: cell.floor, col: cell.col }).ok;
}

function tryUpgrade(sim: Simulation, type: RoomType, reserve: number): boolean {
  const s = sim.state as SimState;
  const r = s.rooms
    .filter((x) => x.type === type && isReady(x) && x.level < BALANCE.building.maxLevel)
    .sort((a, b) => upgradeCost(a) - upgradeCost(b))[0];
  if (!r || s.resources.scrap - reserve < upgradeCost(r)) return false;
  return sim.command({ type: "upgrade", room: r.id }).ok;
}

/** Claim every finished mission on screen. */
function claimMissions(sim: Simulation): void {
  for (const m of activeMissions(sim.state)) if (isMissionDone(sim.state, m)) sim.command({ type: "claim", mission: m.id });
}

/** Shared sensible play; the knobs make it greedy or cautious. */
class PlannerBot implements Bot<Simulation> {
  constructor(private readonly k: Knobs) {}

  private matchmake(sim: Simulation): void {
    const s = sim.state as SimState;
    const morale = sim.derived.morale;
    const P = BALANCE.pairing;
    const pool = singles(s);
    let best: [Dweller, Dweller, number] | null = null;
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const a = pool[i] as Dweller;
        const b = pool[j] as Dweller;
        if (related(a, b)) continue;
        // Compatibility once they share quarters (a bed move away).
        const happy = (morale.get(a.id) ?? 0) > BALANCE.morale.pairingMoraleAbove && (morale.get(b.id) ?? 0) > BALANCE.morale.pairingMoraleAbove;
        const c = P.baseCompatibility + (a.hobby === b.hobby ? P.sharedHobby : 0) + P.sameQuarters + (happy ? P.bothHappy : 0);
        if (c >= P.coupleFrom && (!best || c > best[2])) best = [a, b, c];
      }
    }
    if (!best) return;
    const [a, b] = best;
    if (shareHome(sim, a, b) && compatibility(a, b, morale) >= P.coupleFrom - P.bothHappy) sim.command({ type: "introduce", a: a.id, b: b.id });
  }

  decide(sim: Simulation): void {
    const s = sim.state as SimState;
    const d = sim.derived;
    const foodNet = d.produced.food - d.consumed.food;
    const waterNet = d.produced.water - d.consumed.water;
    const powerSpare = d.powerSupply - d.powerDemand;

    // 0. Move a worker from a nice-to-have room to whatever is short.
    const short: RoomType | null = powerSpare < 0 ? "generator" : waterNet < 0 ? "water" : foodNet < 0 ? "hydroponics" : null;
    if (short) {
      const target = roomsWithSpace(s, short)[0];
      // Donors: nice-to-have rooms, or a production room with a comfortable surplus.
      const surplus = (t: RoomType) =>
        (t === "hydroponics" && foodNet > 4) || (t === "water" && waterNet > 4) || (t === "generator" && powerSpare > 5);
      const donor = s.dwellers.find((x) => {
        const r = s.rooms.find((rm) => rm.id === x.job);
        return !!r && r.type !== short && (["archive", "commons", "workshop", "school"].includes(r.type) || surplus(r.type)) && !x.away && x.sickness <= 0;
      });
      if (target && donor) sim.command({ type: "assign", dweller: donor.id, room: target.id });
    }

    // 1. Put every idle adult to work where the shelter needs it most.
    for (const dw of availableAdults(s)) {
      if (dw.job !== null) continue;
      const order: RoomType[] =
        powerSpare < 0 ? ["generator", "hydroponics", "water"] : foodNet <= waterNet ? ["hydroponics", "water", "generator"] : ["water", "hydroponics", "generator"];
      order.push("workshop", "clinic", "archive", "commons");
      for (const type of order) {
        const room = roomsWithSpace(s, type)[0];
        if (room && sim.command({ type: "assign", dweller: dw.id, room: room.id }).ok) break;
      }
    }

    claimMissions(sim);
    // 2. Rush rooms, then send a scout on a Geiger Sweep when the airlock is ready.
    rushRooms(sim, this.k.rushShare);
    if (s.sweep) playSweep(sim, this.k.maxTripDose, this.k.maxRisk);
    else if (s.tick >= s.airlockReadyTick) {
      const dose = surfaceDose(yearAtTick(s.tick));
      const crew = availableAdults(s).sort((a, b) => a.lifetimeDose - b.lifetimeDose);
      const scout = crew[0];
      if (scout) {
        // The richest open zone where a step costs at most a tenth of the dose budget.
        const zone = ZONES_BY_REWARD.find((z) => isZoneOpen(s, z) && tileDose(dose, z, scout) * 10 <= this.k.maxTripDose);
        if (zone && sim.command({ type: "sweep", zone, scout: scout.id }).ok) playSweep(sim, this.k.maxTripDose, this.k.maxRisk);
      }
    }

    // 3a. Follow the missions on screen, like a real player would.
    for (const m of activeMissions(s)) {
      if (isMissionDone(s, m)) continue;
      const [kind, arg] = m.kind.split(":");
      if (kind === "rooms" && arg && !s.rooms.some((r) => !isReady(r))) tryBuild(sim, arg as RoomType, 0);
      if (kind === "level" && !tryUpgrade(sim, "hydroponics", 0)) tryUpgrade(sim, "water", 0);
      if (kind === "floors" && s.resources.scrap >= digCost(s)) sim.command({ type: "dig" });
      if (kind === "festivals") {
        // Staff the Commons first if nobody hosts there.
        const commons = s.rooms.find((r) => r.type === "commons" && isReady(r));
        if (commons && workersIn(s, commons.id).length === 0) {
          const helper = availableAdults(s).find((x) => {
            const r = s.rooms.find((rm) => rm.id === x.job);
            return !r || r.type === "hydroponics" || r.type === "water";
          });
          if (helper) sim.command({ type: "assign", dweller: helper.id, room: commons.id });
        }
        sim.command({ type: "festival" });
      }
    }

    // 3. Build what's missing, most urgent first.
    // A reserve is pointless when scrap is about to hit its cap.
    const scrapNearCap = s.resources.scrap >= d.caps.scrap * 0.9;
    const reserve = scrapNearCap ? 0 : this.k.scrapReserve;
    const idle = availableAdults(s).filter((x) => x.job === null).length;
    const crowded = d.crowdingPenalty > 0;
    const nearCap = s.resources.food > d.caps.food * 0.85 || s.resources.water > d.caps.water * 0.85 || scrapNearCap;
    const has = (t: RoomType) => s.rooms.some((r) => r.type === t);
    const building = s.rooms.some((r) => !isReady(r));
    if (!building) {
      const wants: (() => boolean)[] = [
        () => powerSpare < 2 && (idle > 0 || !roomsWithSpace(s, "generator").length ? tryBuild(sim, "generator", reserve) || tryUpgrade(sim, "generator", reserve) : tryUpgrade(sim, "generator", reserve)),
        () => (crowded || totalBeds(s) - s.dwellers.length < 2) && tryBuild(sim, "quarters", reserve),
        () => foodNet < 0.5 && (idle > 0 ? tryBuild(sim, "hydroponics", reserve) : tryUpgrade(sim, "hydroponics", reserve)),
        () => waterNet < 0.5 && (idle > 0 ? tryBuild(sim, "water", reserve) : tryUpgrade(sim, "water", reserve)),
        () => !has("workshop") && tryBuild(sim, "workshop", reserve),
        () => !has("clinic") && tryBuild(sim, "clinic", reserve),
        () => !has("commons") && tryBuild(sim, "commons", reserve),
        () => nearCap && tryBuild(sim, "storage", reserve),
        () => !has("archive") && tryBuild(sim, "archive", reserve),
        () => tryUpgrade(sim, "workshop", reserve),
        // Nothing urgent: buy the cheapest production upgrade (what idle players do).
        () => {
          const types: RoomType[] = ["hydroponics", "water", "generator", "workshop", "archive"];
          const cheapest = s.rooms
            .filter((r) => types.includes(r.type) && isReady(r) && r.level < BALANCE.building.maxLevel)
            .sort((a, b) => upgradeCost(a) - upgradeCost(b))[0];
          return !!cheapest && s.resources.scrap - reserve >= upgradeCost(cheapest) && sim.command({ type: "upgrade", room: cheapest.id }).ok;
        },
      ];
      for (const w of wants) if (w()) break;
    }

    // 4. Matchmaking (GDD Section 6): bring a pair under one roof, then introduce them.
    const fed = s.resources.food >= d.caps.food * this.k.pairWhenStoresAbove && s.resources.water >= d.caps.water * this.k.pairWhenStoresAbove;
    if (s.bonds.length === 0 && fed) this.matchmake(sim);

    // 5. A festival when spirits are low.
    const morale = [...d.morale.values()];
    const avg = morale.reduce((x, y) => x + y, 0) / Math.max(1, morale.length);
    if (avg < this.k.festivalBelow && s.resources.food > BALANCE.commons.festivalFoodCost * 2) sim.command({ type: "festival" });
  }
}

/** Adults who could start a family soon: unpaired, not too old, not already bonding. */
function singles(s: SimState): Dweller[] {
  return s.dwellers.filter(
    (x) =>
      x.partner === null &&
      !isChild(s, x) &&
      yearAtTick(s.tick) - x.birthYear < BALANCE.life.fertileTo - BALANCE.pairing.bondYears &&
      !s.bonds.some((b) => b.a === x.id || b.b === x.id),
  );
}

function freeBeds(s: SimState, room: Room): number {
  return bedsIn(room) - s.dwellers.filter((d) => d.home === room.id).length;
}

/** Give a and b the same home if possible. */
function shareHome(sim: Simulation, a: Dweller, b: Dweller): boolean {
  const s = sim.state as SimState;
  if (a.home !== null && a.home === b.home) return true;
  const qs = s.rooms.filter((r) => r.type === "quarters" && isReady(r));
  const roomOfA = qs.find((r) => r.id === a.home);
  if (roomOfA && freeBeds(s, roomOfA) > 0) return sim.command({ type: "moveHome", dweller: b.id, room: roomOfA.id }).ok;
  const roomOfB = qs.find((r) => r.id === b.home);
  if (roomOfB && freeBeds(s, roomOfB) > 0) return sim.command({ type: "moveHome", dweller: a.id, room: roomOfB.id }).ok;
  const both = qs.find((r) => freeBeds(s, r) >= 2);
  if (!both) return false;
  return sim.command({ type: "moveHome", dweller: a.id, room: both.id }).ok && sim.command({ type: "moveHome", dweller: b.id, room: both.id }).ok;
}

/** Legal moves at random: a baseline for "a player who doesn't plan". */
class RandomBot implements Bot<Simulation> {
  private readonly rng: Rng;
  constructor(seed: number) {
    this.rng = new Rng(seed ^ 0x5bd1e995);
  }

  decide(sim: Simulation): void {
    const s = sim.state as SimState;
    const rng = this.rng;
    if (rng.chance(0.5)) claimMissions(sim);
    for (const dw of availableAdults(s)) {
      if (dw.job !== null) continue;
      const open = s.rooms.filter((r) => isReady(r) && workerSlots(r) > workersIn(s, r.id).length);
      if (open.length) sim.command({ type: "assign", dweller: dw.id, room: rng.pick(open).id });
    }
    if (!rng.chance(0.3)) return;
    const moves: (() => Command | null)[] = [
      () => {
        const cell = freeCell(s);
        return cell ? { type: "build", room: rng.pick(ROOM_TYPES), floor: cell.floor, col: cell.col } : null;
      },
      () => (s.rooms.length ? { type: "upgrade", room: rng.pick(s.rooms).id } : null),
      () => ({ type: "dig" }),
      () => {
        const adults = s.dwellers.filter((x) => !isChild(s, x));
        return adults.length >= 2 ? { type: "introduce", a: rng.pick(adults).id, b: rng.pick(adults).id } : null;
      },
      () => ({ type: "festival" }),
      () => {
        const a = availableAdults(s);
        return a.length ? { type: "sweep", zone: rng.pick(ZONES_BY_REWARD), scout: rng.pick(a).id } : null;
      },
    ];
    const cmd = rng.pick(moves)();
    if (cmd) sim.command(cmd);
    // A random player taps a little and wanders a sweep for a few random steps.
    if (rng.chance(0.5)) rushRooms(sim, 0.3);
    for (let k = 0; k < 6 && s.sweep; k++) {
      const run = s.sweep;
      const options = run.tiles.map((_, i) => i).filter((i) => canReveal(run, i));
      if (!options.length) break;
      sim.command({ type: "reveal", tile: rng.pick(options) });
    }
    if (s.sweep) sim.command({ type: "returnHome" });
  }
}

export function makeBot(style: Style, seed: number): Bot<Simulation> {
  return style === "random" ? new RandomBot(seed) : new PlannerBot(KNOBS[style]);
}
