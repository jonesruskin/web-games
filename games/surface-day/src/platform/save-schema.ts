import { createMigrator } from "@studio/core";
import type { SimSaveState } from "../sim/simulation";

/**
 * Surface Day save format.
 * Version history (add a migration in `migrations` for every bump):
 *   v1 (M0): the simulation's seed, tick and RNG state.
 */
export type SurfaceDaySave = SimSaveState;

export const SAVE_KEY = "surface-day/save";

const isUint32 = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 0xffffffff;

export function isSurfaceDaySave(data: unknown): data is SurfaceDaySave {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    isUint32(d.seed) &&
    Number.isInteger(d.tick) &&
    (d.tick as number) >= 0 &&
    Array.isArray(d.rng) &&
    d.rng.length === 4 &&
    d.rng.every(isUint32)
  );
}

export const saveMigrator = createMigrator<SurfaceDaySave>({
  currentVersion: 1,
  migrations: {},
  validate: isSurfaceDaySave,
});
