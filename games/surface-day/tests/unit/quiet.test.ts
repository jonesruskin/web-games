import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import en from "../../src/content/locale/en.json";
import { averageTileLoot, quietTicks, scavengeHaul } from "../../src/sim/quiet";
import type { SimState } from "../../src/sim/state";
import { fresh, runMinutes } from "./helpers";

const HOUR = 3_600_000;
const MINUTE = 60_000;

describe("Quiet Years (GDD Section 7)", () => {
  it("turns real time away into game time at 1 year per 30 minutes, capped at 8 hours", () => {
    const yearTicks = BALANCE.time.activeSecondsPerYear * BALANCE.time.simStepsPerSecond;
    expect(quietTicks(30 * MINUTE)).toBe(yearTicks);
    expect(quietTicks(8 * HOUR)).toBe(16 * yearTicks);
    expect(quietTicks(30 * HOUR)).toBe(16 * yearTicks);
    expect(quietTicks(-5)).toBe(0);
  });

  it("an 8-hour night: 16 years pass, the dose drops, children grow up, the stores are not empty", () => {
    const { sim } = fresh(3, { opening: true });
    runMinutes(sim, 3);
    const sum = sim.runQuietYears(8 * HOUR);
    expect(sum.years).toBeCloseTo(16, 1);
    expect(sum.capped).toBe(false);
    expect(sum.doseAfter).toBeLessThan(sum.doseBefore / 3);
    expect(sum.births).toBeGreaterThan(0);
    expect(sum.babies.length).toBe(sum.births);
    expect(sum.comingsOfAge).toBeGreaterThan(0);
    expect(sum.worthShowing).toBe(true);
    expect(sim.state.resources.food).toBeGreaterThan(0);
    expect(sim.state.resources.water).toBeGreaterThan(0);
  });

  it("runs rooms at half rate: 30 minutes away earns half of 90 s played", () => {
    const a = fresh(4);
    const b = fresh(4);
    a.s.resources.food = 10;
    b.s.resources.food = 10;
    runMinutes(a.sim, 1.5);
    const haul = scavengeHaul(b.s, 30 * MINUTE);
    const away = b.sim.runQuietYears(30 * MINUTE);
    expect(away.trips).toBe(3);
    const fromRooms = away.gained.food - haul.loot.food;
    expect(fromRooms).toBeGreaterThan(0);
    expect(fromRooms).toBeCloseTo((a.s.resources.food - 10) / 2, 0);
  });

  it("scouts keep scavenging: an 8-hour night brings a real haul, over the caps if need be", () => {
    const { sim, s } = fresh(11);
    const sum = sim.runQuietYears(8 * HOUR);
    expect(sum.trips).toBe(48);
    expect(sum.tripZone).not.toBeNull();
    const per = averageTileLoot("stacks");
    expect(per.scrap).toBeGreaterThan(1);
    expect(sum.gained.scrap).toBeGreaterThan(400);
    // A store over its cap isn't cut back by normal income.
    const scrap = s.resources.scrap;
    sim.step();
    expect(s.resources.scrap).toBeGreaterThanOrEqual(scrap);
  });

  it("a short absence catches up silently (no welcome-back screen)", () => {
    const { sim } = fresh(5);
    const sum = sim.runQuietYears(MINUTE);
    expect(sum.worthShowing).toBe(false);
    expect(sim.state.quietBonus).toBeNull();
  });

  it("is deterministic", () => {
    const run = (): SimState => {
      const { sim } = fresh(6, { opening: true });
      sim.runQuietYears(2 * HOUR);
      return sim.save();
    };
    expect(run()).toEqual(run());
  });

  it("an open sweep ends with the scout heading home", () => {
    const { sim, s } = fresh(7);
    const scout = s.dwellers[0]!;
    expect(sim.command({ type: "sweep", zone: "stacks", scout: scout.id }).ok).toBe(true);
    sim.runQuietYears(HOUR);
    expect(s.sweep).toBeNull();
    expect(scout.away).toBe(false);
  });

  it("'Double it' adds the haul once more, only once; closing drops the offer", () => {
    const { sim, s } = fresh(8);
    s.resources.food = 0;
    const sum = sim.runQuietYears(HOUR);
    expect(sum.gained.food).toBeGreaterThan(0);
    s.resources.food = 0;
    const r = sim.command({ type: "doubleQuiet" });
    expect(r.ok).toBe(true);
    expect(s.resources.food).toBeCloseTo(sum.gained.food, 5);
    expect(sim.command({ type: "doubleQuiet" })).toEqual({ ok: false, reason: "noBonus" });
    sim.runQuietYears(HOUR);
    expect(sim.command({ type: "closeQuiet" }).ok).toBe(true);
    expect(sim.command({ type: "doubleQuiet" })).toEqual({ ok: false, reason: "noBonus" });
  });
});

describe("daily gift (GDD Section 13)", () => {
  it("pays once per calendar day, at least 20 scrap", () => {
    const { sim, s } = fresh(9);
    s.resources.scrap = 0;
    const r = sim.command({ type: "gift", day: "2026-12-02" });
    expect(r.ok && r.gift?.scrap).toBeGreaterThanOrEqual(BALANCE.daily.giftScrap);
    expect(r.ok && r.gift?.streak).toBe(1);
    expect(sim.command({ type: "gift", day: "2026-12-02" })).toEqual({ ok: false, reason: "alreadyToday" });
    expect(sim.command({ type: "gift", day: "nonsense" })).toEqual({ ok: false, reason: "badDay" });
  });

  it("grows with a streak of days in a row, up to 7, and resets after a missed day", () => {
    const { sim, s } = fresh(10);
    const days = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06"];
    const streaks = days.map((day) => {
      s.resources.scrap = 0;
      const r = sim.command({ type: "gift", day });
      return r.ok ? r.gift?.streak : -1;
    });
    expect(streaks).toEqual([1, 2, 3, 4, 5, 6, 7, 7]);
    const r = sim.command({ type: "gift", day: "2027-01-09" });
    expect(r.ok && r.gift?.streak).toBe(1);
  });

  it("every broadcast line it can pick exists in the locale file", () => {
    for (let i = 0; i < BALANCE.daily.broadcastLines; i++) expect((en as Record<string, string>)[`broadcast.${i}`]).toBeTruthy();
  });
});

describe("calendar days (no wall clock in the sim)", () => {
  it("counts across month, year and leap-day boundaries", () => {
    const { sim, s } = fresh(12);
    const streakAfter = (a: string, b: string): number => {
      s.lastGiftDay = null;
      s.giftStreak = 0;
      sim.command({ type: "gift", day: a });
      const r = sim.command({ type: "gift", day: b });
      return r.ok ? (r.gift?.streak ?? 0) : -1;
    };
    expect(streakAfter("2028-02-28", "2028-02-29")).toBe(2);
    expect(streakAfter("2028-02-29", "2028-03-01")).toBe(2);
    expect(streakAfter("2027-02-28", "2027-03-01")).toBe(2);
    expect(streakAfter("2026-12-31", "2027-01-01")).toBe(2);
    expect(streakAfter("2026-12-01", "2026-12-03")).toBe(1);
    expect(sim.command({ type: "gift", day: "2027-02-29" })).toEqual({ ok: false, reason: "badDay" });
  });
});
