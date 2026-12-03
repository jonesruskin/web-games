import { describe, expect, it } from "vitest";
import { THIMBLE } from "../../src/content/islands";
import { BASE_MODS } from "../../src/content/upgrades";
import { emptySave, isRippleSave, saveMigrator, type RippleSave } from "../../src/platform/save-schema";
import { parseIsland } from "../../src/sim/island";
import { Sim } from "../../src/sim/sim";

describe("save schema", () => {
  it("accepts an empty save and one with a run in progress", () => {
    expect(isRippleSave(emptySave())).toBe(true);
    const sim = new Sim(parseIsland(THIMBLE), BASE_MODS, 7);
    for (let i = 0; i < 100; i++) sim.step();
    const save: RippleSave = { ...emptySave(), run: { seed: 7, island: "thimble", ...sim.serialize(), echoes: [], rewinds: 0, adCharge: false } };
    expect(isRippleSave(JSON.parse(JSON.stringify(save)))).toBe(true);
  });

  it("rejects broken data", () => {
    const meta = emptySave().meta;
    for (const bad of [null, 3, { meta: { ...meta, chrono: -1 }, run: null }, { meta: { ...meta, upgrades: [] }, run: null }, { meta, run: { seed: 1 } }, { meta }]) {
      expect(isRippleSave(bad)).toBe(false);
    }
  });

  it("is at version 4 and turns an old letter-puzzle save into a fresh one", () => {
    expect(saveMigrator.currentVersion).toBe(4);
    const old = { version: 1, savedAt: 0, data: { current: 2, letters: { "thimble-hale": { nudges: 1, stars: 2 } } } };
    expect(saveMigrator.migrate(old).data).toEqual(emptySave());
  });

  it("an R1 save keeps its Chrono and upgrades, gains an empty Chronicle and restarts the run", () => {
    const meta = { chrono: 77, upgrades: { watch: 2 }, bestLegacy: 1500, runs: 4, muted: true, tutorialDone: true };
    const r1 = { version: 2, savedAt: 0, data: { meta, run: { seed: 1 } } };
    const out = saveMigrator.migrate(r1).data;
    expect(out.meta.chrono).toBe(77);
    expect(out.meta.upgrades).toEqual({ watch: 2 });
    expect(out.meta.bestLegacy).toBe(1500);
    expect(out.meta.runs).toBe(4);
    expect(out.meta.chronicle).toEqual([]);
    expect(out.run).toBeNull();
    expect(isRippleSave(out)).toBe(true);
  });
});
