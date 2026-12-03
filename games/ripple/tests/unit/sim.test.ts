import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { THIMBLE } from "../../src/content/islands";
import { createGrid } from "../../src/sim/hex";
import { computeHistory, snapshotAt, YEARS } from "../../src/sim/history";
import { Building, Terrain, type Nudge } from "../../src/sim/types";
import { canNudge, parseIsland } from "../../src/sim/world";

const island = parseIsland(THIMBLE);
const baseline = computeHistory(island);

function sameSnapshot(a: ReturnType<typeof snapshotAt>, b: ReturnType<typeof snapshotAt>): boolean {
  return (
    a.terrain.join() === b.terrain.join() &&
    a.building.join() === b.building.join() &&
    a.forestAge.join() === b.forestAge.join() &&
    a.families.join() === b.families.join()
  );
}

describe("hex grid", () => {
  it("gives interior tiles six neighbours and edge tiles fewer", () => {
    const g = createGrid(5, 5);
    expect(g.neighbors[2 * 5 + 2]?.length).toBe(6);
    expect(g.neighbors[0]?.length).toBeLessThan(6);
  });

  it("makes neighbourhood symmetric and distance one", () => {
    const g = createGrid(7, 6);
    for (let i = 0; i < g.size; i++) {
      for (const n of g.neighbors[i] ?? []) {
        expect(g.neighbors[n]).toContain(i);
        expect(g.distance(i, n)).toBe(1);
      }
    }
  });
});

describe("Thimble Isle", () => {
  it("parses a river from source to sea, a dock and a boulder", () => {
    expect(island.river.length).toBeGreaterThan(5);
    expect(island.initial.terrain[island.river[0] ?? -1]).toBe(Terrain.River);
    expect(island.initial.building.includes(Building.Dock)).toBe(true);
    expect(island.initial.boulder.includes(1)).toBe(true);
  });
});

describe("history", () => {
  it("records one snapshot per year", () => {
    expect(baseline.snapshots.length).toBe(YEARS);
    expect(baseline.snapshots[0]?.year).toBe(BALANCE.time.startYear);
    expect(baseline.snapshots.at(-1)?.year).toBe(BALANCE.time.endYear);
  });

  it("is deterministic: the same nudges give the same century", () => {
    const nudges: Nudge[] = [{ verb: "plant", year: 1905, tile: 49 }];
    const a = computeHistory(island, nudges);
    const b = computeHistory(island, nudges);
    for (let k = 0; k < YEARS; k++) expect(sameSnapshot(a.snapshots[k]!, b.snapshots[k]!)).toBe(true);
    expect(a.events).toEqual(b.events);
  });

  it("only changes history from the nudge's year onward", () => {
    const year = 1960;
    const s = snapshotAt(baseline, year);
    const tile = [...Array(island.grid.size).keys()].find((t) => canNudge(island, s, { verb: "plant", year, tile: t }));
    expect(tile).toBeDefined();
    const nudged = computeHistory(island, [{ verb: "plant", year, tile: tile! }]);
    for (let y = BALANCE.time.startYear; y < year; y++) expect(sameSnapshot(snapshotAt(baseline, y), snapshotAt(nudged, y))).toBe(true);
    expect(sameSnapshot(snapshotAt(baseline, year), snapshotAt(nudged, year))).toBe(false);
  });

  it("is a living century: settlers come and go, forests change, buildings rise", () => {
    const families = new Set(baseline.snapshots.flatMap((s) => s.families));
    expect(families.size).toBeGreaterThanOrEqual(4);
    const forest = baseline.snapshots.map((s) => s.terrain.filter((t) => t === Terrain.Forest).length);
    expect(Math.max(...forest) - Math.min(...forest)).toBeGreaterThan(3);
    expect(baseline.events.some((e) => e.kind === "mill")).toBe(true);
  });

  it("ignores a nudge that is not allowed on its tile", () => {
    const sea = island.initial.terrain.indexOf(Terrain.Sea);
    const h = computeHistory(island, [{ verb: "plant", year: 1950, tile: sea }]);
    expect(h.applied).toEqual([false]);
  });

  it("computes a whole century within its budget (scrubbing must feel instant)", () => {
    // Warm up the JIT, then take the fastest run: shared CI runners are noisy.
    for (let k = 0; k < 3; k++) computeHistory(island);
    let best = Infinity;
    for (let k = 0; k < 8; k++) {
      const t0 = performance.now();
      computeHistory(island, [{ verb: "plant", year: 1900 + k, tile: 49 }]);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(20);
  });
});
