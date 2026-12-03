import type { RunMods } from "../sim/types";
import { ISLAND_ORDER } from "./islands";

/**
 * The daily island (GDD Section 8): every calendar day picks one island, one seed, one boon and
 * one bane, the same for every player. Played with the player's own upgrades.
 */
export interface Twist {
  readonly id: string;
  readonly mods: Partial<RunMods>;
}

export const BOONS: readonly Twist[] = [
  { id: "bumper", mods: { farm: 0.3 } },
  { id: "spring", mods: { growth: 0.4 } },
  { id: "nimble", mods: { walk: 0.2 } },
  { id: "seers", mods: { foresight: 15 } },
  { id: "watch", mods: { charges: 1 } },
  { id: "masons", mods: { build: 0.3 } },
];

export const BANES: readonly Twist[] = [
  { id: "bitter", mods: { hardy: -0.2 } },
  { id: "lean", mods: { startWood: -15, startFood: -15 } },
  { id: "slow", mods: { build: -0.2 } },
  { id: "shy", mods: { arrival: -0.1 } },
  { id: "rocky", mods: { farm: -0.15 } },
  { id: "blind", mods: { foresight: -5 } },
];

/** Daily Chrono bonus per day of the streak, capped. */
export const DAILY = { bonusPerStreakDay: 10, maxStreak: 7 } as const;

export interface DailyPlan {
  readonly day: string;
  readonly island: string;
  readonly seed: number;
  readonly boon: Twist;
  readonly bane: Twist;
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** The day before `day` (YYYY-MM-DD), for streaks. */
export function previousDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayKey(new Date(y ?? 0, (m ?? 1) - 1, (d ?? 1) - 1));
}

/** FNV-1a: a stable 32-bit hash of the day, so every player gets the same island. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function dailyPlan(day: string): DailyPlan {
  const h = hash(`ripple-daily-${day}`);
  return {
    day,
    island: ISLAND_ORDER[h % ISLAND_ORDER.length] ?? "thimble",
    seed: 1 + (h % 999_983),
    boon: BOONS[(h >>> 8) % BOONS.length] ?? BOONS[0]!,
    bane: BANES[(h >>> 16) % BANES.length] ?? BANES[0]!,
  };
}

/** Upgrade bonuses with the day's boon and bane on top (never below sensible floors). */
export function withTwists(mods: RunMods, plan: DailyPlan): RunMods {
  const m: Record<keyof RunMods, number> = { ...mods };
  for (const t of [plan.boon, plan.bane]) for (const [k, v] of Object.entries(t.mods) as [keyof RunMods, number][]) m[k] += v;
  m.foresight = Math.max(5, m.foresight);
  m.build = Math.max(0.5, m.build);
  m.arrival = Math.max(-0.2, m.arrival);
  return m;
}
