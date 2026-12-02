import { describe, expect, it } from "vitest";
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
    expect(s.resources.scrap).toBe(60 - 41); // the 2nd Quarters costs 30 × 1.35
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

  it("digs floor 3 for 75 scrap (25 × floor number), deeper floors cost progressively more", () => {
    const { sim, s } = fresh();
    s.resources.scrap = 150;
    expect(sim.command({ type: "dig" }).ok).toBe(true);
    expect(s.floors).toBe(3);
    expect(s.resources.scrap).toBe(75);
    expect(sim.command({ type: "dig" })).toEqual({ ok: false, reason: "notEnoughScrap" }); // floor 4: 100 × 1.3 = 130
  });

  it("upgrades cost 1.8× the previous cost, give ×1.35 output, add a slot up to level 3, and stop at level 10", () => {
    const { sim, s } = fresh();
    s.resources.scrap = 200;
    const hydro = roomOf(s, "hydroponics");
    expect(sim.command({ type: "upgrade", room: hydro.id }).ok).toBe(true);
    expect(s.resources.scrap).toBe(200 - 72); // 40 × 1.8
    runMinutes(sim, 0.52);
    expect(hydro.level).toBe(2);
    expect(sim.derived.produced.food).toBeCloseTo(7.5 * 1.35, 6);
    expect(sim.command({ type: "assign", dweller: founder(s, "kit").id, room: hydro.id }).ok).toBe(true);
    for (let l = 2; l < 10; l++) {
      s.resources.scrap = 200;
      s.rooms.find((r) => r.id === hydro.id)!.level = l;
      hydro.buildTicks = 0;
    }
    hydro.level = 10;
    expect(sim.command({ type: "upgrade", room: hydro.id })).toEqual({ ok: false, reason: "maxLevel" });
  });

  it("makes each extra room of a type cost 35% more", () => {
    const { sim, s } = fresh();
    s.resources.scrap = 200;
    sim.command({ type: "build", room: "quarters", floor: 1, col: 2 }); // 2nd Quarters: 30 × 1.35 = 41
    expect(s.resources.scrap).toBe(200 - 41);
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
    s.rooms.push({ id: 900, type: "commons", floor: 1, col: 2, level: 1, buildTicks: 0, charge: 0 });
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

