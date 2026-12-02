import { MemoryStorage, SaveManager } from "@studio/platform";
import { describe, expect, it } from "vitest";
import { SAVE_KEY, isSurfaceDaySave, saveMigrator } from "../../src/platform/save-schema";
import { Simulation } from "../../src/sim/simulation";
import { runMinutes } from "./helpers";

describe("Surface Day save schema", () => {
  it("is at version 2 (M1: full simulation state)", () => {
    expect(saveMigrator.currentVersion).toBe(2);
  });

  it("round-trips a busy simulation through storage exactly", () => {
    const storage = new MemoryStorage();
    const saves = new SaveManager({ storage, key: SAVE_KEY, migrator: saveMigrator, clock: () => 1 });
    const sim = Simulation.create(4242);
    runMinutes(sim, 6);
    sim.command({ type: "build", room: "storage", floor: 1, col: 2 });
    runMinutes(sim, 1);
    expect(saves.save(sim.save())).toBe(true);
    const loaded = saves.load();
    expect(loaded.status).toBe("loaded");
    if (loaded.status !== "loaded") return;
    const restored = Simulation.restore(loaded.data);
    expect(restored.save()).toEqual(sim.save());
    // And they keep going identically.
    runMinutes(sim, 5);
    runMinutes(restored, 5);
    expect(restored.save()).toEqual(sim.save());
  });

  it("migrates an M0 (v1) save: same seed, same time, same RNG position", () => {
    const v1 = { version: 1, savedAt: 5, data: { seed: 77, tick: 1234, rng: [1, 2, 3, 4] } };
    const out = saveMigrator.migrate(v1);
    expect(out.version).toBe(2);
    expect(out.data.seed).toBe(77);
    expect(out.data.tick).toBe(1234);
    expect(out.data.rng).toEqual([1, 2, 3, 4]);
    expect(out.data.dwellers).toHaveLength(6);
    expect(isSurfaceDaySave(out.data)).toBe(true);
  });

  it("rejects malformed saves", () => {
    expect(isSurfaceDaySave(null)).toBe(false);
    expect(isSurfaceDaySave({ seed: 1, tick: 1, rng: [1, 2, 3, 4] })).toBe(false); // v1 shape is not v2
    const good = Simulation.create(1).save();
    expect(isSurfaceDaySave(good)).toBe(true);
    expect(isSurfaceDaySave({ ...good, resources: { ...good.resources, food: Number.NaN } })).toBe(false);
    expect(isSurfaceDaySave({ ...good, dwellers: "nope" })).toBe(false);
  });
});
