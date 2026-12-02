import { MemoryStorage, SaveManager } from "@studio/platform";
import { describe, expect, it } from "vitest";
import { SAVE_KEY, isSurfaceDaySave, saveMigrator } from "../../src/platform/save-schema";
import { Simulation } from "../../src/sim/simulation";
import { runMinutes } from "./helpers";

describe("Surface Day save schema", () => {
  it("is at version 5 (fun pass B)", () => {
    expect(saveMigrator.currentVersion).toBe(5);
  });

  it("migrates a v4 save: no gift claimed yet, no Quiet Years offer", () => {
    const { lastGiftDay: _l, giftStreak: _g, quietBonus: _q, traitsSeen: _t, ...v4 } = Simulation.create(5).save();
    const out = saveMigrator.migrate({ version: 4, savedAt: 1, data: v4 });
    expect(out.version).toBe(5);
    expect(out.data.lastGiftDay).toBeNull();
    expect(out.data.giftStreak).toBe(0);
    expect(out.data.quietBonus).toBeNull();
    expect(out.data.traitsSeen).toContain("nightOwl");
  });

  it("migrates a v3 save: rooms get charges, missions start, a timed expedition comes home", () => {
    const v4 = Simulation.create(5).save() as unknown as Record<string, unknown> & { rooms: Record<string, unknown>[]; dwellers: Record<string, unknown>[] };
    const { combo: _c, missionsClaimed: _m, sweep: _s, airlockReadyTick: _a, ...v3 } = v4;
    const v3state = { ...v3, rooms: v4.rooms.map(({ charge: _x, ...r }) => r), expedition: { ring: "ring1", members: [1], doseAtDeparture: 200, ticksLeft: 5 }, suits: 2 };
    (v3state.dwellers)[0]!.away = true;
    const out = saveMigrator.migrate({ version: 3, savedAt: 1, data: v3state });
    expect(out.version).toBe(5);
    expect(out.data.rooms.every((r) => r.charge > 0)).toBe(true);
    expect(out.data.missionsClaimed).toEqual([]);
    expect(out.data.dwellers.every((d) => !d.away)).toBe(true);
    expect((out.data as unknown as Record<string, unknown>).expedition).toBeUndefined();
  });

  it("migrates an M1 (v2) save by giving every dweller a face, founders their own", () => {
    const v2state = Simulation.create(5).save() as unknown as { dwellers: Record<string, unknown>[] };
    v2state.dwellers = v2state.dwellers.map(({ look: _l, ...rest }) => rest);
    v2state.dwellers.push({ ...v2state.dwellers[0], id: 999, founderId: null, firstName: "Ada" });
    const out = saveMigrator.migrate({ version: 2, savedAt: 1, data: v2state });
    expect(out.version).toBe(5);
    const mira = out.data.dwellers.find((d) => d.founderId === "mira")!;
    expect(mira.look.hair).toBe("coily");
    const ada = out.data.dwellers.find((d) => d.id === 999)!;
    expect(ada.look).toBeDefined();
    // Stable: migrating again gives the same face.
    const again = saveMigrator.migrate({ version: 2, savedAt: 1, data: v2state });
    expect(again.data.dwellers.find((d) => d.id === 999)!.look).toEqual(ada.look);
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
    expect(out.version).toBe(5);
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
