import { BALANCE } from "../content/balance";
import { addWithinCap, caps, isChild } from "./queries";
import { ZONES, type LootKind, type ZoneId } from "../content/zones";
import { isZoneOpen } from "./expeditions";
import type { Resources, SimState } from "./state";

const Q = BALANCE.quietYears;
const D = BALANCE.daily;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HALF = 0.5;

/** What happened while the player was away (GDD Section 7, the welcome-back screen). */
export interface QuietSummary {
  /** Real time away that counted (capped at 8 hours). */
  readonly awayMs: number;
  readonly capped: boolean;
  readonly years: number;
  readonly births: number;
  readonly comingsOfAge: number;
  readonly passings: number;
  readonly couples: number;
  readonly doseBefore: number;
  readonly doseAfter: number;
  /** Net change in each store (can be negative if a store emptied). */
  readonly gained: Resources;
  /** Names of babies born while away, newest last. */
  readonly babies: readonly string[];
  /** Scavenging trips made while away (already included in `gained`). */
  readonly trips: number;
  readonly tripZone: ZoneId | null;
  /** Whether it's worth a welcome-back screen (not for a short absence). */
  readonly worthShowing: boolean;
}

/** Sim ticks the Quiet Years cover for this much real time away. */
export function quietTicks(awayMs: number): number {
  const capMs = BALANCE.time.offlineCapHours * MINUTES_PER_HOUR * MS_PER_MINUTE;
  const ms = Math.max(0, Math.min(awayMs, capMs));
  const years = ms / (BALANCE.time.offlineMinutesPerYear * MS_PER_MINUTE);
  return Math.floor(years * BALANCE.time.activeSecondsPerYear * BALANCE.time.simStepsPerSecond);
}

export function isCapped(awayMs: number): boolean {
  return awayMs > BALANCE.time.offlineCapHours * MINUTES_PER_HOUR * MS_PER_MINUTE;
}

export function worthShowing(awayMs: number): boolean {
  return awayMs >= Q.minAwayMinutesForSummary * MS_PER_MINUTE;
}

type LootRow = readonly [LootKind, number, number, number];

/** A zone's average loot per tile (what a careful scout brings back on average). */
export function averageTileLoot(zone: ZoneId): Resources {
  const table = BALANCE.expeditions.zones[zone].loot as readonly LootRow[];
  const total = table.reduce((n, r) => n + r[1], 0);
  const out: Resources = { food: 0, water: 0, scrap: 0, knowledge: 0 };
  for (const [kind, weight, min, max] of table) {
    if (kind === "nothing") continue;
    const key: keyof Resources = kind === "cache" ? "scrap" : kind;
    out[key] += (weight / total) * ((min + max) * HALF);
  }
  return out;
}

export interface ScavengeHaul {
  readonly trips: number;
  readonly zone: ZoneId | null;
  readonly loot: Resources;
}

/**
 * "Expeditions continue" during the Quiet Years (GDD Section 7): safe trips into
 * the furthest open zone, one per `scoutTripMinutes` of real time away.
 */
export function scavengeHaul(s: SimState, awayMs: number): ScavengeHaul {
  const none: ScavengeHaul = { trips: 0, zone: null, loot: { food: 0, water: 0, scrap: 0, knowledge: 0 } };
  if (!s.dwellers.some((d) => !isChild(s, d))) return none;
  const capMs = BALANCE.time.offlineCapHours * MINUTES_PER_HOUR * MS_PER_MINUTE;
  const trips = Math.floor(Math.min(Math.max(0, awayMs), capMs) / (Q.scoutTripMinutes * MS_PER_MINUTE));
  const open = ZONES.filter((z) => isZoneOpen(s, z.id));
  const zone = open[open.length - 1]?.id ?? null;
  if (trips === 0 || zone === null) return none;
  const per = averageTileLoot(zone);
  const k = trips * Q.tilesPerTrip;
  return { trips, zone, loot: { food: Math.round(per.food * k), water: Math.round(per.water * k), scrap: Math.round(per.scrap * k), knowledge: Math.round(per.knowledge * k) } };
}

/** "Double it": add the Quiet Years haul once more (within caps). Only the resources, never time. */
export function doubleQuietBonus(s: SimState): Resources | "noBonus" {
  const b = s.quietBonus;
  if (!b) return "noBonus";
  s.quietBonus = null;
  // A one-off bundle, like the scouts' haul: it may go over the caps.
  const extra = (n: number): number => Math.max(0, n) * (Q.adMultiplier - 1);
  const add: Resources = { food: extra(b.food), water: extra(b.water), scrap: extra(b.scrap), knowledge: extra(b.knowledge) };
  const r = s.resources;
  r.food += add.food;
  r.water += add.water;
  r.scrap += add.scrap;
  r.knowledge += add.knowledge;
  return add;
}

export type GiftError = "alreadyToday" | "badDay";

export interface Gift {
  readonly scrap: number;
  readonly streak: number;
  /** Which radio line plays (broadcast.N). */
  readonly line: number;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/* eslint-disable no-magic-numbers -- calendar constants (days_from_civil, H. Hinnant) */
/** Days since 1970-01-01 for a "YYYY-MM-DD" date, without wall-clock APIs (the sim is pure). */
function dayNumber(day: string): number | null {
  const m = DAY.exec(day);
  if (!m) return null;
  let y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const monthDays = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > (monthDays[mo - 1] ?? 0)) return null;
  y -= mo <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (mo + (mo > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
/* eslint-enable no-magic-numbers */

/** The streak the gift would have if claimed on `day`. */
export function nextStreak(s: SimState, day: string): number {
  const today = dayNumber(day);
  const last = s.lastGiftDay === null ? null : dayNumber(s.lastGiftDay);
  if (today === null) return 1;
  if (last !== null && today - last === 1) return Math.min(D.streakMaxDays, s.giftStreak + 1);
  return 1;
}

export function canClaimGift(s: SimState, day: string): boolean {
  return dayNumber(day) !== null && s.lastGiftDay !== day;
}

/** What today's gift would be, without claiming it (for the Radio card). */
export function giftPreview(s: SimState, day: string, scrapPerMinute: number): Gift | GiftError {
  const n = dayNumber(day);
  if (n === null) return "badDay";
  if (s.lastGiftDay === day) return "alreadyToday";
  const streak = nextStreak(s, day);
  const base = D.giftScrap + Math.max(0, scrapPerMinute) * D.giftIncomeMinutes;
  const scrap = Math.round(base * (1 + D.streakStep * (streak - 1)));
  return { scrap, streak, line: ((n % D.broadcastLines) + D.broadcastLines) % D.broadcastLines };
}

/**
 * The daily broadcast gift (GDD Section 13): 20 scrap plus a few minutes of scrap
 * income, a bit more for each day in a row. `day` is the device's local date,
 * passed in so the sim stays free of clocks.
 */
export function claimGift(s: SimState, day: string, scrapPerMinute: number): Gift | GiftError {
  const g = giftPreview(s, day, scrapPerMinute);
  if (typeof g === "string") return g;
  s.lastGiftDay = day;
  s.giftStreak = g.streak;
  s.resources.scrap = addWithinCap(s.resources.scrap, g.scrap, caps(s).scrap);
  return g;
}
