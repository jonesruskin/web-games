import type { HexGrid } from "../sim/hex";
import { Building, Terrain } from "../sim/types";

/** Distance from a hex centre to a corner, in world units. */
export const HEX_RADIUS = 1;
const SQRT3 = Math.sqrt(3);
const ROW_SPACING = 1.5;
const HALF = 0.5;

/** World x/z of a tile centre (pointy-top hexes, odd rows shifted right), centred on the island. */
export function tileCenter(grid: HexGrid, tile: number): { x: number; z: number } {
  const col = grid.col(tile);
  const row = grid.row(tile);
  const x = HEX_RADIUS * SQRT3 * (col + HALF * (row & 1));
  const z = HEX_RADIUS * ROW_SPACING * row;
  const cx = (HEX_RADIUS * SQRT3 * (grid.width - HALF)) / 2;
  const cz = (HEX_RADIUS * ROW_SPACING * (grid.height - 1)) / 2;
  return { x: x - cx, z: z - cz };
}

/** Half-extents of the land (not the sea around it) in world units, for framing the camera. */
export function landExtent(grid: HexGrid, terrain: ArrayLike<number>): { halfWidth: number; halfDepth: number } {
  let maxX = 0;
  let maxZ = 0;
  for (let i = 0; i < grid.size; i++) {
    if (terrain[i] === Terrain.Sea) continue;
    const { x, z } = tileCenter(grid, i);
    maxX = Math.max(maxX, Math.abs(x));
    maxZ = Math.max(maxZ, Math.abs(z));
  }
  return { halfWidth: maxX + HEX_RADIUS, halfDepth: maxZ + HEX_RADIUS };
}

/** Height of the tile's top surface. */
export const TERRAIN_HEIGHT: Readonly<Record<Terrain, number>> = {
  [Terrain.Sea]: 0.05,
  [Terrain.Meadow]: 0.5,
  [Terrain.Forest]: 0.55,
  [Terrain.Rock]: 0.95,
  [Terrain.Sand]: 0.35,
  [Terrain.River]: 0.3,
  [Terrain.Pond]: 0.32,
};

/** Greybox palette (M2 replaces it with the diorama look). */
export const TERRAIN_COLOR: Readonly<Record<Terrain, number>> = {
  [Terrain.Sea]: 0x2f5d7c,
  [Terrain.Meadow]: 0x9fc46a,
  [Terrain.Forest]: 0x6f9a4e,
  [Terrain.Rock]: 0x8d8a85,
  [Terrain.Sand]: 0xe3cf98,
  [Terrain.River]: 0x4f9cc9,
  [Terrain.Pond]: 0x5aaed6,
};

/** What stands on a tile, for drawing. Trees, buildings, boulders and dams are mutually exclusive. */
export const Prop = {
  None: 0,
  Tree: 1,
  House: 2,
  Farm: 3,
  Mill: 4,
  Bakery: 5,
  Ruin: 6,
  Dock: 7,
  Boulder: 8,
  Dam: 9,
} as const;
export type Prop = (typeof Prop)[keyof typeof Prop];

const BUILDING_PROP: Readonly<Record<Building, Prop>> = {
  [Building.None]: Prop.None,
  [Building.Dock]: Prop.Dock,
  [Building.House]: Prop.House,
  [Building.Farm]: Prop.Farm,
  [Building.Mill]: Prop.Mill,
  [Building.Bakery]: Prop.Bakery,
  [Building.Ruin]: Prop.Ruin,
};

export interface PropSource {
  readonly terrain: ArrayLike<number>;
  readonly building: ArrayLike<number>;
  readonly boulder: ArrayLike<number>;
  readonly dam: ArrayLike<number>;
}

export function propAt(s: PropSource, tile: number): Prop {
  const b = (s.building[tile] ?? Building.None) as Building;
  if (b !== Building.None) return BUILDING_PROP[b];
  if (s.boulder[tile] === 1) return Prop.Boulder;
  if (s.dam[tile] === 1) return Prop.Dam;
  if (s.terrain[tile] === Terrain.Forest) return Prop.Tree;
  return Prop.None;
}
