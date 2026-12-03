import { BALANCE } from "../content/balance";
import { createGrid, type HexGrid } from "./hex";
import { Terrain, type Disaster, type IslandDef } from "./types";

const NOT_RIVER = -1;

/** A parsed island: the fixed facts every run on it shares. */
export interface Island {
  readonly def: IslandDef;
  readonly grid: HexGrid;
  readonly dock: number;
  /** River tiles from source to sea. */
  readonly river: readonly number[];
  readonly riverIndex: Int16Array;
  readonly initial: { readonly terrain: Uint8Array };
  /** Land that floods when the river rises. */
  readonly floodPlain: Uint8Array;
  /** Land next to the sea (fishers), next to the river (levees). */
  readonly shore: Uint8Array;
  readonly riverside: Uint8Array;
  readonly floodYears: ReadonlySet<number>;
  readonly harshWinters: ReadonlySet<number>;
  readonly stormYears: ReadonlySet<number>;
  readonly fireYears: ReadonlySet<number>;
  readonly blightYears: ReadonlySet<number>;
}

const MAP_CHARS: Readonly<Record<string, Terrain>> = {
  "~": Terrain.Sea,
  ".": Terrain.Meadow,
  f: Terrain.Forest,
  k: Terrain.Rock,
  s: Terrain.Sand,
  r: Terrain.River,
  R: Terrain.River,
  D: Terrain.Sand,
};

/** Parse island content. Throws on malformed maps (caught by content tests). */
export function parseIsland(def: IslandDef): Island {
  const rows = def.map.map((line) => line.trim().split(/\s+/));
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width === 0 || rows.some((r) => r.length !== width)) throw new Error(`Island ${def.id}: rows differ in width`);
  const grid = createGrid(width, height);
  const terrain = new Uint8Array(grid.size);
  let dock = -1;
  let source = -1;
  rows.forEach((cells, r) => {
    cells.forEach((ch, c) => {
      const i = r * width + c;
      const t = MAP_CHARS[ch];
      if (t === undefined) throw new Error(`Island ${def.id}: unknown map character "${ch}" at ${c},${r}`);
      terrain[i] = t;
      if (ch === "D") {
        if (dock >= 0) throw new Error(`Island ${def.id}: more than one dock`);
        dock = i;
      }
      if (ch === "R") {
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
      const next = (grid.neighbors[at] ?? []).filter((n) => terrain[n] === Terrain.River && riverIndex[n] === NOT_RIVER);
      if (next.length > 1) throw new Error(`Island ${def.id}: the river forks at tile ${at}`);
      const n = next[0];
      if (n === undefined) break;
      at = n;
    }
    const riverTiles = terrain.reduce((sum, t) => sum + (t === Terrain.River ? 1 : 0), 0);
    if (riverTiles !== river.length) throw new Error(`Island ${def.id}: river tiles not connected to the source`);
  }

  const floodPlain = new Uint8Array(grid.size);
  const shore = new Uint8Array(grid.size);
  const riverside = new Uint8Array(grid.size);
  for (let i = 0; i < grid.size; i++) {
    const t = terrain[i];
    if (t === Terrain.Sea || t === Terrain.River) continue;
    const nbs = grid.neighbors[i] ?? [];
    if (nbs.some((n) => terrain[n] === Terrain.Sea)) shore[i] = 1;
    if (nbs.some((n) => terrain[n] === Terrain.River)) riverside[i] = 1;
    // The source spring never floods; the lower river does.
    if (t !== Terrain.Rock && river.some((r) => (riverIndex[r] ?? 0) > 0 && grid.distance(i, r) <= BALANCE.floods.reach)) floodPlain[i] = 1;
  }
  return {
    def,
    grid,
    dock,
    river,
    riverIndex,
    initial: { terrain },
    floodPlain,
    shore,
    riverside,
    floodYears: new Set(def.floodYears),
    harshWinters: new Set(def.harshWinters),
    stormYears: new Set(def.stormYears),
    fireYears: new Set(def.fireYears),
    blightYears: new Set(def.blightYears),
  };
}

/** Land people can walk on (everything but the sea; the river is shallow enough to wade). */
export function walkable(island: Island, tile: number): boolean {
  return island.initial.terrain[tile] !== Terrain.Sea;
}

/** Ground trees can grow on. */
export function treeGround(island: Island, tile: number): boolean {
  const t = island.initial.terrain[tile];
  return t === Terrain.Meadow || t === Terrain.Forest;
}

/**
 * Breadth-first search from `start` over walkable land. Returns the path (excluding `start`) to the
 * nearest tile within `range` steps for which `goal` is true, or null.
 */
export function searchPath(island: Island, start: number, goal: (tile: number) => boolean, range = Infinity): number[] | null {
  const { grid } = island;
  if (goal(start)) return [];
  const prev = new Int32Array(grid.size).fill(-1);
  const dist = new Int32Array(grid.size).fill(-1);
  dist[start] = 0;
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q] ?? start;
    const d = dist[at] ?? 0;
    if (d >= range) continue;
    for (const n of grid.neighbors[at] ?? []) {
      if (dist[n] !== -1 || !walkable(island, n)) continue;
      dist[n] = d + 1;
      prev[n] = at;
      if (goal(n)) {
        const path = [n];
        let p = at;
        while (p !== start) {
          path.push(p);
          p = prev[p] ?? start;
        }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}

/** Path from `start` to `target`, or null if it cannot be reached. */
export function pathTo(island: Island, start: number, target: number): number[] | null {
  return searchPath(island, start, (t) => t === target);
}

/** The years a disaster strikes this island. */
export function disasterYears(island: Island, kind: Disaster): readonly number[] {
  switch (kind) {
    case "flood":
      return island.def.floodYears;
    case "storm":
      return island.def.stormYears;
    case "fire":
      return island.def.fireYears;
    case "blight":
      return island.def.blightYears;
  }
}
