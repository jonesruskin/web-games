import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DirectionalLight,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Points,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { BALANCE } from "../content/balance";
import type { History, Snapshot } from "../sim/history";
import { firstDivergence } from "../sim/ledger";
import type { Nudge } from "../sim/types";
import { Building, Terrain } from "../sim/types";
import type { Island } from "../sim/world";
import { loadTextures, type Textures } from "./assets";
import { Kit } from "./kit";
import { HEX_RADIUS, Prop, landExtent, propAt, tileCenter } from "./layout";
import { makeMaterials, windTime, type Materials } from "./materials";
import { rand } from "./noise2";
import * as P from "./props";
import { TerrainMesh } from "./terrain";
import { Water } from "./water";

/** What the scene draws this frame. */
export interface SceneView {
  readonly history: History;
  /** The untouched history, for the ripple glow on changed tiles. */
  readonly baseline: History;
  /** Displayed year; fractional during the fast-forward. */
  readonly year: number;
  /** Tiles that glow as targets (where the boulder can roll). */
  readonly targets: readonly number[];
  /** The tile the nudge menu is open on, or -1. */
  readonly selected: number;
  /** Nudges to mark with time anchors. */
  readonly nudges: readonly Nudge[];
  /** A ripple wave spreading from a tile, 0..1 through its life, or null. */
  readonly wave: { readonly tile: number; readonly t: number } | null;
}

export interface SceneCallbacks {
  onTileTap(tile: number, x: number, y: number): void;
  onBackgroundTap(): void;
}

interface Anchor {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface Slot {
  x: number;
  y: number;
  z: number;
  s: number;
  r: number;
  v: number;
}

const FOV = 32;
const DRAG_THRESHOLD_PX = 6;
const ORBIT_SPEED = 0.0055;
const PITCH_SPEED = 0.004;
const PITCH_MIN = 0.5;
const PITCH_MAX = 1.3;
const PITCH_DEFAULT = 0.86;
const YAW_DEFAULT = 0.35;
const ZOOM_MIN = 0.45;
const ZOOM_MAX = 1.25;
const DAMPING = 10;
const FRAME_MARGIN = 1.02;
const PROP_HEIGHT = 1.2;
const SUN_ELEVATION_DEG = 34;
const SUN_AZIMUTH_DEG = 215;
const GLOW_YEARS = 14;
const MILL_SPIN = 1.1;
const TREES_PER_TILE = 3;
const GRASS_PER_TILE = 26;
const GRASS_NEAR_HOUSE = 10;
const GRASS_UNDER_TREES = 7;
const WHEAT_SPACING = 0.15;
const STUMP_YEARS = 7;
const SMOKE_PUFFS = 6;
const SMOKE_LIFE = 5;
const MAX_CHIMNEYS = 48;
const MAX_PINS = 8;
const RING_POOL = 8;
const DEG = Math.PI / 180;
const MAX_PIXEL_RATIO = 1.75;
const MIN_PIXEL_RATIO = 0.6;
/** Frames slower than this (seconds, smoothed) for a while lower the resolution. */
const SLOW_FRAME = 1 / 40;
const FAST_FRAME = 1 / 75;
const QUALITY_PATIENCE = 1.5;
const WALL_TINTS = [0xfffaf0, 0xf6ead2, 0xf3e1c4, 0xf7e7dc, 0xefe9dc];

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Whether a point (relative to a tile centre) lies inside a pointy-top hexagon of radius r. */
function insideHex(x: number, z: number, r: number): boolean {
  const apothem = (r * Math.sqrt(3)) / 2;
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) if (Math.abs(x * Math.cos(a) + z * Math.sin(a)) > apothem) return false;
  return true;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** The living diorama: sculpted terrain, sea, sky, forests, fields, villages, smoke. */
export class IslandScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 3000);
  private readonly raycaster = new Raycaster();
  private readonly tex: Textures;
  private readonly mat: Materials;
  private readonly sunDir: Vector3;
  private terrain!: TerrainMesh;
  private water!: Water;
  private kits!: Record<string, Kit>;
  private ponds!: InstancedMesh;
  private smoke!: Points;
  private rings: Mesh[] = [];
  private pins!: InstancedMesh;
  private beams!: InstancedMesh;
  private treeSlots: Slot[][] = [];
  private grassSlots: Slot[][] = [];
  private wheatSlots: Slot[][] = [];
  private anchors: Anchor[] = [];
  private damPose: (Anchor | null)[] = [];
  private islandObjects: Object3D[] = [];
  private chimneys: Vector3[] = [];
  private mills: { hub: Vector3; yaw: number; s: number; phase: number }[] = [];
  private propHistory: History | null = null;
  private propKey = "";
  private readonly divergence = new WeakMap<History, Int16Array>();
  private lastHistory: History | null = null;
  private ringKey = "";
  private yaw = YAW_DEFAULT;
  private pitch = PITCH_DEFAULT;
  private zoom = 1;
  private readonly goal = { yaw: YAW_DEFAULT, pitch: PITCH_DEFAULT, zoom: 1 };
  private time = 0;
  private pixelRatio = 1;
  /** Off for screenshots and tests, where frame times say nothing about a player's GPU. */
  adaptive = true;
  private frameAvg = 0;
  private slowFor = 0;
  private fastFor = 0;
  private bottomInset = 0;
  private topInset = 0;
  private leftInset = 0;
  private width = 1;
  private height = 1;
  private readonly m4 = new Matrix4();
  private readonly spin = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v3 = new Vector3();
  private readonly s3 = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly color = new Color();

  private constructor(
    private readonly host: HTMLElement,
    private island: Island,
    private readonly callbacks: SceneCallbacks,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.62;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.touchAction = "none";

    this.tex = loadTextures(this.renderer);
    this.mat = makeMaterials(this.tex);

    // A physical sky drawn behind everything and baked into the scene's ambient light.
    this.sunDir = new Vector3().setFromSphericalCoords(1, (90 - SUN_ELEVATION_DEG) * DEG, SUN_AZIMUTH_DEG * DEG);
    this.scene.add(this.makeSky());
    const envScene = new Scene();
    envScene.add(this.makeSky());
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0, 0.1, 3000).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.scene.fog = new Fog(new Color(0.7, 0.8, 0.88), 55, 160);

    const sun = new DirectionalLight(new Color(1.0, 0.93, 0.82), 3.4);
    sun.position.copy(this.sunDir).multiplyScalar(40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -15;
    sc.right = 15;
    sc.top = 15;
    sc.bottom = -15;
    sc.near = 5;
    sc.far = 90;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);
    this.scene.add(new HemisphereLight(0xcfe6ff, 0x4d4130, 0.35));

    this.build();
    this.bindPointer();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(host);
  }

  static create(host: HTMLElement, island: Island, callbacks: SceneCallbacks): IslandScene {
    return new IslandScene(host, island, callbacks);
  }

  /** Resolves once the textures are in (or failed). */
  get ready(): Promise<void> {
    return this.tex.ready;
  }

  private makeSky(): Sky {
    const sky = new Sky();
    sky.scale.setScalar(2000);
    const u = sky.material.uniforms;
    if (u.turbidity) u.turbidity.value = 4.5;
    if (u.rayleigh) u.rayleigh.value = 1.4;
    if (u.mieCoefficient) u.mieCoefficient.value = 0.004;
    if (u.mieDirectionalG) u.mieDirectionalG.value = 0.86;
    (u.sunPosition?.value as Vector3 | undefined)?.copy(this.sunDir);
    return sky;
  }

  // -------------------------------------------------------------------------------------------
  // Building the island

  private add(o: Object3D): void {
    this.scene.add(o);
    this.islandObjects.push(o);
  }

  private build(): void {
    for (const o of this.islandObjects) this.scene.remove(o);
    this.islandObjects = [];
    const { grid } = this.island;
    const m = this.mat;
    const n = grid.size;
    this.terrain = new TerrainMesh(this.island, this.tex);
    this.add(this.terrain.mesh);
    const ext = landExtent(grid, this.island.initial.terrain);
    this.water = new Water(this.terrain.field, this.sunDir, new Vector2(0, 0), Math.max(ext.halfWidth, ext.halfDepth) + 8);
    this.add(this.water.ocean);
    if (this.water.river) this.add(this.water.river);

    const kit = (parts: P.Parts, capacity: number, shadows = true) => {
      const k = new Kit(parts, capacity, shadows);
      for (const mesh of k.meshes) this.add(mesh);
      return k;
    };
    const fir0 = kit(P.firTree(m, 0), n * TREES_PER_TILE);
    const fir1 = kit(P.firTree(m, 1), n * TREES_PER_TILE);
    for (const k of [fir0, fir1]) {
      const crown = k.meshes[1];
      if (crown) crown.customDepthMaterial = m.needlesDepth;
    }
    this.kits = {
      fir0,
      fir1,
      stump: kit(P.stump(m), n * TREES_PER_TILE),
      grass0: kit(P.grassTuft(m, 1, false), n * GRASS_PER_TILE, false),
      grass1: kit(P.grassTuft(m, 2, false), n * GRASS_PER_TILE, false),
      flowers: kit(P.grassTuft(m, 3, true), n * GRASS_PER_TILE, false),
      wheat: kit(P.wheatClump(m, 4), n * 80, false),
      cottage: kit(P.cottage(m, false), n),
      thatched: kit(P.cottage(m, true), n),
      bakery: kit(P.bakery(m), 8),
      mill: kit(P.millTower(m), 8),
      sails: kit(P.millSails(m), 8),
      pier: kit(P.pier(m), 4),
      ruin: kit(P.ruin(m), n),
      dam: kit(P.dam(m), n),
      boulder: kit(P.boulder(m, 3), n),
    };

    // Rocks on crags and a few beaches: scenery that never changes.
    const rocks = [kit(P.boulder(m, 11, 0.22), n * 4), kit(P.boulder(m, 23, 0.3), n * 4)];
    for (const r of rocks) r.begin();
    for (let i = 0; i < n; i++) {
      const t = this.island.initial.terrain[i];
      const count = t === Terrain.Rock ? 4 : t === Terrain.Sand && rand(i, 50) < 0.25 ? 1 : 0;
      const c = tileCenter(grid, i);
      for (let k = 0; k < count; k++) {
        const x = c.x + (rand(i, k + 51) - 0.5) * 1.3;
        const z = c.z + (rand(i, k + 61) - 0.5) * 1.3;
        const s = 0.6 + rand(i, k + 71) * 0.9;
        this.m4.compose(this.v3.set(x, this.terrain.field.height(x, z) - 0.05, z), this.q.setFromAxisAngle(this.up, rand(i, k) * 6.28), this.s3.set(s, s, s));
        rocks[k % 2]?.add(this.m4);
      }
    }
    for (const r of rocks) r.end();

    // Ponds: pools that appear where a dam backs the water up.
    const pondGeo = new CircleGeometry(0.85, 24);
    pondGeo.rotateX(-Math.PI / 2);
    this.ponds = new InstancedMesh(pondGeo, this.water.pondMaterial, n);
    this.ponds.count = 0;
    this.ponds.frustumCulled = false;
    this.ponds.renderOrder = 3;
    this.add(this.ponds);

    this.precomputeSlots();
    this.smoke = this.makeSmoke();
    this.add(this.smoke);

    // Selection rings (the only place the hex grid shows) and time anchors on nudged tiles.
    this.rings = [];
    for (let k = 0; k < RING_POOL; k++) {
      const ring = new Mesh(
        new BufferGeometry(),
        new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: DoubleSide }),
      );
      ring.visible = false;
      ring.renderOrder = 5;
      this.rings.push(ring);
      this.add(ring);
    }
    this.ringKey = "";
    this.pins = new InstancedMesh(new SphereGeometry(0.11, 16, 10), new MeshBasicMaterial({ color: 0xcff6ff }), MAX_PINS);
    this.beams = new InstancedMesh(
      new CylinderGeometry(0.03, 0.09, 1.6, 12, 1, true).translate(0, 0.8, 0),
      new MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }),
      MAX_PINS,
    );
    for (const p of [this.pins, this.beams]) {
      p.count = 0;
      p.frustumCulled = false;
      this.add(p);
    }
  }

  /** Fixed positions for trees, grass, wheat and buildings on every tile, so nothing jumps. */
  private precomputeSlots(): void {
    const { grid } = this.island;
    const field = this.terrain.field;
    const h = (x: number, z: number) => field.height(x, z);
    this.treeSlots = [];
    this.grassSlots = [];
    this.wheatSlots = [];
    this.anchors = [];
    this.damPose = [];
    for (let i = 0; i < grid.size; i++) {
      const c = tileCenter(grid, i);
      const trees: Slot[] = [];
      for (let k = 0; k < TREES_PER_TILE; k++) {
        const a = (k / TREES_PER_TILE) * Math.PI * 2 + rand(i, k) * 1.5;
        const r = 0.18 + rand(i, k + 3) * 0.38;
        const x = c.x + Math.cos(a) * r;
        const z = c.z + Math.sin(a) * r;
        trees.push({ x, y: h(x, z) - 0.02, z, s: 0.75 + rand(i, k + 6) * 0.5, r: rand(i, k + 9) * 6.28, v: rand(i, k + 12) < 0.6 ? 0 : 1 });
      }
      this.treeSlots.push(trees);
      const grass: Slot[] = [];
      for (let k = 0; k < GRASS_PER_TILE; k++) {
        const a = rand(i, k + 100) * Math.PI * 2;
        const r = Math.sqrt(rand(i, k + 200)) * 0.95;
        const x = c.x + Math.cos(a) * r;
        const z = c.z + Math.sin(a) * r;
        grass.push({ x, y: h(x, z), z, s: 0.7 + rand(i, k + 300) * 0.7, r: rand(i, k + 400) * 6.28, v: rand(i, k + 500) < 0.1 ? 2 : rand(i, k + 600) < 0.5 ? 0 : 1 });
      }
      this.grassSlots.push(grass);
      const wheat: Slot[] = [];
      const rot = rand(i, 700) * Math.PI;
      for (let gx = -8; gx <= 8; gx++) {
        for (let gz = -8; gz <= 8; gz++) {
          const lx = gx * WHEAT_SPACING;
          const lz = gz * WHEAT_SPACING * 0.8;
          const x = c.x + lx * Math.cos(rot) - lz * Math.sin(rot);
          const z = c.z + lx * Math.sin(rot) + lz * Math.cos(rot);
          // Fill the tile's own hexagon, so neighbouring farms join into one patchwork of fields.
          if (!insideHex(x - c.x, z - c.z, HEX_RADIUS * 0.9)) continue;
          wheat.push({ x, y: h(x, z), z, s: 0.85 + rand(i, gx * 31 + gz) * 0.3, r: rand(i, gx * 17 + gz) * 6.28, v: 0 });
        }
      }
      this.wheatSlots.push(wheat);
      // Buildings sit on the lowest point of their plot, so they never float on a slope.
      let base = Infinity;
      for (let k = 0; k < 6; k++) base = Math.min(base, h(c.x + Math.cos(k) * 0.3, c.z + Math.sin(k) * 0.3));
      this.anchors.push({ x: c.x, y: Math.max(base, h(c.x, c.z) - 0.12), z: c.z, yaw: (Math.floor(rand(i, 800) * 6) * Math.PI) / 3 + 0.25 });
      // Where a dam would sit on this tile's stretch of river, and which way it faces.
      this.damPose.push(this.island.initial.terrain[i] === Terrain.River ? this.damAt(c.x, c.z) : null);
    }
  }

  private damAt(x: number, z: number): Anchor | null {
    const curve = this.terrain.field.river;
    if (!curve) return null;
    let bestT = 0;
    let bestD = Infinity;
    for (let k = 0; k <= 200; k++) {
      const pt = curve.getPoint(k / 200);
      const d = Math.hypot(pt.x - x, pt.z - z);
      if (d < bestD) {
        bestD = d;
        bestT = k / 200;
      }
    }
    const pt = curve.getPoint(bestT);
    const tan = curve.getTangent(bestT);
    return { x: pt.x, y: this.terrain.field.levelAt(bestT) - 0.08, z: pt.z, yaw: Math.atan2(tan.x, tan.z) + Math.PI / 2 };
  }

  // -------------------------------------------------------------------------------------------
  // Chimney smoke

  private makeSmoke(): Points {
    const count = MAX_CHIMNEYS * SMOKE_PUFFS;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aLife", new BufferAttribute(new Float32Array(count), 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aLife;
        varying float vLife;
        uniform float uScale;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.05 + aLife * 0.3) * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * (1.0 - vLife) * min(1.0, vLife * 6.0) * 0.32;
          if (vLife <= 0.0 || a < 0.003) discard;
          gl_FragColor = vec4(vec3(0.88, 0.87, 0.85), a);
        }`,
    });
    const pts = new Points(g, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 4;
    return pts;
  }

  private updateSmoke(): void {
    const pos = this.smoke.geometry.getAttribute("position") as BufferAttribute;
    const life = this.smoke.geometry.getAttribute("aLife") as BufferAttribute;
    for (let c = 0; c < MAX_CHIMNEYS; c++) {
      const top = this.chimneys[c];
      for (let p = 0; p < SMOKE_PUFFS; p++) {
        const idx = c * SMOKE_PUFFS + p;
        if (!top) {
          life.setX(idx, 0);
          continue;
        }
        const t = (((this.time / SMOKE_LIFE + p / SMOKE_PUFFS + c * 0.137) % 1) + 1) % 1;
        pos.setXYZ(idx, top.x + t * 0.5 + Math.sin(t * 6 + c) * 0.04, top.y + t * 1.1, top.z - t * 0.25);
        life.setX(idx, t);
      }
    }
    pos.needsUpdate = true;
    life.needsUpdate = true;
    const u = (this.smoke.material as ShaderMaterial).uniforms.uScale;
    if (u) u.value = this.height * this.renderer.getPixelRatio() * 1.6;
  }

  // -------------------------------------------------------------------------------------------
  // Camera and input

  /** Leave room for the HUD: the island is framed inside these insets (CSS pixels). */
  setInsets(top: number, bottom: number, left = 0): void {
    if (top === this.topInset && bottom === this.bottomInset && left === this.leftInset) return;
    this.topInset = top;
    this.bottomInset = bottom;
    this.leftInset = left;
    this.frameCamera();
  }

  private resize(): void {
    this.width = Math.max(1, this.host.clientWidth);
    this.height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.width, this.height);
    this.frameCamera();
  }

  private frameCamera(): void {
    const usableHeight = Math.max(1, this.height - this.topInset - this.bottomInset);
    const usableWidth = Math.max(1, this.width - this.leftInset);
    const { halfWidth, halfDepth } = landExtent(this.island.grid, this.island.initial.terrain);
    const tanV = Math.tan((FOV * DEG) / 2);
    const tanBandV = tanV * (usableHeight / this.height);
    const tanBandH = tanV * (usableWidth / this.height);
    const radiusAlong = (a: number) => Math.hypot(halfWidth * Math.cos(a), halfDepth * Math.sin(a));
    const depth = radiusAlong(this.yaw + Math.PI / 2);
    const vExtent = depth * Math.sin(this.pitch) + PROP_HEIGHT * Math.cos(this.pitch);
    const hExtent = radiusAlong(this.yaw);
    const fit = Math.max(vExtent / tanBandV, hExtent / tanBandH) * FRAME_MARGIN + depth * Math.cos(this.pitch) * 0.6;
    const dist = fit * this.zoom;
    this.camera.fov = FOV;
    this.camera.aspect = this.width / this.height;
    this.camera.setViewOffset(this.width, this.height, -this.leftInset / 2, (this.bottomInset - this.topInset) / 2, this.width, this.height);
    const flat = Math.cos(this.pitch) * dist;
    this.camera.position.set(Math.sin(this.yaw) * flat, Math.sin(this.pitch) * dist, Math.cos(this.yaw) * flat);
    this.camera.lookAt(0, 0.3, 0);
    this.camera.updateProjectionMatrix();
  }

  private bindPointer(): void {
    const el = this.renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; yaw: number; pitch: number } | null = null;
    let pinch: { d: number; zoom: number } | null = null;
    let dragging = false;
    el.addEventListener("pointerdown", (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        start = { x: e.clientX, y: e.clientY, yaw: this.goal.yaw, pitch: this.goal.pitch };
        dragging = false;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.goal.zoom };
        dragging = true;
      }
    });
    el.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) this.goal.zoom = clamp(pinch.zoom * (pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))), ZOOM_MIN, ZOOM_MAX);
        return;
      }
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        dragging = true;
        el.setPointerCapture(e.pointerId);
      }
      if (dragging) {
        this.goal.yaw = start.yaw - dx * ORBIT_SPEED;
        this.goal.pitch = clamp(start.pitch + dy * PITCH_SPEED, PITCH_MIN, PITCH_MAX);
      }
    });
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        if (!dragging && !cancelled && start) this.tap(e.clientX, e.clientY);
        start = null;
        dragging = false;
      }
    };
    el.addEventListener("pointerup", (e) => end(e, false));
    el.addEventListener("pointercancel", (e) => end(e, true));
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.goal.zoom = clamp(this.goal.zoom * Math.exp(e.deltaY * 0.001), ZOOM_MIN, ZOOM_MAX);
      },
      { passive: false },
    );
  }

  private tap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.terrain.mesh, false)[0];
    const tile = hit ? this.nearestTile(hit.point.x, hit.point.z) : -1;
    if (tile >= 0) this.callbacks.onTileTap(tile, clientX, clientY);
    else this.callbacks.onBackgroundTap();
  }

  /** The land tile under a world point, or -1. */
  private nearestTile(x: number, z: number): number {
    const { grid, initial } = this.island;
    let best = -1;
    let bestD = HEX_RADIUS;
    for (let i = 0; i < grid.size; i++) {
      if (initial.terrain[i] === Terrain.Sea) continue;
      const c = tileCenter(grid, i);
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Screen position (CSS pixels) of a tile's ground, for tests and for anchoring menus. */
  tileScreenPoint(tile: number): { x: number; y: number } {
    const a = this.anchors[tile];
    if (!a) return { x: 0, y: 0 };
    const v = new Vector3(a.x, Math.max(0, this.terrain.field.height(a.x, a.z)), a.z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  setIsland(island: Island): void {
    if (island === this.island) return;
    this.island = island;
    this.build();
    this.frameCamera();
  }

  // -------------------------------------------------------------------------------------------
  // Per frame

  /** Draw one frame. `dt` is real seconds since the last frame (cosmetic motion only). */
  frame(dt: number, view: SceneView): void {
    this.time += dt;
    this.adaptQuality(dt);
    windTime.value = this.time;
    this.terrain.setTime(this.time);
    this.water.setTime(this.time);
    const k = 1 - Math.exp(-DAMPING * dt);
    this.yaw += (this.goal.yaw - this.yaw) * k;
    this.pitch += (this.goal.pitch - this.pitch) * k;
    this.zoom += (this.goal.zoom - this.zoom) * k;
    this.frameCamera();

    const { history, baseline } = view;
    const maxIndex = history.snapshots.length - 1;
    const y0 = Math.max(0, Math.min(maxIndex, Math.floor(view.year - BALANCE.time.startYear)));
    const y1 = Math.min(maxIndex, y0 + 1);
    const f = smooth(view.year - BALANCE.time.startYear - y0);
    const a = history.snapshots[y0];
    const b = history.snapshots[y1];
    if (!a || !b) return;

    // The ripple front: tiles glow as they first change, then fade.
    let glow: Float32Array | null = null;
    if (history.nudges.length > 0) {
      let div = this.divergence.get(history);
      if (!div) {
        div = firstDivergence(baseline, history);
        this.divergence.set(history, div);
      }
      glow = new Float32Array(div.length);
      for (let i = 0; i < div.length; i++) {
        const since = view.year - (div[i] ?? -1);
        if ((div[i] ?? -1) >= 0 && since >= 0 && since < GLOW_YEARS) glow[i] = 1 - since / GLOW_YEARS;
      }
    }
    if (history !== this.lastHistory) {
      this.terrain.invalidate();
      this.lastHistory = history;
    }
    this.terrain.paint(a, b, f, glow, view.wave);
    // Re-placing thousands of instances is the costliest part of a frame: only do it when the
    // shown moment changes. The mill sails turn every frame regardless.
    const propKey = `${y0}|${f.toFixed(3)}`;
    if (history !== this.propHistory || propKey !== this.propKey) {
      this.propHistory = history;
      this.propKey = propKey;
      this.placeProps(history, a, b, f, y0);
    }
    this.turnSails();
    this.updateRings(view);
    this.updatePins(view);
    this.updateSmoke();
    this.renderer.render(this.scene, this.camera);
  }

  /** Keep the frame rate up on weak GPUs by trading resolution, and win it back when there is headroom. */
  private adaptQuality(dt: number): void {
    if (dt <= 0 || !this.adaptive) return;
    this.frameAvg += (dt - this.frameAvg) * 0.1;
    this.slowFor = this.frameAvg > SLOW_FRAME ? this.slowFor + dt : 0;
    this.fastFor = this.frameAvg < FAST_FRAME ? this.fastFor + dt : 0;
    const best = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    let next = this.pixelRatio;
    if (this.slowFor > QUALITY_PATIENCE && this.pixelRatio > MIN_PIXEL_RATIO) next = Math.max(MIN_PIXEL_RATIO, this.pixelRatio - 0.2);
    else if (this.fastFor > QUALITY_PATIENCE * 4 && this.pixelRatio < best) next = Math.min(best, this.pixelRatio + 0.1);
    if (next === this.pixelRatio) return;
    this.pixelRatio = next;
    this.slowFor = 0;
    this.fastFor = 0;
    this.renderer.setPixelRatio(next);
    this.renderer.setSize(this.width, this.height);
  }

  private put(kit: Kit | undefined, x: number, y: number, z: number, yaw: number, s: number, color?: Color): void {
    if (!kit || s <= 0.01) return;
    this.m4.compose(this.v3.set(x, y, z), this.q.setFromAxisAngle(this.up, yaw), this.s3.set(s, s, s));
    kit.add(this.m4, color);
  }

  private placeProps(history: History, a: Snapshot, b: Snapshot, f: number, y0: number): void {
    const { grid } = this.island;
    const kits = this.kits;
    for (const kit of Object.values(kits)) kit.begin();
    this.ponds.count = 0;
    this.chimneys = [];
    this.mills = [];
    for (let i = 0; i < grid.size; i++) {
      const an = this.anchors[i];
      if (!an) continue;
      const pa = propAt(a, i);
      const pb = propAt(b, i);
      const treeScale = (s: Snapshot) => 0.25 + 0.75 * Math.min(1, (s.forestAge[i] ?? 0) / BALANCE.forest.matureAge);
      const sA = pa === Prop.Tree ? treeScale(a) : 1;
      const sB = pb === Prop.Tree ? treeScale(b) : 1;
      if (pa === pb) this.drawProp(pa, i, sA + (sB - sA) * f, an);
      else {
        this.drawProp(pa, i, sA * (1 - f), an);
        this.drawProp(pb, i, sB * f, an);
      }
      // Undergrowth: grass on open ground, a little under trees, none on fields, sand or rock.
      const cur = f < 0.5 ? a : b;
      const t = cur.terrain[i];
      const bld = cur.building[i];
      const open = t === Terrain.Meadow && (bld === Building.None || bld === Building.House || bld === Building.Ruin);
      const count = open ? (bld === Building.None ? GRASS_PER_TILE : GRASS_NEAR_HOUSE) : t === Terrain.Forest ? GRASS_UNDER_TREES : 0;
      const slots = this.grassSlots[i] ?? [];
      for (let k = 0; k < count; k++) {
        const s = slots[k];
        if (!s) continue;
        if (bld === Building.House && Math.hypot(s.x - an.x, s.z - an.z) < 0.45) continue;
        this.put(s.v === 2 ? kits.flowers : s.v === 0 ? kits.grass0 : kits.grass1, s.x, s.y, s.z, s.r, s.s);
      }
      // Stumps where trees were felled in the last few years.
      if (t === Terrain.Meadow && bld === Building.None) {
        for (let back = 1; back <= STUMP_YEARS; back++) {
          const prev = history.snapshots[y0 - back];
          if (prev && prev.terrain[i] === Terrain.Forest && (prev.forestAge[i] ?? 0) >= BALANCE.forest.matureAge) {
            for (const s of (this.treeSlots[i] ?? []).slice(0, 2)) this.put(kits.stump, s.x, s.y + 0.01, s.z, s.r, s.s);
            break;
          }
        }
      }
      // Ponds.
      const pondA = a.terrain[i] === Terrain.Pond ? 1 : 0;
      const pondB = b.terrain[i] === Terrain.Pond ? 1 : 0;
      const ps = pondA + (pondB - pondA) * f;
      if (ps > 0.01) {
        this.m4.compose(this.v3.set(an.x, this.terrain.field.height(an.x, an.z) + 0.06, an.z), this.q.identity(), this.s3.set(ps, 1, ps));
        this.ponds.setMatrixAt(this.ponds.count++, this.m4);
      }
    }
    for (const kit of Object.values(kits)) kit.end();
    this.ponds.instanceMatrix.needsUpdate = true;
  }

  private drawProp(p: Prop, i: number, s: number, an: Anchor): void {
    if (p === Prop.None || s <= 0.01) return;
    const kits = this.kits;
    const grow = smooth(s);
    switch (p) {
      case Prop.Tree:
        for (const t of this.treeSlots[i] ?? []) {
          this.color.setRGB(0.85 + rand(i, Math.round(t.r * 10)) * 0.3, 0.9 + rand(i, Math.round(t.s * 10)) * 0.2, 0.85);
          this.put(t.v === 0 ? kits.fir0 : kits.fir1, t.x, t.y, t.z, t.r, t.s * s, this.color);
        }
        return;
      case Prop.House: {
        this.color.setHex(WALL_TINTS[Math.floor(rand(i, 900) * WALL_TINTS.length)] ?? 0xffffff);
        const thatched = rand(i, 901) < 0.35;
        this.put(thatched ? kits.thatched : kits.cottage, an.x, an.y, an.z, an.yaw, grow * (0.95 + rand(i, 902) * 0.15), this.color);
        if (grow > 0.9) this.chimneys.push(this.local(an, 0.6 * 0.28, 0.98, -0.44 * 0.12));
        return;
      }
      case Prop.Bakery:
        this.color.setHex(0xfbf1dc);
        this.put(kits.bakery, an.x, an.y, an.z, an.yaw, grow, this.color);
        if (grow > 0.9) this.chimneys.push(this.local(an, -0.82 * 0.32, 1.05, 0));
        return;
      case Prop.Mill: {
        this.put(kits.mill, an.x, an.y, an.z, an.yaw, grow);
        // The sails turn about the hub on the front of the cap.
        this.mills.push({ hub: this.local(an, 0, 1.02 * grow, 0.3 * grow), yaw: an.yaw, s: grow, phase: i });
        return;
      }
      case Prop.Farm:
        for (const w of this.wheatSlots[i] ?? []) this.put(kits.wheat, w.x, w.y, w.z, w.r, w.s * grow);
        return;
      case Prop.Ruin:
        this.put(kits.ruin, an.x, an.y, an.z, an.yaw, s);
        return;
      case Prop.Dock: {
        // The pier runs out over the water, towards the open sea.
        const { grid, initial } = this.island;
        let dx = 0;
        let dz = 0;
        for (const nb of grid.neighbors[i] ?? []) {
          if (initial.terrain[nb] !== Terrain.Sea) continue;
          const c = tileCenter(grid, nb);
          dx += c.x - an.x;
          dz += c.z - an.z;
        }
        const yaw = Math.atan2(dx, dz);
        this.put(kits.pier, an.x - Math.sin(yaw) * 0.35, 0, an.z - Math.cos(yaw) * 0.35, yaw, 1);
        return;
      }
      case Prop.Boulder:
        this.put(kits.boulder, an.x, this.terrain.field.height(an.x, an.z) - 0.05, an.z, an.yaw, s);
        return;
      case Prop.Dam: {
        const pose = this.damPose[i];
        if (pose) this.put(kits.dam, pose.x, pose.y, pose.z, pose.yaw, s);
        return;
      }
    }
  }

  private turnSails(): void {
    const sails = this.kits.sails;
    if (!sails) return;
    sails.begin();
    for (const m of this.mills) {
      this.m4.compose(m.hub, this.q.setFromAxisAngle(this.up, m.yaw), this.s3.set(m.s, m.s, m.s));
      this.m4.multiply(this.spin.makeRotationZ(this.time * MILL_SPIN + m.phase));
      sails.add(this.m4);
    }
    sails.end();
  }

  /** A point in a building's own frame (x along its width, z out of its front), in world space. */
  private local(an: Anchor, x: number, y: number, z: number): Vector3 {
    const c = Math.cos(an.yaw);
    const s = Math.sin(an.yaw);
    return new Vector3(an.x + x * c + z * s, an.y + y, an.z - x * s + z * c);
  }

  private updateRings(view: SceneView): void {
    const tiles = view.selected >= 0 ? [view.selected, ...view.targets] : [...view.targets];
    const key = tiles.join(",");
    if (key !== this.ringKey) {
      this.ringKey = key;
      this.rings.forEach((ring, k) => {
        const tile = tiles[k];
        ring.visible = tile !== undefined;
        if (tile === undefined) return;
        ring.geometry.dispose();
        ring.geometry = this.hexRing(tile);
        (ring.material as MeshBasicMaterial).color.setHex(k === 0 && view.selected >= 0 ? 0xffffff : 0xffd36b);
      });
    }
    const pulse = 0.75 + 0.25 * Math.sin(this.time * 5);
    for (const r of this.rings) (r.material as MeshBasicMaterial).opacity = pulse;
  }

  /** A soft hexagonal outline draped over the ground around a tile. */
  private hexRing(tile: number): BufferGeometry {
    const c = tileCenter(this.island.grid, tile);
    const field = this.terrain.field;
    const pos: number[] = [];
    const per = 8;
    const steps = 6 * per;
    const corner = (k: number, r: number) => {
      const ang = (Math.PI / 3) * k + Math.PI / 6;
      return { x: c.x + Math.cos(ang) * r, z: c.z + Math.sin(ang) * r };
    };
    for (let s = 0; s <= steps; s++) {
      const k = Math.floor(s / per);
      const t = (s % per) / per;
      for (const r of [0.84, 0.98]) {
        const p0 = corner(k, r);
        const p1 = corner(k + 1, r);
        const x = p0.x + (p1.x - p0.x) * t;
        const z = p0.z + (p1.z - p0.z) * t;
        pos.push(x, Math.max(field.height(x, z), 0) + 0.06, z);
      }
    }
    const idx: number[] = [];
    for (let s = 0; s < steps; s++) {
      const a = s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    return g;
  }

  private updatePins(view: SceneView): void {
    let n = 0;
    for (const nudge of view.nudges) {
      if (n >= MAX_PINS || view.year < nudge.year) continue;
      const tile = nudge.verb === "move" ? nudge.to : nudge.tile;
      const an = this.anchors[tile];
      if (!an) continue;
      const g = Math.max(this.terrain.field.height(an.x, an.z), 0);
      this.m4.compose(this.v3.set(an.x, g + 1.75 + Math.sin(this.time * 2.5 + n) * 0.08, an.z), this.q.identity(), this.s3.set(1, 1, 1));
      this.pins.setMatrixAt(n, this.m4);
      this.m4.compose(this.v3.set(an.x, g, an.z), this.q.identity(), this.s3.set(1, 1, 1));
      this.beams.setMatrixAt(n, this.m4);
      n++;
    }
    this.pins.count = n;
    this.beams.count = n;
    this.pins.instanceMatrix.needsUpdate = true;
    this.beams.instanceMatrix.needsUpdate = true;
  }
}
