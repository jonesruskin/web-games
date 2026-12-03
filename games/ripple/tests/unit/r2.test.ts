import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { THIMBLE } from "../../src/content/islands";
import { QUESTS } from "../../src/content/quests";
import { BASE_MODS } from "../../src/content/upgrades";
import { protects, siteOk, upgradeProblem } from "../../src/sim/commands";
import { parseIsland } from "../../src/sim/island";
import { questProgress } from "../../src/sim/quests";
import { Sim } from "../../src/sim/sim";
import { addBuilding } from "../../src/sim/state";
import type { BuildingKind } from "../../src/sim/types";
import { blightRisk, buildingAt, foresight, houseBeds, stormTiles, workSpeed } from "../../src/sim/world";
import { decide } from "../../tools/balance/bot";

const island = parseIsland(THIMBLE);
const TPY = BALANCE.time.ticksPerYear;
const startOf = (year: number) => (year - BALANCE.time.startYear) * TPY;

/** Two free neighbouring plots where `kind` may stand, away from the dock. */
function adjacentPlots(sim: Sim, kind: BuildingKind): [number, number] {
  const free = (t: number) => siteOk(island, kind, t) && (sim.state.tileBuilding[t] ?? -1) < 0 && island.grid.distance(t, island.dock) > 2;
  for (let a = 0; a < island.grid.size; a++) {
    if (!free(a)) continue;
    const b = island.grid.neighbors[a]?.find(free);
    if (b !== undefined) return [a, b];
  }
  throw new Error(`no plots for ${kind}`);
}

/** Jump to just before a year starts, then run `ticks` ticks into it. */
function runInto(sim: Sim, year: number, ticks: number): void {
  sim.state.tick = startOf(year) - 1;
  for (let i = 0; i <= ticks; i++) sim.step();
}

describe("R2 disasters have counterplay", () => {
  it("a fire spreads through a crowded street, but a well nearby stops it before it starts", () => {
    const fireYear = [...island.fireYears][0] ?? 0;
    const burning = new Sim(island, BASE_MODS, 5);
    const [a, b] = adjacentPlots(burning, "house");
    addBuilding(burning.state, "house", a, true, 0, 0);
    addBuilding(burning.state, "house", b, true, 0, 0);
    runInto(burning, fireYear, TPY - 1);
    expect(burning.state.losses[`fire:${fireYear}`]).toBeGreaterThan(0);

    const safe = new Sim(island, BASE_MODS, 5);
    addBuilding(safe.state, "house", a, true, 0, 0);
    addBuilding(safe.state, "house", b, true, 0, 0);
    const well = island.grid.neighbors[a]?.find((t) => t !== b && siteOk(island, "well", t) && (safe.state.tileBuilding[t] ?? -1) < 0);
    if (well === undefined) throw new Error("no well plot");
    addBuilding(safe.state, "well", well, true, 0, 0);
    runInto(safe, fireYear, TPY - 1);
    expect(safe.state.losses[`fire:${fireYear}`]).toBe(0);
  });

  it("blight strikes farms that touch, and spares a farm on its own", () => {
    const year = [...island.blightYears][0] ?? 0;
    const sim = new Sim(island, BASE_MODS, 5);
    const [a, b] = adjacentPlots(sim, "farm");
    const fa = addBuilding(sim.state, "farm", a, true, 0, 0);
    const fb = addBuilding(sim.state, "farm", b, true, 0, 0);
    const far = Array.from({ length: island.grid.size }, (_, i) => i).find(
      (t) => siteOk(island, "farm", t) && (sim.state.tileBuilding[t] ?? -1) < 0 && island.grid.distance(t, a) > 3 && island.grid.distance(t, b) > 3,
    );
    if (far === undefined) throw new Error("no lone plot");
    const lone = addBuilding(sim.state, "farm", far, true, 0, 0);
    expect(blightRisk(island, sim.state, lone)).toBe(false);
    runInto(sim, year, BALANCE.blights.tick);
    expect(fa.blight && fb.blight).toBe(true);
    expect(lone.blight).toBe(false);
    expect(sim.state.losses[`blight:${year}`]).toBe(2);
  });

  it("a sea wall shelters the coast around it from storms", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    const exposed = stormTiles(island, sim.state);
    const wallTile = exposed.find((t) => siteOk(island, "seawall", t) && (sim.state.tileBuilding[t] ?? -1) < 0);
    if (wallTile === undefined) throw new Error("no sea wall plot");
    addBuilding(sim.state, "seawall", wallTile, true, 0, 0);
    const after = stormTiles(island, sim.state);
    expect(after.length).toBeLessThan(exposed.length);
    expect(after).not.toContain(wallTile);
  });

  it("the build menu counts what a defence would protect", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    const [a, b] = adjacentPlots(sim, "house");
    expect(protects(island, sim.state, "well", b)).toBe(0);
    addBuilding(sim.state, "house", a, true, 0, 0);
    expect(protects(island, sim.state, "well", b)).toBe(1);
  });
});

describe("R2 town life", () => {
  it("a cottage becomes a townhouse with twice the beds, once the Town era opens", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    const [a] = adjacentPlots(sim, "house");
    const house = addBuilding(sim.state, "house", a, true, 0, 0);
    sim.state.resources.wood = 100;
    sim.state.resources.stone = 100;
    expect(upgradeProblem(sim.state, a)).toBe("era");
    sim.state.era = 3;
    expect(sim.upgrade(a)).toBe(true);
    expect(house.level).toBe(2);
    expect(houseBeds(house)).toBe(2 * houseBeds({ ...house, level: 1 }));
    expect(sim.upgrade(a)).toBe(false);
  });

  it("a finished clock tower grants a rewind charge once and extends foresight", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    const before = foresight(sim.state);
    const charges = sim.charges;
    const [a] = adjacentPlots(sim, "clocktower");
    const site = addBuilding(sim.state, "clocktower", a, false, 0, 1);
    site.built = true;
    sim.state.events.push({ kind: "built", tile: a, building: "clocktower" });
    sim.step();
    sim.state.events.push({ kind: "built", tile: a, building: "clocktower" });
    sim.step();
    expect(sim.charges).toBe(charges + BALANCE.clocktower.charges);
    expect(foresight(sim.state)).toBe(before + BALANCE.clocktower.foresight);
  });

  it("tools and a school make every job faster", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    expect(workSpeed(sim.state)).toBe(1);
    sim.state.resources.tools = 5;
    expect(workSpeed(sim.state)).toBeCloseTo(BALANCE.economy.toolSpeed);
  });

  it("a guided village runs its production chains: bread, tools, gold and the Wonder's era", () => {
    const sim = new Sim(island, BASE_MODS, 11);
    let baked = 0;
    while (!sim.state.ended) {
      if (sim.tick % 10 === 0) decide(sim, "steady");
      sim.step();
      for (const e of sim.drain()) if (e.kind === "gain" && e.resource === "food" && e.amount === BALANCE.economy.bakeOut) baked++;
    }
    expect(sim.state.era).toBe(BALANCE.eras.length - 1);
    expect(baked).toBeGreaterThan(0);
    expect(sim.state.resources.tools).toBeGreaterThan(0);
    expect(sim.state.resources.gold).toBeGreaterThan(0);
  });
});

describe("R2 paradox", () => {
  it("a letter's writer is erased when their family leaves, and returns when the past is fixed", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    const letter = QUESTS.find((q) => q.goal.kind === "build" && q.from.family === "hale");
    if (!letter) throw new Error("no Hale letter");
    expect(questProgress(island, sim.state, letter).erased).toBeUndefined();
    const saved = sim.state.villagers;
    sim.state.villagers = saved.filter((v) => v.family !== "hale");
    sim.state.departures[1910] = ["hale"];
    const p = questProgress(island, sim.state, letter);
    expect(p.failed).toBe(true);
    expect(p.erased).toBe(1910);
    sim.state.villagers = saved;
    expect(questProgress(island, sim.state, letter).erased).toBeUndefined();
  });
});

describe("R2 buildings stand where they belong", () => {
  it("every shore building only goes on the shore", () => {
    const sim = new Sim(island, BASE_MODS, 5);
    for (const kind of ["harbour", "lighthouse", "seawall"] as const) {
      for (let t = 0; t < island.grid.size; t++) if (siteOk(island, kind, t)) expect(island.shore[t], `${kind} ${t}`).toBe(1);
    }
    expect(buildingAt(sim.state, island.dock)?.kind).toBe("dock");
  });
});
