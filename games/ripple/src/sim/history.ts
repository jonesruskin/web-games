import { BALANCE } from "../content/balance";
import type { HistoryEvent, Nudge } from "./types";
import { applyNudge, createWorld, stepYear, type Island, type TileView, type WorldState } from "./world";

/** The island at the end of one year. */
export interface Snapshot extends TileView {
  readonly year: number;
  readonly terrain: Uint8Array;
  readonly forestAge: Uint8Array;
  readonly building: Uint8Array;
  readonly owner: Int16Array;
  readonly boulder: Uint8Array;
  readonly dam: Uint8Array;
  /** Families with at least one household on the island, sorted. */
  readonly families: readonly string[];
  readonly households: number;
}

/** A whole timeline, start year to end year, with every nudge already applied. */
export interface History {
  readonly island: Island;
  readonly nudges: readonly Nudge[];
  /** snapshots[k] is the island at the end of year startYear + k. */
  readonly snapshots: readonly Snapshot[];
  readonly events: readonly HistoryEvent[];
  /** Whether each nudge (same order as `nudges`) actually took effect. */
  readonly applied: readonly boolean[];
}

export const YEARS = BALANCE.time.endYear - BALANCE.time.startYear + 1;

export function yearIndex(year: number): number {
  return Math.max(0, Math.min(YEARS - 1, Math.round(year) - BALANCE.time.startYear));
}

function snapshot(w: WorldState, year: number): Snapshot {
  const families = new Set<string>();
  let households = 0;
  for (const h of w.households) {
    if (h.present && h.tile >= 0) {
      families.add(h.family);
      households++;
    }
  }
  return {
    year,
    terrain: w.terrain.slice(),
    forestAge: w.forestAge.slice(),
    building: w.building.slice(),
    owner: w.owner.slice(),
    boulder: w.boulder.slice(),
    dam: w.dam.slice(),
    families: [...families].sort(),
    households,
  };
}

/**
 * Run the island from the first year to the last. Each year: the world steps forward, then the
 * player's nudges for that year are applied to what the player saw, then the year is recorded.
 * Pure and deterministic: the same island and nudges always give the same history.
 */
export function computeHistory(island: Island, nudges: readonly Nudge[] = []): History {
  const { startYear, endYear } = BALANCE.time;
  const w = createWorld(island);
  const events: HistoryEvent[] = [];
  const applied = nudges.map(() => false);
  const byYear = new Map<number, number[]>();
  nudges.forEach((n, k) => {
    const list = byYear.get(n.year) ?? [];
    list.push(k);
    byYear.set(n.year, list);
  });
  const snapshots: Snapshot[] = [];
  for (let year = startYear; year <= endYear; year++) {
    if (year > startYear) stepYear(island, w, year, events);
    for (const k of byYear.get(year) ?? []) {
      const nudge = nudges[k];
      if (nudge) applied[k] = applyNudge(island, w, nudge, events);
    }
    snapshots.push(snapshot(w, year));
  }
  return { island, nudges, snapshots, events, applied };
}

export function snapshotAt(history: History, year: number): Snapshot {
  const s = history.snapshots[yearIndex(year)];
  if (!s) throw new Error(`No snapshot for year ${year}`);
  return s;
}
