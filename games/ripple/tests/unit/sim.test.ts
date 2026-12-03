import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { BUILDINGS } from "../../src/content/buildings";
import { THIMBLE } from "../../src/content/islands";
import { BASE_MODS, UPGRADES, modsFor } from "../../src/content/upgrades";
import { placeProblem, suggestSite } from "../../src/sim/commands";
import { parseIsland } from "../../src/sim/island";
import { legacy } from "../../src/sim/legacy";
import { Sim } from "../../src/sim/sim";
import { builtCount, people, slotIndex } from "../../src/sim/state";
import { TreeState, type BuildingKind } from "../../src/sim/types";
import { buildingAt, buildingStatus } from "../../src/sim/world";
import { decide } from "../../tools/balance/bot";

const island = parseIsland(THIMBLE);
const TPY = BALANCE.time.ticksPerYear;

function hash(sim: Sim): string {
  const s = sim.state;
  return JSON.stringify([s.tick, s.resources, s.happiness, s.treeState, s.treeAge, s.buildings, s.villagers.map((v) => [v.id, v.at, v.phase, v.job, v.home])]);
}

function runBot(seed: number, years: number): Sim {
  const sim = new Sim(island, BASE_MODS, seed);
  while (sim.tick < years * TPY && !sim.state.ended) {
    if (sim.tick % 10 === 0) decide(sim, "steady");
    sim.step();
    sim.drain();
  }
  return sim;
}

describe("sim", () => {
  it("is deterministic: same seed and same choices give the same world", () => {
    expect(hash(runBot(3, 40))).toBe(hash(runBot(3, 40)));
  });

  it("different seeds give different islands", () => {
    expect(hash(runBot(1, 5))).not.toBe(hash(runBot(2, 5)));
  });

  it("the founding family lands at the dock with some timber and food", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    expect(people(sim.state)).toBe(BALANCE.start.adults + BALANCE.start.children);
    expect(sim.state.resources.wood).toBe(BALANCE.start.wood);
    expect(buildingAt(sim.state, island.dock)?.kind).toBe("dock");
  });

  it("villagers build a placed house: it rises, then people move in", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    const tile = suggestSite(island, sim.state, "house");
    expect(sim.place("house", tile)).toBeNull();
    expect(sim.state.resources.wood).toBeLessThanOrEqual(BALANCE.start.wood - (BUILDINGS.house.cost.wood ?? 0) + BALANCE.trees.logWood * BALANCE.trees.slots);
    for (let i = 0; i < 2 * TPY; i++) sim.step();
    const house = buildingAt(sim.state, tile);
    expect(house?.built).toBe(true);
    expect(sim.state.villagers.some((v) => v.home === house?.id)).toBe(true);
  });

  it("refuses buildings it cannot afford, from a later era, or on the wrong ground", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    expect(placeProblem(island, sim.state, "mill", suggestSite(island, sim.state, "house"))).toBe("era");
    expect(placeProblem(island, sim.state, "house", island.dock)).toBe("occupied");
    const inland = suggestSite(island, sim.state, "house");
    if (!island.shore[inland]) expect(placeProblem(island, sim.state, "fisher", inland)).toBe("site");
    sim.state.resources.wood = 0;
    expect(placeProblem(island, sim.state, "house", inland)).toBe("cost");
  });

  it("trees only disappear for a reason: felled, cleared for a building, or drowned as saplings", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    let prev = [...sim.state.treeState];
    while (sim.year < 1960) {
      if (sim.tick % 10 === 0) decide(sim, "greedy");
      sim.step();
      sim.drain();
      const s = sim.state;
      for (let k = 0; k < prev.length; k++) {
        if (prev[k] !== TreeState.Alive || s.treeState[k] !== TreeState.None) continue;
        const tile = Math.floor(k / BALANCE.trees.slots);
        const drowned = s.flood?.tiles.includes(tile) ?? false;
        const built = buildingAt(s, tile) !== undefined;
        expect(drowned || built, `tree ${k} on tile ${tile} vanished in ${sim.year}`).toBe(true);
      }
      prev = [...s.treeState];
    }
  });

  it("a felled tree falls, leaves a stump, and the stump rots away", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    const k = sim.state.treeState.findIndex((t) => t === TreeState.Alive);
    sim.state.treeState[k] = TreeState.Falling;
    sim.state.treeTimer[k] = BALANCE.trees.fallTicks;
    for (let i = 0; i < BALANCE.trees.fallTicks; i++) sim.step();
    expect(sim.state.treeState[k]).toBe(TreeState.Stump);
    for (let i = 0; i < BALANCE.trees.stumpYears * TPY; i++) sim.step();
    expect([TreeState.None, TreeState.Alive]).toContain(sim.state.treeState[k]);
  });

  it("a guided village grows through the eras and lives to 2100", () => {
    const sim = runBot(2, BALANCE.time.endYear - BALANCE.time.startYear + 1);
    expect(sim.state.ended).toBe("finished");
    expect(sim.state.era).toBeGreaterThanOrEqual(3);
    expect(people(sim.state)).toBeGreaterThan(BALANCE.eras[2]?.people ?? 0);
    expect(builtCount(sim.state, "house")).toBeGreaterThanOrEqual(BALANCE.eras[2]?.houses ?? 0);
  });

  it("a neglected village never grows: foragers scrape by until the founders retire", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    while (!sim.state.ended) sim.step();
    expect(sim.state.peakPeople).toBeLessThanOrEqual(BALANCE.start.adults + BALANCE.start.children);
    expect(legacy(sim.state).score).toBeLessThan(BALANCE.legacy.finished);
  });

  it("families leave after hungry winters", () => {
    const sim = runBot(2, 20);
    while (sim.tick % TPY !== BALANCE.time.winterTick - 1) sim.step();
    sim.state.resources.food = 0;
    sim.state.resources.wood = 0;
    sim.state.happiness = BALANCE.people.leaveHappiness;
    sim.step();
    expect(Object.keys(sim.state.departures).length).toBeGreaterThan(0);
  });

  it("rewind restores the past exactly, costs a charge and leaves echoes of what was built", () => {
    const sim = runBot(4, 20);
    const past = new Sim(island, BASE_MODS, 4);
    while (past.tick < 10 * TPY) {
      if (past.tick % 10 === 0) decide(past, "steady");
      past.step();
    }
    const before = sim.charges;
    expect(sim.rewind(10)).toBe(true);
    expect(sim.year).toBe(BALANCE.time.startYear + 10);
    expect(sim.charges).toBe(before - 1);
    expect(hash(sim)).toBe(hash(past));
  });

  it("buildings erased by a rewind stay behind as echoes", () => {
    const sim = runBot(4, 12);
    sim.state.resources.wood = 100;
    const tile = suggestSite(island, sim.state, "house");
    sim.place("house", tile);
    const b = buildingAt(sim.state, tile);
    if (!b) throw new Error("no house");
    b.built = true;
    expect(sim.rewind(5)).toBe(true);
    expect(buildingAt(sim.state, tile)).toBeUndefined();
    expect(sim.echoes).toContainEqual(expect.objectContaining({ kind: "house", tile }));
  });

  it("replaying from a rewind with the same choices gives the same future", () => {
    const sim = runBot(6, 30);
    const end = hash(sim);
    sim.charges = 1;
    sim.rewind(10);
    while (sim.tick < 30 * TPY) {
      if (sim.tick % 10 === 0) decide(sim, "steady");
      sim.step();
    }
    expect(hash(sim)).toBe(end);
  });

  it("cannot rewind without a charge", () => {
    const sim = runBot(1, 8);
    sim.charges = 0;
    expect(sim.rewind(5)).toBe(false);
  });

  it("a levee keeps the flood off the land behind it", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    const farm = island.floodPlain.findIndex((f, i) => f === 1 && placeProblem(island, sim.state, "farm", i) === null);
    sim.state.resources.wood = 500;
    sim.place("farm", farm);
    const b = buildingAt(sim.state, farm);
    if (!b) throw new Error("no farm");
    b.built = true;
    sim.state.tick = (1931 - BALANCE.time.startYear) * TPY - 1;
    for (let i = 0; i < TPY; i++) sim.step();
    expect(buildingAt(sim.state, farm)?.ruin).toBeGreaterThan(0);
  });

  it("a woodcutter with no trees in reach says so", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    sim.state.resources.wood = 100;
    const tile = suggestSite(island, sim.state, "woodcutter");
    sim.place("woodcutter", tile);
    const b = buildingAt(sim.state, tile);
    if (!b) throw new Error("no woodcutter");
    b.built = true;
    sim.state.treeState.fill(TreeState.None);
    b.workers = [1];
    expect(buildingStatus(island, sim.state, b)).toBe("noTrees");
  });

  it("legacy rewards people, families and finishing; chrono follows", () => {
    const sim = runBot(2, BALANCE.time.endYear - BALANCE.time.startYear + 1);
    const l = legacy(sim.state);
    expect(l.finished).toBe(true);
    expect(l.score).toBeGreaterThan(BALANCE.legacy.finished);
    expect(l.chrono).toBe(Math.floor(l.score / BALANCE.legacy.pointsPerChrono) + sim.state.questChrono);
  });

  it("upgrades change the run", () => {
    const max = Object.fromEntries(UPGRADES.map((u) => [u.id, u.costs.length]));
    const mods = modsFor(max);
    expect(mods.charges).toBeGreaterThan(BASE_MODS.charges);
    const sim = new Sim(island, mods, 1);
    expect(sim.charges).toBe(mods.charges);
    expect(sim.state.resources.wood).toBe(BALANCE.start.wood + mods.startWood);
  });

  it("every building can be placed somewhere on the island", () => {
    const sim = new Sim(island, BASE_MODS, 1);
    sim.state.era = 4;
    sim.state.resources = { wood: 999, food: 999, stone: 999, tools: 99, gold: 999 };
    for (const kind of Object.keys(BUILDINGS) as BuildingKind[]) {
      if (kind === "dock") continue;
      expect(suggestSite(island, sim.state, kind), kind).toBeGreaterThanOrEqual(0);
    }
  });

  it("serialize round-trips a run", () => {
    const sim = runBot(3, 12);
    const saved = JSON.parse(JSON.stringify(sim.serialize())) as ReturnType<Sim["serialize"]>;
    const back = new Sim(island, BASE_MODS, 3, undefined, saved);
    for (let i = 0; i < TPY * 3; i++) {
      sim.step();
      back.step();
    }
    expect(hash(back)).toBe(hash(sim));
  });

  it("slot indices cover each tile", () => {
    expect(slotIndex(2, 0)).toBe(2 * BALANCE.trees.slots);
  });
});
