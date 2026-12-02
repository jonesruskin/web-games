import { Rng } from "@studio/core";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { canReveal, ENTRANCE, isZoneOpen, neighbours, tileDose } from "../../src/sim/expeditions";
import type { SimState, SweepRun } from "../../src/sim/state";
import { fresh, founder, runMinutes } from "./helpers";

const X = BALANCE.expeditions;

function start(seed = 1, zone: "stacks" | "ring1" = "stacks", who = "kit") {
  const f = fresh(seed);
  const kit = founder(f.s, who);
  return { ...f, kit, res: f.sim.command({ type: "sweep", zone, scout: kit.id }) };
}

/** Uncover safe tiles (cheating: the test peeks at the grid) until nothing safe is reachable. */
function searchSafely(sim: ReturnType<typeof fresh>["sim"], s: SimState): number {
  let n = 0;
  for (let guard = 0; guard < 40 && s.sweep; guard++) {
    const run = s.sweep as SweepRun;
    const next = run.tiles.findIndex((t, i) => t.kind === "find" && canReveal(run, i));
    if (next < 0) break;
    sim.command({ type: "reveal", tile: next });
    n++;
  }
  return n;
}

describe("Geiger Sweep (GDD Section 23)", () => {
  it("is open in the Library Stacks from the first minute; Merriwell Town waits for dose 200", () => {
    const { s } = fresh();
    expect(isZoneOpen(s, "stacks")).toBe(true);
    expect(isZoneOpen(s, "ring1")).toBe(false);
  });

  it("starts with the entrance uncovered, the scout away, and hotspots placed away from the door", () => {
    const { s, kit, res } = start();
    expect(res.ok).toBe(true);
    const run = s.sweep as SweepRun;
    expect(run.tiles).toHaveLength(X.cols * X.rows);
    expect(run.tiles[ENTRANCE]?.revealed).toBe(true);
    expect(kit.away).toBe(true);
    expect(run.tiles.filter((t) => t.kind === "hotspot")).toHaveLength(X.zones.stacks.hotspots);
    for (const n of [ENTRANCE, ...neighbours(ENTRANCE, false)]) expect(run.tiles[n]?.kind).toBe("find");
  });

  it("shows how many hotspots are next to each tile", () => {
    const { s } = start(4);
    const run = s.sweep as SweepRun;
    run.tiles.forEach((t, i) => {
      const actual = neighbours(i, true).filter((n) => run.tiles[n]?.kind === "hotspot").length;
      expect(t.near).toBe(actual);
    });
  });

  it("only lets the scout step next to explored ground", () => {
    const { sim, s } = start();
    expect(sim.command({ type: "reveal", tile: 0 })).toEqual({ ok: false, reason: "notReachable" });
    const run = s.sweep as SweepRun;
    const up = ENTRANCE - X.cols;
    expect(canReveal(run, up)).toBe(true);
    expect(sim.command({ type: "reveal", tile: up }).ok).toBe(true);
    expect(sim.command({ type: "reveal", tile: up })).toEqual({ ok: false, reason: "badTile" });
  });

  it("adds dose per step (×Kit's Pathfinder free first step) and loot that is banked on return", () => {
    const { sim, s, kit } = start(2);
    const scrap = s.resources.scrap;
    const steps = searchSafely(sim, s);
    const run = s.sweep as SweepRun;
    const perStep = tileDose(738.5, "stacks", kit);
    expect(steps).toBeGreaterThan(5);
    expect(run.dose).toBeGreaterThan(0);
    expect(run.dose).toBeLessThan(steps * perStep * 1.01); // first step free (Pathfinder)
    const found = run.loot.scrap;
    sim.command({ type: "returnHome" });
    expect(s.sweep).toBeNull();
    expect(kit.away).toBe(false);
    expect(s.resources.scrap).toBe(Math.min(200, scrap + found));
    expect(kit.lifetimeDose).toBeCloseTo(run.dose, 6);
  });

  it("sends a scout home sick past 50 dose, forced back at 100 with a chance of being lost", () => {
    let lost = 0;
    let severe = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { sim, s, kit } = start(seed, "stacks", "mira");
      const run = s.sweep as SweepRun;
      run.dose = 99.5;
      const hot = run.tiles.findIndex((_t, i) => canReveal(run, i));
      const r = sim.command({ type: "reveal", tile: hot });
      expect(r.ok).toBe(true);
      if (r.ok && r.forced) {
        expect(s.sweep).toBeNull();
        if (s.dwellers.some((d) => d.id === kit.id)) {
          expect(kit.sickness).toBeGreaterThan(0);
          severe++;
        } else lost++;
      }
    }
    expect(lost).toBeGreaterThan(3);
    expect(severe).toBeGreaterThan(lost);
  });

  it("makes the scout sick when coming home with 50–99 dose", () => {
    const { sim, s, kit } = start();
    (s.sweep as SweepRun).dose = 60;
    sim.command({ type: "returnHome" });
    expect(kit.sickness).toBeGreaterThan(0);
  });

  it("recharges the airlock's suits between sweeps", () => {
    const { sim, s } = start();
    sim.command({ type: "returnHome" });
    const ana = founder(s, "ana");
    expect(sim.command({ type: "sweep", zone: "stacks", scout: ana.id })).toEqual({ ok: false, reason: "airlockRecharging" });
    runMinutes(sim, X.zones.stacks.rechargeSeconds / 60 + 0.01);
    expect(sim.command({ type: "sweep", zone: "stacks", scout: ana.id }).ok).toBe(true);
  });

  it("is deterministic for a seed", () => {
    const a = start(9).s.sweep;
    const b = start(9).s.sweep;
    expect(a).toEqual(b);
    expect(start(10).s.sweep).not.toEqual(a);
    expect(new Rng(1)).toBeDefined();
  });
});
