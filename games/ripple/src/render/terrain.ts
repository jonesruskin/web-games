import {
  BufferAttribute,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Color,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  type IUniform,
} from "three";
import { BALANCE } from "../content/balance";
import type { Island } from "../sim/island";
import { slotIndex, type SimState } from "../sim/state";
import { TreeState } from "../sim/types";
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
      uGlowColor: { value: new Color(0.25, 0.65, 1.0) },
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

  /** The colour of the warning glow (it differs per disaster). */
  setGlowColor(hex: number): void {
    const u = this.uniforms.uGlowColor;
    if (u) (u.value as Color).setHex(hex).convertSRGBToLinear();
  }

  setTime(t: number): void {
    const u = this.uniforms.uTime;
    if (u) u.value = t;
  }

  /** Force the next paint to redraw. */
  invalidate(): void {
    this.lastKey = "";
  }

  /**
   * Repaint the live overlay from the world: fields, forest floor under living trees, trodden
   * ground round buildings, footpaths worn where villagers actually walk, and the golden glow
   * (`glow`, per tile) for hints and flood warnings. `key` says when anything changed.
   */
  paint(state: SimState, glow: Float32Array | null, key: string): void {
    if (key === this.lastKey) return;
    this.lastKey = key;
    const { grid } = this.island;
    this.data.fill(0);
    const byTile = new Map<number, SimState["buildings"][number]>();
    for (const bld of state.buildings) byTile.set(bld.tile, bld);
    for (let i = 0; i < grid.size; i++) {
      const p = tilePaint(state, i, byTile.get(i));
      const { x, z } = tileCenter(grid, i);
      if (p.farm > 0) this.disk(x, z, 0.98, 0, p.farm, 0.12, true);
      if (p.forest > 0) this.disk(x, z, 1.05, 1, p.forest, 0.5);
      if (p.dirt > 0) this.disk(x, z, 0.62, 2, p.dirt, 0.5);
      const g = glow?.[i] ?? 0;
      if (g > 0) this.disk(x, z, 1.0, 3, g, 0.35, true);
    }
    // Footpaths: worn tiles joined to worn neighbours, darker where more feet passed.
    for (let i = 0; i < grid.size; i++) {
      const wi = pathStrength(state.wear[i] ?? 0);
      if (wi <= 0) continue;
      const p = tileCenter(grid, i);
      for (const n of grid.neighbors[i] ?? []) {
        if (n < i) continue;
        const wn = pathStrength(state.wear[n] ?? 0);
        if (wn <= 0) continue;
        const q = tileCenter(grid, n);
        this.line(p.x, p.z, q.x, q.z, PATH_WIDTH, 2, Math.min(wi, wn));
      }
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
}

/** Wear below this leaves no visible path; at `PATH_FULL` the path is fully trodden. */
const PATH_MIN = 3;
const PATH_FULL = 18;
const PATH_WIDTH = 0.17;
const PATH_DARKNESS = 0.8;

function pathStrength(wear: number): number {
  return wear < PATH_MIN ? 0 : Math.min(1, (wear - PATH_MIN) / (PATH_FULL - PATH_MIN)) * PATH_DARKNESS;
}

function tilePaint(s: SimState, i: number, b: SimState["buildings"][number] | undefined): Paint {
  let forest = 0;
  const { slots, matureYears } = BALANCE.trees;
  const grown = matureYears * BALANCE.time.ticksPerYear;
  for (let k = 0; k < slots; k++) {
    const idx = slotIndex(i, k);
    const st = s.treeState[idx];
    if (st === TreeState.Alive) forest += 0.3 + 0.7 * Math.min(1, (s.treeAge[idx] ?? 0) / grown);
    else if (st === TreeState.Falling || st === TreeState.Stump) forest += 0.3;
  }
  forest = Math.min(1, forest / (slots * 0.75));
  if (!b) return { farm: 0, forest, dirt: 0 };
  if (b.ruin > 0) return { farm: 0, forest, dirt: 0.5 };
  if (b.kind === "farm") return { farm: b.built ? 1 : 0.4, forest: 0, dirt: 0 };
  if (b.kind === "levee") return { farm: 0, forest, dirt: 0.4 };
  return { farm: 0, forest: 0, dirt: b.built ? 0.85 : 0.6 };
}

const TERRAIN_FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D tGrass, tGrassN, tSand, tSandN, tRock, tRockN, tSoil, tSoilN, tForest, tForestN, tOverlay;
uniform vec2 uOvMin, uOvSize;
uniform float uTime;
uniform vec3 uGlowColor;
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
totalEmissiveRadiance += uGlowColor * gOv.a * (0.3 + 0.22 * sin(uTime * 3.0 + vWPos.x * 0.9 + vWPos.z * 0.6));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.75, 1.0), gOv.a * 0.45);
`;
