import { Vector3, CatmullRomCurve3 } from "three";
import { Terrain } from "../sim/types";
import type { Island } from "../sim/island";
import { tileCenter } from "./layout";
import { fbm, ridged } from "./noise2";

/** Target ground height (world units, sea level 0) each starting terrain pulls towards. */
const TARGET: Readonly<Record<Terrain, number>> = {
  [Terrain.Sea]: -1.7,
  [Terrain.Meadow]: 0.6,
  [Terrain.Forest]: 0.7,
  [Terrain.Rock]: 1.15,
  [Terrain.Sand]: 0.2,
  [Terrain.River]: 0.45,
  [Terrain.Pond]: 0.5,
};
const SIGMA = 0.8;
const KERNEL_RADIUS = 2.6;
const RIVER_SOURCE_LEVEL = 0.62;
const RIVER_CHANNEL = 0.42;
const RIVER_BANK = 0.95;
const RIVER_BED_DEPTH = 0.16;

/**
 * The island's ground: a smooth surface pulled towards each tile's terrain height, roughened
 * with fractal noise, raised into crags where the map has rock, and carved by the river.
 * Static for an island: buildings and forests change what grows on it, not its shape.
 */
export class HeightField {
  readonly river: CatmullRomCurve3 | null;
  /** Points along the river (x, z, water level), for distance queries. */
  private readonly riverPts: { x: number; z: number; level: number }[] = [];
  private readonly centers: { x: number; z: number; t: Terrain }[] = [];

  constructor(readonly island: Island) {
    const { grid, initial } = island;
    for (let i = 0; i < grid.size; i++) {
      const { x, z } = tileCenter(grid, i);
      this.centers.push({ x, z, t: (initial.terrain[i] ?? 0) as Terrain });
    }
    if (island.river.length > 0) {
      const pts = island.river.map((t) => {
        const c = tileCenter(grid, t);
        return new Vector3(c.x, 0, c.z);
      });
      // Carry the river on to the sea: one more step past the last tile, away from the land.
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2] ?? last;
      if (last && prev) pts.push(last.clone().add(last.clone().sub(prev).normalize().multiplyScalar(1.6)));
      this.river = new CatmullRomCurve3(pts, false, "centripetal");
      const samples = pts.length * 12;
      for (let k = 0; k <= samples; k++) {
        const p = this.river.getPoint(k / samples);
        this.riverPts.push({ x: p.x, z: p.z, level: this.levelAt(k / samples) });
      }
    } else this.river = null;
  }

  /** Water level of the river at a fraction along it (source to sea). */
  levelAt(s: number): number {
    return RIVER_SOURCE_LEVEL * (1 - s) ** 1.3 - 0.02;
  }

  /** Distance to the river and its water level there. */
  riverNear(x: number, z: number): { d: number; level: number } {
    let best = Number.POSITIVE_INFINITY;
    let level = 0;
    for (const p of this.riverPts) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) {
        best = d;
        level = p.level;
      }
    }
    return { d: Math.sqrt(best), level };
  }

  /** Weighted mix of nearby tile targets, plus how much land and rock is near. */
  private blend(x: number, z: number): { h: number; land: number; rock: number; sand: number } {
    let wsum = 0;
    let h = 0;
    let land = 0;
    let rock = 0;
    let sand = 0;
    for (const c of this.centers) {
      const dx = c.x - x;
      const dz = c.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > KERNEL_RADIUS * KERNEL_RADIUS) continue;
      const w = Math.exp(-d2 / (2 * SIGMA * SIGMA));
      wsum += w;
      h += TARGET[c.t] * w;
      if (c.t !== Terrain.Sea) land += w;
      if (c.t === Terrain.Rock) rock += w;
      if (c.t === Terrain.Sand) sand += w;
    }
    if (wsum === 0) return { h: TARGET[Terrain.Sea], land: 0, rock: 0, sand: 0 };
    return { h: h / wsum, land: land / wsum, rock: rock / wsum, sand: sand / wsum };
  }

  /** Ground height at a world point. */
  height(x: number, z: number): number {
    const b = this.blend(x, z);
    const seed = this.island.def.seed;
    let h = b.h + fbm(x * 0.33, z * 0.33, 5, seed) * 0.32 * b.land + fbm(x * 1.4, z * 1.4, 3, seed + 5) * 0.05 * b.land;
    // Crags: rock tiles rise into ridged hills.
    h += b.rock * (0.9 + ridged(x * 0.55, z * 0.55, 4, seed + 9) * 1.6);
    // Beaches flatten towards the waterline.
    h -= b.sand * 0.12;
    if (this.river) {
      const r = this.riverNear(x, z);
      const k = 1 - smoothstep(RIVER_CHANNEL, RIVER_BANK, r.d);
      const bed = r.level - RIVER_BED_DEPTH * (1 - smoothstep(0, RIVER_CHANNEL, r.d));
      h = h + (Math.min(h, bed) - h) * k;
    }
    return h;
  }

  /** How rocky the ground is here (0..1), for painting. */
  rockiness(x: number, z: number): number {
    return this.blend(x, z).rock;
  }
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
