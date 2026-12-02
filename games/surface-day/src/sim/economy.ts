/**
 * Work, power, resources and morale bands (GDD Sections 7–9).
 * `recalc` derives every rate from the state; `applyRates` adds one tick of them.
 */
import { BALANCE } from "../content/balance";
import { TRAITS } from "../content/traits";
import { addWithinCap, bedsIn, caps, hasTrait, isChild, isElder, isReady, levelMultiplier, totalBeds } from "./queries";
import type { Dweller, Resources, Room, SimState } from "./state";
import { minutesToTicks, perTick } from "./units";

const M = BALANCE.morale;
const T = BALANCE.traits;

export interface Derived {
  /** Net change per tick. */
  readonly perTick: Resources;
  /** Per real minute, for the UI and bots. */
  readonly produced: Resources;
  readonly consumed: Resources;
  readonly powerSupply: number;
  readonly powerDemand: number;
  /** min(1, supply / demand): every room slows in proportion when short. */
  readonly powerRatio: number;
  readonly caps: { food: number; water: number; scrap: number };
  /** Morale after room, crowding and grief modifiers, per dweller id. */
  readonly morale: ReadonlyMap<number, number>;
  readonly crowdingPenalty: number;
  /** Output per minute per room id (power for generators). */
  readonly roomOutput: ReadonlyMap<number, number>;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const griefTicksTotal = minutesToTicks(M.deathRecoveryMinutes);

/** Give every dweller a bed while beds last (GDD Section 8: Quarters). */
export function assignHomes(s: SimState): void {
  const quarters = s.rooms.filter((r) => r.type === "quarters" && isReady(r));
  const used = new Map<number, number>();
  for (const d of s.dwellers) {
    if (d.home !== null && quarters.some((q) => q.id === d.home)) used.set(d.home, (used.get(d.home) ?? 0) + 1);
    else d.home = null;
  }
  for (const d of s.dwellers) {
    if (d.home !== null) continue;
    for (const q of quarters) {
      const beds = bedsIn(q);
      if ((used.get(q.id) ?? 0) < beds) {
        d.home = q.id;
        used.set(q.id, (used.get(q.id) ?? 0) + 1);
        break;
      }
    }
  }
}

export function effectiveMorale(s: SimState): { morale: Map<number, number>; crowding: number } {
  const extra = Math.max(0, s.dwellers.length - totalBeds(s));
  const crowding = Math.min(M.crowdingMaxPenalty, extra * M.crowdingPerExtraPerson);
  const warm = new Map<number, number>();
  const glum = new Map<number, number>();
  for (const d of s.dwellers) {
    if (d.job === null) continue;
    if (hasTrait(d, "warmHeart")) warm.set(d.job, (warm.get(d.job) ?? 0) + 1);
    if (hasTrait(d, "glum")) glum.set(d.job, (glum.get(d.job) ?? 0) + 1);
  }
  const morale = new Map<number, number>();
  for (const d of s.dwellers) {
    let m = d.moraleBase - crowding;
    if (d.job !== null) {
      const w = (warm.get(d.job) ?? 0) - (hasTrait(d, "warmHeart") ? 1 : 0);
      const g = (glum.get(d.job) ?? 0) - (hasTrait(d, "glum") ? 1 : 0);
      m += w * T.warmHeartMorale + g * T.glumMorale;
    }
    if (d.grief > 0) m -= M.deathInFamily * (d.grief / griefTicksTotal);
    morale.set(d.id, clamp(m, 0, M.max));
  }
  return { morale, crowding };
}

function moraleOutput(m: number): number {
  if (m >= M.inspiredFrom) return M.inspiredOutput;
  if (m < M.lowBelow) return M.lowOutput;
  return 1;
}

/** One worker's contribution multiplier (before room-wide effects). */
function workerMultiplier(s: SimState, d: Dweller, room: Room, morale: number): number {
  if (d.sickness > 0 || d.despair || d.away || isChild(s, d)) return 0;
  let m = moraleOutput(morale);
  for (const t of d.traits) if (TRAITS[t].boostsRoom === room.type) m *= T.workBonus;
  if (isElder(s, d)) m *= BALANCE.life.elderWorkMultiplier;
  return m;
}

/**
 * Rates for the current state. `quiet` = the Quiet Years (offline): rooms run at
 * half rate (Night Owl rooms at full rate), people consume at half rate, and
 * shortages don't slow work (GDD Section 7).
 */
export function recalc(s: SimState, quiet = false): Derived {
  const Q = BALANCE.quietYears;
  assignHomes(s);
  const { morale, crowding } = effectiveMorale(s);
  for (const d of s.dwellers) {
    const m = morale.get(d.id) ?? 0;
    if (!d.despair && m < M.despairBelow) d.despair = true;
    else if (d.despair && m > M.despairRecoverAbove) d.despair = false;
  }

  const shortage = s.resources.food <= 0 || s.resources.water <= 0;
  const workers = new Map<number, Dweller[]>();
  for (const d of s.dwellers) if (d.job !== null) workers.set(d.job, [...(workers.get(d.job) ?? []), d]);

  // Raw output per room, before power.
  const raw = new Map<number, number>();
  let powerDemand = 0;
  for (const r of s.rooms) {
    if (!isReady(r)) continue;
    const spec = BALANCE.rooms[r.type];
    powerDemand += spec.powerDemand;
    const out = (spec as { output?: { perWorker: number } }).output;
    if (!out) continue;
    const crew = workers.get(r.id) ?? [];
    let sum = 0;
    let roomWide = 1;
    let leader = false;
    let nightOwl = false;
    for (const d of crew) {
      if (hasTrait(d, "nightOwl")) nightOwl = true;
      sum += workerMultiplier(s, d, r, morale.get(d.id) ?? 0);
      if (hasTrait(d, "leader")) leader = true;
      if (hasTrait(d, "spark")) roomWide *= T.sparkRoom;
      if (hasTrait(d, "clumsy")) roomWide *= T.clumsyRoom;
    }
    if (leader) roomWide *= T.leaderRoom;
    let value = sum * out.perWorker * levelMultiplier(r.level) * roomWide;
    if (shortage && !quiet) value *= BALANCE.shortage.workMultiplier;
    // Power isn't halved: a half-powered shelter would slow every room twice over.
    if (quiet && !nightOwl && r.type !== "generator") value *= Q.productionMultiplier;
    raw.set(r.id, value);
  }

  let powerSupply = 0;
  for (const r of s.rooms) if (r.type === "generator") powerSupply += raw.get(r.id) ?? 0;
  const powerRatio = powerDemand <= 0 ? 1 : Math.min(1, powerSupply / powerDemand);

  const produced: Resources = { food: 0, water: 0, scrap: 0, knowledge: 0 };
  const roomOutput = new Map<number, number>();
  for (const r of s.rooms) {
    const value = raw.get(r.id);
    if (value === undefined) continue;
    const resource = (BALANCE.rooms[r.type] as { output?: { resource: string } }).output?.resource;
    if (resource === "power") {
      roomOutput.set(r.id, value);
      continue;
    }
    const v = value * powerRatio;
    roomOutput.set(r.id, v);
    if (resource === "food" || resource === "water" || resource === "scrap" || resource === "knowledge") produced[resource] += v;
  }

  const consumed: Resources = { food: 0, water: 0, scrap: 0, knowledge: 0 };
  const E = BALANCE.economy;
  for (const d of s.dwellers) {
    const child = isChild(s, d);
    const food = child ? E.consumption.childFood : E.consumption.adultFood;
    consumed.food += hasTrait(d, "hearty") ? food * T.heartyFood : food;
    consumed.water += child ? E.consumption.childWater : E.consumption.adultWater;
    if (isElder(s, d)) produced.knowledge += E.elderKnowledgePerMinute;
  }

  if (quiet) {
    consumed.food *= Q.consumptionMultiplier;
    consumed.water *= Q.consumptionMultiplier;
  }
  const perTickRes: Resources = {
    food: perTick(produced.food - consumed.food),
    water: perTick(produced.water - consumed.water),
    scrap: perTick(produced.scrap - consumed.scrap),
    knowledge: perTick(produced.knowledge - consumed.knowledge),
  };
  return {
    perTick: perTickRes,
    produced,
    consumed,
    powerSupply,
    powerDemand,
    powerRatio,
    caps: caps(s),
    morale,
    crowdingPenalty: crowding,
    roomOutput,
  };
}

/** Add one tick of production and consumption, within caps. */
export function applyRates(s: SimState, d: Derived): void {
  const r = s.resources;
  r.food = addWithinCap(r.food, d.perTick.food, d.caps.food);
  r.water = addWithinCap(r.water, d.perTick.water, d.caps.water);
  r.scrap = addWithinCap(r.scrap, d.perTick.scrap, d.caps.scrap);
  r.knowledge = Math.max(0, r.knowledge + d.perTick.knowledge);
}

/** Morale drifts every tick (GDD Sections 7 and 9). */
export function driftMorale(s: SimState, d: Derived, quiet = false): void {
  const r = s.resources;
  // Shortage penalties pause during the Quiet Years (GDD Section 7).
  const zero = !quiet && (r.food <= 0 || r.water <= 0);
  const full = r.food > d.caps.food * M.storesFullShare && r.water > d.caps.water * M.storesFullShare;
  const loss = perTick(M.shortageLossPerMinute);
  const gain = perTick(M.storesFullGainPerMinute);
  const ease = perTick(M.easeBackAbovePerMinute);
  for (const dw of s.dwellers) {
    if (zero) dw.moraleBase = Math.max(0, dw.moraleBase - loss);
    else if (full && dw.moraleBase < M.storesFullGainUpTo) dw.moraleBase = Math.min(M.storesFullGainUpTo, dw.moraleBase + gain);
    else if (dw.moraleBase > M.storesFullGainUpTo) dw.moraleBase = Math.max(M.storesFullGainUpTo, dw.moraleBase - ease);
    if (dw.grief > 0) dw.grief -= 1;
  }
}
