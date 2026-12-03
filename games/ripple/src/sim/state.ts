import { BALANCE } from "../content/balance";
import type { Island } from "./island";
import { treeGround } from "./island";
import { Terrain, TreeState, type Building, type Flood, type Resources, type RunMods, type SimEvent, type Villager } from "./types";

/** A random source (the run's seeded generator). */
export interface Random {
  next(): number;
}

/**
 * The whole state of one run. Plain data (arrays and objects of numbers and strings), so a
 * snapshot is a deep copy and a save is JSON.
 */
export interface SimState {
  tick: number;
  readonly mods: RunMods;
  resources: Resources;
  happiness: number;
  era: number;
  /** Tree places: `slots` per tile. */
  treeState: number[];
  /** Tree age in steps. */
  treeAge: number[];
  /** Falling or stump time left, in steps. */
  treeTimer: number[];
  /** Villager id that has claimed the tree place (to fell or plant), or -1. */
  treeClaim: number[];
  buildings: Building[];
  /** Building id on each tile, or -1. */
  tileBuilding: number[];
  villagers: Villager[];
  nextId: number;
  /** Footpath wear per tile. */
  wear: number[];
  flood: Flood | null;
  /** Index of the next newcomer family in the island's list. */
  nextFamily: number;
  /** Quests done (ids) and the Chrono energy they earned. */
  questsDone: string[];
  questChrono: number;
  /** Buildings lost to each year's flood, and families who left, by year. */
  floodLosses: Record<string, number>;
  departures: Record<string, string[]>;
  /** Most people the island has held. */
  peakPeople: number;
  ended: null | "finished" | "collapse";
  /** Events since the last drain (not part of snapshots). */
  events: SimEvent[];
}

export function slotIndex(tile: number, slot: number): number {
  return tile * BALANCE.trees.slots + slot;
}

export function yearOf(state: SimState): number {
  return BALANCE.time.startYear + Math.floor(state.tick / BALANCE.time.ticksPerYear);
}

/** Fraction of the current year gone, 0..1. */
export function yearFraction(state: SimState): number {
  return (state.tick % BALANCE.time.ticksPerYear) / BALANCE.time.ticksPerYear;
}

export function people(state: SimState): number {
  return state.villagers.filter((v) => v.phase !== "leave").length;
}

export function familiesPresent(state: SimState): string[] {
  const set = new Set<string>();
  for (const v of state.villagers) if (v.phase !== "leave") set.add(v.family);
  return [...set].sort();
}

export function builtCount(state: SimState, kind: string): number {
  return state.buildings.filter((b) => b.kind === kind && b.built && b.ruin === 0).length;
}

export function newVillager(state: SimState, family: string, age: number, tile: number, home: number): Villager {
  const v: Villager = {
    id: state.nextId++,
    family,
    age,
    home,
    job: -1,
    phase: "idle",
    at: tile,
    next: tile,
    t: 0,
    path: [],
    goalTile: -1,
    goalSlot: -1,
    carry: null,
    carryAmount: 0,
    timer: 0,
  };
  state.villagers.push(v);
  return v;
}

export function addBuilding(state: SimState, kind: Building["kind"], tile: number, built: boolean, hauls: number, work: number): Building {
  const b: Building = { id: state.nextId++, kind, tile, built, hauls, work, workers: [], growth: 0, ruin: 0 };
  state.buildings.push(b);
  state.tileBuilding[tile] = b.id;
  return b;
}

/** A fresh run: the founding family lands at the dock in the first year. */
export function createState(island: Island, mods: RunMods, rng: Random): SimState {
  const { grid } = island;
  const { slots } = BALANCE.trees;
  const ticksPerYear = BALANCE.time.ticksPerYear;
  const n = grid.size * slots;
  const state: SimState = {
    tick: 0,
    mods,
    resources: { wood: BALANCE.start.wood + mods.startWood, food: BALANCE.start.food + mods.startFood, stone: BALANCE.start.stone },
    happiness: BALANCE.people.happinessStart,
    era: 1,
    treeState: new Array<number>(n).fill(TreeState.None),
    treeAge: new Array<number>(n).fill(0),
    treeTimer: new Array<number>(n).fill(0),
    treeClaim: new Array<number>(n).fill(-1),
    buildings: [],
    tileBuilding: new Array<number>(grid.size).fill(-1),
    villagers: [],
    nextId: 1,
    wear: new Array<number>(grid.size).fill(0),
    flood: null,
    nextFamily: 1,
    questsDone: [],
    questChrono: 0,
    floodLosses: {},
    departures: {},
    peakPeople: 0,
    ended: null,
    events: [],
  };
  for (let i = 0; i < grid.size; i++) {
    if (!treeGround(island, i)) continue;
    const forest = island.initial.terrain[i] === Terrain.Forest;
    for (let s = 0; s < slots; s++) {
      if (!forest && (s > 0 || rng.next() >= BALANCE.start.meadowTreeChance)) continue;
      const k = slotIndex(i, s);
      state.treeState[k] = TreeState.Alive;
      state.treeAge[k] = Math.round((BALANCE.start.forestAge + rng.next() * BALANCE.start.ageSpread) * ticksPerYear);
    }
  }
  addBuilding(state, "dock", island.dock, true, 0, 0);
  const founders = island.def.families[0] ?? "hale";
  const { adults, children } = BALANCE.start;
  for (let a = 0; a < adults; a++) newVillager(state, founders, BALANCE.villagers.adultAgeMin + rng.next() * BALANCE.villagers.adultAgeSpread, island.dock, -1);
  for (let c = 0; c < children; c++) newVillager(state, founders, rng.next() * BALANCE.villagers.workAge, island.dock, -1);
  state.peakPeople = people(state);
  return state;
}

/** Deep copy, for snapshots and saves. */
export function cloneState(state: SimState): SimState {
  const copy = JSON.parse(JSON.stringify({ ...state, events: [] })) as SimState;
  return copy;
}
