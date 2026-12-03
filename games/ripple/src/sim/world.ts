import { BALANCE } from "../content/balance";
import { createGrid, type HexGrid } from "./hex";
import { Channel, noise } from "./noise";
import {
  Building,
  FLOODABLE,
  Terrain,
  type Arrival,
  type HistoryEvent,
  type Household,
  type IslandDef,
  type Nudge,
} from "./types";

const NO_OWNER = -1;
const NOT_RIVER = -1;

/** A parsed island: the fixed facts every history of it shares. */
export interface Island {
  readonly def: IslandDef;
  readonly grid: HexGrid;
  readonly dock: number;
  /** River tiles from source to sea. */
  readonly river: readonly number[];
  /** Position of each tile along the river, or -1. */
  readonly riverIndex: Int16Array;
  readonly floodYears: ReadonlySet<number>;
  readonly arrivalsByYear: ReadonlyMap<number, readonly Arrival[]>;
  /** Starting state (copied for every history). */
  readonly initial: Readonly<TileArrays>;
}

/** Everything about the tiles, as flat arrays indexed by tile. */
export interface TileArrays {
  terrain: Uint8Array;
  forestAge: Uint8Array;
  building: Uint8Array;
  /** Household id living in a house tile, or -1. */
  owner: Int16Array;
  boulder: Uint8Array;
  dam: Uint8Array;
  /** Years in a row beavers have liked this river tile. */
  beaver: Uint8Array;
  /** Years left before a ruin becomes meadow. */
  ruin: Uint8Array;
}

/** A read-only view of the tiles, enough to check whether a nudge can be placed. */
export interface TileView {
  readonly terrain: ArrayLike<number>;
  readonly building: ArrayLike<number>;
  readonly boulder: ArrayLike<number>;
  readonly dam: ArrayLike<number>;
}

export interface WorldState extends TileArrays {
  households: Household[];
}

const MAP_CHARS: Readonly<Record<string, { terrain: Terrain; building?: Building; boulder?: boolean; source?: boolean }>> = {
  "~": { terrain: Terrain.Sea },
  ".": { terrain: Terrain.Meadow },
  f: { terrain: Terrain.Forest },
  k: { terrain: Terrain.Rock },
  s: { terrain: Terrain.Sand },
  r: { terrain: Terrain.River },
  R: { terrain: Terrain.River, source: true },
  D: { terrain: Terrain.Sand, building: Building.Dock },
  o: { terrain: Terrain.Meadow, boulder: true },
};

/** Parse island content into an Island. Throws on malformed maps (caught by content tests). */
export function parseIsland(def: IslandDef): Island {
  const rows = def.map.map((line) => line.trim().split(/\s+/));
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width === 0 || rows.some((r) => r.length !== width)) throw new Error(`Island ${def.id}: rows differ in width`);
  const grid = createGrid(width, height);
  const initial: TileArrays = emptyArrays(grid.size);
  let dock = -1;
  let source = -1;
  rows.forEach((cells, r) => {
    cells.forEach((ch, c) => {
      const i = r * width + c;
      const spec = MAP_CHARS[ch];
      if (!spec) throw new Error(`Island ${def.id}: unknown map character "${ch}" at ${c},${r}`);
      initial.terrain[i] = spec.terrain;
      if (spec.terrain === Terrain.Forest) initial.forestAge[i] = BALANCE.forest.startAge;
      if (spec.building !== undefined) initial.building[i] = spec.building;
      if (spec.boulder) initial.boulder[i] = 1;
      if (spec.building === Building.Dock) {
        if (dock >= 0) throw new Error(`Island ${def.id}: more than one dock`);
        dock = i;
      }
      if (spec.source) {
        if (source >= 0) throw new Error(`Island ${def.id}: more than one river source`);
        source = i;
      }
    });
  });
  if (dock < 0) throw new Error(`Island ${def.id}: no dock`);

  // Walk the river from its source: each tile must have exactly one unvisited river neighbour.
  const river: number[] = [];
  const riverIndex = new Int16Array(grid.size).fill(NOT_RIVER);
  if (source >= 0) {
    let at = source;
    for (;;) {
      riverIndex[at] = river.length;
      river.push(at);
      const next = (grid.neighbors[at] ?? []).filter((n) => initial.terrain[n] === Terrain.River && riverIndex[n] === NOT_RIVER);
      if (next.length > 1) throw new Error(`Island ${def.id}: the river forks at tile ${at}`);
      const n = next[0];
      if (n === undefined) break;
      at = n;
    }
    const riverTiles = initial.terrain.reduce((sum, t) => sum + (t === Terrain.River ? 1 : 0), 0);
    if (riverTiles !== river.length) throw new Error(`Island ${def.id}: river tiles not connected to the source`);
  }

  const arrivalsByYear = new Map<number, Arrival[]>();
  for (const a of def.arrivals) {
    const list = arrivalsByYear.get(a.year) ?? [];
    list.push(a);
    arrivalsByYear.set(a.year, list);
  }
  return { def, grid, dock, river, riverIndex, floodYears: new Set(def.floodYears), arrivalsByYear, initial };
}

function emptyArrays(size: number): TileArrays {
  return {
    terrain: new Uint8Array(size),
    forestAge: new Uint8Array(size),
    building: new Uint8Array(size),
    owner: new Int16Array(size).fill(NO_OWNER),
    boulder: new Uint8Array(size),
    dam: new Uint8Array(size),
    beaver: new Uint8Array(size),
    ruin: new Uint8Array(size),
  };
}

export function createWorld(island: Island): WorldState {
  const s = island.initial;
  return {
    terrain: s.terrain.slice(),
    forestAge: s.forestAge.slice(),
    building: s.building.slice(),
    owner: s.owner.slice(),
    boulder: s.boulder.slice(),
    dam: s.dam.slice(),
    beaver: s.beaver.slice(),
    ruin: s.ruin.slice(),
    households: [],
  };
}

// ---------------------------------------------------------------------------
// Nudges

/** Can a seed be planted here? Open meadow or sand only. */
export function canPlant(view: TileView, tile: number): boolean {
  const t = view.terrain[tile];
  return (t === Terrain.Meadow || t === Terrain.Sand) && view.building[tile] === Building.None && view.boulder[tile] === 0;
}

/** Can a boulder roll onto this tile? Open meadow, sand, or an undammed river (making a dam). */
export function canReceiveBoulder(view: TileView, tile: number): boolean {
  const t = view.terrain[tile];
  if (view.building[tile] !== Building.None || view.boulder[tile] !== 0) return false;
  if (t === Terrain.River) return view.dam[tile] === 0;
  return t === Terrain.Meadow || t === Terrain.Sand;
}

export function canNudge(island: Island, view: TileView, nudge: Nudge): boolean {
  if (nudge.verb === "plant") return canPlant(view, nudge.tile);
  if (view.boulder[nudge.tile] !== 1) return false;
  if (!(island.grid.neighbors[nudge.tile] ?? []).includes(nudge.to)) return false;
  return canReceiveBoulder(view, nudge.to);
}

/** Apply one nudge to the world. Returns false (and changes nothing) if it no longer fits. */
export function applyNudge(island: Island, w: WorldState, nudge: Nudge, events: HistoryEvent[]): boolean {
  if (!canNudge(island, w, nudge)) {
    events.push({ year: nudge.year, kind: "fizzle", tile: nudge.tile });
    return false;
  }
  if (nudge.verb === "plant") {
    w.terrain[nudge.tile] = Terrain.Forest;
    w.forestAge[nudge.tile] = 0;
    events.push({ year: nudge.year, kind: "plant", tile: nudge.tile });
    return true;
  }
  w.boulder[nudge.tile] = 0;
  events.push({ year: nudge.year, kind: "move", tile: nudge.to });
  if (w.terrain[nudge.to] === Terrain.River) buildDam(island, w, nudge.to, nudge.year, events);
  else w.boulder[nudge.to] = 1;
  return true;
}

function buildDam(island: Island, w: WorldState, tile: number, year: number, events: HistoryEvent[]): void {
  w.dam[tile] = 1;
  events.push({ year, kind: "dam", tile });
  // The water backs up: open meadow beside the river just upstream becomes a pond.
  const upstream = island.river[(island.riverIndex[tile] ?? 0) - 1];
  if (upstream === undefined) return;
  for (const n of island.grid.neighbors[upstream] ?? []) {
    if (w.terrain[n] === Terrain.Meadow && w.building[n] === Building.None && w.boulder[n] === 0) w.terrain[n] = Terrain.Pond;
  }
}

// ---------------------------------------------------------------------------
// The yearly step

/** Lowest river position holding a dam (tiles below it are safe from floods). */
function lowestDam(island: Island, w: TileArrays): number {
  for (let k = 0; k < island.river.length; k++) {
    if (w.dam[island.river[k] ?? 0] === 1) return k;
  }
  return Number.POSITIVE_INFINITY;
}

/** Does a flood reach this tile? It must touch the river above every dam. */
export function floodExposed(island: Island, w: TileArrays, tile: number, damAt = lowestDam(island, w)): boolean {
  for (const n of island.grid.neighbors[tile] ?? []) {
    const k = island.riverIndex[n] ?? NOT_RIVER;
    if (k !== NOT_RIVER && k < damAt) return true;
  }
  return false;
}

/** Advance the world from the end of `year - 1` to the end of `year`. */
export function stepYear(island: Island, w: WorldState, year: number, events: HistoryEvent[]): void {
  const displaced = flood(island, w, year, events);
  growNature(island, w, year);
  beavers(island, w, year, events);
  people(island, w, year, displaced, events);
  buildings(island, w, year, events);
}

function flood(island: Island, w: WorldState, year: number, events: HistoryEvent[]): Household[] {
  if (!island.floodYears.has(year)) return [];
  const damAt = lowestDam(island, w);
  const displaced: Household[] = [];
  for (let i = 0; i < island.grid.size; i++) {
    const b = w.building[i] as Building;
    if (!FLOODABLE.has(b) || !floodExposed(island, w, i, damAt)) continue;
    events.push({ year, kind: "flood", tile: i, building: b });
    if (b === Building.House) {
      const h = w.households[w.owner[i] ?? NO_OWNER];
      if (h) {
        h.tile = -1;
        displaced.push(h);
      }
    }
    w.building[i] = Building.Ruin;
    w.owner[i] = NO_OWNER;
    w.ruin[i] = BALANCE.floods.ruinYears;
  }
  return displaced;
}

function isMature(w: TileArrays, i: number): boolean {
  return w.terrain[i] === Terrain.Forest && (w.forestAge[i] ?? 0) >= BALANCE.forest.matureAge;
}

function isOpenMeadow(w: TileArrays, i: number): boolean {
  return w.terrain[i] === Terrain.Meadow && w.building[i] === Building.None && w.boulder[i] === 0;
}

function growNature(island: Island, w: WorldState, year: number): void {
  const { grid, def } = island;
  const sprouts: number[] = [];
  for (let i = 0; i < grid.size; i++) {
    if (!isOpenMeadow(w, i)) continue;
    let mature = 0;
    for (const n of grid.neighbors[i] ?? []) if (isMature(w, n)) mature++;
    if (mature === 0) {
      if (noise(def.seed, year, i, Channel.WildSeed) < BALANCE.forest.wildSeedChance) sprouts.push(i);
      continue;
    }
    const chance = mature === 1 ? BALANCE.forest.spreadChanceOne : BALANCE.forest.spreadChanceTwo;
    if (noise(def.seed, year, i, Channel.ForestSpread) < chance) sprouts.push(i);
  }
  for (let i = 0; i < grid.size; i++) {
    if (w.terrain[i] === Terrain.Forest) w.forestAge[i] = Math.min(BALANCE.forest.maxAge, (w.forestAge[i] ?? 0) + 1);
    if (w.building[i] === Building.Ruin) {
      w.ruin[i] = Math.max(0, (w.ruin[i] ?? 0) - 1);
      if (w.ruin[i] === 0) w.building[i] = Building.None;
    }
  }
  for (const i of sprouts) {
    w.terrain[i] = Terrain.Forest;
    w.forestAge[i] = 0;
  }
}

function beavers(island: Island, w: WorldState, year: number, events: HistoryEvent[]): void {
  for (const tile of island.river) {
    if (w.dam[tile] === 1) continue;
    let mature = 0;
    for (const n of island.grid.neighbors[tile] ?? []) if (isMature(w, n)) mature++;
    w.beaver[tile] = mature >= BALANCE.beavers.forestNeighbors ? (w.beaver[tile] ?? 0) + 1 : 0;
    if ((w.beaver[tile] ?? 0) >= BALANCE.beavers.settleYears) buildDam(island, w, tile, year, events);
  }
}

// ---------------------------------------------------------------------------
// People and buildings

/** Mature forest tiles in wood range of a site, nearest first. */
function woodNear(island: Island, w: TileArrays, site: number): number[] {
  const { grid } = island;
  const found: number[] = [];
  for (let i = 0; i < grid.size; i++) {
    if (isMature(w, i) && grid.distance(site, i) <= BALANCE.town.woodRange) found.push(i);
  }
  return found.sort((a, b) => grid.distance(site, a) - grid.distance(site, b) || a - b);
}

/** Nearest open meadow to `origin` that passes `ok` and has `wood` trees in range; -1 if none. */
function findSite(island: Island, w: TileArrays, origin: number, wood: number, ok: (i: number) => boolean = () => true): number {
  const { grid } = island;
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < grid.size; i++) {
    if (!isOpenMeadow(w, i) || !ok(i)) continue;
    const d = grid.distance(origin, i);
    if (d >= bestDist) continue;
    if (woodNear(island, w, i).length < wood) continue;
    best = i;
    bestDist = d;
  }
  return best;
}

function build(island: Island, w: WorldState, site: number, kind: Building, wood: number, year: number, events: HistoryEvent[]): void {
  for (const t of woodNear(island, w, site).slice(0, wood)) {
    w.terrain[t] = Terrain.Meadow;
    w.forestAge[t] = 0;
    events.push({ year, kind: "chop", tile: t });
  }
  w.building[site] = kind;
}

function people(island: Island, w: WorldState, year: number, displaced: Household[], events: HistoryEvent[]): void {
  const { town } = BALANCE;
  // Flooded-out households rebuild nearby if they can, or leave the island.
  for (const h of displaced) {
    const site = findSite(island, w, island.dock, town.houseWood);
    if (site < 0) {
      h.present = false;
      events.push({ year, kind: "leave", tile: island.dock, family: h.family });
      continue;
    }
    build(island, w, site, Building.House, town.houseWood, year, events);
    w.owner[site] = h.id;
    h.tile = site;
    events.push({ year, kind: "house", tile: site, family: h.family });
  }
  // New families land at the dock and settle if there is land and wood; otherwise they sail on.
  for (const a of island.arrivalsByYear.get(year) ?? []) {
    const site = findSite(island, w, island.dock, town.houseWood);
    if (site < 0) {
      events.push({ year, kind: "sailOn", tile: island.dock, family: a.family });
      continue;
    }
    settle(island, w, a.family, site, year, events);
    events.push({ year, kind: "arrive", tile: site, family: a.family });
  }
  // Firewood: every household takes a mature tree from nearby now and then.
  for (const h of w.households) {
    if (!h.present || h.tile < 0 || year === h.founded || (year - h.founded) % town.fuelYears !== 0) continue;
    const tree = woodNear(island, w, h.tile)[0];
    if (tree === undefined) {
      // A cold winter: the household leaves its house to the weather and moves away.
      w.building[h.tile] = Building.Ruin;
      w.owner[h.tile] = NO_OWNER;
      w.ruin[h.tile] = BALANCE.floods.ruinYears;
      events.push({ year, kind: "leave", tile: h.tile, family: h.family });
      h.tile = -1;
      h.present = false;
      continue;
    }
    w.terrain[tree] = Terrain.Meadow;
    w.forestAge[tree] = 0;
    events.push({ year, kind: "chop", tile: tree });
  }
  // Grown children found households next to their parents.
  const count = w.households.length;
  for (let k = 0; k < count; k++) {
    const h = w.households[k];
    if (!h || !h.present || h.tile < 0 || year - h.lastChild < town.generationYears) continue;
    if (w.households.length >= town.maxHouseholds) break;
    const site = findSite(island, w, h.tile, town.houseWood);
    if (site < 0) continue;
    h.lastChild = year;
    settle(island, w, h.family, site, year, events);
    events.push({ year, kind: "house", tile: site, family: h.family });
  }
}

function settle(island: Island, w: WorldState, family: string, site: number, year: number, events: HistoryEvent[]): void {
  const h: Household = { id: w.households.length, family, founded: year, tile: site, lastChild: year, present: true };
  w.households.push(h);
  build(island, w, site, Building.House, BALANCE.town.houseWood, year, events);
  w.owner[site] = h.id;
}

function count(w: TileArrays, kind: Building): number {
  let n = 0;
  for (let i = 0; i < w.building.length; i++) if (w.building[i] === kind) n++;
  return n;
}

function touches(island: Island, w: TileArrays, tile: number, kind: Building): boolean {
  return (island.grid.neighbors[tile] ?? []).some((n) => w.building[n] === kind);
}

function buildings(island: Island, w: WorldState, year: number, events: HistoryEvent[]): void {
  const { town } = BALANCE;
  const { grid } = island;
  // Fields with no house beside them go fallow; with nobody left, the mill and bakery fall into ruin.
  const empty = w.households.every((h) => !h.present || h.tile < 0);
  for (let i = 0; i < grid.size; i++) {
    const b = w.building[i];
    if (b === Building.Farm && !touches(island, w, i, Building.House)) w.building[i] = Building.None;
    if (empty && (b === Building.Mill || b === Building.Bakery)) {
      w.building[i] = Building.Ruin;
      w.ruin[i] = BALANCE.floods.ruinYears;
    }
  }
  // Farms: every house gets one field beside it once the town is big enough.
  if (count(w, Building.House) >= town.farmMinHouses) {
    for (let i = 0; i < grid.size; i++) {
      if (w.building[i] !== Building.House || touches(island, w, i, Building.Farm)) continue;
      const field = (grid.neighbors[i] ?? []).filter((n) => isOpenMeadow(w, n)).sort((a, b) => a - b)[0];
      if (field === undefined) continue;
      w.building[field] = Building.Farm;
      events.push({ year, kind: "farm", tile: field });
    }
  }
  // The mill: beside the river and a farm, once there is grain enough.
  if (count(w, Building.Mill) === 0 && count(w, Building.Farm) >= town.millMinFarms) {
    const site = findSite(island, w, island.dock, town.millWood, (i) => {
      const riverside = (grid.neighbors[i] ?? []).some((n) => w.terrain[n] === Terrain.River);
      return riverside && touches(island, w, i, Building.Farm);
    });
    if (site >= 0) {
      build(island, w, site, Building.Mill, town.millWood, year, events);
      events.push({ year, kind: "mill", tile: site });
    }
  }
  // The bakery: near the mill and beside a house, once the town is a real town.
  if (count(w, Building.Bakery) === 0 && count(w, Building.House) >= town.bakeryMinHouses) {
    const mills: number[] = [];
    for (let i = 0; i < grid.size; i++) if (w.building[i] === Building.Mill) mills.push(i);
    if (mills.length > 0) {
      const site = findSite(island, w, island.dock, town.bakeryWood, (i) => {
        return touches(island, w, i, Building.House) && mills.some((m) => grid.distance(m, i) <= town.bakeryMillRange);
      });
      if (site >= 0) {
        build(island, w, site, Building.Bakery, town.bakeryWood, year, events);
        events.push({ year, kind: "bakery", tile: site });
      }
    }
  }
}
