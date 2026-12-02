import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { comboMultiplier } from "../../src/sim/rush";
import { fresh, founder, roomOf, runMinutes } from "./helpers";

describe("rush tapping (GDD Section 23)", () => {
  it("pays out a quarter-minute of the room's output per tap", () => {
    const { sim, s } = fresh();
    const hydro = roomOf(s, "hydroponics");
    const before = s.resources.food;
    const res = sim.command({ type: "rush", room: hydro.id });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.gain?.resource).toBe("food");
    expect(res.gain?.amount).toBeCloseTo(7.5 * BALANCE.rush.yieldMinutes, 6);
    expect(s.resources.food).toBeCloseTo(before + 7.5 * BALANCE.rush.yieldMinutes, 6);
    expect(hydro.charge).toBeCloseTo(BALANCE.rush.maxCharges - 1, 6);
  });

  it("builds a combo for quick taps, capped at ×2", () => {
    const { sim, s } = fresh();
    const hydro = roomOf(s, "hydroponics");
    const water = roomOf(s, "water");
    const gains: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = sim.command({ type: "rush", room: i % 2 ? hydro.id : water.id });
      if (r.ok && r.gain) gains.push(r.gain.combo);
      sim.step();
    }
    expect(gains).toEqual([0, 1, 2, 3, 4, 5]);
    expect(comboMultiplier(100)).toBe(BALANCE.rush.comboMax);
    // A pause resets the combo.
    runMinutes(sim, 0.05);
    const r = sim.command({ type: "rush", room: water.id });
    expect(r.ok && r.gain?.combo).toBe(0);
  });

  it("runs out of charges, then refills them over time", () => {
    const { sim, s } = fresh();
    const hydro = roomOf(s, "hydroponics");
    for (let i = 0; i < BALANCE.rush.maxCharges; i++) expect(sim.command({ type: "rush", room: hydro.id }).ok).toBe(true);
    expect(sim.command({ type: "rush", room: hydro.id })).toEqual({ ok: false, reason: "noCharge" });
    runMinutes(sim, BALANCE.rush.rechargeSeconds / 60 + 0.01);
    expect(sim.command({ type: "rush", room: hydro.id }).ok).toBe(true);
  });

  it("only works in staffed production rooms", () => {
    const { sim, s } = fresh();
    expect(sim.command({ type: "rush", room: roomOf(s, "generator").id })).toEqual({ ok: false, reason: "cantRush" });
    expect(sim.command({ type: "rush", room: roomOf(s, "quarters").id })).toEqual({ ok: false, reason: "cantRush" });
    for (const d of s.dwellers) if (d.job === roomOf(s, "water").id) d.job = null;
    sim.command({ type: "assign", dweller: founder(s, "mira").id, room: founder(s, "mira").job });
    expect(sim.command({ type: "rush", room: roomOf(s, "water").id })).toEqual({ ok: false, reason: "nobodyWorking" });
  });

  it("never overfills a store past its cap", () => {
    const { sim, s } = fresh();
    s.resources.food = BALANCE.economy.baseCaps.food - 0.5;
    const r = sim.command({ type: "rush", room: roomOf(s, "hydroponics").id });
    expect(r.ok && r.gain?.amount).toBeCloseTo(0.5, 6);
    expect(s.resources.food).toBe(BALANCE.economy.baseCaps.food);
  });
});
