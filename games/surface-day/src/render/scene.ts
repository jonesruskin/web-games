import { Application, Container, Graphics, GraphicsContext, Rectangle, Texture, TilingSprite } from "pixi.js";
// Lets PixiJS run on pages whose security policy forbids eval (embedded or sandboxed portals).
import "pixi.js/unsafe-eval";
import { BALANCE } from "../content/balance";
import type { Founder } from "../content/founders";
import type { RoomId } from "../content/shelter";
import { RINGS, START_LAYOUT } from "../content/shelter";
import type { SimSnapshot } from "../sim/simulation";
import { gaugePosition } from "../ui/gauge";
import { PALETTE } from "../ui/palette";
import { drawDweller } from "./dweller";
import type { Rect, SceneLayout } from "./layout";
import { computeLayout } from "./layout";

/**
 * The shelter view: a living riso-print cutaway of Merriwell Library, the shelter
 * dug beneath it, and the irradiated town on the horizon. Drawn entirely in code.
 * The full shelter view (building, dragging dwellers) arrives in M2.
 */

const MISREGISTER = { x: 1.5, y: 1 };
const CONCRETE = 0x8e9c98;
const SOIL = 0xcdbb97;
const SHIRTS = [0xd9483b, 0x3e7a86, 0xb8694f, 0x2f6470, 0xc9573f, 0x5f8e94];
const DOOR_SLAM_SECONDS = 0.16;
const SHAKE_SECONDS = 0.45;

function lerpColor(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const mix = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

interface Walker {
  readonly founder: Founder;
  readonly view: Container;
  readonly room: Rect;
  x: number;
  target: number;
  pause: number;
  phase: number;
  readonly still: boolean;
  /** Figure height, cached (measuring bounds every frame is slow). */
  readonly height: number;
}

/** Something in a room that animates by changing a property, never by redrawing. */
type RoomFx =
  | { kind: "blink"; g: Graphics; speed: number }
  | { kind: "glow"; g: Graphics }
  | { kind: "spin"; g: Graphics }
  | { kind: "flicker"; g: Graphics }
  | { kind: "bubble"; g: Graphics; x: number; bottom: number; rise: number; offset: number };

interface Flake {
  readonly g: Graphics;
  x: number;
  y: number;
  speed: number;
  drift: number;
}

export interface SceneOptions {
  readonly founders: readonly Founder[];
  readonly onDwellerTap: (id: string) => void;
  /** A tap on empty scenery (used to close cards). */
  readonly onBackgroundTap: () => void;
  /** Start with the blast door open (the opening scene slams it). */
  readonly doorOpen: boolean;
}

export class ShelterScene {
  private readonly world = new Container();
  private readonly sky = new Graphics();
  private readonly ash = new Container();
  private readonly skyline = new Graphics();
  private readonly ground = new Graphics();
  private readonly misprint = new Graphics();
  private readonly ink = new Graphics();
  /** Layers that rarely change are rendered once into textures (much faster on weak GPUs). */
  private readonly skyLayer = new Container();
  private readonly staticLayer = new Container();
  private readonly fx = new Container();
  private roomFx: RoomFx[] = [];
  private readonly door = new Graphics();
  private readonly people = new Container();
  private readonly marks = new Graphics();
  private grain: TilingSprite | null = null;
  private layout: SceneLayout;
  private walkers: Walker[] = [];
  private flakes: Flake[] = [];
  private time = 0;
  private lastSkyKey = "";
  private doorT: number; // 1 = open, 0 = closed
  private slamAt = -1;
  private healed = 0;

  private constructor(
    private readonly app: Application,
    private readonly opts: SceneOptions,
  ) {
    this.doorT = opts.doorOpen ? 1 : 0;
    this.skyLayer.addChild(this.sky, this.skyline);
    this.staticLayer.addChild(this.ground, this.misprint, this.ink);
    this.world.addChild(this.skyLayer, this.ash, this.staticLayer, this.fx, this.door, this.people, this.marks);
    app.stage.addChild(this.world);
    this.layout = computeLayout(1, 1);
  }

  static async create(host: HTMLElement, opts: SceneOptions): Promise<ShelterScene> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      background: PALETTE.paper,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
      autoStart: false,
      preference: "webgl",
    });
    host.appendChild(app.canvas);
    const scene = new ShelterScene(app, opts);
    scene.addGrain();
    app.stage.eventMode = "static";
    app.stage.hitArea = app.screen;
    app.stage.on("pointertap", (e) => {
      if (e.target === app.stage) opts.onBackgroundTap();
    });
    app.renderer.on("resize", () => scene.relayout());
    scene.relayout();
    return scene;
  }

  /** Screen point at the middle of a dweller's body (for tests and UI pointers). */
  dwellerPoint(id: string): { x: number; y: number } | null {
    const w = this.walkers.find((x) => x.founder.id === id);
    return w ? { x: w.view.x, y: w.view.y - w.height * 0.45 } : null;
  }

  getLayout(): SceneLayout {
    return this.layout;
  }

  /** The blast door slams shut, with a shake (GDD Section 3, 0:00). */
  slamDoor(): void {
    if (this.doorT > 0) this.slamAt = this.time;
  }

  /** Paper grain, baked into the cached scenery texture so it costs nothing per frame. */
  private addGrain(): void {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    const ink = [0x1f, 0x4e, 0x5a] as const;
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = ink[0];
      img.data[i + 1] = ink[1];
      img.data[i + 2] = ink[2];
      img.data[i + 3] = Math.random() < 0.45 ? 10 + Math.random() * 26 : 0;
    }
    ctx.putImageData(img, 0, 0);
    this.grain = new TilingSprite({ texture: Texture.from(canvas), width: 1, height: 1 });
    this.grain.eventMode = "none";
    this.staticLayer.addChild(this.grain);
  }

  private relayout(): void {
    const r = this.app.renderer;
    this.layout = computeLayout(r.width / r.resolution, r.height / r.resolution);
    if (this.grain) {
      this.grain.width = this.layout.w;
      this.grain.height = this.layout.h;
    }
    this.lastSkyKey = "";
    this.drawGround();
    this.drawBunker();
    this.refreshCache(this.staticLayer);
    this.buildRoomFx();
    this.buildPeople();
    this.seedAsh();
  }

  private refreshCache(layer: Container): void {
    if (layer.isCachedAsTexture) layer.updateCacheTexture();
    else layer.cacheAsTexture({ resolution: this.app.renderer.resolution, antialias: true });
  }

  // ───────────────────────── static layers ─────────────────────────

  private drawGround(): void {
    const L = this.layout;
    const g = this.ground;
    g.clear();
    // Soil, with halftone grit and a few stones.
    g.rect(0, L.groundY, L.w, L.h - L.groundY).fill(SOIL);
    const step = Math.max(9, L.rem * 0.75);
    for (let y = L.groundY + step; y < L.h; y += step) {
      for (let x = ((y / step) % 2) * step * 0.5; x < L.w; x += step) {
        g.circle(x, y, step * 0.13);
      }
    }
    g.fill({ color: PALETTE.ink, alpha: 0.16 });
    const stones = 18;
    for (let i = 0; i < stones; i++) {
      const sx = ((i * 97) % 100) / 100 * L.w;
      const sy = L.groundY + (((i * 61) % 100) / 100) * (L.h - L.groundY);
      const sr = L.rem * (0.25 + ((i * 37) % 10) / 20);
      g.ellipse(sx, sy, sr * 1.4, sr).fill({ color: PALETTE.ink, alpha: 0.12 });
    }
    // Topsoil line and dead grass.
    g.rect(0, L.groundY, L.w, Math.max(3, L.rem * 0.25)).fill({ color: PALETTE.ink, alpha: 0.55 });
    for (let x = 4; x < L.w; x += L.rem * 0.9) {
      const h = L.rem * (0.3 + ((x * 7) % 5) / 10);
      g.moveTo(x, L.groundY).lineTo(x - 2, L.groundY - h).stroke({ width: 1.2, color: PALETTE.ink, alpha: 0.6 });
    }
  }

  private drawBunker(): void {
    const L = this.layout;
    const lineW = Math.max(2, L.rem * 0.14);
    for (const pass of ["misprint", "ink"] as const) {
      const g = pass === "ink" ? this.ink : this.misprint;
      const color = pass === "ink" ? PALETTE.ink : PALETTE.warning;
      const dx = pass === "ink" ? 0 : MISREGISTER.x;
      const dy = pass === "ink" ? 0 : MISREGISTER.y;
      const alpha = pass === "ink" ? 1 : 0.55;
      const stroke = { width: lineW, color, alpha, join: "round" as const };
      g.clear();
      const R = (r: Rect, inset = 0) => g.rect(r.x + dx + inset, r.y + dy + inset, r.w - inset * 2, r.h - inset * 2);

      // Library on the surface.
      this.drawLibrary(g, dx, dy, stroke, pass === "ink");

      // Access shaft with a ladder, from the library basement down to the blast door.
      const s = L.shaft;
      if (pass === "ink") g.rect(s.x, s.y, s.w, s.h).fill({ color: PALETTE.ink, alpha: 0.82 });
      R(s).stroke(stroke);
      const rungs = Math.max(4, Math.floor(s.h / (L.rem * 1.1)));
      for (let i = 1; i < rungs; i++) {
        const y = s.y + (s.h / rungs) * i + dy;
        g.moveTo(s.x + s.w * 0.25 + dx, y).lineTo(s.x + s.w * 0.75 + dx, y).stroke({ ...stroke, color: pass === "ink" ? PALETTE.paper : color, alpha: pass === "ink" ? 0.75 : alpha * 0.5 });
      }

      // Air vent: a pipe from the shelter roof up through the soil, capped above ground.
      const b = L.bunker;
      const vx = b.x + b.w * 0.6 + dx;
      const vw = Math.max(6, L.rem * 0.55);
      if (pass === "ink") g.rect(vx - vw / 2, L.groundY - L.rem * 1.6, vw, b.y - L.groundY + L.rem * 1.6).fill(CONCRETE);
      g.rect(vx - vw / 2, L.groundY - L.rem * 1.6 + dy, vw, b.y - L.groundY + L.rem * 1.6).stroke(stroke);
      if (pass === "ink") g.roundRect(vx - vw * 1.3, L.groundY - L.rem * 2.1, vw * 2.6, L.rem * 0.7, L.rem * 0.2).fill(CONCRETE);
      g.roundRect(vx - vw * 1.3, L.groundY - L.rem * 2.1 + dy, vw * 2.6, L.rem * 0.7, L.rem * 0.2).stroke(stroke);

      // Concrete shell.
      if (pass === "ink") {
        g.roundRect(b.x - L.wall * 0.6, b.y - L.wall * 0.6, b.w + L.wall * 1.2, b.h + L.wall * 1.2, L.wall).fill(CONCRETE);
        // Rebar dots in the concrete.
        for (let x = b.x; x < b.x + b.w; x += L.wall * 1.6) {
          g.circle(x, b.y + L.wall * 0.2, L.wall * 0.12).fill({ color: PALETTE.ink, alpha: 0.35 });
          g.circle(x, b.y + b.h - L.wall * 0.2, L.wall * 0.12).fill({ color: PALETTE.ink, alpha: 0.35 });
        }
      }
      g.roundRect(b.x - L.wall * 0.6 + dx, b.y - L.wall * 0.6 + dy, b.w + L.wall * 1.2, b.h + L.wall * 1.2, L.wall).stroke(stroke);

      // Rooms.
      START_LAYOUT.forEach((row, f) =>
        row.forEach((id, c) => {
          const r = L.rooms[f]?.[c];
          if (!r) return;
          if (pass === "ink") {
            if (id) g.rect(r.x, r.y, r.w, r.h).fill(PALETTE.paper);
            else this.drawUndug(g, r);
          }
          R(r).stroke(stroke);
          if (id) this.drawFurniture(g, id, r, dx, dy, stroke, pass === "ink");
        }),
      );
    }
  }

  private drawLibrary(g: Graphics, dx: number, dy: number, stroke: { width: number; color: number; alpha: number }, ink: boolean): void {
    const L = this.layout;
    const lib = L.library;
    const u = lib.h / 6;
    const x = lib.x + dx;
    const y = lib.y + dy;
    if (ink) {
      g.rect(lib.x, lib.y, lib.w, lib.h).fill(PALETTE.paper);
      g.poly([lib.x - u * 0.5, lib.y, lib.x + lib.w / 2, lib.y - u * 1.8, lib.x + lib.w + u * 0.5, lib.y]).fill(PALETTE.paper);
    }
    g.rect(x, y, lib.w, lib.h).stroke(stroke);
    g.poly([x - u * 0.5, y, x + lib.w / 2, y - u * 1.8, x + lib.w + u * 0.5, y]).stroke(stroke);
    // Steps and columns.
    g.rect(x - u * 0.3, y + lib.h - u * 0.5, lib.w + u * 0.6, u * 0.5).stroke(stroke);
    const cols = 4;
    for (let i = 0; i < cols; i++) {
      const cx = x + lib.w * (0.14 + i * 0.24);
      g.rect(cx, y + u * 0.6, u * 0.55, lib.h - u * 1.1).stroke(stroke);
    }
    // Boarded door.
    g.rect(x + lib.w * 0.44, y + lib.h * 0.45, lib.w * 0.12, lib.h * 0.47).stroke(stroke);
    if (ink) g.rect(lib.x + lib.w * 0.44, lib.y + lib.h * 0.45, lib.w * 0.12, lib.h * 0.47).fill({ color: PALETTE.ink, alpha: 0.7 });
  }

  private drawUndug(g: Graphics, r: Rect): void {
    g.rect(r.x, r.y, r.w, r.h).fill({ color: SOIL });
    const step = Math.max(8, r.w / 12);
    for (let y = r.y + step / 2; y < r.y + r.h; y += step) {
      for (let x = r.x + step / 2; x < r.x + r.w; x += step) g.circle(x + ((y / step) % 2) * 3, y, step * 0.16);
    }
    g.fill({ color: PALETTE.ink, alpha: 0.25 });
    // Cracks.
    g.moveTo(r.x + r.w * 0.2, r.y + r.h * 0.3).lineTo(r.x + r.w * 0.35, r.y + r.h * 0.5).lineTo(r.x + r.w * 0.3, r.y + r.h * 0.75)
      .stroke({ width: 1.5, color: PALETTE.ink, alpha: 0.4 });
  }

  private drawFurniture(g: Graphics, id: RoomId, r: Rect, dx: number, dy: number, stroke: { width: number; color: number; alpha: number }, ink: boolean): void {
    const x = r.x + dx;
    const y = r.y + dy;
    const floor = y + r.h;
    const u = r.h / 10;
    const thin = { ...stroke, width: Math.max(1.2, stroke.width * 0.7) };
    const solid = (alpha: number) => ({ color: PALETTE.ink, alpha: ink ? alpha : 0 });
    // Ceiling lamp.
    g.moveTo(x + r.w / 2, y).lineTo(x + r.w / 2, y + u * 0.8).stroke(thin);
    g.ellipse(x + r.w / 2, y + u * 1.0, u * 0.6, u * 0.3).fill(solid(0.9));
    if (ink) g.poly([x + r.w / 2 - u * 0.5, y + u * 1.1, x + r.w / 2 + u * 0.5, y + u * 1.1, x + r.w * 0.8, floor, x + r.w * 0.2, floor]).fill({ color: PALETTE.warning, alpha: 0.05 });

    switch (id) {
      case "airlock": {
        // Suit rack with two scout suits.
        for (let i = 0; i < 2; i++) {
          const sx = x + r.w * (0.55 + i * 0.17);
          g.circle(sx, y + u * 3.2, u * 0.9).stroke(thin);
          g.roundRect(sx - u * 1.0, y + u * 4.1, u * 2.0, u * 3.2, u * 0.6).stroke(thin);
          if (ink) g.circle(sx, y + u * 3.2, u * 0.5).fill({ color: PALETTE.ink, alpha: 0.3 });
        }
        g.moveTo(x + r.w * 0.45, y + u * 2.2).lineTo(x + r.w * 0.95, y + u * 2.2).stroke(thin);
        // Inner door on the right wall.
        g.rect(x + r.w - u * 1.2, floor - u * 6.5, u * 1.0, u * 6.5).stroke(thin);
        break;
      }
      case "quarters": {
        // Two bunk beds and a bookshelf.
        for (let i = 0; i < 2; i++) {
          const bx = x + r.w * (0.06 + i * 0.36);
          const bw = r.w * 0.3;
          g.rect(bx, floor - u * 6.6, bw, u * 6.6).stroke(thin);
          g.rect(bx, floor - u * 3.6, bw, u * 0.6).fill(solid(0.25)).stroke(thin);
          g.rect(bx, floor - u * 6.6, bw, u * 0.6).fill(solid(0.25)).stroke(thin);
          g.roundRect(bx + u * 0.2, floor - u * 4.3, u * 1.2, u * 0.7, u * 0.3).fill(solid(0.4));
        }
        const sx = x + r.w * 0.8;
        g.rect(sx, floor - u * 5.5, r.w * 0.15, u * 5.5).stroke(thin);
        for (let s = 1; s < 4; s++) {
          g.moveTo(sx, floor - u * 1.4 * s).lineTo(sx + r.w * 0.15, floor - u * 1.4 * s).stroke(thin);
          for (let k = 0; k < 4; k++) g.rect(sx + u * 0.25 + k * u * 0.5, floor - u * 1.4 * s - u * 1.0, u * 0.32, u * 1.0).fill(solid(0.55 - k * 0.08));
        }
        break;
      }
      case "hydroponics": {
        // Three grow racks of seedlings.
        for (let i = 0; i < 2; i++) {
          const ry = floor - u * (2.0 + i * 3.3);
          g.moveTo(x + r.w * 0.06, ry).lineTo(x + r.w * 0.94, ry).stroke(stroke);
          for (let k = 0; k < 7; k++) {
            const px = x + r.w * (0.11 + k * 0.13);
            g.moveTo(px, ry).lineTo(px, ry - u * 1.2).stroke(thin);
            g.ellipse(px - u * 0.45, ry - u * 1.1, u * 0.45, u * 0.22).fill(solid(0.85));
            g.ellipse(px + u * 0.45, ry - u * 1.4, u * 0.45, u * 0.22).fill(solid(0.85));
          }
        }
        break;
      }
      case "water": {
        // Two tanks joined by pipes.
        for (let i = 0; i < 2; i++) {
          const tx = x + r.w * (0.12 + i * 0.42);
          g.roundRect(tx, floor - u * 6.8, r.w * 0.3, u * 6.8, u * 1.2).stroke(stroke);
          if (ink) g.roundRect(tx + 2, floor - u * 4.2, r.w * 0.3 - 4, u * 4.2 - 2, u * 1.0).fill({ color: PALETTE.ink, alpha: 0.22 });
        }
        g.moveTo(x + r.w * 0.42, floor - u * 5).lineTo(x + r.w * 0.54, floor - u * 5).stroke(stroke);
        g.moveTo(x + r.w * 0.88, floor - u * 2).lineTo(x + r.w * 0.98, floor - u * 2).stroke(stroke);
        break;
      }
      case "generator": {
        // Engine block and flywheel housing (the flywheel itself animates).
        g.roundRect(x + r.w * 0.08, floor - u * 4.6, r.w * 0.42, u * 4.6, u * 0.5).stroke(stroke);
        if (ink) g.roundRect(x + r.w * 0.08, floor - u * 4.6, r.w * 0.42, u * 4.6, u * 0.5).fill({ color: PALETTE.ink, alpha: 0.18 });
        for (let k = 0; k < 4; k++) g.moveTo(x + r.w * (0.13 + k * 0.09), floor - u * 3.8).lineTo(x + r.w * (0.13 + k * 0.09), floor - u * 1.2).stroke(thin);
        g.circle(x + r.w * 0.72, floor - u * 3.4, u * 2.6).stroke(stroke);
        // Cable to the ceiling.
        g.moveTo(x + r.w * 0.3, floor - u * 4.6).lineTo(x + r.w * 0.3, y).stroke(thin);
        break;
      }
    }
  }

  private buildPeople(): void {
    const L = this.layout;
    this.people.removeChildren();
    this.walkers = [];
    const byRoom = new Map<RoomId, number>();
    this.opts.founders.forEach((f, i) => {
      const pos = this.roomRect(f.room);
      if (!pos) return;
      const nth = byRoom.get(f.room) ?? 0;
      byRoom.set(f.room, nth + 1);
      const size = Math.max(30, pos.h * 0.42);
      const view = drawDweller(f.look, size, SHIRTS[i % SHIRTS.length] ?? PALETTE.warning);
      const hw = Math.max(22, size * 0.3);
      const hh = Math.max(44, size + 6);
      view.hitArea = new Rectangle(-hw, -hh, hw * 2, hh + 6);
      view.eventMode = "static";
      view.cursor = "pointer";
      view.on("pointertap", () => this.opts.onDwellerTap(f.id));
      const still = f.id === "theo" || f.id === "kit";
      const start = f.id === "kit" ? pos.x + pos.w * 0.18 : pos.x + pos.w * (0.25 + nth * 0.45);
      view.position.set(start, pos.y + pos.h - L.wall * 0.1);
      this.people.addChild(view);
      this.walkers.push({ founder: f, view, room: pos, x: start, target: start, pause: Math.random() * 2, phase: Math.random() * 6, still, height: size });
    });
  }

  private roomRect(id: RoomId): Rect | undefined {
    for (let f = 0; f < START_LAYOUT.length; f++) {
      const c = START_LAYOUT[f]?.indexOf(id) ?? -1;
      if (c >= 0) return this.layout.rooms[f]?.[c];
    }
    return undefined;
  }

  private seedAsh(): void {
    const L = this.layout;
    this.ash.removeChildren().forEach((c) => c.destroy());
    const count = Math.round((L.w * (L.groundY - L.topBarH)) / 2600);
    const dot = new GraphicsContext().circle(0, 0, 1).fill({ color: PALETTE.ink, alpha: 0.45 });
    this.flakes = Array.from({ length: count }, () => {
      const g = new Graphics(dot);
      g.scale.set(L.rem * (0.08 + Math.random() * 0.1));
      this.ash.addChild(g);
      return {
        g,
        x: Math.random() * L.w,
        y: L.topBarH + Math.random() * (L.groundY - L.topBarH),
        speed: L.rem * (0.6 + Math.random() * 1.2),
        drift: L.rem * (Math.random() - 0.3) * 0.8,
      };
    });
  }

  // ───────────────────────── dose-driven layers ─────────────────────────

  private drawSkyAndSkyline(snap: SimSnapshot): void {
    const L = this.layout;
    const healed = gaugePosition(snap.dose);
    const open = RINGS.map((r) => {
      const t = BALANCE.radiation.thresholds.find((th) => th.id === r.threshold);
      return t ? snap.dose <= t.dose : false;
    });
    const key = `${Math.round(healed * 150)}|${open.join()}|${L.w}x${L.h}`;
    if (key === this.lastSkyKey) return;
    this.lastSkyKey = key;
    this.healed = healed;

    const greenFrom = BALANCE.radiation.thresholds[0]?.dose ?? 0;
    const greenMix = snap.dose <= greenFrom ? Math.min(1, (healed - gaugePosition(greenFrom)) / 0.5) : 0;
    const dotColor = lerpColor(PALETTE.warning, PALETTE.healing, greenMix);

    const s = this.sky;
    s.clear();
    s.rect(0, 0, L.w, L.groundY).fill(PALETTE.paper);
    // Haze band over the horizon, fading as the world heals.
    s.rect(0, L.groundY - (L.groundY - L.topBarH) * 0.45, L.w, (L.groundY - L.topBarH) * 0.45).fill({ color: dotColor, alpha: 0.12 * (1 - healed * 0.6) });
    // A dim sun behind the fallout.
    s.circle(L.w * 0.86, L.topBarH + (L.groundY - L.topBarH) * 0.55, L.rem * 1.6).fill({ color: PALETTE.ink, alpha: 0.06 + healed * 0.1 });
    // Halftone fallout dots, shrinking as the dose falls.
    const spacing = Math.max(10, Math.min(L.w, L.h) / 30);
    const r = Math.max(spacing * 0.07, spacing * 0.34 * (1 - healed * 0.8));
    let row = 0;
    for (let y = L.topBarH + spacing / 2; y < L.groundY - spacing * 0.3; y += spacing, row++) {
      const fade = 1 - (y - L.topBarH) / (L.groundY - L.topBarH);
      for (let x = row % 2 ? spacing / 2 : 0; x < L.w + spacing; x += spacing) s.circle(x, y, r * (0.45 + 0.55 * fade));
    }
    s.fill({ color: dotColor, alpha: 0.26 });

    // The three rings on the horizon: Merriwell Town, the Old Highway & Ashwood, Calder City.
    const g = this.skyline;
    g.clear();
    const surfaceH = L.groundY - L.topBarH;
    const base = L.groundY;
    const [r1, r2, r3] = L.landmarks;
    const treeColor = (isOpen: boolean | undefined) => (isOpen ? PALETTE.healing : PALETTE.ink);

    // Ring 3: Calder City towers and the Waystation mast on Calder Hill.
    {
      const u = surfaceH * 0.1 * r3.scale;
      const a = 0.4;
      g.ellipse(r3.x, base, u * 9, u * 2.5).fill({ color: PALETTE.ink, alpha: 0.12 });
      const towers = [[-5, 4.5], [-3.2, 7], [-1.4, 5.5], [0.4, 8.5], [2.2, 6], [4, 4]] as const;
      for (const [ox, th] of towers) {
        g.rect(r3.x + ox * u, base - th * u, u * 1.5, th * u).fill({ color: PALETTE.ink, alpha: a });
        for (let wy = 1; wy < th - 0.5; wy += 1.2) g.rect(r3.x + ox * u + u * 0.4, base - th * u + wy * u, u * 0.3, u * 0.4).fill({ color: PALETTE.paper, alpha: 0.6 });
      }
      g.moveTo(r3.x + 6.2 * u, base - u * 1.5).lineTo(r3.x + 6.2 * u, base - u * 9).stroke({ width: Math.max(1, u * 0.25), color: PALETTE.ink, alpha: a });
    }
    // Ring 2: the old highway overpass and Ashwood trees.
    {
      const u = surfaceH * 0.1 * r2.scale;
      const a = 0.55;
      g.rect(r2.x - u * 6, base - u * 3.2, u * 12, u * 0.7).fill({ color: PALETTE.ink, alpha: a });
      for (const ox of [-5, -1.5, 2, 5]) g.rect(r2.x + ox * u, base - u * 2.6, u * 0.5, u * 2.6).fill({ color: PALETTE.ink, alpha: a });
      for (const ox of [-6.5, -4, 3.5, 6.8]) {
        g.moveTo(r2.x + ox * u, base).lineTo(r2.x + ox * u, base - u * 4.5).stroke({ width: Math.max(1.2, u * 0.3), color: PALETTE.ink, alpha: a });
        g.circle(r2.x + ox * u, base - u * 4.8, u * 1.3).fill({ color: treeColor(open[1]), alpha: open[1] ? 0.85 : 0.18 });
        g.moveTo(r2.x + ox * u, base - u * 3.2).lineTo(r2.x + ox * u + u, base - u * 4.3).stroke({ width: Math.max(1, u * 0.2), color: PALETTE.ink, alpha: a });
      }
    }
    // Ring 1: Merriwell main street, intact but empty, with dark windows.
    {
      const u = surfaceH * 0.085 * r1.scale;
      const houses = [[-5.2, 3.2, 3.4], [-1.6, 4.2, 4.6], [2.8, 3.4, 3.8]] as const;
      for (const [ox, hw, hh] of houses) {
        const hx = r1.x + ox * u;
        g.rect(hx, base - hh * u, hw * u, hh * u).fill(PALETTE.paper).stroke({ width: Math.max(1.5, u * 0.22), color: PALETTE.ink, alpha: 0.85 });
        g.poly([hx - u * 0.3, base - hh * u, hx + (hw * u) / 2, base - (hh + 1.6) * u, hx + hw * u + u * 0.3, base - hh * u]).fill(PALETTE.paper).stroke({ width: Math.max(1.5, u * 0.22), color: PALETTE.ink, alpha: 0.85 });
        g.rect(hx + u * 0.5, base - hh * u + u * 0.8, u * 0.8, u * 0.8).fill({ color: PALETTE.ink, alpha: 0.75 });
        g.rect(hx + hw * u - u * 1.3, base - hh * u + u * 0.8, u * 0.8, u * 0.8).fill({ color: PALETTE.ink, alpha: 0.75 });
      }
      // A bare tree and the bus stop sign.
      const tx = r1.x + 7.2 * u;
      g.moveTo(tx, base).lineTo(tx, base - u * 4).stroke({ width: Math.max(1.5, u * 0.35), color: PALETTE.ink, alpha: 0.85 });
      g.moveTo(tx, base - u * 2.5).lineTo(tx + u * 1.3, base - u * 3.6).moveTo(tx, base - u * 3.1).lineTo(tx - u * 1.1, base - u * 4.1).stroke({ width: Math.max(1, u * 0.22), color: PALETTE.ink, alpha: 0.85 });
      if (open[0]) g.circle(tx, base - u * 4.2, u * 1.4).fill({ color: PALETTE.healing, alpha: 0.85 });
    }
    this.refreshCache(this.skyLayer);
  }

  // ───────────────────────── per frame ─────────────────────────

  /** Advance animations by `dt` seconds and draw. */
  frame(dt: number, snap: SimSnapshot, selected: string | null, hint: string | null): void {
    this.time += dt;
    const L = this.layout;
    this.drawSkyAndSkyline(snap);

    // Ash falls thick at first and thins out as the dose drops.
    const live = Math.round(this.flakes.length * Math.pow(1 - this.healed, 0.8));
    this.flakes.forEach((f, i) => {
      f.g.visible = i < live;
      if (!f.g.visible) return;
      f.y += f.speed * dt;
      f.x += (f.drift + Math.sin(this.time + i) * L.rem * 0.2) * dt;
      if (f.y > L.groundY) {
        f.y = L.topBarH;
        f.x = Math.random() * L.w;
      }
      if (f.x > L.w) f.x -= L.w;
      if (f.x < 0) f.x += L.w;
      f.g.position.set(f.x, f.y);
    });

    this.animateRoomFx();
    this.drawDoor();
    this.moveWalkers(dt, hint);

    // Selection and hint markers.
    const m = this.marks;
    m.clear();
    for (const w of this.walkers) {
      const top = w.view.y - w.height;
      if (w.founder.id === selected) {
        m.ellipse(w.view.x, w.view.y, L.rem * 1.3, L.rem * 0.35).stroke({ width: 2.5, color: PALETTE.warning });
        const bob = Math.sin(this.time * 5) * L.rem * 0.15;
        m.poly([w.view.x - L.rem * 0.4, top - L.rem * 0.9 + bob, w.view.x + L.rem * 0.4, top - L.rem * 0.9 + bob, w.view.x, top - L.rem * 0.3 + bob]).fill(PALETTE.warning);
      } else if (w.founder.id === hint) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
        m.circle(w.view.x, w.view.y - w.height * 0.5, w.height * (0.6 + pulse * 0.12)).stroke({ width: 3, color: PALETTE.warning, alpha: 0.4 + pulse * 0.5 });
      }
    }

    // Screen shake after the door slams.
    if (this.slamAt >= 0) {
      const since = this.time - this.slamAt - DOOR_SLAM_SECONDS;
      const amp = since > 0 && since < SHAKE_SECONDS ? (1 - since / SHAKE_SECONDS) * L.rem * 0.5 : 0;
      this.world.position.set(Math.sin(this.time * 70) * amp, Math.cos(this.time * 55) * amp);
    }
    this.app.render();
  }

  private drawDoor(): void {
    const L = this.layout;
    if (this.slamAt >= 0) this.doorT = Math.max(0, 1 - (this.time - this.slamAt) / DOOR_SLAM_SECONDS);
    const d = L.door;
    const g = this.door;
    g.clear();
    // The door slides down out of the concrete: only its lower part shows while closing.
    const visible = d.h * (1 - this.doorT);
    if (visible <= 0.5) return;
    const y = d.y + d.h - visible;
    g.rect(d.x, d.y, d.w, visible).fill(CONCRETE).stroke({ width: 2, color: PALETTE.ink });
    const stripe = d.w * 0.9;
    for (let sy = y; sy < d.y + d.h - stripe; sy += stripe * 2) {
      if (sy < d.y) continue;
      g.poly([d.x, sy, d.x + d.w, sy + stripe * 0.6, d.x + d.w, sy + stripe * 1.4, d.x, sy + stripe * 0.8]).fill({ color: PALETTE.warning, alpha: 0.8 });
    }
    if (visible > d.h * 0.5) g.circle(d.x + d.w / 2, d.y + d.h * 0.5, d.w * 0.32).fill(PALETTE.ink);
  }

  /** Build each room's moving parts once; `animateRoomFx` only changes their properties. */
  private buildRoomFx(): void {
    const L = this.layout;
    this.fx.removeChildren().forEach((c) => c.destroy());
    this.roomFx = [];
    const add = (fx: RoomFx) => {
      this.fx.addChild(fx.g);
      this.roomFx.push(fx);
    };
    START_LAYOUT.forEach((row, f) =>
      row.forEach((id, c) => {
        const r = L.rooms[f]?.[c];
        if (!r || !id) return;
        const u = r.h / 10;
        const floor = r.y + r.h;
        switch (id) {
          case "airlock":
            add({ kind: "blink", g: new Graphics().circle(r.x + r.w - u * 0.7, r.y + u * 1.6, u * 0.45).fill(PALETTE.warning), speed: 3 });
            break;
          case "hydroponics": {
            const lamps = new Graphics();
            const glow = new Graphics();
            for (let i = 0; i < 2; i++) {
              const ry = floor - u * (2.0 + i * 3.3) - u * 2.6;
              lamps.rect(r.x + r.w * 0.08, ry, r.w * 0.84, u * 0.35).fill({ color: PALETTE.warning, alpha: 0.9 });
              glow.poly([r.x + r.w * 0.08, ry + u * 0.35, r.x + r.w * 0.92, ry + u * 0.35, r.x + r.w * 0.96, ry + u * 2.6, r.x + r.w * 0.04, ry + u * 2.6]).fill(PALETTE.warning);
            }
            this.fx.addChild(lamps);
            add({ kind: "glow", g: glow });
            break;
          }
          case "water": {
            const ring = new GraphicsContext().circle(0, 0, 1).stroke({ width: 0.12, color: PALETTE.paper });
            for (let i = 0; i < 2; i++) {
              const tx = r.x + r.w * (0.12 + i * 0.42);
              for (let k = 0; k < 4; k++) {
                const g = new Graphics(ring);
                g.scale.set(u * (0.18 + 0.06 * k));
                add({ kind: "bubble", g, x: tx + r.w * (0.08 + 0.05 * k), bottom: floor - u * 0.6, rise: u * 3.4, offset: k / 4 + i * 0.13 });
              }
            }
            break;
          }
          case "generator": {
            const wheel = new Graphics();
            for (let k = 0; k < 4; k++) {
              const a = (k * Math.PI) / 2;
              wheel.moveTo(0, 0).lineTo(Math.cos(a) * u * 2.3, Math.sin(a) * u * 2.3);
            }
            wheel.stroke({ width: Math.max(1.5, u * 0.3), color: PALETTE.ink });
            wheel.circle(0, 0, u * 0.5).fill(PALETTE.warning);
            wheel.position.set(r.x + r.w * 0.72, floor - u * 3.4);
            add({ kind: "spin", g: wheel });
            const bulbs = new Graphics();
            for (let k = 0; k < 3; k++) bulbs.circle(r.x + r.w * (0.15 + k * 0.12), floor - u * 4.1, u * 0.3);
            bulbs.fill(PALETTE.warning);
            add({ kind: "flicker", g: bulbs });
            break;
          }
          default:
            break;
        }
      }),
    );
  }

  private animateRoomFx(): void {
    const t = this.time;
    for (const fx of this.roomFx) {
      switch (fx.kind) {
        case "blink":
          fx.g.alpha = Math.sin(t * fx.speed) > 0 ? 1 : 0.25;
          break;
        case "glow":
          fx.g.alpha = 0.18 + 0.06 * Math.sin(t * 1.5);
          break;
        case "spin":
          fx.g.rotation = t * 2.4;
          break;
        case "flicker":
          fx.g.alpha = Math.sin(t * 17) * Math.sin(t * 7) > 0.6 ? 0.3 : 1;
          break;
        case "bubble": {
          const p = (t * 0.35 + fx.offset) % 1;
          fx.g.position.set(fx.x, fx.bottom - p * fx.rise);
          fx.g.alpha = 1 - p;
          break;
        }
      }
    }
  }

  /** The founder the opening hint points at stands still, so the player can catch them (GDD Section 3, 0:15). */
  private moveWalkers(dt: number, hint: string | null): void {
    const L = this.layout;
    for (const w of this.walkers) {
      w.phase += dt;
      let moving = false;
      if (!w.still && w.founder.id !== hint) {
        if (w.pause > 0) w.pause -= dt;
        else {
          const dir = Math.sign(w.target - w.x);
          const speed = L.rem * 1.6;
          w.x += dir * speed * dt;
          moving = true;
          if (Math.abs(w.target - w.x) < speed * dt * 1.5) {
            w.x = w.target;
            w.pause = 1.5 + Math.random() * 3;
            w.target = w.room.x + w.room.w * (0.15 + Math.random() * 0.7);
          }
          w.view.scale.x = dir < 0 ? -1 : 1;
        }
      }
      const bob = moving ? Math.abs(Math.sin(w.phase * 9)) * L.rem * 0.12 : Math.sin(w.phase * 1.8) * L.rem * 0.03;
      w.view.position.set(w.x, w.room.y + w.room.h - bob);
    }
  }
}
