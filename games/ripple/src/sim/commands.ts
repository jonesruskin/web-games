import { BALANCE } from "../content/balance";
import { BUILDINGS } from "../content/buildings";
import { searchPath, type Island } from "./island";
import { addBuilding, slotIndex, type SimState } from "./state";
import { RESOURCES, Terrain, TreeState, type BuildingKind } from "./types";
import { buildingAt, clearTrees, floodTiles, removeBuilding } from "./world";

export type PlaceProblem = "era" | "cost" | "site" | "occupied";

/** Why a building cannot go on a tile, or null if it can. */
export function placeProblem(island: Island, state: SimState, kind: BuildingKind, tile: number): PlaceProblem | null {
  const def = BUILDINGS[kind];
  if (def.era > state.era || def.era < 1) return "era";
  if (tile < 0 || tile >= island.grid.size) return "site";
  if (buildingAt(state, tile)) return "occupied";
  if (!siteOk(island, kind, tile)) return "site";
  for (const r of RESOURCES) if ((def.cost[r] ?? 0) > state.resources[r]) return "cost";
  return null;
}

export function siteOk(island: Island, kind: BuildingKind, tile: number): boolean {
  const t = island.initial.terrain[tile];
  if (t === Terrain.Sea || t === Terrain.River || tile === island.dock) return false;
  switch (BUILDINGS[kind].site) {
    case "rock":
      return t === Terrain.Rock;
    case "shore":
      return t !== Terrain.Rock && island.shore[tile] === 1;
    case "river":
      return t !== Terrain.Rock && island.riverside[tile] === 1;
    case "land":
      return t !== Terrain.Rock;
  }
}

/** Place a building site. The cost is paid now; trees on the tile are felled for timber. */
export function place(island: Island, state: SimState, kind: BuildingKind, tile: number): PlaceProblem | null {
  const problem = placeProblem(island, state, kind, tile);
  if (problem) return problem;
  const def = BUILDINGS[kind];
  for (const r of RESOURCES) state.resources[r] -= def.cost[r] ?? 0;
  const timber = clearTrees(state, tile);
  state.resources.wood += timber;
  addBuilding(state, kind, tile, false, def.hauls, def.work);
  state.events.push({ kind: "placed", tile, building: kind });
  return null;
}

/** Pull down a building or clear a ruin. Half of what it cost comes back, if it was finished. */
export function demolish(state: SimState, tile: number): boolean {
  const b = buildingAt(state, tile);
  if (!b || b.kind === "dock") return false;
  if (b.ruin === 0) {
    const def = BUILDINGS[b.kind];
    const share = b.built ? BALANCE.economy.demolishRefund : 1;
    for (const r of RESOURCES) state.resources[r] += Math.floor((def.cost[r] ?? 0) * share);
  }
  removeBuilding(state, b);
  return true;
}

/**
 * A good free spot for a building, near the village: used for tutorial hints and by the bots.
 * Scores sites by walking distance from the dock plus what the building wants nearby.
 */
export function suggestSite(island: Island, state: SimState, kind: BuildingKind, riskAverse = true): number {
  const { grid } = island;
  const flood = new Set(floodTiles(island, state));
  const near = (tile: number, r: number, test: (t: number) => boolean) => {
    let n = 0;
    for (let t = 0; t < grid.size; t++) if (grid.distance(tile, t) <= r && test(t)) n++;
    return n;
  };
  const trees = (t: number) => {
    let n = 0;
    for (let s = 0; s < BALANCE.trees.slots; s++) if (state.treeState[slotIndex(t, s)] === TreeState.Alive) n++;
    return n;
  };
  let best = -1;
  let bestScore = -Infinity;
  const dist = new Map<number, number>();
  // Walking distance from the dock to every tile.
  const queue = [island.dock];
  dist.set(island.dock, 0);
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q] ?? island.dock;
    for (const nb of grid.neighbors[at] ?? []) {
      if (dist.has(nb) || island.initial.terrain[nb] === Terrain.Sea) continue;
      dist.set(nb, (dist.get(at) ?? 0) + 1);
      queue.push(nb);
    }
  }
  const range = BALANCE.economy.workRange;
  for (let tile = 0; tile < grid.size; tile++) {
    if (buildingAt(state, tile) || !siteOk(island, kind, tile)) continue;
    const d = dist.get(tile);
    if (d === undefined) continue;
    const S = BALANCE.suggest;
    let score = -d * S.distance;
    if (riskAverse && kind !== "levee" && flood.has(tile)) score -= S.floodRisk;
    if (kind === "farm" && island.floodPlain[tile]) score += S.silt;
    if (kind === "woodcutter") score += Math.min(S.treeTilesCap, near(tile, range, (t) => trees(t) > 0)) * S.treeTile + -trees(tile) * S.treeTile;
    if (kind === "forester") score += near(tile, range, (t) => trees(t) === 0 && island.initial.terrain[t] === Terrain.Meadow && !buildingAt(state, t)) * S.openTile;
    if (kind === "farm" || kind === "house" || kind === "mill" || kind === "well" || kind === "storehouse") score -= trees(tile) * S.treeTile;
    if (kind === "levee") score += near(tile, BALANCE.floods.leveeReach, (t) => flood.has(t) && !!buildingAt(state, t)) * S.protects;
    if (score > bestScore) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}

/** Whether villagers can walk from the dock to a tile (all land is connected on our islands). */
export function reachable(island: Island, tile: number): boolean {
  return searchPath(island, island.dock, (t) => t === tile) !== null;
}
