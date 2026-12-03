import { BALANCE } from "../content/balance";
import type { History, Snapshot } from "./history";
import { Terrain, type EventKind, type HistoryEvent } from "./types";

/**
 * The ripple ledger (GDD Section 5): what the player's nudges changed, told as a short chain
 * of moments. Each entry is something the new history has and the untouched one lacks
 * ("new"), or the other way round ("lost").
 *
 * Besides recorded events it uses three derived moments that tell the story better:
 * - "gone": a family's last household leaves the island;
 * - "grown": a planted seedling becomes a grown tree;
 * - "stays": the commissioner's family is on the island in the last year.
 */
export type LedgerKind = EventKind | "gone" | "grown" | "stays";

export interface LedgerEntry {
  readonly year: number;
  readonly kind: LedgerKind;
  readonly change: "new" | "lost";
  readonly family?: string;
  readonly tile: number;
}

interface Moment {
  readonly year: number;
  readonly kind: LedgerKind;
  readonly tile: number;
  readonly family?: string;
}

/** Recorded events worth telling. Chops, farms, floods and single households are too small. */
const TOLD: ReadonlySet<EventKind> = new Set<EventKind>(["plant", "move", "dam", "arrive", "sailOn", "mill", "bakery"]);
const PEOPLE: ReadonlySet<LedgerKind> = new Set<LedgerKind>(["arrive", "sailOn", "gone", "stays"]);
const ALWAYS: ReadonlySet<LedgerKind> = new Set<LedgerKind>(["plant", "move", "grown", "stays"]);
/** A new and a lost moment of the same kind this close together are one moment, moved in time. */
const SHIFT_YEARS = 3;

const PRIORITY_COMMISSIONER = 3;
const PRIORITY_LANDMARK = 2;
const PRIORITY_OTHER = 1;

/** Years in which a family's last household left (it was there the year before, and is not now). */
function departures(h: History): Moment[] {
  const out: Moment[] = [];
  let prev: Snapshot | undefined;
  for (const s of h.snapshots) {
    if (prev) {
      for (const f of prev.families) if (!s.families.includes(f)) out.push({ year: s.year, kind: "gone", tile: -1, family: f });
    }
    prev = s;
  }
  return out;
}

/** The year each planted seedling grew up (if it was not cut first). */
function growths(h: History): Moment[] {
  const out: Moment[] = [];
  for (const e of h.events) {
    if (e.kind !== "plant") continue;
    for (const s of h.snapshots) {
      if (s.year <= e.year) continue;
      if (s.terrain[e.tile] !== Terrain.Forest) break;
      if ((s.forestAge[e.tile] ?? 0) >= BALANCE.forest.matureAge) {
        out.push({ year: s.year, kind: "grown", tile: e.tile });
        break;
      }
    }
  }
  return out;
}

function moments(h: History): Moment[] {
  const told = h.events.filter((e: HistoryEvent) => TOLD.has(e.kind)).map((e): Moment => ({ year: e.year, kind: e.kind, tile: e.tile, ...(e.family !== undefined ? { family: e.family } : {}) }));
  return [...told, ...departures(h), ...growths(h)];
}

function identity(m: Moment): string {
  if (PEOPLE.has(m.kind)) return `${m.kind}|${m.family ?? ""}`;
  return m.kind === "mill" || m.kind === "bakery" ? m.kind : `${m.kind}|${m.tile}`;
}

const key = (m: Moment) => `${m.year}|${identity(m)}`;

/** Changed moments between the untouched history and the nudged one, the important ones first. */
export function computeLedger(baseline: History, nudged: History, commissionerFamily?: string): LedgerEntry[] {
  const before = moments(baseline);
  const after = moments(nudged);
  const beforeKeys = new Set(before.map(key));
  const afterKeys = new Set(after.map(key));
  let added = after.filter((m) => !beforeKeys.has(key(m)));
  let lost = before.filter((m) => !afterKeys.has(key(m)));

  // A moment that only moved by a year or two is not news.
  const shifted = new Set<Moment>();
  for (const m of added) {
    if (ALWAYS.has(m.kind)) continue;
    const twin = lost.find((l) => !shifted.has(l) && identity(l) === identity(m) && Math.abs(l.year - m.year) <= SHIFT_YEARS);
    if (twin) {
      shifted.add(twin);
      shifted.add(m);
    }
  }
  added = added.filter((m) => !shifted.has(m));
  lost = lost.filter((m) => !shifted.has(m));
  // "The Pells sail on" already says "the Pells never settle": keep one line per family and year.
  const addedPeople = new Set(added.filter((m) => PEOPLE.has(m.kind)).map((m) => `${m.year}|${m.family ?? ""}`));
  lost = lost.filter((m) => !(m.kind === "arrive" || m.kind === "sailOn") || !addedPeople.has(`${m.year}|${m.family ?? ""}`));

  // The commissioner's fate in the last year always closes the chain when it changed.
  const end = BALANCE.time.endYear;
  const finalBefore = baseline.snapshots[baseline.snapshots.length - 1];
  const finalAfter = nudged.snapshots[nudged.snapshots.length - 1];
  const outcome: (LedgerEntry & { priority: number })[] = [];
  if (commissionerFamily && finalBefore && finalAfter) {
    const was = finalBefore.families.includes(commissionerFamily);
    const is = finalAfter.families.includes(commissionerFamily);
    if (was !== is) outcome.push({ year: end, kind: "stays", change: is ? "new" : "lost", tile: -1, family: commissionerFamily, priority: Number.POSITIVE_INFINITY });
  }

  const priority = (m: Moment) =>
    ALWAYS.has(m.kind)
      ? Number.POSITIVE_INFINITY
      : m.family !== undefined && m.family === commissionerFamily
        ? PRIORITY_COMMISSIONER
        : m.kind === "dam" || m.kind === "mill" || m.kind === "bakery"
          ? PRIORITY_LANDMARK
          : PRIORITY_OTHER;
  const entry = (m: Moment, change: "new" | "lost") => ({
    year: m.year,
    kind: m.kind,
    change,
    tile: m.tile,
    ...(m.family !== undefined ? { family: m.family } : {}),
    priority: priority(m),
  });
  const all = [...added.map((m) => entry(m, "new")), ...lost.map((m) => entry(m, "lost")), ...outcome];
  return all
    .map((e, order) => ({ e, order }))
    .sort((a, b) => b.e.priority - a.e.priority || a.e.year - b.e.year || a.order - b.order)
    .slice(0, BALANCE.ledger.maxEntries)
    .map(({ e }) => e)
    .sort((a, b) => a.year - b.year || (a.kind === "stays" ? 1 : 0) - (b.kind === "stays" ? 1 : 0))
    .map(({ priority: _p, ...rest }) => rest);
}

/**
 * For each tile, the first year it differs from the untouched history (terrain, building,
 * boulder or dam), or -1 if it never does. The renderer turns this into the ripple front.
 */
export function firstDivergence(baseline: History, nudged: History): Int16Array {
  const size = baseline.island.grid.size;
  const out = new Int16Array(size).fill(-1);
  const count = Math.min(baseline.snapshots.length, nudged.snapshots.length);
  for (let k = 0; k < count; k++) {
    const a = baseline.snapshots[k];
    const b = nudged.snapshots[k];
    if (!a || !b) continue;
    for (let i = 0; i < size; i++) {
      if (out[i] !== -1) continue;
      if (a.terrain[i] !== b.terrain[i] || a.building[i] !== b.building[i] || a.boulder[i] !== b.boulder[i] || a.dam[i] !== b.dam[i]) out[i] = b.year;
    }
  }
  return out;
}
