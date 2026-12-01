import { MemoryStorage, SaveManager } from "@studio/platform";
import { describe, expect, it } from "vitest";
import { SAVE_KEY, isSurfaceDaySave, saveMigrator } from "../../src/platform/save-schema";
import { Simulation } from "../../src/sim/simulation";

describe("Surface Day save schema", () => {
  it("round-trips a simulation through storage", () => {
    const storage = new MemoryStorage();
    const saves = new SaveManager({ storage, key: SAVE_KEY, migrator: saveMigrator, clock: () => 1 });
    const sim = Simulation.create(4242);
    for (let i = 0; i < 1000; i++) sim.step();
    expect(saves.save(sim.save())).toBe(true);
    const loaded = saves.load();
    expect(loaded.status).toBe("loaded");
    if (loaded.status !== "loaded") return;
    expect(Simulation.restore(loaded.data).snapshot()).toEqual(sim.snapshot());
  });

  it("accepts real simulation state from many seeds", () => {
    for (let seed = 0; seed < 200; seed++) {
      const sim = Simulation.create(seed * 2654435761 >>> 0);
      sim.rng.next();
      expect(isSurfaceDaySave(sim.save())).toBe(true);
    }
  });

  it("rejects malformed saves", () => {
    expect(isSurfaceDaySave(null)).toBe(false);
    expect(isSurfaceDaySave({ seed: 1, tick: -1, rng: [1, 2, 3, 4] })).toBe(false);
    expect(isSurfaceDaySave({ seed: 1, tick: 1, rng: [1, 2, 3] })).toBe(false);
    expect(isSurfaceDaySave({ seed: 1, tick: 1, rng: [1, 2, 3, -4] })).toBe(false);
    expect(isSurfaceDaySave({ seed: "1", tick: 1, rng: [1, 2, 3, 4] })).toBe(false);
  });

  it("is at version 1 (M0)", () => {
    expect(saveMigrator.currentVersion).toBe(1);
  });
});
