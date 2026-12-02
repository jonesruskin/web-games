import { createMigrator } from "@studio/core";
import { createInitialState, type SimSaveState } from "../sim/simulation";

/**
 * Surface Day save format.
 * Version history (add a migration in `migrations` for every bump):
 *   v1 (M0): the simulation's seed, tick and RNG state.
 *   v2 (M1): the full simulation state (resources, rooms, dwellers, couples, …).
 */
export type SurfaceDaySave = SimSaveState;

export const SAVE_KEY = "surface-day/save";

const isUint32 = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 0xffffffff;
const isRng = (r: unknown): boolean => Array.isArray(r) && r.length === 4 && r.every(isUint32);

interface SaveV1 {
  seed: number;
  tick: number;
  rng: [number, number, number, number];
}

export function isSaveV1(data: unknown): data is SaveV1 {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return isUint32(d.seed) && Number.isInteger(d.tick) && (d.tick as number) >= 0 && isRng(d.rng);
}

export function isSurfaceDaySave(data: unknown): data is SurfaceDaySave {
  if (!isSaveV1(data)) return false;
  const d = data as unknown as Record<string, unknown>;
  const r = d.resources as Record<string, unknown> | undefined;
  return (
    typeof r === "object" &&
    r !== null &&
    ["food", "water", "scrap", "knowledge"].every((k) => typeof r[k] === "number" && Number.isFinite(r[k])) &&
    Number.isInteger(d.floors) &&
    Array.isArray(d.rooms) &&
    Array.isArray(d.dwellers) &&
    Array.isArray(d.bonds) &&
    Array.isArray(d.pregnancies) &&
    Array.isArray(d.memorials) &&
    Array.isArray(d.events) &&
    typeof d.stats === "object" &&
    d.stats !== null
  );
}

export const saveMigrator = createMigrator<SurfaceDaySave>({
  currentVersion: 2,
  migrations: {
    // v1 → v2: rebuild the starting shelter from the seed, keep time and the RNG position.
    2: (data) => {
      if (!isSaveV1(data)) throw new Error("Not a v1 save");
      const state = createInitialState(data.seed, data.tick);
      state.rng = [...data.rng];
      return state;
    },
  },
  validate: isSurfaceDaySave,
});
