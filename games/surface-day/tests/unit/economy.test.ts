import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { fresh, founder, roomOf, runMinutes } from "./helpers";

describe("starting shelter (GDD Sections 6–8)", () => {
  it("has 2 floors, the 5 pre-built rooms, the 6 founders and the GDD start stocks", () => {
    const { s } = fresh();
    expect(s.floors).toBe(2);
    expect(s.rooms.map((r) => r.type).sort()).toEqual(["airlock", "generator", "hydroponics", "quarters", "water"]);
    expect(s.dwellers.map((d) => d.firstName)).toEqual(["Mira", "Joss", "Ana", "Theo", "Rosa", "Kit"]);
    expect(s.resources).toEqual({ food: 80, water: 80, scrap: 60, knowledge: 0 });
  });

  it("opens with power at +4", () => {
    const { sim } = fresh();
    expect(sim.derived.powerSupply - sim.derived.powerDemand).toBeCloseTo(4, 6);
  });
});

describe("production and consumption (GDD Section 7)", () => {
  it("produces 3 food per Hydroponics worker per minute, ×1.5 for Green Thumb", () => {
    const { sim } = fresh();
    // Mira (Green Thumb) + Rosa, normal morale: 3×1.5 + 3 = 7.5 food/min.
    expect(sim.derived.produced.food).toBeCloseTo(7.5, 6);
  });

  it("feeds adults 1 food and 1 water a minute; Hearty eats 30% less", () => {
    const { sim } = fresh();
    expect(sim.derived.consumed.food).toBeCloseTo(5 + 0.7, 6);
    expect(sim.derived.consumed.water).toBeCloseTo(6, 6);
  });

  it("applies the rates every tick, within caps", () => {
    const { sim, s } = fresh();
    runMinutes(sim, 10);
    // +1.8 food/min net for 10 min, water flat (6 in, 6 out).
    expect(s.resources.food).toBeCloseTo(80 + 18, 0);
    expect(s.resources.water).toBeCloseTo(80, 0);
    runMinutes(sim, 60);
    expect(s.resources.food).toBeLessThanOrEqual(BALANCE.economy.baseCaps.food);
  });

  it("slows every room in proportion when power is short", () => {
    const { sim, s } = fresh();
    for (const d of s.dwellers) if (d.job === roomOf(s, "generator").id) d.job = null;
    founder(s, "kit").job = roomOf(s, "generator").id; // 4 supply vs 6 demand
    expect(sim.command({ type: "assign", dweller: founder(s, "joss").id, room: null }).ok).toBe(true);
    expect(sim.derived.powerRatio).toBeCloseTo(4 / 6, 6);
    expect(sim.derived.produced.food).toBeCloseTo(7.5 * (4 / 6), 6);
  });

  it("raises caps with each Storage, scaled by level", () => {
    const { sim, s } = fresh();
    s.rooms.push({ id: 999, type: "storage", floor: 1, col: 2, level: 2, buildTicks: 0, charge: 0 });
    sim.command({ type: "assign", dweller: founder(s, "mira").id, room: null }); // force a recalc
    expect(sim.derived.caps.food).toBeCloseTo(150 + 250 * 1.35, 6);
    expect(sim.derived.caps.scrap).toBeCloseTo(200 + 300 * 1.35, 6);
  });
});

describe("morale (GDD Sections 7 and 9)", () => {
  it("applies crowding, Warm Heart and Glum", () => {
    const { sim, s } = fresh();
    // 6 people, 4 beds: −10 for everyone.
    expect(sim.derived.crowdingPenalty).toBe(10);
    const m = sim.derived.morale;
    expect(m.get(founder(s, "ana").id)).toBe(60);
    expect(m.get(founder(s, "rosa").id)).toBe(65); // works beside Mira (Warm Heart)
    expect(m.get(founder(s, "kit").id)).toBe(55); // works beside Joss (Glum)
  });

  it("uses the four bands for work output", () => {
    const { sim, s } = fresh();
    const mira = founder(s, "mira");
    const rosa = founder(s, "rosa");
    mira.moraleBase = 95; // 85 effective: Inspired +15%
    rosa.moraleBase = 30; // 25 effective: Low −30%
    sim.command({ type: "assign", dweller: mira.id, room: mira.job });
    expect(sim.derived.produced.food).toBeCloseTo(3 * 1.5 * 1.15 + 3 * 0.7, 6);
  });

  it("stops work in despair until morale recovers past 20", () => {
    const { sim, s } = fresh();
    const rosa = founder(s, "rosa");
    rosa.moraleBase = 15; // 10 effective (with Mira's +5)
    sim.step();
    expect(rosa.despair).toBe(true);
    rosa.moraleBase = 28; // 23: recovered past 20
    runMinutes(sim, 0.1);
    expect(rosa.despair).toBe(false);
  });

  it("loses 2 morale a minute while food or water is at zero, and gains 2 when stores are over half full", () => {
    const { sim, s } = fresh();
    s.resources.water = 0;
    for (const d of s.dwellers) if (d.job === roomOf(s, "water").id) d.job = null;
    sim.command({ type: "assign", dweller: founder(s, "mira").id, room: founder(s, "mira").job });
    runMinutes(sim, 2);
    expect(founder(s, "kit").moraleBase).toBeCloseTo(66, 0);

    const happy = fresh(2);
    happy.s.resources.food = 140;
    happy.s.resources.water = 140;
    happy.s.dwellers.forEach((d) => (d.moraleBase = 60));
    runMinutes(happy.sim, 2);
    expect(founder(happy.s, "ana").moraleBase).toBeCloseTo(64, 0);
    runMinutes(happy.sim, 10);
    expect(founder(happy.s, "ana").moraleBase).toBeLessThanOrEqual(70);
  });
});

describe("soft shortages (GDD Section 7)", () => {
  it("slows work by 25% at zero food or water and makes the weakest ill after 3 minutes", () => {
    const { sim, s } = fresh();
    for (const d of s.dwellers) if (d.job === roomOf(s, "water").id) d.job = null;
    s.resources.water = 0;
    sim.command({ type: "assign", dweller: founder(s, "mira").id, room: founder(s, "mira").job });
    expect(sim.derived.produced.food).toBeCloseTo(7.5 * 0.75, 6);
    runMinutes(sim, 2.9);
    expect(s.stats.illnesses).toBe(0);
    runMinutes(sim, 0.2);
    expect(s.stats.illnesses).toBe(1);
    const sick = s.dwellers.filter((d) => d.sickness > 0);
    expect(sick.map((d) => d.firstName)).toEqual(["Kit"]); // lowest morale (beside Glum Joss)
    // Nobody dies of hunger.
    runMinutes(sim, 30);
    expect(s.stats.passings + s.stats.lostToStorm).toBeLessThanOrEqual(1); // only Rosa's old age is possible
  });
});

describe("morale resting level (M1 assumption)", () => {
  it("lets boosts above 70 fade by 1 a minute", () => {
    const { sim, s } = fresh();
    const ana = founder(s, "ana");
    ana.moraleBase = 85;
    runMinutes(sim, 5);
    expect(ana.moraleBase).toBeCloseTo(80, 0);
    runMinutes(sim, 20);
    expect(ana.moraleBase).toBe(70);
  });
});
