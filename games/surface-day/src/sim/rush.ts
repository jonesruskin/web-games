/**
 * Rush tapping (GDD Section 23): tap a staffed production room for an instant
 * burst of its output. Rooms hold a few charges that refill; quick taps build a combo.
 */
import { BALANCE } from "../content/balance";
import type { Derived } from "./economy";
import { isReady } from "./queries";
import type { Resources, Room, SimState } from "./state";
import { perTick } from "./units";

const R = BALANCE.rush;
type Rushable = "food" | "water" | "scrap" | "knowledge";

export interface RushGain {
  readonly resource: Rushable;
  readonly amount: number;
  readonly combo: number;
}

export type RushError = "cantRush" | "nobodyWorking" | "noCharge" | "roomNotReady";

export function rushResource(r: Room): Rushable | null {
  const out = (BALANCE.rooms[r.type] as { output?: { resource: string } }).output?.resource;
  return out === "food" || out === "water" || out === "scrap" || out === "knowledge" ? out : null;
}

/** Refill every room's charges (called each tick). */
export function rechargeRooms(s: SimState): void {
  const SECONDS_PER_MINUTE = 60;
  const add = perTick(SECONDS_PER_MINUTE / R.rechargeSeconds);
  for (const r of s.rooms) {
    if (r.charge < R.maxCharges && rushResource(r)) r.charge = Math.min(R.maxCharges, r.charge + add);
  }
}

export function comboMultiplier(count: number): number {
  return Math.min(R.comboMax, 1 + count * R.comboStep);
}

export function rush(s: SimState, room: Room, d: Derived): RushGain | RushError {
  const resource = rushResource(room);
  if (!resource) return "cantRush";
  if (!isReady(room)) return "roomNotReady";
  const perMinute = d.roomOutput.get(room.id) ?? 0;
  if (perMinute <= 0) return "nobodyWorking";
  if (room.charge < 1) return "noCharge";
  room.charge -= 1;
  const window = R.comboWindowSeconds * BALANCE.time.simStepsPerSecond;
  s.combo.count = s.tick - s.combo.lastTick <= window ? s.combo.count + 1 : 0;
  s.combo.lastTick = s.tick;
  const mult = comboMultiplier(s.combo.count);
  const want = perMinute * R.yieldMinutes * mult;
  const res: Resources = s.resources;
  const cap = resource === "knowledge" ? Infinity : d.caps[resource];
  const amount = Math.max(0, Math.min(want, cap - res[resource]));
  res[resource] += amount;
  s.stats.rushes++;
  return { resource, amount, combo: s.combo.count };
}
