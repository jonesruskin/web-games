/** Read-only questions about the state, shared by systems, commands, bots and the UI. */
import { BALANCE } from "../content/balance";
import type { RoomType } from "../content/rooms";
import { ROOM_UNLOCKS } from "../content/rooms";
import type { TraitId } from "../content/traits";
import type { Dweller, Room, SimState } from "./state";
import { yearAtTick } from "./time";
import { TICKS_PER_MINUTE } from "./units";

const L = BALANCE.life;

export const yearOf = (s: SimState): number => yearAtTick(s.tick);
export const ageOf = (s: SimState, d: Dweller): number => yearOf(s) - d.birthYear;
export const isChild = (s: SimState, d: Dweller): boolean => ageOf(s, d) < L.adultAge;
export const isElder = (s: SimState, d: Dweller): boolean => ageOf(s, d) >= L.elderAge;
export const isFertile = (s: SimState, d: Dweller): boolean => {
  const age = ageOf(s, d);
  return age >= L.fertileFrom && age <= L.fertileTo;
};
export const hasTrait = (d: Dweller, t: TraitId): boolean => d.traits.includes(t);

export const roomById = (s: SimState, id: number | null): Room | undefined =>
  id === null ? undefined : s.rooms.find((r) => r.id === id);
export const dwellerById = (s: SimState, id: number | null): Dweller | undefined =>
  id === null ? undefined : s.dwellers.find((d) => d.id === id);

export const isReady = (r: Room): boolean => r.buildTicks <= 0;
export const levelMultiplier = (level: number): number =>
  Math.pow(BALANCE.building.levelOutputMultiplier, level - 1);

export function workerSlots(r: Room): number {
  return BALANCE.rooms[r.type].workers[r.level - 1] ?? 0;
}

export function bedsIn(r: Room): number {
  const beds = BALANCE.rooms[r.type] as { beds?: readonly number[] };
  return beds.beds?.[r.level - 1] ?? 0;
}

export function workersIn(s: SimState, roomId: number): Dweller[] {
  return s.dwellers.filter((d) => d.job === roomId);
}

export function activeMinutes(s: SimState): number {
  return s.tick / TICKS_PER_MINUTE;
}

export function isUnlocked(s: SimState, type: RoomType): boolean {
  const rule = ROOM_UNLOCKS[type];
  switch (rule.kind) {
    case "prebuilt":
      return true;
    case "minutes": {
      const m = (BALANCE.building.unlockMinutes as Partial<Record<RoomType, number>>)[type];
      return m === undefined || activeMinutes(s) >= m;
    }
    case "firstBirth":
      return s.stats.firstBirthTick !== null;
    case "firstExpeditionOrIllness":
      return s.firstExpedition || s.stats.firstIllnessTick !== null;
  }
}

export function caps(s: SimState): { food: number; water: number; scrap: number } {
  const c = { ...BALANCE.economy.baseCaps };
  for (const r of s.rooms) {
    if (r.type !== "storage" || !isReady(r)) continue;
    const m = levelMultiplier(r.level);
    c.food += BALANCE.economy.capsPerStorage.food * m;
    c.water += BALANCE.economy.capsPerStorage.water * m;
    c.scrap += BALANCE.economy.capsPerStorage.scrap * m;
  }
  return c;
}

export function totalBeds(s: SimState): number {
  let beds = 0;
  for (const r of s.rooms) if (r.type === "quarters" && isReady(r)) beds += bedsIn(r);
  return beds;
}

/** Guardians, children, siblings and partner (for grief and joy). */
export function family(s: SimState, d: Dweller): Dweller[] {
  return s.dwellers.filter((o) => {
    if (o.id === d.id) return false;
    if (o.id === d.partner) return true;
    if (d.guardians?.includes(o.id)) return true;
    if (o.guardians?.includes(d.id)) return true;
    return !!d.guardians && !!o.guardians && o.guardians.some((g) => d.guardians?.includes(g));
  });
}

export function related(a: Dweller, b: Dweller): boolean {
  if (a.guardians?.includes(b.id) || b.guardians?.includes(a.id)) return true;
  return !!a.guardians && !!b.guardians && a.guardians.some((g) => b.guardians?.includes(g));
}

export function upgradeCost(r: Room): number {
  return Math.round(BALANCE.rooms[r.type].cost * Math.pow(BALANCE.building.upgradeCostMultiplier, r.level));
}

export function digCost(s: SimState): number {
  return BALANCE.building.digCostPerFloor * (s.floors + 1);
}

export function roomAt(s: SimState, floor: number, col: number): Room | undefined {
  return s.rooms.find((r) => r.floor === floor && r.col === col);
}
