import { describe, expect, it } from "vitest";
import { Simulation } from "../../src/sim/simulation";
import type { SimState } from "../../src/sim/state";
import { fresh, founder, roomOf, runMinutes } from "./helpers";

describe("the opening, as simulated (GDD Section 3)", () => {
  it("starts with Ana and Theo as a couple, expecting at 0:52, with the reveal at 1:37", () => {
    const { sim, s } = fresh(1, { opening: true });
    expect(founder(s, "ana").partner).toBe(founder(s, "theo").id);
    runMinutes(sim, 51 / 60);
    expect(s.pregnancies).toHaveLength(0);
    runMinutes(sim, 2 / 60);
    expect(s.pregnancies).toHaveLength(1);
    runMinutes(sim, 44 / 60);
    expect(s.stats.births).toBe(1);
    const iris = s.dwellers.at(-1)!;
    expect(iris.traits).toEqual(["steadyHands", "scholar", "spark"]); // the only scripted Gift
    expect(iris.firstName).toBe("Iris");
    expect(s.stats.firstBirthTick! / 600).toBeCloseTo(1.62, 1);
  });

  it("doesn't replay the script for runs started later (debug year jumps)", () => {
    const later = Simulation.create(1, 5000);
    expect((later.state as SimState).openingPregnancyTick).toBeNull();
  });
});

describe("homes", () => {
  it("lets a dweller move to quarters with a free bed, and refuses full or wrong rooms", () => {
    const { sim, s } = fresh();
    const kit = founder(s, "kit");
    const quarters = roomOf(s, "quarters");
    expect(sim.command({ type: "moveHome", dweller: kit.id, room: quarters.id })).toEqual({ ok: false, reason: "noBeds" });
    expect(sim.command({ type: "moveHome", dweller: kit.id, room: roomOf(s, "water").id })).toEqual({ ok: false, reason: "notQuarters" });
    s.rooms.push({ id: 700, type: "quarters", floor: 1, col: 2, level: 1, buildTicks: 0, charge: 0 });
    expect(sim.command({ type: "moveHome", dweller: kit.id, room: 700 }).ok).toBe(true);
    runMinutes(sim, 0.1);
    expect(kit.home).toBe(700);
  });
});

