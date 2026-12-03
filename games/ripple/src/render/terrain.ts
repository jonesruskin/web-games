import {
  BufferAttribute,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  type IUniform,
} from "three";
import { BALANCE } from "../content/balance";
import type { Snapshot } from "../sim/history";
import { Building, Terrain } from "../sim/types";
import type { Island } from "../sim/world";
import type { Textures } from "./assets";
import { HeightField, smoothstep } from "./heightfield";
import { tileCenter } from "./layout";

const MARGIN = 7;
const SPACING = 0.11;
const TEXELS_PER_UNIT = 8;
const OVERLAY_MARGIN = 2;

/** One tile's contribution to the live ground overlay. */
interface Paint {
  farm: number;
  forest: number;
  dirt: number;
}

/** cos 30°: a hexagon's apothem over its radius. */
const HEX_APOTHEM = Math.sqrt(3) / 2;

/** The sculpted island ground, painted with photo textures and a live overlay. */
export class TerrainMesh {
  readonly mesh: Mesh;
  readonly field: HeightField;
  private readonly overlay: DataTexture;
  private readonly data: Uint8Array;
  private readonly ow: number;
  private readonly oh: number;
  private readonly ovMin: Vector2;
  private readonly uniforms: Record<string, IUniform>;
  private lastKey = "";

  constructor(
    readonly island: Island,
    tex: Textures,
  ) {
    this.field = new HeightField(island);
    const { grid } = island;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < grid.size; i++) {
      const { x, z } = tileCenter(grid, i);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const w = maxX - minX + MARGIN * 2;
    const d = maxZ - minZ + MARGIN * 2;
    const geo = new PlaneGeometry(w, d, Math.round(w / SPACING), Math.round(d / SPACING));
    geo.rotateX(-Math.PI / 2);
    geo.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const pos = geo.getAttribute("position");
    for (let k = 0; k < pos.count; k++) pos.setY(k, this.field.height(pos.getX(k), pos.getZ(k)));
    geo.computeVertexNormals();
    const nrm = geo.getAttribute("normal");
    const splat = new Float32Array(pos.count * 4);
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const h = pos.getY(k);
      const ny = nrm.getY(k);
      const rocky = this.field.rockiness(x, z);
      const rock = Math.min(1, smoothstep(0.86, 0.62, ny) + rocky * smoothstep(0.75, 1.3, h));
      const bed = smoothstep(0.03, -0.2, h);
      let riverBed = 0;
      if (this.field.river) {
        const r = this.field.riverNear(x, z);
        riverBed = 1 - smoothstep(0.3, 0.6, r.d);
      }
      const sand = (1 - rock) * Math.max(smoothstep(0.42, 0.16, h), riverBed * 0.85);
      splat.set([Math.max(0, 1 - rock - sand), sand, rock, Math.max(bed, riverBed * 0.4)], k * 4);
    }
    geo.setAttribute("aSplat", new BufferAttribute(splat, 4));

    this.ovMin = new Vector2(minX - OVERLAY_MARGIN, minZ - OVERLAY_MARGIN);
    const ovSize = new Vector2(maxX - minX + OVERLAY_MARGIN * 2, maxZ - minZ + OVERLAY_MARGIN * 2);
    this.ow = Math.round(ovSize.x * TEXELS_PER_UNIT);
    this.oh = Math.round(ovSize.y * TEXELS_PER_UNIT);
    this.data = new Uint8Array(this.ow * this.oh * 4);
    this.overlay = new DataTexture(this.data, this.ow, this.oh, RGBAFormat, UnsignedByteType);
    this.overlay.magFilter = LinearFilter;
    this.overlay.minFilter = LinearFilter;
    this.overlay.needsUpdate = true;

    this.uniforms = {
      tGrass: { value: tex.diff.grass },
      tGrassN: { value: tex.nor.grass },
      tSand: { value: tex.diff.sand },
      tSandN: { value: tex.nor.sand },
      tRock: { value: tex.diff.rock },
      tRockN: { value: tex.nor.rock },
      tSoil: { value: tex.diff.soil },
      tSoilN: { value: tex.nor.soil },
      tForest: { value: tex.diff.forestfloor },
      tForestN: { value: tex.nor.forestfloor },
      tOverlay: { value: this.overlay },
      uOvMin: { value: this.ovMin },
      uOvSize: { value: ovSize },
      uTime: { value: 0 },
    };
    const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aSplat;\nvarying vec4 vSplat;\nvarying vec3 vWPos;\nvarying vec3 vWNormal;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvSplat = aSplat;\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvWNormal = normalize(mat3(modelMatrix) * normal);",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${TERRAIN_FRAGMENT_HEAD}`)
        .replace("#include <map_fragment>", TERRAIN_ALBEDO)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = groundRough;")
        .replace("#include <normal_fragment_maps>", TERRAIN_NORMAL)
        .replace("#include <emissivemap_fragment>", TERRAIN_EMISSIVE);
    };
    this.mesh = new Mesh(geo, material);
    this.mesh.receiveShadow = true;
  }

  setTime(t: number): void {
    const u = this.uniforms.uTime;
    if (u) u.value = t;
  }

  /** Force the next paint to redraw (the history changed). */
  invalidate(): void {
    this.lastKey = "";
  }

  /**
   * Repaint the live overlay: fields, forest floor, trodden ground and paths, and the golden
   * ripple glow. Blends year `a` into year `b` by `f`. Skips work when nothing changed.
   */
  paint(a: Snapshot, b: Snapshot, f: number, glow: Float32Array | null, wave: { tile: number; t: number } | null): void {
    // The glow and paths follow from the years shown, so the same years and blend mean the same paint.
    const key = `${a.year}|${b.year}|${f.toFixed(2)}|${glow ? 1 : 0}|${wave ? wave.t.toFixed(3) : ""}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const { grid } = this.island;
    const data = this.data;
    data.fill(0);
    const paints: Paint[] = [];
    for (let i = 0; i < grid.size; i++) {
      const pa = tilePaint(a, i);
      const pb = tilePaint(b, i);
      paints.push({ farm: pa.farm + (pb.farm - pa.farm) * f, forest: pa.forest + (pb.forest - pa.forest) * f, dirt: pa.dirt + (pb.dirt - pa.dirt) * f });
    }
    for (let i = 0; i < grid.size; i++) {
      const p = paints[i];
      if (!p) continue;
      const { x, z } = tileCenter(grid, i);
      if (p.farm > 0) this.disk(x, z, 0.98, 0, p.farm, 0.12, true);
      if (p.forest > 0) this.disk(x, z, 1.05, 1, p.forest, 0.5);
      if (p.dirt > 0) this.disk(x, z, 0.62, 2, p.dirt, 0.5);
      const g = glow?.[i] ?? 0;
      if (g > 0) this.disk(x, z, 0.9, 3, g, 0.45);
    }
    // Paths: every house is joined to the nearest other building (or the dock).
    const cur = f < 0.5 ? a : b;
    const built: number[] = [];
    for (let i = 0; i < grid.size; i++) {
      const bld = cur.building[i];
      if (bld !== undefined && bld !== Building.None && bld !== Building.Farm && bld !== Building.Ruin) built.push(i);
    }
    for (const i of built) {
      if (cur.building[i] !== Building.House) continue;
      let best = -1;
      let bestD = Infinity;
      for (const j of built) {
        if (j === i) continue;
        const dd = grid.distance(i, j);
        if (dd < bestD) {
          bestD = dd;
          best = j;
        }
      }
      if (best >= 0 && bestD <= 3) {
        const p = tileCenter(grid, i);
        const q = tileCenter(grid, best);
        this.line(p.x, p.z, q.x, q.z, 0.16, 2, 0.75);
      }
    }
    if (wave) {
      const c = tileCenter(grid, wave.tile);
      this.ring(c.x, c.z, 0.5 + wave.t * 9, 0.45, 3, 1 - wave.t);
    }
    this.overlay.needsUpdate = true;
  }

  private texel(x: number, z: number): [number, number] {
    return [((x - this.ovMin.x) / (this.ow / TEXELS_PER_UNIT)) * this.ow, ((z - this.ovMin.y) / (this.oh / TEXELS_PER_UNIT)) * this.oh];
  }

  /** Soft disk into one channel (max blend). `soft` is the fraction of the radius that fades. */
  private disk(x: number, z: number, r: number, ch: number, v: number, soft: number, hex = false): void {
    const [cx, cz] = this.texel(x, z);
    const rt = r * TEXELS_PER_UNIT;
    const inner = rt * (1 - soft);
    for (let tz = Math.max(0, Math.floor(cz - rt)); tz <= Math.min(this.oh - 1, Math.ceil(cz + rt)); tz++) {
      for (let tx = Math.max(0, Math.floor(cx - rt)); tx <= Math.min(this.ow - 1, Math.ceil(cx + rt)); tx++) {
        // A hexagon follows the tile, so neighbouring fields join into one patchwork.
        const dx = tx - cx;
        const dz = tz - cz;
        const d = hex ? Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dz * HEX_APOTHEM), Math.abs(dx * 0.5 - dz * HEX_APOTHEM)) / HEX_APOTHEM : Math.hypot(dx, dz);
        if (d > rt) continue;
        const k = d <= inner ? 1 : 1 - (d - inner) / (rt - inner);
        const idx = (tz * this.ow + tx) * 4 + ch;
        const val = Math.round(255 * v * k * k * (3 - 2 * k));
        if (val > (this.data[idx] ?? 0)) this.data[idx] = val;
      }
    }
  }

  private line(x0: number, z0: number, x1: number, z1: number, width: number, ch: number, v: number): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.ceil(len * TEXELS_PER_UNIT);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // A gentle wobble so paths are not ruler-straight.
      const wob = Math.sin(t * Math.PI * 2 + x0) * 0.12 * Math.sin(t * Math.PI);
      const nx = -(z1 - z0) / len;
      const nz = (x1 - x0) / len;
      this.disk(x0 + (x1 - x0) * t + nx * wob, z0 + (z1 - z0) * t + nz * wob, width, ch, v, 0.7);
    }
  }

  private ring(x: number, z: number, r: number, width: number, ch: number, v: number): void {
    const [cx, cz] = this.texel(x, z);
    const rt = r * TEXELS_PER_UNIT;
    const wt = width * TEXELS_PER_UNIT;
    for (let tz = Math.max(0, Math.floor(cz - rt - wt)); tz <= Math.min(this.oh - 1, Math.ceil(cz + rt + wt)); tz++) {
      for (let tx = Math.max(0, Math.floor(cx - rt - wt)); tx <= Math.min(this.ow - 1, Math.ceil(cx + rt + wt)); tx++) {
        const d = Math.abs(Math.hypot(tx - cx, tz - cz) - rt) / wt;
        if (d > 2) continue;
        const idx = (tz * this.ow + tx) * 4 + ch;
        const val = Math.round(255 * v * Math.exp(-d * d * 2));
        if (val > (this.data[idx] ?? 0)) this.data[idx] = val;
      }
    }
  }
}

function tilePaint(s: Snapshot, i: number): Paint {
  const b = s.building[i];
  const t = s.terrain[i];
  const forest = t === Terrain.Forest ? 0.35 + 0.65 * Math.min(1, (s.forestAge[i] ?? 0) / BALANCE.forest.matureAge) : 0;
  const dirt = b === Building.House || b === Building.Mill || b === Building.Bakery || b === Building.Dock ? 0.85 : b === Building.Ruin ? 0.5 : t === Terrain.Pond ? 1 : 0;
  return { farm: b === Building.Farm ? 1 : 0, forest, dirt };
}

const TERRAIN_FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D tGrass, tGrassN, tSand, tSandN, tRock, tRockN, tSoil, tSoilN, tForest, tForestN, tOverlay;
uniform vec2 uOvMin, uOvSize;
uniform float uTime;
varying vec4 vSplat;
varying vec3 vWPos;
varying vec3 vWNormal;
float groundRough = 0.95;
vec4 gW;   // grass, sand, rock, soil weights
vec2 gW2;  // forest floor, dirt weights
vec4 gOv;
// Two scales mixed, so the photo textures do not visibly repeat.
vec3 sampleTwo(sampler2D t, vec2 uv) {
  return mix(texture2D(t, uv).rgb, texture2D(t, uv * 0.29 + vec2(0.37, 0.11)).rgb, 0.42);
}
`;

const TERRAIN_ALBEDO = /* glsl */ `
vec2 wuv = vWPos.xz;
gOv = texture2D(tOverlay, (wuv - uOvMin) / uOvSize);
float wRock = vSplat.z;
float wSand = vSplat.y * (1.0 - gOv.r);
float wSoil = gOv.r * (1.0 - wRock);
float wFor = gOv.g * (1.0 - wRock) * (1.0 - vSplat.y) * (1.0 - gOv.r);
float wDirt = gOv.b * (1.0 - wRock) * (1.0 - gOv.r) * 0.85;
float wGrass = max(0.0, 1.0 - wRock - wSand - wSoil - wFor - wDirt);
float wsum = wGrass + wSand + wRock + wSoil + wFor + wDirt + 1e-4;
gW = vec4(wGrass, wSand, wRock, wSoil) / wsum;
gW2 = vec2(wFor, wDirt) / wsum;
vec3 cGrass = sampleTwo(tGrass, wuv * 0.55) * vec3(0.78, 1.02, 0.55);
vec3 cSand = sampleTwo(tSand, wuv * 0.5) * vec3(1.08, 1.02, 0.94);
vec3 cRock = sampleTwo(tRock, wuv * 0.3);
vec3 cSoil = sampleTwo(tSoil, wuv * 0.7);
vec3 cFor = sampleTwo(tForest, wuv * 0.6) * vec3(0.85, 0.9, 0.75);
vec3 cDirt = sampleTwo(tSoil, wuv * 0.45) * vec3(1.15, 1.05, 0.9);
vec3 albedo = cGrass * gW.x + cSand * gW.y + cRock * gW.z + cSoil * gW.w + cFor * gW2.x + cDirt * gW2.y;
// Wet ground near the waterline and on the seabed is darker; deep seabed fades to sand.
float wet = smoothstep(0.12, -0.02, vWPos.y);
albedo = mix(albedo, albedo * vec3(0.62, 0.6, 0.56), wet);
albedo = mix(albedo, cSand * 0.75, vSplat.w * 0.8);
diffuseColor.rgb *= albedo;
groundRough = mix(0.97, 0.82, gW.z) - wet * 0.35;
`;

const TERRAIN_NORMAL = /* glsl */ `
{
  vec3 t = (texture2D(tGrassN, wuv * 0.55).xyz * 2.0 - 1.0) * gW.x
         + (texture2D(tSandN, wuv * 0.5).xyz * 2.0 - 1.0) * gW.y
         + (texture2D(tRockN, wuv * 0.3).xyz * 2.0 - 1.0) * gW.z
         + (texture2D(tSoilN, wuv * 0.7).xyz * 2.0 - 1.0) * (gW.w + gW2.y)
         + (texture2D(tForestN, wuv * 0.6).xyz * 2.0 - 1.0) * gW2.x;
  t.xy *= 1.2;
  vec3 n = normalize(vWNormal);
  vec3 T = normalize(vec3(1.0, 0.0, 0.0) - n * n.x);
  vec3 B = cross(n, T);
  vec3 wn = normalize(T * t.x - B * t.y + n * max(t.z, 0.2));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}
`;

const TERRAIN_EMISSIVE = /* glsl */ `
totalEmissiveRadiance += vec3(1.0, 0.72, 0.28) * gOv.a * (0.55 + 0.2 * sin(uTime * 3.5 + vWPos.x * 0.8));
`;
