import { describe, expect, it } from "vitest";
import { tripDose } from "../../src/sim/expeditions";
import { fresh, founder, roomOf, runMinutes } from "./helpers";

describe("building (GDD Section 8)", () => {
  it("unlocks Storage at minute 1 and Commons at minute 2", () => {
    const { sim } = fresh();
    expect(sim.command({ type: "build", room: "storage", floor: 1, col: 2 })).toEqual({ ok: false, reason: "locked" });
    runMinutes(sim, 1);
    expect(sim.command({ type: "build", room: "commons", floor: 1, col: 2 })).toEqual({ ok: false, reason: "locked" });
    expect(sim.command({ type: "build", room: "storage", floor: 1, col: 2 }).ok).toBe(true);
  });

  it("costs scrap, takes 30 seconds, and only fits free cells on dug floors", () => {
    const { sim, s } = fresh();
    expect(sim.command({ type: "build", room: "quarters", floor: 0, col: 0 })).toEqual({ ok: false, reason: "cellTaken" });
    expect(sim.command({ type: "build", room: "quarters", floor: 2, col: 0 })).toEqual({ ok: false, reason: "cellOutOfBounds" });
    const res = sim.command({ type: "build", room: "quarters", floor: 1, col: 2 });
    expect(res.ok).toBe(true);
    expect(s.resources.scrap).toBe(30);
    const room = s.rooms.at(-1)!;
    runMinutes(sim, 0.49);
    expect(room.buildTicks).toBeGreaterThan(0);
    runMinutes(sim, 0.02);
    expect(room.buildTicks).toBe(0);
    expect(sim.derived.crowdingPenalty).toBe(0); // 8 beds now
  });

  it("refuses rooms you can't afford, and a second Airlock", () => {
    const { sim } = fresh();
    runMinutes(sim, 8);
    expect(sim.command({ type: "build", room: "workshop", floor: 1, col: 2 })).toEqual({ ok: false, reason: "notEnoughScrap" });
    expect(sim.command({ type: "build", room: "airlock", floor: 1, col: 2 })).toEqual({ ok: false, reason: "unique" });
  });

  it("digs floor 3 for 120 scrap (40 × floor number)", () => {
    const { sim, s } = fresh();
    s.resources.scrap = 150;
    expect(sim.command({ type: "dig" }).ok).toBe(true);
    expect(s.floors).toBe(3);
    expect(s.resources.scrap).toBe(30);
    expect(sim.command({ type: "dig" })).toEqual({ ok: false, reason: "notEnoughScrap" });
  });

  it("upgrades cost 2.5× the previous cost, give ×1.6 output and a slot, and stop at level 3", () => {
    const { sim, s } = fresh();
    s.resources.scrap = 200;
    const hydro = roomOf(s, "hydroponics");
    expect(sim.command({ type: "upgrade", room: hydro.id }).ok).toBe(true);
    expect(s.resources.scrap).toBe(200 - 100); // 40 × 2.5
    runMinutes(sim, 0.5);
    expect(hydro.level).toBe(2);
    expect(sim.derived.produced.food).toBeCloseTo(7.5 * 1.6, 6);
    // A third worker now fits.
    expect(sim.command({ type: "assign", dweller: founder(s, "kit").id, room: hydro.id }).ok).toBe(true);
    s.resources.scrap = 1000;
    sim.command({ type: "upgrade", room: hydro.id });
    expect(s.resources.scrap).toBe(1000 - 250); // 100 × 2.5
    runMinutes(sim, 0.5);
    expect(sim.command({ type: "upgrade", room: hydro.id })).toEqual({ ok: false, reason: "maxLevel" });
  });

  it("doesn't take jobs in the Airlock (its places are for expeditions)", () => {
    const { sim, s } = fresh();
    expect(sim.command({ type: "assign", dweller: founder(s, "kit").id, room: roomOf(s, "airlock").id })).toEqual({ ok: false, reason: "noWorkersHere" });
  });

  it("keeps rooms to their worker slots", () => {
    const { sim, s } = fresh();
    expect(sim.command({ type: "assign", dweller: founder(s, "kit").id, room: roomOf(s, "hydroponics").id })).toEqual({
      ok: false,
      reason: "roomFull",
    });
    expect(sim.command({ type: "assign", dweller: founder(s, "kit").id, room: roomOf(s, "quarters").id })).toEqual({
      ok: false,
      reason: "noWorkersHere",
    });
  });

  it("hosts a festival in a staffed Commons: 20 food, +15 morale, 3-minute cooldown", () => {
    const { sim, s } = fresh();
    s.rooms.push({ id: 900, type: "commons", floor: 1, col: 2, level: 1, buildTicks: 0 });
    expect(sim.command({ type: "festival" })).toEqual({ ok: false, reason: "noCommons" });
    sim.command({ type: "assign", dweller: founder(s, "theo").id, room: 900 }); // Storyteller: ×1.5
    const before = founder(s, "ana").moraleBase;
    expect(sim.command({ type: "festival" }).ok).toBe(true);
    expect(founder(s, "ana").moraleBase).toBeCloseTo(before + 22.5, 6);
    expect(s.resources.food).toBe(60);
    expect(sim.command({ type: "festival" })).toEqual({ ok: false, reason: "onCooldown" });
    runMinutes(sim, 3);
    expect(sim.command({ type: "festival" }).ok).toBe(true);
  });
});

describe("expeditions, core (GDD Section 10)", () => {
  it("matches the GDD worked example: 200 × 2 × 1 × 1.0 × 1 × 0.1 = 40 dose", () => {
    const { s } = fresh();
    expect(tripDose(200, "ring1", founder(s, "mira"))).toBeCloseTo(40, 6);
    // Pathfinder (30% faster) and Rad-Hardy (−40%) lower it.
    expect(tripDose(200, "ring1", founder(s, "kit"))).toBeCloseTo(40 * 0.7, 6);
  });

  it("only goes out once Ring 1 is open, then returns with scrap after 2 minutes", () => {
    const { sim, s } = fresh();
    const mira = founder(s, "mira");
    expect(sim.command({ type: "expedition", ring: "ring1", members: [mira.id] })).toEqual({ ok: false, reason: "ringClosed" });
    runMinutes(sim, 5.2); // year ≈ 4: dose ≤ 200
    expect(sim.command({ type: "expedition", ring: "ring1", members: [mira.id, founder(s, "ana").id] })).toEqual({
      ok: false,
      reason: "partyTooBig",
    });
    const scrap = s.resources.scrap;
    expect(sim.command({ type: "expedition", ring: "ring1", members: [mira.id] }).ok).toBe(true);
    expect(mira.away).toBe(true);
    runMinutes(sim, 2.01);
    expect(mira.away).toBe(false);
    expect(s.resources.scrap - scrap).toBeGreaterThanOrEqual(20);
    expect(s.resources.scrap - scrap).toBeLessThanOrEqual(30);
    expect(mira.lifetimeDose).toBeGreaterThan(0);
    expect(mira.lifetimeDose).toBeLessThan(50);
    expect(s.stats.firstExpeditionTick).not.toBeNull();
  });
});
