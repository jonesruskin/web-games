import { createMigrator, type RngState } from "@studio/core";
import type { Echo } from "../sim/sim";
import type { SimState } from "../sim/state";

/**
 * Ripple save format.
 * Version history (add a migration for every bump):
 *   v1 (M0): the old letter puzzle: which letter the player was on and the best result per letter.
 *   v2 (R1): the village builder: Chrono meta progress, plus the run in progress.
 *   v3 (R2): new resources, buildings and disasters change the run state; the meta gains the Chronicle.
 *   v4 (R3): islands, the daily island and achievements; letters are numbered per island.
 */
export interface MetaSave {
  /** Chrono energy banked, to spend on upgrades. */
  chrono: number;
  /** Upgrade levels by id. */
  upgrades: Record<string, number>;
  bestLegacy: number;
  runs: number;
  muted: boolean;
  /** The guided first letters have been seen through once. */
  tutorialDone: boolean;
  /** Chronicle entries discovered (ids), across all runs. */
  chronicle: string[];
  /** Highest era reached on any island (unlocks Cinder Key). */
  bestEra: number;
  /** Islands where a timeline reached 2100. */
  finishedOn: string[];
  /** Achievements earned (ids). */
  achievements: string[];
  /** The last day a daily island was finished (YYYY-MM-DD, "" if never), the streak, that day's best legacy. */
  dailyLast: string;
  dailyStreak: number;
  dailyBest: number;
}

export interface RunSave {
  seed: number;
  island: string;
  state: SimState;
  rng: RngState;
  charges: number;
  echoes: Echo[];
  /** A daily island run: the day it belongs to. */
  day?: string;
  /** Rewinds used this run (for achievements), and whether the ad charge was taken. */
  rewinds: number;
  adCharge: boolean;
}

export interface RippleSave {
  meta: MetaSave;
  /** The run in progress, or null between runs. */
  run: RunSave | null;
}

export const SAVE_KEY = "ripple/save";

export function emptyMeta(): MetaSave {
  return {
    chrono: 0,
    upgrades: {},
    bestLegacy: 0,
    runs: 0,
    muted: false,
    tutorialDone: false,
    chronicle: [],
    bestEra: 1,
    finishedOn: [],
    achievements: [],
    dailyLast: "",
    dailyStreak: 0,
    dailyBest: 0,
  };
}

export function emptySave(): RippleSave {
  return { meta: emptyMeta(), run: null };
}

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isMeta(v: unknown): v is MetaSave {
  if (typeof v !== "object" || v === null) return false;
  const m = v as Record<string, unknown>;
  if (!isNumber(m.chrono) || m.chrono < 0 || !isNumber(m.bestLegacy) || !isNumber(m.runs)) return false;
  if (typeof m.muted !== "boolean" || typeof m.tutorialDone !== "boolean") return false;
  const strings = (x: unknown) => Array.isArray(x) && x.every((c) => typeof c === "string");
  if (!strings(m.chronicle) || !strings(m.finishedOn) || !strings(m.achievements)) return false;
  if (!isNumber(m.bestEra) || typeof m.dailyLast !== "string" || !isNumber(m.dailyStreak) || !isNumber(m.dailyBest)) return false;
  if (typeof m.upgrades !== "object" || m.upgrades === null || Array.isArray(m.upgrades)) return false;
  return Object.values(m.upgrades as Record<string, unknown>).every((l) => Number.isInteger(l) && (l as number) >= 0);
}

function isRun(v: unknown): v is RunSave {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  if (!isNumber(r.seed) || typeof r.island !== "string" || !isNumber(r.charges) || !Array.isArray(r.echoes)) return false;
  if (!isNumber(r.rewinds) || typeof r.adCharge !== "boolean" || (r.day !== undefined && typeof r.day !== "string")) return false;
  if (typeof r.rng !== "object" || r.rng === null) return false;
  const s = r.state as Record<string, unknown> | null;
  return (
    typeof s === "object" &&
    s !== null &&
    isNumber(s.tick) &&
    Array.isArray(s.villagers) &&
    Array.isArray(s.buildings) &&
    Array.isArray(s.treeState) &&
    typeof s.losses === "object" &&
    typeof s.arrivals === "object"
  );
}

export function isRippleSave(data: unknown): data is RippleSave {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return isMeta(d.meta) && (d.run === null || isRun(d.run));
}

export const saveMigrator = createMigrator<RippleSave>({
  currentVersion: 4,
  migrations: {
    // The letter puzzle had nothing that carries over; players start the village fresh.
    2: () => emptySave(),
    // Keep Chrono, upgrades and records; the run in progress no longer fits the world and restarts.
    3: (old) => {
      const meta = (old as { meta?: Partial<MetaSave> } | null)?.meta;
      const base = emptyMeta();
      if (!meta) return emptySave();
      return {
        meta: {
          chrono: isNumber(meta.chrono) ? meta.chrono : base.chrono,
          upgrades: typeof meta.upgrades === "object" && meta.upgrades !== null ? meta.upgrades : base.upgrades,
          bestLegacy: isNumber(meta.bestLegacy) ? meta.bestLegacy : 0,
          runs: isNumber(meta.runs) ? meta.runs : 0,
          muted: meta.muted === true,
          tutorialDone: meta.tutorialDone === true,
          chronicle: [],
        },
        run: null,
      };
    },
    // Keep all meta progress and add the R3 records; letters are renumbered, so the run restarts.
    4: (old) => {
      const meta = (old as { meta?: Partial<MetaSave> } | null)?.meta;
      if (!meta) return emptySave();
      const base = emptyMeta();
      return {
        meta: { ...base, ...meta, chronicle: Array.isArray(meta.chronicle) ? meta.chronicle : [] },
        run: null,
      };
    },
  },
  validate: isRippleSave,
});
