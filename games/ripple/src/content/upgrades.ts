import type { RunMods } from "../sim/types";

/** Chrono upgrades (GDD Section 6): bought with Chrono energy between runs, kept forever. */
export interface UpgradeDef {
  readonly id: string;
  /** Cost of each level. */
  readonly costs: readonly number[];
  /** What one level adds to the run's bonuses. */
  readonly per: Partial<RunMods>;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: "pocket", costs: [20, 50, 100], per: { charges: 1 } },
  { id: "supplies", costs: [12, 30, 70], per: { startWood: 15, startFood: 15 } },
  { id: "feet", costs: [15, 40, 80], per: { walk: 0.15 } },
  { id: "sight", costs: [25, 60], per: { foresight: 15 } },
  { id: "thumb", costs: [15, 40, 80], per: { growth: 0.25, farm: 0.15 } },
  { id: "shores", costs: [20, 50], per: { arrival: 0.15 } },
  { id: "builders", costs: [18, 45, 90], per: { build: 0.2 } },
  { id: "cellars", costs: [15, 40], per: { storage: 40 } },
  { id: "hardy", costs: [20, 50, 100], per: { hardy: 0.12 } },
  { id: "tinker", costs: [25, 60], per: { startTools: 6 } },
  { id: "trade", costs: [30, 70], per: { trade: 0.5 } },
  { id: "brigade", costs: [25, 60], per: { wellReach: 1 } },
];

export const BASE_MODS: RunMods = {
  walk: 1,
  growth: 1,
  farm: 1,
  foresight: 15,
  charges: 1,
  startWood: 0,
  startFood: 0,
  arrival: 0,
  build: 1,
  storage: 0,
  hardy: 0,
  startTools: 0,
  trade: 1,
  wellReach: 0,
};

/** The run bonuses for a set of upgrade levels. */
export function modsFor(levels: Readonly<Record<string, number>>): RunMods {
  const m: Record<keyof RunMods, number> = { ...BASE_MODS };
  for (const u of UPGRADES) {
    const lvl = Math.min(levels[u.id] ?? 0, u.costs.length);
    for (const [key, value] of Object.entries(u.per) as [keyof RunMods, number][]) m[key] += value * lvl;
  }
  return m;
}
