import {
  ACESFilmicToneMapping,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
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
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { BALANCE } from "../content/balance";
import { BUILDINGS } from "../content/buildings";
import type { Island } from "../sim/island";
import type { Echo } from "../sim/sim";
import { slotIndex, type SimState } from "../sim/state";
import { Terrain, TreeState, type Building, type BuildingKind, type Disaster, type Villager } from "../sim/types";
import { floodTiles } from "../sim/world";
import { loadTextures, type Textures } from "./assets";
import { Kit } from "./kit";
import { HEX_RADIUS, landExtent, tileCenter } from "./layout";
import { makeMaterials, windTime, type Materials } from "./materials";
import { rand } from "./noise2";
import * as P from "./props";
import { TerrainMesh } from "./terrain";
import { Water } from "./water";

/** What the scene draws this frame. */
export interface SceneView {
  readonly island: Island;
  readonly state: SimState;
  readonly echoes: readonly Echo[];
  /** How far the sim is towards its next step (0..1), for smooth motion between steps. */
  readonly alpha: number;
  /** The tile the build menu is open on, or -1. */
  readonly selected: number;
  /** A suggested tile (tutorial hint), or -1. */
  readonly hint: number;
  /** Per-tile glow (disaster warning), or null, and which disaster it warns of. */
  readonly glow: Float32Array | null;
  readonly danger: Disaster | null;
  /** The villager the player picked (marked), and whether the camera follows them. */
  readonly villager: number;
  readonly follow: boolean;
}

export interface SceneCallbacks {
  onTileTap(tile: number, x: number, y: number): void;
  /** A tap landed on (or right next to) a villager. */
  onVillagerTap(id: number): void;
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
const ZOOM_MIN = 0.22;
const ZOOM_MAX = 1.25;
const ZOOM_DEFAULT = 0.66;
/** How far the view leans from the island centre towards the village. */
const FOCUS_PULL = 0.7;
/** A finished building springs up: how long (s) and how far it stretches. */
const POP_SECONDS = 0.55;
const POP_STRETCH = 0.22;
/** Reaching a new era swings the camera round the island a little. */
const ERA_SWING = 0.5;
const ERA_ZOOM_DIP = 0.85;
const ERA_DIP_SECONDS = 1.6;
const PAN_SPEED = 0.0028;
const KEY_PAN = 0.6;
const DAMPING = 10;
const FRAME_MARGIN = 1.02;
const PROP_HEIGHT = 1.2;
const SUN_ELEVATION_DEG = 34;
const SUN_AZIMUTH_DEG = 215;
const MILL_SPIN = 1.1;
const TREES_PER_TILE = BALANCE.trees.slots;
const GRASS_PER_TILE = 26;
const GRASS_NEAR_HOUSE = 10;
const GRASS_UNDER_TREES = 7;
const WHEAT_SPACING = 0.15;
const SMOKE_PUFFS = 6;
const SMOKE_LIFE = 5;
const MAX_CHIMNEYS = 48;
const MAX_VILLAGERS = 120;
const VILLAGER_SCALE = 1.9;
const CHILD_SCALE = 0.7;
/** Family smock colours: earthy, distinct, readable on grass. */
const FAMILY_COLORS = [0xc0392b, 0x2e6eb5, 0xe2a832, 0x7d4fa8, 0x2f9e7a, 0xd96c2c, 0x5b7f2a, 0xb83a7a, 0x3c8fbf, 0x8a5a36, 0x9aa1a8, 0xe0c552];
const RING_POOL = 8;
const DEG = Math.PI / 180;
const MAX_PIXEL_RATIO = 1.75;
const MIN_PIXEL_RATIO = 0.6;
const LOW_SHADOW_MAP = 1024;
/** Frames slower than this (seconds, smoothed) for a while lower the resolution. */
const SLOW_FRAME = 1 / 40;
const FAST_FRAME = 1 / 75;
const QUALITY_PATIENCE = 1.5;
const WALL_TINTS = [0xfffaf0, 0xf6ead2, 0xf3e1c4, 0xf7e7dc, 0xefe9dc];
/** Warning glow per disaster. */
const GLOW_COLORS: Readonly<Record<Disaster, number>> = { flood: 0x4aa8ff, storm: 0xb7c8ff, fire: 0xff6a2a, blight: 0xc9a227 };
/** A tap within this many pixels of a villager picks them. */
const PICK_PX = 22;
const BLIGHT_TINT = new Color(0.62, 0.48, 0.3);
/** During a storm the light dims to this share and the fog closes in. */
const STORM_DIM = 0.55;
const EXPOSURE = 0.62;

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
  private ghosts: Partial<Record<BuildingKind, Kit>> = {};
  private treeSlots: Slot[][] = [];
  private grassSlots: Slot[][] = [];
  private wheatSlots: Slot[][] = [];
  private anchors: Anchor[] = [];
  /** Yaw towards the open sea, for piers and fishers. */
  private seaYaw: number[] = [];
  /** Yaw towards the river, for levees. */
  private riverYaw: number[] = [];
  private islandObjects: Object3D[] = [];
  private chimneys: Vector3[] = [];
  private mills: { hub: Vector3; yaw: number; s: number; phase: number }[] = [];
  private propKey = "";
  private lastTick = -1;
  private readonly walkers = new Map<number, { px: number; pz: number; cx: number; cz: number; yaw: number; moving: boolean }>();
  /** Where each villager was drawn this frame (for taps and following). */
  private readonly drawn = new Map<number, Vector3>();
  private fires: Anchor[] = [];
  private stormLevel = 0;
  private glowDanger: Disaster | null = null;
  private ringKey = "";
  private yaw = YAW_DEFAULT;
  private pitch = PITCH_DEFAULT;
  private zoom = ZOOM_DEFAULT;
  private readonly goal = { yaw: YAW_DEFAULT, pitch: PITCH_DEFAULT, zoom: ZOOM_DEFAULT };
  private zoomInit = false;
  /** Where the camera looks (x, z), and where the player has panned it; null follows the village. */
  private readonly focus = new Vector2(0, 0);
  private pan: Vector2 | null = null;
  private villageCentre = new Vector2(0, 0);
  private time = 0;
  private pixelRatio = 1;
  /** Off for screenshots and tests, where frame times say nothing about a player's GPU. */
  adaptive = true;
  private frameAvg = 0;
  /** The sun casts the shadows; weak GPUs get a smaller shadow map once resolution alone isn't enough. */
  private sun: DirectionalLight | null = null;
  private lowShadows = false;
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
  private readonly xAxis = new Vector3(1, 0, 0);
  private readonly tilt = new Quaternion();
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
    this.sun = sun;
    this.scene.add(new HemisphereLight(0xcfe6ff, 0x4d4130, 0.35));

    this.build();
    this.bindPointer();
    this.resize();
    this.resizer.observe(host);
  }

  private readonly resizer = new ResizeObserver(() => this.resize());
  /** Buildings seen finished, and when each one finished (for the pop). */
  private readonly builtSeen = new Set<number>();
  private readonly popAt = new Map<number, number>();
  private seenInit = false;
  private eraSeen = -1;
  private eraDipUntil = 0;
  private zoomBeforeDip = 0;
  /** The tutorial's suggested plot this frame, or -1. */
  private hintTile = -1;
  private onKey: ((e: KeyboardEvent) => void) | null = null;

  /** Tear the scene down (switching islands builds a new one in the same host). */
  dispose(): void {
    this.resizer.disconnect();
    if (this.onKey) window.removeEventListener("keydown", this.onKey);
    this.scene.traverse((o) => {
      const m = o as { geometry?: { dispose(): void } };
      m.geometry?.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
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
      mill: kit(P.millTower(m), 16),
      sails: kit(P.millSails(m), 16),
      pier: kit(P.pier(m), 4),
      ruin: kit(P.ruin(m), n),
      woodcutter: kit(P.woodcutterHut(m), n),
      forester: kit(P.foresterLodge(m), n),
      fisher: kit(P.fisherHut(m), n),
      storehouse: kit(P.storehouse(m), n),
      levee: kit(P.levee(m), n),
      quarry: kit(P.quarry(m), n),
      well: kit(P.well(m), n),
      bakery: kit(P.bakery(m), n),
      townhouse: kit(P.townhouse(m), n),
      workshop: kit(P.workshop(m), n),
      market: kit(P.market(m), 4),
      school: kit(P.school(m), 2),
      harbour: kit(P.harbour(m), 4),
      seawall: kit(P.seawall(m), n),
      lighthouse: kit(P.lighthouse(m), 2),
      clocktower: kit(P.clocktower(m), 2),
      wonder: kit(P.wonder(m), 2),
      flames: kit(P.flames(m), n, false),
      marker: kit(P.marker(m), 2, false),
      scaffold: kit(P.scaffold(m), n),
      body: kit(P.villagerBody(m), MAX_VILLAGERS),
      head: kit(P.villagerHead(m), MAX_VILLAGERS),
      log: kit(P.carriedLog(m), MAX_VILLAGERS),
      sack: kit(P.carriedSack(m), MAX_VILLAGERS),
      block: kit(P.carriedStone(m), MAX_VILLAGERS),
    };
    // Echoes: every building's shape again, in one ghostly material.
    const ghostOf = (parts: P.Parts) => kit(parts.map(([g]) => [g, m.ghost] as const), n, false);
    this.ghosts = {
      house: ghostOf(P.cottage(m, false)),
      woodcutter: ghostOf(P.woodcutterHut(m)),
      forester: ghostOf(P.foresterLodge(m)),
      fisher: ghostOf(P.fisherHut(m)),
      storehouse: ghostOf(P.storehouse(m)),
      levee: ghostOf(P.levee(m)),
      quarry: ghostOf(P.quarry(m)),
      well: ghostOf(P.well(m)),
      mill: ghostOf(P.millTower(m)),
      farm: ghostOf(P.scaffold(m)),
      bakery: ghostOf(P.bakery(m)),
      workshop: ghostOf(P.workshop(m)),
      market: ghostOf(P.market(m)),
      school: ghostOf(P.school(m)),
      harbour: ghostOf(P.harbour(m)),
      seawall: ghostOf(P.seawall(m)),
      lighthouse: ghostOf(P.lighthouse(m)),
      clocktower: ghostOf(P.clocktower(m)),
      wonder: ghostOf(P.wonder(m)),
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

    // Flood water: pools that spread over the flood plain when the river rises.
    const pondGeo = new CircleGeometry(1.0, 24);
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
    this.propKey = "";
    this.walkers.clear();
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
    this.seaYaw = [];
    this.riverYaw = [];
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
      this.seaYaw.push(this.yawTowards(i, (t) => t === Terrain.Sea));
      this.riverYaw.push(this.yawTowards(i, (t) => t === Terrain.River));
    }
  }

  /** Yaw from a tile towards its neighbours of some terrain (0 if none). */
  private yawTowards(i: number, test: (t: Terrain) => boolean): number {
    const { grid, initial } = this.island;
    const c = tileCenter(grid, i);
    let dx = 0;
    let dz = 0;
    for (const nb of grid.neighbors[i] ?? []) {
      if (!test((initial.terrain[nb] ?? 0) as Terrain)) continue;
      const q = tileCenter(grid, nb);
      dx += q.x - c.x;
      dz += q.z - c.z;
    }
    return dx === 0 && dz === 0 ? 0 : Math.atan2(dx, dz);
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
    const fx = this.focus.x;
    const fz = this.focus.y;
    this.camera.position.set(fx + Math.sin(this.yaw) * flat, Math.sin(this.pitch) * dist, fz + Math.cos(this.yaw) * flat);
    this.camera.lookAt(fx, 0.3, fz);
    this.camera.updateProjectionMatrix();
  }

  private bindPointer(): void {
    const el = this.renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; yaw: number; pitch: number } | null = null;
    let pinch: { d: number; zoom: number; mx: number; my: number } | null = null;
    let panning = false;
    let dragging = false;
    el.addEventListener("pointerdown", (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        start = { x: e.clientX, y: e.clientY, yaw: this.goal.yaw, pitch: this.goal.pitch };
        dragging = false;
        panning = e.button === 2 || e.shiftKey;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.goal.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        dragging = true;
      }
    });
    el.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          this.goal.zoom = clamp(pinch.zoom * (pinch.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))), ZOOM_MIN, ZOOM_MAX);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          this.panBy(mx - pinch.mx, my - pinch.my);
          pinch.mx = mx;
          pinch.my = my;
        }
        return;
      }
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        dragging = true;
        el.setPointerCapture(e.pointerId);
      }
      if (dragging && panning) {
        this.panBy(e.movementX, e.movementY);
      } else if (dragging) {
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
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    this.onKey = (e: KeyboardEvent) => {
      const k = KEY_PAN / PAN_SPEED / (this.zoom * 60);
      if (e.key === "ArrowLeft" || e.key === "a") this.panBy(k, 0);
      else if (e.key === "ArrowRight" || e.key === "d") this.panBy(-k, 0);
      else if (e.key === "ArrowUp" || e.key === "w") this.panBy(0, k);
      else if (e.key === "ArrowDown" || e.key === "s") this.panBy(0, -k);
      else if (e.key === "+" || e.key === "=") this.goal.zoom = clamp(this.goal.zoom * 0.85, ZOOM_MIN, ZOOM_MAX);
      else if (e.key === "-") this.goal.zoom = clamp(this.goal.zoom / 0.85, ZOOM_MIN, ZOOM_MAX);
    };
    window.addEventListener("keydown", this.onKey);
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

  /** Slide the view by a screen-space drag (pixels), in the direction the camera faces. */
  private panBy(dx: number, dy: number): void {
    const k = PAN_SPEED * this.zoom * 30;
    const c = Math.cos(this.yaw);
    const sn = Math.sin(this.yaw);
    const base = this.pan ?? this.focus.clone();
    // On the ground, screen right is (cos yaw, -sin yaw) and the camera faces (-sin yaw, -cos yaw).
    // Dragging the land right moves the view left; dragging it down moves the view forward.
    base.x += (-dx * c - dy * sn) * k;
    base.y += (dx * sn - dy * c) * k;
    const { halfWidth, halfDepth } = landExtent(this.island.grid, this.island.initial.terrain);
    base.x = clamp(base.x, -halfWidth, halfWidth);
    base.y = clamp(base.y, -halfDepth, halfDepth);
    this.pan = base;
  }

  /** Follow the village again (after panning away). */
  recentre(): void {
    this.pan = null;
  }

  private tap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.terrain.mesh, false)[0];
    const tile = hit ? this.nearestTile(hit.point.x, hit.point.z) : -1;
    // The glowing tutorial plot always opens the build menu, even with villagers walking past it.
    const who = tile >= 0 && tile === this.hintTile ? -1 : this.villagerAt(clientX, clientY);
    if (who >= 0) {
      this.callbacks.onVillagerTap(who);
      return;
    }
    if (tile >= 0) this.callbacks.onTileTap(tile, clientX, clientY);
    else this.callbacks.onBackgroundTap();
  }

  /** The villager drawn nearest a screen point (within a finger's reach), or -1. */
  villagerAt(clientX: number, clientY: number): number {
    const rect = this.renderer.domElement.getBoundingClientRect();
    let best = -1;
    let bestD = PICK_PX;
    for (const [id, p] of this.drawn) {
      const v = this.v3.copy(p).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot(rect.left + ((v.x + 1) / 2) * rect.width - clientX, rect.top + ((1 - v.y) / 2) * rect.height - clientY);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }

  /** Screen position of a villager's head (tests), or null if not drawn. */
  villagerScreenPoint(id: number): { x: number; y: number } | null {
    const p = this.drawn.get(id);
    if (!p) return null;
    const v = new Vector3().copy(p).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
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
    const s = view.state;
    // Lean towards where people live, but keep the whole island in view.
    villageCentre(s, this.island, this.villageCentre);
    const followed = view.follow ? this.drawn.get(view.villager) : undefined;
    if (followed) this.pan = null;
    const target = followed ? new Vector2(followed.x, followed.z) : (this.pan ?? new Vector2(this.villageCentre.x * FOCUS_PULL, this.villageCentre.y * FOCUS_PULL));
    if (followed) this.goal.zoom = Math.min(this.goal.zoom, ZOOM_MIN * 1.6);
    if (!this.zoomInit) {
      this.focus.copy(target);
      this.zoomInit = true;
    }
    this.focus.lerp(target, 1 - Math.exp(-DAMPING * (followed ? 0.6 : 0.25) * dt));
    // Storms dim the light and pull the fog in.
    const storm = s.storm && s.storm.timer < BALANCE.storms.durationTicks ? Math.sin(Math.PI * Math.min(1, (s.storm.timer + view.alpha) / BALANCE.storms.durationTicks)) : 0;
    this.stormLevel += (storm - this.stormLevel) * Math.min(1, dt * 3);
    this.renderer.toneMappingExposure = EXPOSURE * (1 - (1 - STORM_DIM) * this.stormLevel);
    if (this.scene.fog instanceof Fog) this.scene.fog.near = 55 - 40 * this.stormLevel;
    if (view.danger !== this.glowDanger) {
      this.glowDanger = view.danger;
      if (view.danger) this.terrain.setGlowColor(GLOW_COLORS[view.danger]);
    }
    this.frameCamera();

    this.watchMilestones(s);
    // A rewind moves time backwards: forget where everyone was.
    if (s.tick < this.lastTick) this.walkers.clear();
    const newTick = s.tick !== this.lastTick;
    this.lastTick = s.tick;

    const sig = s.buildings.map((b) => `${b.id}:${b.built ? 1 : 0}${b.ruin}:${Math.round(progress(b) * 8)}:${Math.round(b.growth * 6)}:${b.level}${b.fire > 0 ? "f" : ""}${b.blight ? "b" : ""}`).join(",");
    const glowKey = view.glow ? Array.from(view.glow, (g) => Math.round(g * 4)).join("") : "";
    // Ground paint and slow props change at most a few times a second of game time.
    const slow = Math.floor(s.tick / BALANCE.time.ticksPerSecond);
    this.terrain.paint(s, view.glow, `${slow}|${sig}|${glowKey}`);
    const propKey = `${slow}|${sig}|${view.echoes.map((e) => e.tile).join(",")}`;
    if (propKey !== this.propKey || this.popAt.size > 0) {
      this.propKey = propKey;
      this.placeBuildings(view);
    }
    this.placeTrees(s, view.alpha);
    this.placeVillagers(s, view.alpha, newTick);
    this.placeFlood(view);
    this.placeFire();
    this.placeMarker(view);
    this.turnSails();
    this.updateRings(view);
    this.updateSmoke();
    const ghost = this.mat.ghost;
    ghost.opacity = 0.22 + 0.1 * Math.sin(this.time * 2.2);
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
    if (this.slowFor > QUALITY_PATIENCE && this.pixelRatio <= MIN_PIXEL_RATIO && !this.lowShadows && this.sun) {
      // Resolution is already as low as it goes: halve the shadow map, once.
      this.lowShadows = true;
      this.slowFor = 0;
      this.sun.shadow.mapSize.set(LOW_SHADOW_MAP, LOW_SHADOW_MAP);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      return;
    }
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

  private putScaled(kit: Kit | undefined, x: number, y: number, z: number, yaw: number, s: number, sy: number, color?: Color): void {
    if (!kit || s <= 0.01 || sy <= 0.01) return;
    this.m4.compose(this.v3.set(x, y, z), this.q.setFromAxisAngle(this.up, yaw), this.s3.set(s, sy, s));
    kit.add(this.m4, color);
  }

  /** Buildings, building sites, ruins, echoes, fields and the grass round them. */
  private placeBuildings(view: SceneView): void {
    const { grid } = this.island;
    const s = view.state;
    const kits = this.kits;
    const perFrame = new Set([kits.fir0, kits.fir1, kits.stump, kits.sails, kits.flames, kits.marker, kits.body, kits.head, kits.log, kits.sack, kits.block]);
    for (const kit of Object.values(kits)) if (!perFrame.has(kit)) kit.begin();
    for (const kit of Object.values(this.ghosts)) kit.begin();
    this.chimneys = [];
    this.mills = [];
    this.fires = [];
    const byTile = new Map<number, Building>();
    for (const b of s.buildings) byTile.set(b.tile, b);
    const housed = new Set(s.villagers.map((v) => v.home));
    for (let i = 0; i < grid.size; i++) {
      const an = this.anchors[i];
      if (!an) continue;
      const b = byTile.get(i);
      if (b) this.drawBuilding(b, i, an, housed.has(b.id), s);
      // Undergrowth: grass on open ground, a little under trees and round houses, none on fields.
      const t = this.island.initial.terrain[i];
      let trees = 0;
      for (let k = 0; k < TREES_PER_TILE; k++) if (s.treeState[slotIndex(i, k)] === TreeState.Alive) trees++;
      const onBuilding = b && b.ruin === 0;
      const count = t !== Terrain.Meadow && t !== Terrain.Forest ? 0 : onBuilding ? (b.kind === "farm" ? 0 : GRASS_NEAR_HOUSE) : trees > 1 ? GRASS_UNDER_TREES : GRASS_PER_TILE;
      const slots = this.grassSlots[i] ?? [];
      for (let k = 0; k < count; k++) {
        const g = slots[k];
        if (!g) continue;
        if (onBuilding && Math.hypot(g.x - an.x, g.z - an.z) < 0.5) continue;
        this.put(g.v === 2 ? kits.flowers : g.v === 0 ? kits.grass0 : kits.grass1, g.x, g.y, g.z, g.r, g.s);
      }
    }
    for (const e of view.echoes) {
      const an = this.anchors[e.tile];
      const kit = this.ghosts[e.kind];
      if (an && kit && !byTile.has(e.tile)) this.put(kit, an.x, an.y + 0.01, an.z, this.buildingYaw(e.kind, e.tile, an), 1);
    }
    for (const kit of Object.values(kits)) if (!perFrame.has(kit)) kit.end();
    for (const kit of Object.values(this.ghosts)) kit.end();
  }

  /** Height scale of a finished building: a quick overshoot just after it finishes, then 1. */
  private popScale(id: number): number {
    const at = this.popAt.get(id);
    if (at === undefined) return 1;
    const u = (this.time - at) / POP_SECONDS;
    if (u >= 1) {
      this.popAt.delete(id);
      return 1;
    }
    return 1 + POP_STRETCH * Math.sin(Math.PI * u) * (1 - u);
  }

  /** Note buildings that just finished (they pop) and eras just reached (the camera swings). */
  private watchMilestones(s: SimState): void {
    if (s.tick < this.lastTick) {
      // A rewind: what is finished now was not "just" finished.
      this.builtSeen.clear();
      this.seenInit = false;
    }
    for (const b of s.buildings) {
      if (!b.built || this.builtSeen.has(b.id)) continue;
      this.builtSeen.add(b.id);
      if (this.seenInit) this.popAt.set(b.id, this.time);
    }
    this.seenInit = true;
    if (this.eraSeen >= 0 && s.era > this.eraSeen) {
      this.goal.yaw += ERA_SWING;
      if (this.eraDipUntil === 0) this.zoomBeforeDip = this.goal.zoom;
      this.goal.zoom = clamp(this.zoomBeforeDip * ERA_ZOOM_DIP, ZOOM_MIN, ZOOM_MAX);
      this.eraDipUntil = this.time + ERA_DIP_SECONDS;
    }
    this.eraSeen = s.era;
    if (this.eraDipUntil > 0 && this.time > this.eraDipUntil) {
      this.goal.zoom = this.zoomBeforeDip;
      this.eraDipUntil = 0;
    }
  }

  private buildingYaw(kind: BuildingKind, i: number, an: Anchor): number {
    if (kind === "fisher" || kind === "dock" || kind === "harbour" || kind === "seawall") return this.seaYaw[i] ?? an.yaw;
    if (kind === "levee") return this.riverYaw[i] ?? an.yaw;
    return an.yaw;
  }

  private drawBuilding(b: Building, i: number, an: Anchor, lived: boolean, s: SimState): void {
    const kits = this.kits;
    const yaw = this.buildingYaw(b.kind, i, an);
    if (b.ruin > 0) {
      this.put(kits.ruin, an.x, an.y, an.z, yaw, 1);
      return;
    }
    if (b.fire > 0) {
      this.fires.push({ ...an, yaw });
      this.chimneys.push(new Vector3(an.x, an.y + 0.7, an.z));
    }
    // Sites rise out of their scaffolding as the builders work.
    const p = b.built ? 1 : progress(b);
    const rise = b.built ? this.popScale(b.id) : 0.08 + 0.92 * smooth(p);
    if (!b.built && b.kind !== "farm" && b.kind !== "levee" && b.kind !== "seawall") this.put(kits.scaffold, an.x, an.y, an.z, yaw, b.kind === "wonder" || b.kind === "lighthouse" || b.kind === "clocktower" ? 1.5 : 1);
    switch (b.kind) {
      case "dock":
        this.put(kits.pier, an.x - Math.sin(yaw) * 0.35, 0, an.z - Math.cos(yaw) * 0.35, yaw, 1);
        return;
      case "house": {
        this.color.setHex(WALL_TINTS[Math.floor(rand(i, 900) * WALL_TINTS.length)] ?? 0xffffff);
        const thatched = rand(i, 901) < 0.35;
        const sc = 0.95 + rand(i, 902) * 0.15;
        if (b.level > 1) {
          this.putScaled(kits.townhouse, an.x, an.y, an.z, yaw, sc, sc * rise);
          if (b.built && lived) this.chimneys.push(this.local({ ...an, yaw }, 0.62 * 0.32 * sc, 1.1 * sc, 0));
          return;
        }
        this.putScaled(thatched ? kits.thatched : kits.cottage, an.x, an.y, an.z, yaw, sc, sc * rise, this.color);
        if (b.built && lived) this.chimneys.push(this.local({ ...an, yaw }, 0.6 * 0.28 * sc, 0.98 * sc, -0.44 * 0.12 * sc));
        return;
      }
      case "farm": {
        if (!b.built) return;
        // The wheat grows towards each harvest, then is cut back.
        // Blight withers the crop: low, brown stalks until the new year.
        const h = b.blight ? 0.3 : 0.35 + 0.65 * b.growth;
        for (const w of this.wheatSlots[i] ?? []) this.putScaled(kits.wheat, w.x, w.y, w.z, w.r, w.s, w.s * h, b.blight ? BLIGHT_TINT : undefined);
        return;
      }
      case "mill": {
        this.putScaled(kits.mill, an.x, an.y, an.z, yaw, 1, rise);
        if (b.built) {
          const working = s.villagers.some((v) => v.job === b.id && v.phase === "act");
          this.mills.push({ hub: this.local({ ...an, yaw }, 0, 1.02, 0.3), yaw, s: 1, phase: working ? i : -1 });
        }
        return;
      }
      case "levee":
        this.putScaled(kits.levee, an.x + Math.sin(yaw) * 0.35, an.y, an.z + Math.cos(yaw) * 0.35, yaw, 1, rise);
        return;
      case "harbour":
        this.putScaled(kits.harbour, an.x, an.y, an.z, yaw, 1, rise);
        return;
      case "seawall":
        this.putScaled(kits.seawall, an.x, an.y, an.z, yaw, 1, rise);
        return;
      case "bakery":
      case "workshop":
        this.putScaled(kits[b.kind], an.x, an.y, an.z, yaw, 1, rise);
        if (b.built && b.workers.length > 0) this.chimneys.push(this.local({ ...an, yaw }, b.kind === "bakery" ? -0.82 * 0.32 : 0.7 * 0.36, 0.95, b.kind === "bakery" ? 0 : -0.1));
        return;
      default: {
        const kit = kits[b.kind];
        this.putScaled(kit, an.x, an.y, an.z, yaw, 1, rise);
        if (b.kind === "forester" && b.built) {
          // Saplings in the nursery bed.
          for (let k = 0; k < 3; k++) {
            const pt = this.local({ ...an, yaw }, 0.03 + k * 0.12, 0, 0.25);
            this.put(k % 2 ? kits.fir1 : kits.fir0, pt.x, an.y, pt.z, k, 0.18);
          }
        }
      }
    }
  }

  /** Every tree place: growing trees, trees toppling as they are felled, and stumps. */
  private placeTrees(s: SimState, alpha: number): void {
    const { grid } = this.island;
    const kits = this.kits;
    kits.fir0?.begin();
    kits.fir1?.begin();
    kits.stump?.begin();
    const grown = BALANCE.trees.matureYears * BALANCE.time.ticksPerYear;
    const fall = BALANCE.trees.fallTicks;
    for (let i = 0; i < grid.size; i++) {
      const slots = this.treeSlots[i];
      if (!slots) continue;
      for (let k = 0; k < TREES_PER_TILE; k++) {
        const idx = slotIndex(i, k);
        const st = s.treeState[idx];
        if (st === TreeState.None) continue;
        const t = slots[k];
        if (!t) continue;
        const kit = t.v === 0 ? kits.fir0 : kits.fir1;
        if (st === TreeState.Stump) {
          this.put(kits.stump, t.x, t.y + 0.01, t.z, t.r, t.s);
          continue;
        }
        const age = (s.treeAge[idx] ?? 0) + (st === TreeState.Alive ? alpha * s.mods.growth : 0);
        const size = t.s * (0.16 + 0.84 * smooth(age / (grown * 1.3)));
        this.color.setRGB(0.85 + rand(i, Math.round(t.r * 10)) * 0.3, 0.9 + rand(i, Math.round(t.s * 10)) * 0.2, 0.85);
        if (st === TreeState.Alive) {
          this.put(kit, t.x, t.y, t.z, t.r, size, this.color);
          continue;
        }
        // Falling: tips over away from its tile centre, faster as it goes.
        const f = Math.max(0, Math.min(1, 1 - ((s.treeTimer[idx] ?? 0) - alpha) / fall));
        const c = this.anchors[i];
        const dir = c ? Math.atan2(t.x - c.x, t.z - c.z) : t.r;
        this.q.setFromAxisAngle(this.up, dir).multiply(this.tilt.setFromAxisAngle(this.xAxis, f * f * Math.PI * 0.5));
        this.m4.compose(this.v3.set(t.x, t.y, t.z), this.q, this.s3.set(size, size, size));
        kit?.add(this.m4, this.color);
        this.put(kits.stump, t.x, t.y + 0.01, t.z, t.r, t.s);
      }
    }
    kits.fir0?.end();
    kits.fir1?.end();
    kits.stump?.end();
  }

  /** Where a villager stands at the current step (before smoothing between steps). */
  private villagerSpot(v: Villager, s: SimState): { x: number; z: number } {
    const { grid } = this.island;
    const jitter = { x: (rand(v.id, 1) - 0.5) * 0.5, z: (rand(v.id, 2) - 0.5) * 0.5 };
    const a = tileCenter(grid, v.at);
    if (v.path.length > 0) {
      const b = tileCenter(grid, v.next);
      const t = v.t;
      return { x: a.x + (b.x - a.x) * t + jitter.x * 0.4, z: a.z + (b.z - a.z) * t + jitter.z * 0.4 };
    }
    // Working at a tree: stand beside it.
    if (v.phase === "act" && v.goalSlot >= 0 && v.goalTile === v.at) {
      const t = this.treeSlots[v.at]?.[v.goalSlot];
      if (t) return { x: t.x + (a.x - t.x) * 0.25 + 0.08, z: t.z + (a.z - t.z) * 0.25 };
    }
    // Working a field: walk slowly along the rows.
    const job = s.buildings.find((b) => b.id === v.job);
    if (v.phase === "act" && job?.kind === "farm") {
      const w = Math.sin(s.tick * 0.05 + v.id) * 0.5;
      return { x: a.x + w, z: a.z + jitter.z };
    }
    return { x: a.x + jitter.x, z: a.z + jitter.z };
  }

  private placeVillagers(s: SimState, alpha: number, newTick: boolean): void {
    const kits = this.kits;
    for (const kit of [kits.body, kits.head, kits.log, kits.sack, kits.block]) kit?.begin();
    const seen = new Set<number>();
    const field = this.terrain.field;
    for (const v of s.villagers) {
      seen.add(v.id);
      let w = this.walkers.get(v.id);
      if (!w || newTick) {
        const spot = this.villagerSpot(v, s);
        if (!w) w = { px: spot.x, pz: spot.z, cx: spot.x, cz: spot.z, yaw: rand(v.id, 3) * 6.28, moving: false };
        else {
          w.px = w.cx;
          w.pz = w.cz;
          w.cx = spot.x;
          w.cz = spot.z;
        }
        const dx = w.cx - w.px;
        const dz = w.cz - w.pz;
        w.moving = Math.hypot(dx, dz) > 0.002;
        if (w.moving) w.yaw = Math.atan2(dx, dz);
        this.walkers.set(v.id, w);
      }
      const x = w.px + (w.cx - w.px) * alpha;
      const z = w.pz + (w.cz - w.pz) * alpha;
      const child = v.age < BALANCE.villagers.workAge;
      const sc = VILLAGER_SCALE * (child ? CHILD_SCALE + (1 - CHILD_SCALE) * (v.age / BALANCE.villagers.workAge) : 1);
      const working = v.phase === "act";
      const bob = w.moving ? Math.abs(Math.sin(this.time * 13 + v.id)) * 0.02 : working ? Math.abs(Math.sin(this.time * 7 + v.id)) * 0.012 : 0;
      const y = Math.max(field.height(x, z), 0.02) + bob;
      this.color.setHex(familyColor(v.family));
      const at = this.drawn.get(v.id);
      if (at) at.set(x, y + sc * 0.17, z);
      else this.drawn.set(v.id, new Vector3(x, y + sc * 0.17, z));
      this.put(kits.body, x, y, z, w.yaw, sc, this.color);
      this.put(kits.head, x, y, z, w.yaw, sc);
      if (v.carry === "wood" && v.carryAmount > 0) this.put(kits.log, x, y, z, w.yaw, sc);
      else if (v.carry === "wood") this.put(kits.log, x, y, z, w.yaw, sc * 0.8);
      else if (v.carry === "food") this.put(kits.sack, x, y, z, w.yaw, sc);
      else if (v.carry === "stone" || v.carry === "tools") this.put(kits.block, x, y, z, w.yaw, sc * (v.carry === "tools" ? 0.7 : 1));
      else if (v.carry === "gold") this.put(kits.sack, x, y, z, w.yaw, sc * 0.7);
    }
    for (const id of [...this.walkers.keys()]) if (!seen.has(id)) this.walkers.delete(id);
    for (const id of [...this.drawn.keys()]) if (!seen.has(id)) this.drawn.delete(id);
    for (const kit of [kits.body, kits.head, kits.log, kits.sack, kits.block]) kit?.end();
  }

  /** Burning buildings: tongues of flame that flicker, and smoke (drawn every frame). */
  private placeFire(): void {
    const kit = this.kits.flames;
    if (!kit) return;
    kit.begin();
    this.fires.forEach((an, k) => {
      const f = 0.85 + 0.25 * Math.sin(this.time * 17 + k * 3.1) + 0.1 * Math.sin(this.time * 29 + k);
      this.putScaled(kit, an.x, an.y, an.z, this.time * 0.6 + k, 1.1, f);
    });
    kit.end();
  }

  /** A gold marker over the villager the player picked. */
  private placeMarker(view: SceneView): void {
    const kit = this.kits.marker;
    if (!kit) return;
    kit.begin();
    const p = this.drawn.get(view.villager);
    if (p) this.put(kit, p.x, p.y + 0.05 * Math.sin(this.time * 4), p.z, this.time * 2, VILLAGER_SCALE);
    kit.end();
  }

  /** The river bursting its banks: water spreads over the flood plain, then drains away. */
  private placeFlood(view: SceneView): void {
    const s = view.state;
    this.ponds.count = 0;
    const f = s.flood;
    if (f) {
      const { peakTick, durationTicks } = BALANCE.floods;
      const t = f.timer + view.alpha;
      const level = t < peakTick ? smooth(t / peakTick) : 1 - smooth((t - peakTick) / (durationTicks - peakTick));
      const tiles = f.tiles.length > 0 ? f.tiles : floodTiles(view.island, s);
      for (const tile of tiles) {
        const an = this.anchors[tile];
        if (!an || level <= 0.01) continue;
        const sc = 0.4 + 0.85 * level;
        this.m4.compose(this.v3.set(an.x, this.terrain.field.height(an.x, an.z) + 0.04 + level * 0.14, an.z), this.q.identity(), this.s3.set(sc, 1, sc));
        this.ponds.setMatrixAt(this.ponds.count++, this.m4);
      }
    }
    this.ponds.instanceMatrix.needsUpdate = true;
  }

  private turnSails(): void {
    const sails = this.kits.sails;
    if (!sails) return;
    sails.begin();
    for (const m of this.mills) {
      this.m4.compose(m.hub, this.q.setFromAxisAngle(this.up, m.yaw), this.s3.set(m.s, m.s, m.s));
      this.m4.multiply(this.spin.makeRotationZ(m.phase < 0 ? 0.4 : this.time * MILL_SPIN + m.phase));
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
    this.hintTile = view.hint;
    const tiles: number[] = [];
    if (view.selected >= 0) tiles.push(view.selected);
    if (view.hint >= 0 && view.hint !== view.selected) tiles.push(view.hint);
    const key = `${view.selected}|${view.hint}`;
    if (key !== this.ringKey) {
      this.ringKey = key;
      this.rings.forEach((ring, k) => {
        const tile = tiles[k];
        ring.visible = tile !== undefined;
        if (tile === undefined) return;
        ring.geometry.dispose();
        ring.geometry = this.hexRing(tile);
        (ring.material as MeshBasicMaterial).color.setHex(tile === view.selected ? 0xffffff : 0xffd36b);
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
}

/** The centre of the village (its buildings), written into `out`. Returns whether there are any. */
function villageCentre(s: SimState, island: Island, out: Vector2): boolean {
  let x = 0;
  let z = 0;
  let n = 0;
  for (const b of s.buildings) {
    const c = tileCenter(island.grid, b.tile);
    x += c.x;
    z += c.z;
    n++;
  }
  if (n > 0) out.set(x / n, z / n);
  return n > 0;
}

/** How far a building site has come, 0..1 (hauls first, then the building work). */
export function progress(b: Building): number {
  if (b.built) return 1;
  const def = BUILDINGS[b.kind];
  const total = def.hauls + def.work;
  if (total <= 0) return 1;
  return Math.max(0, Math.min(1, (def.hauls - b.hauls + def.work - b.work) / total));
}

export function familyColor(family: string): number {
  let h = 0;
  for (let i = 0; i < family.length; i++) h = (h * 31 + family.charCodeAt(i)) >>> 0;
  return FAMILY_COLORS[h % FAMILY_COLORS.length] ?? 0xffffff;
}
