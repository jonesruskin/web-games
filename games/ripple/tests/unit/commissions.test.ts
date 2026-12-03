import { describe, expect, it } from "vitest";
import { COMMISSIONS } from "../../src/content/commissions";
import { ISLANDS } from "../../src/content/islands";
import en from "../../src/content/locale/en.json";
import { judge } from "../../src/sim/commission";
import { computeHistory } from "../../src/sim/history";
import { computeLedger } from "../../src/sim/ledger";
import type { Nudge } from "../../src/sim/types";
import { parseIsland } from "../../src/sim/world";
import { solves } from "../../tools/solver/search";

/** One known solution per commission, found with the solver (tools/solver). */
const SOLUTIONS: Record<string, Nudge[]> = {
  "thimble-hale": [{ verb: "plant", year: 1905, tile: 49 }],
  "thimble-tamsin": [{ verb: "plant", year: 1910, tile: 32 }],
  "thimble-pell": [{ verb: "plant", year: 1900, tile: 48 }],
};

describe.each(COMMISSIONS.map((c) => [c.id, c] as const))("commission %s", (id, def) => {
  const islandDef = ISLANDS[def.island];
  if (!islandDef) throw new Error(`unknown island ${def.island}`);
  const island = parseIsland(islandDef);
  const baseline = computeHistory(island);

  it("is not complete if the player does nothing", () => {
    expect(judge(def, baseline).complete).toBe(false);
  });

  it("can be completed within its charges and par", () => {
    const solution = SOLUTIONS[id];
    expect(solution, "add a known solution").toBeDefined();
    expect(solution!.length).toBeLessThanOrEqual(def.par);
    expect(solution!.length).toBeLessThanOrEqual(def.charges);
    expect(solves(island, def, solution!)).toBe(true);
  });

  it("has its letter, hint and names in English", () => {
    for (const key of [`letter.${id}`, `hint.${id}`, `person.${def.from.name}`, `family.${def.from.family}`, `island.${def.island}`]) {
      expect(en, key).toHaveProperty([key]);
    }
  });

  it("tells the solution's story in the ledger, starting with the nudge", () => {
    const nudged = computeHistory(island, SOLUTIONS[id]);
    const ledger = computeLedger(baseline, nudged, def.from.family);
    expect(ledger.length).toBeGreaterThan(1);
    expect(ledger[0]?.kind).toBe(SOLUTIONS[id]![0]!.verb);
    expect(ledger.some((e) => e.kind === "stays" && e.change === "new")).toBe(true);
    for (const e of ledger) expect(en, `ledger.${e.change}.${e.kind}`).toHaveProperty([`ledger.${e.change}.${e.kind}`]);
  });
});
