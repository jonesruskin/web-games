/** Missions (GDD Section 23): short goals with a reward, two on screen at a time. */
import { BALANCE, type MissionDef } from "../content/balance";
import { addWithinCap, caps, isReady } from "./queries";
import type { SimState } from "./state";

export function missionProgress(s: Readonly<SimState>, m: MissionDef): number {
  const [kind, arg] = m.kind.split(":");
  switch (kind) {
    case "rushes":
      return s.stats.rushes;
    case "sweeps":
      return s.stats.expeditions;
    case "tiles":
      return s.stats.tilesRevealed;
    case "births":
      return s.stats.births;
    case "couples":
      return s.stats.couples;
    case "festivals":
      return s.stats.festivals;
    case "level":
      return Math.max(0, ...s.rooms.filter(isReady).map((r) => r.level));
    case "floors":
      return s.floors;
    case "population":
      return s.dwellers.length;
    case "haul":
      return s.stats.bestHaul;
    case "rooms":
      return s.rooms.filter((r) => r.type === arg && isReady(r)).length;
    case "zone":
      return s.stats.zoneSweeps[arg ?? ""] ?? 0;
    default:
      return 0;
  }
}

/** The missions currently on screen (the first unclaimed ones in the chain). */
export function activeMissions(s: Readonly<SimState>): MissionDef[] {
  return BALANCE.missions.filter((m) => !s.missionsClaimed.includes(m.id)).slice(0, BALANCE.activeMissions);
}

export function isMissionDone(s: Readonly<SimState>, m: MissionDef): boolean {
  return missionProgress(s, m) >= m.target;
}

export type MissionError = "notActive" | "notDone";

export function claimMission(s: SimState, id: string): MissionDef | MissionError {
  const m = activeMissions(s).find((x) => x.id === id);
  if (!m) return "notActive";
  if (!isMissionDone(s, m)) return "notDone";
  s.missionsClaimed.push(m.id);
  const c = caps(s);
  const r = m.reward;
  s.resources.food = addWithinCap(s.resources.food, r.food ?? 0, c.food);
  s.resources.water = addWithinCap(s.resources.water, r.water ?? 0, c.water);
  s.resources.scrap = addWithinCap(s.resources.scrap, r.scrap ?? 0, c.scrap);
  s.resources.knowledge += r.knowledge ?? 0;
  return m;
}
