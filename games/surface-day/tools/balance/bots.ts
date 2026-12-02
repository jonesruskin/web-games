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
import { isRingOpen, partySize, tripDose } from "../../src/sim/expeditions";
import { compatibility } from "../../src/sim/life";
import {
  bedsIn,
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
import type { Dweller, RingId, Room, SimState } from "../../src/sim/state";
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
  /** Introduce couples only when food and water stores are at least this full (0 = always). */
  readonly pairWhenStoresAbove: number;
}

const KNOBS: Record<Exclude<Style, "random">, Knobs> = {
  greedy: { scrapReserve: 0, maxTripDose: 49, festivalBelow: 60, pairWhenStoresAbove: 0 },
  cautious: { scrapReserve: 20, maxTripDose: 30, festivalBelow: 70, pairWhenStoresAbove: 0.4 },
};

const RINGS_BY_REWARD: readonly RingId[] = ["ring3", "ring2", "ring1"];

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
  if (s.resources.scrap - reserve < BALANCE.rooms[type].cost) return false;
  let cell = freeCell(s);
  if (!cell) {
    if (s.resources.scrap - reserve < digCost(s) + BALANCE.rooms[type].cost) return false;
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

    // 2. Scouts: send the best candidate to the richest ring that is safe enough.
    if (!s.expedition && s.suits > 0) {
      const dose = surfaceDose(yearAtTick(s.tick));
      const crew = availableAdults(s).sort((a, b) => a.lifetimeDose - b.lifetimeDose);
      for (const ring of RINGS_BY_REWARD) {
        if (!isRingOpen(s, ring)) continue;
        const party = crew.filter((m) => tripDose(dose, ring, m) <= this.k.maxTripDose).slice(0, Math.min(partySize(s), s.suits));
        if (party.length > 0 && sim.command({ type: "expedition", ring, members: party.map((m) => m.id) }).ok) break;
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
        return a.length ? { type: "expedition", ring: rng.pick(RINGS_BY_REWARD), members: [rng.pick(a).id] } : null;
      },
    ];
    const cmd = rng.pick(moves)();
    if (cmd) sim.command(cmd);
  }
}

export function makeBot(style: Style, seed: number): Bot<Simulation> {
  return style === "random" ? new RandomBot(seed) : new PlannerBot(KNOBS[style]);
}
