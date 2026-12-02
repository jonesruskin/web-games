import { Application, Container, type FederatedPointerEvent, Graphics, GraphicsContext, Rectangle, Text, Texture, TilingSprite } from "pixi.js";
// Lets PixiJS run on pages whose security policy forbids eval (embedded or sandboxed portals).
import "pixi.js/unsafe-eval";
import { BALANCE } from "../content/balance";
import type { RoomType } from "../content/rooms";
import { RINGS } from "../content/shelter";
import { isChild, isElder, isReady, workerSlots } from "../sim/queries";
import { rushResource } from "../sim/rush";
import type { Simulation, SimSnapshot } from "../sim/simulation";
import type { Dweller, Room, SimState } from "../sim/state";
import { gaugePosition } from "../ui/gauge";
import { PALETTE } from "../ui/palette";
import { drawDweller } from "./dweller";
import { cellAt, cellRect, computeLayout, type Rect, type SceneLayout } from "./layout";
import { drawRoomInterior, type Pass } from "./rooms";

/**
 * The shelter view (GDD Sections 8 and 18): a living riso-print cutaway drawn
 * from the simulation's state every frame. Rendering only reads; every player
 * action goes back out through the callbacks as a command request.
 */

const MISREGISTER = { x: 1.5, y: 1 };
const CONCRETE = 0x8e9c98;
const SOIL = 0xcdbb97;
const SHIRTS = [0xd9483b, 0x3e7a86, 0xb8694f, 0x2f6470, 0xc9573f, 0x5f8e94];
const DOOR_SLAM_SECONDS = 0.16;
const SHAKE_SECONDS = 0.45;
const DRAG_START_PX = 8;
/** Holding a dweller this long opens their card; a quick tap acts on the room. */
const LONG_PRESS_MS = 420;
const CHILD_SCALE = 0.68;

export type SceneMode = "normal" | "build" | "assign";

/** What the scene needs to know about the UI each frame. */
export interface SceneView {
  readonly selectedDweller: number | null;
  readonly selectedRoom: number | null;
  readonly mode: SceneMode;
  readonly buildType: RoomType | null;
  readonly hintDweller: number | null;
}

export interface SceneEvents {
  readonly onDwellerTap: (id: number) => void;
  readonly onRoomTap: (id: number, screenX: number, screenY: number) => void;
  /** Holding a room opens its card. */
  readonly onRoomHold: (id: number) => void;
  readonly onCellTap: (floor: number, col: number) => void;
  readonly onDigTap: () => void;
  readonly onDrop: (dweller: number, room: number | null) => void;
  readonly onBackgroundTap: () => void;
  readonly onScroll: (scroll: number, layout: SceneLayout) => void;
}

export interface SceneOptions extends SceneEvents {
  readonly sim: Simulation;
  /** Start with the blast door open (the opening scene slams it). */
  readonly doorOpen: boolean;
}

interface Walker {
  readonly id: number;
  view: Container;
  size: number;
  elder: boolean;
  child: boolean;
  roomKey: string;
  room: Rect | null;
  x: number;
  target: number;
  pause: number;
  phase: number;
}

interface Particle {
  readonly g: Graphics;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  readonly dur: number;
  readonly arc: number;
  readonly onArrive?: () => void;
  readonly fly: boolean;
  vx: number;
  vy: number;
}

interface Popup {
  readonly text: Text;
  t: number;
  readonly dur: number;
  readonly y0: number;
}

type RoomFx =
  | { kind: "blink"; g: Graphics }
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

function lerpColor(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const mix = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};

export class ShelterScene {
  private readonly world = new Container();
  private readonly skyLayer = new Container();
  private readonly sky = new Graphics();
  private readonly skyline = new Graphics();
  private readonly ash = new Container();
  private readonly staticLayer = new Container();
  private readonly ground = new Graphics();
  private readonly misprint = new Graphics();
  private readonly ink = new Graphics();
  private readonly fx = new Container();
  private readonly overlay = new Graphics();
  private readonly door = new Graphics();
  private readonly people = new Container();
  private readonly marks = new Graphics();
  private readonly screenFx = new Container();
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private shakeT = 0;
  private shakeAmp = 0;
  private grain: TilingSprite | null = null;
  private layout: SceneLayout;
  private walkers = new Map<number, Walker>();
  private roomFx: RoomFx[] = [];
  private flakes: Flake[] = [];
  private time = 0;
  private scroll = 0;
  private skyKey = "";
  private structureKey = "";
  private healed = 0;
  private doorT: number;
  private slamAt = -1;
  private screenW = 1;
  private screenH = 1;
  // Pointer state.
  private press: { kind: "dweller"; id: number; x: number; y: number; dragging: boolean; at: number } | { kind: "world"; x: number; y: number; scroll0: number; moved: boolean; held: boolean } | null = null;
  private longPressTimer = 0;

  private constructor(
    private readonly app: Application,
    private readonly o: SceneOptions,
  ) {
    this.doorT = o.doorOpen ? 1 : 0;
    this.skyLayer.addChild(this.sky, this.skyline);
    this.staticLayer.addChild(this.ground, this.misprint, this.ink);
    this.world.addChild(this.skyLayer, this.ash, this.staticLayer, this.fx, this.overlay, this.door, this.people, this.marks);
    app.stage.addChild(this.world);
    this.screenFx.eventMode = "none";
    app.stage.addChild(this.screenFx);
    this.layout = computeLayout(1, 1);
  }

  static async create(host: HTMLElement, o: SceneOptions): Promise<ShelterScene> {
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
    const scene = new ShelterScene(app, o);
    scene.addGrain();
    scene.bindInput();
    app.renderer.on("resize", () => scene.relayout(true));
    scene.relayout(true);
    return scene;
  }

  getLayout(): SceneLayout {
    return this.layout;
  }

  getScroll(): number {
    return this.scroll;
  }

  /** The blast door slams shut, with a shake (GDD Section 3, 0:00). */
  slamDoor(): void {
    if (this.doorT > 0) this.slamAt = this.time;
  }

  /** Screen point at the middle of a dweller's body (for tests and pointers). */
  dwellerPoint(id: number): { x: number; y: number } | null {
    const w = this.walkers.get(id);
    if (!w || !w.view.visible) return null;
    const wy = w.view.y - w.size * 0.45;
    return { x: w.view.x, y: this.layout.topBarH + wy - this.scroll };
  }

  /** Screen centre of a cell (for tests). */
  cellPoint(floor: number, col: number): { x: number; y: number } {
    const r = cellRect(this.layout, floor, col);
    return { x: r.x + r.w / 2, y: this.layout.topBarH + r.y + r.h / 2 - this.scroll };
  }

  // ───────────────────────── juice ─────────────────────────

  /** A number floating up from a screen point ("+1.9"). */
  popup(x: number, y: number, label: string, color: number, big = false): void {
    const text = new Text({
      text: label,
      style: {
        fontFamily: "Trebuchet MS, Segoe UI, Arial, sans-serif",
        fontSize: Math.round(this.layout.rem * (big ? 1.7 : 1.35)),
        fontWeight: "700",
        fill: color,
        stroke: { color: PALETTE.paper, width: 5 },
      },
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    });
    text.anchor.set(0.5);
    text.position.set(x, y);
    this.screenFx.addChild(text);
    this.popups.push({ text, t: 0, dur: big ? 1.4 : 0.9, y0: y });
  }

  /**
   * A burst of particles from a screen point. With a target, they fly there (to a
   * top-bar counter) and call onArrive when the first one lands.
   */
  burst(x: number, y: number, color: number, count: number, target?: { x: number; y: number }, onArrive?: () => void): void {
    const L = this.layout;
    for (let i = 0; i < count; i++) {
      const g = new Graphics().circle(0, 0, L.rem * (0.18 + Math.random() * 0.14)).fill(color).stroke({ width: 1.5, color: PALETTE.ink, alpha: 0.6 });
      g.position.set(x, y);
      this.screenFx.addChild(g);
      const a = Math.random() * Math.PI * 2;
      const speed = L.rem * (3 + Math.random() * 5);
      this.particles.push({
        g,
        x0: x,
        y0: y,
        x1: target?.x ?? x,
        y1: target?.y ?? y,
        t: -i * 0.03,
        dur: target ? 0.55 + Math.random() * 0.2 : 0.6 + Math.random() * 0.3,
        arc: (Math.random() - 0.5) * L.rem * 6,
        onArrive: i === 0 ? onArrive : undefined,
        fly: !!target,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - L.rem * 3,
      });
    }
  }

  shake(amount: number, seconds = 0.3): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount * this.layout.rem);
    this.shakeT = Math.max(this.shakeT, seconds);
  }

  private animateJuice(dt: number): void {
    for (const p of this.particles) {
      p.t += dt;
      if (p.t < 0) continue;
      const k = Math.min(1, p.t / p.dur);
      if (p.fly) {
        const e = k * k * (3 - 2 * k);
        const mx = (p.x0 + p.x1) / 2 + p.arc;
        const my = Math.min(p.y0, p.y1) - this.layout.rem * 3;
        const ix = (1 - e) * (1 - e) * p.x0 + 2 * (1 - e) * e * mx + e * e * p.x1;
        const iy = (1 - e) * (1 - e) * p.y0 + 2 * (1 - e) * e * my + e * e * p.y1;
        p.g.position.set(ix, iy);
        p.g.scale.set(1 - k * 0.4);
      } else {
        p.vy += this.layout.rem * 14 * dt;
        p.g.position.set(p.g.x + p.vx * dt, p.g.y + p.vy * dt);
        p.g.alpha = 1 - k;
      }
      if (k >= 1 && p.onArrive) p.onArrive();
    }
    this.particles = this.particles.filter((p) => {
      if (p.t < p.dur) return true;
      p.g.destroy();
      return false;
    });
    for (const p of this.popups) {
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      p.text.y = p.y0 - k * this.layout.rem * 2.6;
      p.text.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      p.text.scale.set(k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15) * 0.3));
    }
    this.popups = this.popups.filter((p) => {
      if (p.t < p.dur) return true;
      p.text.destroy();
      return false;
    });
  }

  /** Scroll so the dig strip under the shelter is in view. */
  revealDigRow(): void {
    this.scrollTo(this.layout.maxScroll);
  }

  scrollTo(y: number): void {
    const s = Math.max(0, Math.min(this.layout.maxScroll, y));
    if (s === this.scroll) return;
    this.scroll = s;
    this.o.onScroll(this.scroll, this.layout);
  }

  // ───────────────────────── input ─────────────────────────

  private bindInput(): void {
    const stage = this.app.stage;
    stage.eventMode = "static";
    stage.hitArea = this.app.screen;
    stage.on("pointerdown", (e: FederatedPointerEvent) => {
      if (this.press) return;
      const press = { kind: "world" as const, x: e.global.x, y: e.global.y, scroll0: this.scroll, moved: false, held: false };
      this.press = press;
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = window.setTimeout(() => {
        if (this.press !== press || press.moved) return;
        const room = this.roomAtScreen(press.x, press.y);
        if (room) {
          press.held = true;
          this.o.onRoomHold(room.id);
        }
      }, LONG_PRESS_MS);
    });
    stage.on("globalpointermove", (e: FederatedPointerEvent) => {
      const p = this.press;
      if (!p) return;
      const dx = e.global.x - p.x;
      const dy = e.global.y - p.y;
      if (p.kind === "world") {
        if (!p.moved && Math.hypot(dx, dy) > DRAG_START_PX) {
          p.moved = true;
          window.clearTimeout(this.longPressTimer);
        }
        if (p.moved) this.scrollTo(p.scroll0 - dy);
      } else {
        if (!p.dragging && Math.hypot(dx, dy) > DRAG_START_PX) {
          p.dragging = true;
          window.clearTimeout(this.longPressTimer);
        }
        if (p.dragging) {
          const w = this.walkers.get(p.id);
          if (w) {
            w.view.position.set(e.global.x, e.global.y - this.layout.topBarH + this.scroll + w.size * 0.45);
            w.view.alpha = 0.85;
          }
        }
      }
    });
    const release = (e: FederatedPointerEvent) => {
      const p = this.press;
      this.press = null;
      if (!p) return;
      if (p.kind === "dweller") {
        window.clearTimeout(this.longPressTimer);
        const w = this.walkers.get(p.id);
        if (w) w.view.alpha = 1;
        if (!p.dragging) {
          // A long press already opened the card; a quick tap acts on the room underneath.
          if (performance.now() - p.at < LONG_PRESS_MS) this.tapWorld(e.global.x, e.global.y);
          return;
        }
        const room = this.roomAtScreen(e.global.x, e.global.y);
        if (w) w.roomKey = ""; // re-place on the next frame
        this.o.onDrop(p.id, room?.id ?? null);
        return;
      }
      window.clearTimeout(this.longPressTimer);
      if (p.moved || p.held) return;
      this.tapWorld(e.global.x, e.global.y);
    };
    stage.on("pointerup", release);
    stage.on("pointerupoutside", release);
    this.app.canvas.addEventListener(
      "wheel",
      (ev: WheelEvent) => {
        if (this.layout.maxScroll <= 0) return;
        ev.preventDefault();
        this.scrollTo(this.scroll + ev.deltaY);
      },
      { passive: false },
    );
  }

  private toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: sx, y: sy - this.layout.topBarH + this.scroll };
  }

  private roomAtScreen(sx: number, sy: number): Room | undefined {
    const p = this.toWorld(sx, sy);
    const cell = cellAt(this.layout, p.x, p.y);
    if (!cell) return undefined;
    return this.state.rooms.find((r) => r.floor === cell.floor && r.col === cell.col);
  }

  private tapWorld(sx: number, sy: number): void {
    const p = this.toWorld(sx, sy);
    const d = this.layout.digRow;
    if (p.x >= d.x && p.x <= d.x + d.w && p.y >= d.y && p.y <= d.y + d.h) {
      this.o.onDigTap();
      return;
    }
    const cell = cellAt(this.layout, p.x, p.y);
    if (cell) {
      const room = this.state.rooms.find((r) => r.floor === cell.floor && r.col === cell.col);
      if (room) this.o.onRoomTap(room.id, sx, sy);
      else this.o.onCellTap(cell.floor, cell.col);
      return;
    }
    this.o.onBackgroundTap();
  }

  private get state(): Readonly<SimState> {
    return this.o.sim.state;
  }

  // ───────────────────────── layout and cached layers ─────────────────────────

  private addGrain(): void {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 0x1f;
      img.data[i + 1] = 0x4e;
      img.data[i + 2] = 0x5a;
      img.data[i + 3] = Math.random() < 0.45 ? 10 + Math.random() * 26 : 0;
    }
    ctx.putImageData(img, 0, 0);
    this.grain = new TilingSprite({ texture: Texture.from(canvas), width: 1, height: 1 });
    this.grain.eventMode = "none";
    this.staticLayer.addChild(this.grain);
  }

  private relayout(resized: boolean): void {
    const r = this.app.renderer;
    if (resized) {
      this.screenW = r.width / r.resolution;
      this.screenH = r.height / r.resolution;
    }
    this.layout = computeLayout(this.screenW, this.screenH, this.state.floors);
    if (this.grain) {
      this.grain.width = this.layout.w;
      this.grain.height = this.layout.worldH + this.layout.viewH;
    }
    this.skyKey = "";
    this.structureKey = "";
    this.scroll = Math.min(this.scroll, this.layout.maxScroll);
    this.seedAsh();
    this.o.onScroll(this.scroll, this.layout);
  }

  private refreshCache(layer: Container): void {
    if (layer.isCachedAsTexture) layer.updateCacheTexture();
    else layer.cacheAsTexture({ resolution: this.app.renderer.resolution, antialias: true });
  }

  private structureOf(s: Readonly<SimState>): string {
    let k = `${s.floors}|${this.layout.w}x${this.layout.h}|`;
    for (const r of s.rooms) k += `${r.id}${r.type}${r.level}${r.buildTicks > 0 ? "b" : ""},`;
    return k;
  }

  private drawStatic(s: Readonly<SimState>): void {
    const L = this.layout;
    const g = this.ground;
    g.clear();
    const bottom = L.worldH + L.viewH;
    g.rect(0, L.groundY, L.w, bottom - L.groundY).fill(SOIL);
    const step = Math.max(9, L.rem * 0.75);
    for (let y = L.groundY + step; y < bottom; y += step) {
      for (let x = ((y / step) % 2) * step * 0.5; x < L.w; x += step) g.circle(x, y, step * 0.13);
    }
    g.fill({ color: PALETTE.ink, alpha: 0.16 });
    for (let i = 0; i < 24; i++) {
      const sx = hash(i * 3 + 1) * L.w;
      const sy = L.groundY + hash(i * 7 + 2) * (bottom - L.groundY);
      const sr = L.rem * (0.25 + hash(i * 11 + 3) * 0.5);
      g.ellipse(sx, sy, sr * 1.4, sr).fill({ color: PALETTE.ink, alpha: 0.12 });
    }
    g.rect(0, L.groundY, L.w, Math.max(3, L.rem * 0.25)).fill({ color: PALETTE.ink, alpha: 0.55 });
    for (let x = 4; x < L.w; x += L.rem * 0.9) {
      const h = L.rem * (0.3 + ((x * 7) % 5) / 10);
      g.moveTo(x, L.groundY).lineTo(x - 2, L.groundY - h).stroke({ width: 1.2, color: PALETTE.ink, alpha: 0.6 });
    }

    const lineW = Math.max(2, L.rem * 0.14);
    for (const ink of [false, true]) {
      const gg = ink ? this.ink : this.misprint;
      gg.clear();
      const pass: Pass = {
        ink,
        dx: ink ? 0 : MISREGISTER.x,
        dy: ink ? 0 : MISREGISTER.y,
        stroke: { width: lineW, color: ink ? PALETTE.ink : PALETTE.warning, alpha: ink ? 1 : 0.55 },
      };
      this.drawShell(gg, pass);
      for (let f = 0; f < s.floors; f++) {
        for (let c = 0; c < L.cols; c++) {
          const r = cellRect(L, f, c);
          const room = s.rooms.find((x) => x.floor === f && x.col === c);
          if (ink) {
            if (room) gg.rect(r.x, r.y, r.w, r.h).fill(PALETTE.paper);
            else this.drawUndug(gg, r);
          }
          gg.rect(r.x + pass.dx, r.y + pass.dy, r.w, r.h).stroke(pass.stroke);
          if (room) drawRoomInterior(gg, room.type, room.level, r, pass);
        }
      }
    }
  }

  private drawShell(g: Graphics, p: Pass): void {
    const L = this.layout;
    const { dx, dy, ink, stroke } = p;
    // Library on the surface.
    const lib = L.library;
    const u = lib.h / 6;
    if (ink) {
      g.rect(lib.x, lib.y, lib.w, lib.h).fill(PALETTE.paper);
      g.poly([lib.x - u * 0.5, lib.y, lib.x + lib.w / 2, lib.y - u * 1.8, lib.x + lib.w + u * 0.5, lib.y]).fill(PALETTE.paper);
    }
    g.rect(lib.x + dx, lib.y + dy, lib.w, lib.h).stroke(stroke);
    g.poly([lib.x - u * 0.5 + dx, lib.y + dy, lib.x + lib.w / 2 + dx, lib.y - u * 1.8 + dy, lib.x + lib.w + u * 0.5 + dx, lib.y + dy]).stroke(stroke);
    for (let i = 0; i < 4; i++) g.rect(lib.x + dx + lib.w * (0.14 + i * 0.24), lib.y + dy + u * 0.6, u * 0.55, lib.h - u * 1.1).stroke(stroke);
    g.rect(lib.x + dx + lib.w * 0.44, lib.y + dy + lib.h * 0.45, lib.w * 0.12, lib.h * 0.55).stroke(stroke);
    if (ink) g.rect(lib.x + lib.w * 0.44, lib.y + lib.h * 0.45, lib.w * 0.12, lib.h * 0.55).fill({ color: PALETTE.ink, alpha: 0.7 });

    // Shaft and ladder.
    const s = L.shaft;
    if (ink) g.rect(s.x, s.y, s.w, s.h).fill({ color: PALETTE.ink, alpha: 0.82 });
    g.rect(s.x + dx, s.y + dy, s.w, s.h).stroke(stroke);
    const rungs = Math.max(4, Math.floor(s.h / (L.rem * 1.1)));
    for (let i = 1; i < rungs; i++) {
      const y = s.y + (s.h / rungs) * i + dy;
      g.moveTo(s.x + s.w * 0.25 + dx, y).lineTo(s.x + s.w * 0.75 + dx, y).stroke({ ...stroke, color: ink ? PALETTE.paper : stroke.color, alpha: ink ? 0.75 : stroke.alpha * 0.5 });
    }

    // Air vent and concrete shell.
    const b = L.bunker;
    const vx = b.x + b.w * 0.62 + dx;
    const vw = Math.max(6, L.rem * 0.55);
    if (ink) g.rect(vx - vw / 2, L.groundY - L.rem * 1.6, vw, b.y - L.groundY + L.rem * 1.6).fill(CONCRETE);
    g.rect(vx - vw / 2, L.groundY - L.rem * 1.6 + dy, vw, b.y - L.groundY + L.rem * 1.6).stroke(stroke);
    if (ink) g.roundRect(vx - vw * 1.3, L.groundY - L.rem * 2.1, vw * 2.6, L.rem * 0.7, L.rem * 0.2).fill(CONCRETE);
    g.roundRect(vx - vw * 1.3, L.groundY - L.rem * 2.1 + dy, vw * 2.6, L.rem * 0.7, L.rem * 0.2).stroke(stroke);
    if (ink) {
      g.roundRect(b.x - L.wall * 0.6, b.y - L.wall * 0.6, b.w + L.wall * 1.2, b.h + L.wall * 1.2, L.wall).fill(CONCRETE);
      for (let x = b.x; x < b.x + b.w; x += L.wall * 1.6) {
        g.circle(x, b.y + L.wall * 0.2, L.wall * 0.12).circle(x, b.y + b.h - L.wall * 0.2, L.wall * 0.12);
      }
      g.fill({ color: PALETTE.ink, alpha: 0.35 });
    }
    g.roundRect(b.x - L.wall * 0.6 + dx, b.y - L.wall * 0.6 + dy, b.w + L.wall * 1.2, b.h + L.wall * 1.2, L.wall).stroke(stroke);
  }

  private drawUndug(g: Graphics, r: Rect): void {
    g.rect(r.x, r.y, r.w, r.h).fill(SOIL);
    const step = Math.max(8, r.w / 12);
    for (let y = r.y + step / 2; y < r.y + r.h; y += step) {
      for (let x = r.x + step / 2; x < r.x + r.w; x += step) g.circle(x + ((y / step) % 2) * 3, y, step * 0.16);
    }
    g.fill({ color: PALETTE.ink, alpha: 0.25 });
  }

  /** Each room's moving parts, built once per structure change and animated by property. */
  private buildRoomFx(s: Readonly<SimState>): void {
    this.fx.removeChildren().forEach((c) => c.destroy());
    this.roomFx = [];
    const add = (fx: RoomFx) => {
      this.fx.addChild(fx.g);
      this.roomFx.push(fx);
    };
    for (const room of s.rooms) {
      if (!isReady(room)) continue;
      const r = cellRect(this.layout, room.floor, room.col);
      const u = r.h / 10;
      const floor = r.y + r.h;
      switch (room.type) {
        case "airlock":
          add({ kind: "blink", g: new Graphics().circle(r.x + r.w - u * 0.7, r.y + u * 1.6, u * 0.45).fill(PALETTE.warning) });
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
    }
  }

  private seedAsh(): void {
    const L = this.layout;
    this.ash.removeChildren().forEach((c) => c.destroy());
    const count = Math.round((L.w * L.groundY) / 2600);
    const dot = new GraphicsContext().circle(0, 0, 1).fill({ color: PALETTE.ink, alpha: 0.45 });
    this.flakes = Array.from({ length: count }, () => {
      const g = new Graphics(dot);
      g.scale.set(L.rem * (0.08 + Math.random() * 0.1));
      this.ash.addChild(g);
      return { g, x: Math.random() * L.w, y: Math.random() * L.groundY, speed: L.rem * (0.6 + Math.random() * 1.2), drift: L.rem * (Math.random() - 0.3) * 0.8 };
    });
  }

  // ───────────────────────── sky ─────────────────────────

  private drawSky(snap: SimSnapshot): void {
    const L = this.layout;
    const healed = gaugePosition(snap.dose);
    const open = RINGS.map((r) => {
      const t = BALANCE.radiation.thresholds.find((th) => th.id === r.threshold);
      return t ? snap.dose <= t.dose : false;
    });
    const key = `${Math.round(healed * 150)}|${open.join()}|${L.w}x${L.h}`;
    if (key === this.skyKey) return;
    this.skyKey = key;
    this.healed = healed;
    const greenFrom = BALANCE.radiation.thresholds[0]?.dose ?? 0;
    const greenMix = snap.dose <= greenFrom ? Math.min(1, (healed - gaugePosition(greenFrom)) / 0.5) : 0;
    const dotColor = lerpColor(PALETTE.warning, PALETTE.healing, greenMix);

    const s = this.sky;
    s.clear();
    s.rect(0, -L.topBarH, L.w, L.groundY + L.topBarH).fill(PALETTE.paper);
    s.rect(0, L.groundY * 0.55, L.w, L.groundY * 0.45).fill({ color: dotColor, alpha: 0.12 * (1 - healed * 0.6) });
    s.circle(L.w * 0.88, L.groundY * 0.5, L.rem * 1.6).fill({ color: PALETTE.ink, alpha: 0.06 + healed * 0.1 });
    const spacing = Math.max(10, Math.min(L.w, L.h) / 30);
    const r = Math.max(spacing * 0.07, spacing * 0.34 * (1 - healed * 0.8));
    let row = 0;
    for (let y = spacing / 2; y < L.groundY - spacing * 0.3; y += spacing, row++) {
      const fade = 1 - y / L.groundY;
      for (let x = row % 2 ? spacing / 2 : 0; x < L.w + spacing; x += spacing) s.circle(x, y, r * (0.45 + 0.55 * fade));
    }
    s.fill({ color: dotColor, alpha: 0.26 });

    const g = this.skyline;
    g.clear();
    const base = L.groundY;
    const surfaceH = L.groundY;
    const [r1, r2, r3] = L.landmarks;
    {
      const u = surfaceH * 0.08 * r3.scale;
      g.ellipse(r3.x, base, u * 9, u * 2.5).fill({ color: PALETTE.ink, alpha: 0.12 });
      for (const [ox, th] of [[-5, 4.5], [-3.2, 7], [-1.4, 5.5], [0.4, 8.5], [2.2, 6], [4, 4]] as const) {
        g.rect(r3.x + ox * u, base - th * u, u * 1.5, th * u).fill({ color: PALETTE.ink, alpha: 0.4 });
      }
      g.moveTo(r3.x + 6.2 * u, base - u * 1.5).lineTo(r3.x + 6.2 * u, base - u * 9).stroke({ width: Math.max(1, u * 0.25), color: PALETTE.ink, alpha: 0.4 });
    }
    {
      const u = surfaceH * 0.08 * r2.scale;
      g.rect(r2.x - u * 6, base - u * 3.2, u * 12, u * 0.7).fill({ color: PALETTE.ink, alpha: 0.55 });
      for (const ox of [-5, -1.5, 2, 5]) g.rect(r2.x + ox * u, base - u * 2.6, u * 0.5, u * 2.6).fill({ color: PALETTE.ink, alpha: 0.55 });
      for (const ox of [-6.5, -4, 3.5, 6.8]) {
        g.moveTo(r2.x + ox * u, base).lineTo(r2.x + ox * u, base - u * 4.5).stroke({ width: Math.max(1.2, u * 0.3), color: PALETTE.ink, alpha: 0.55 });
        g.circle(r2.x + ox * u, base - u * 4.8, u * 1.3).fill({ color: open[1] ? PALETTE.healing : PALETTE.ink, alpha: open[1] ? 0.85 : 0.18 });
      }
    }
    {
      const u = surfaceH * 0.07 * r1.scale;
      const line = { width: Math.max(1.5, u * 0.22), color: PALETTE.ink, alpha: 0.85 };
      for (const [ox, hw, hh] of [[-5.2, 3.2, 3.4], [-1.6, 4.2, 4.6], [2.8, 3.4, 3.8]] as const) {
        const hx = r1.x + ox * u;
        g.rect(hx, base - hh * u, hw * u, hh * u).fill(PALETTE.paper).stroke(line);
        g.poly([hx - u * 0.3, base - hh * u, hx + (hw * u) / 2, base - (hh + 1.6) * u, hx + hw * u + u * 0.3, base - hh * u]).fill(PALETTE.paper).stroke(line);
        g.rect(hx + u * 0.5, base - hh * u + u * 0.8, u * 0.8, u * 0.8).rect(hx + hw * u - u * 1.3, base - hh * u + u * 0.8, u * 0.8, u * 0.8).fill({ color: PALETTE.ink, alpha: 0.75 });
      }
      const tx = r1.x + 7.2 * u;
      g.moveTo(tx, base).lineTo(tx, base - u * 4).stroke({ width: Math.max(1.5, u * 0.35), color: PALETTE.ink, alpha: 0.85 });
      if (open[0]) g.circle(tx, base - u * 4.2, u * 1.4).fill({ color: PALETTE.healing, alpha: 0.85 });
    }
    this.refreshCache(this.skyLayer);
  }

  // ───────────────────────── per frame ─────────────────────────

  frame(dt: number, snap: SimSnapshot, view: SceneView): void {
    this.time += dt;
    const s = this.state;
    if (s.floors !== this.layout.floors) this.relayout(false);
    const L = this.layout;
    this.world.y = L.topBarH - this.scroll;

    this.drawSky(snap);
    const key = this.structureOf(s);
    if (key !== this.structureKey) {
      this.structureKey = key;
      this.drawStatic(s);
      this.refreshCache(this.staticLayer);
      this.buildRoomFx(s);
    }

    // Ash.
    const live = Math.round(this.flakes.length * Math.pow(1 - this.healed, 0.8));
    this.flakes.forEach((f, i) => {
      f.g.visible = i < live;
      if (!f.g.visible) return;
      f.y += f.speed * dt;
      f.x += (f.drift + Math.sin(this.time + i) * L.rem * 0.2) * dt;
      if (f.y > L.groundY) {
        f.y = 0;
        f.x = Math.random() * L.w;
      }
      if (f.x > L.w) f.x -= L.w;
      if (f.x < 0) f.x += L.w;
      f.g.position.set(f.x, f.y);
    });

    this.animateRoomFx();
    this.drawOverlay(view);
    this.drawDoor();
    this.syncPeople(dt);
    this.drawMarks(view);

    this.animateJuice(dt);
    let amp = 0;
    if (this.slamAt >= 0) {
      const since = this.time - this.slamAt - DOOR_SLAM_SECONDS;
      amp = since > 0 && since < SHAKE_SECONDS ? (1 - since / SHAKE_SECONDS) * L.rem * 0.5 : 0;
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      amp = Math.max(amp, this.shakeAmp * Math.max(0, this.shakeT) * 3);
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    this.world.x = Math.sin(this.time * 70) * amp;
    this.world.y += Math.cos(this.time * 55) * amp;
    this.app.render();
  }

  private animateRoomFx(): void {
    const t = this.time;
    for (const fx of this.roomFx) {
      switch (fx.kind) {
        case "blink":
          fx.g.alpha = Math.sin(t * 3) > 0 ? 1 : 0.25;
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

  /** Staffed rooms glow, empty ones go grey, builds show progress (GDD Section 18). */
  private drawOverlay(view: SceneView): void {
    const s = this.state;
    const L = this.layout;
    const g = this.overlay;
    g.clear();
    const working = new Map<number, number>();
    for (const d of s.dwellers) {
      if (d.job === null || d.away || d.sickness > 0 || d.despair) continue;
      working.set(d.job, (working.get(d.job) ?? 0) + 1);
    }
    const total = BALANCE.building.buildSeconds * BALANCE.time.simStepsPerSecond;
    for (const room of s.rooms) {
      const r = cellRect(L, room.floor, room.col);
      if (!isReady(room)) {
        g.rect(r.x, r.y, r.w, r.h).fill({ color: PALETTE.paper, alpha: 0.75 });
        // Diagonal "work in progress" hatching, clipped to the room.
        const step = L.rem * 1.2;
        for (let k = -r.h; k < r.w; k += step) {
          const x0 = r.x + Math.max(k, 0);
          const y0 = r.y + r.h - Math.max(0, -k);
          const len = Math.min(r.w - Math.max(k, 0), r.h - Math.max(0, -k));
          g.moveTo(x0, y0).lineTo(x0 + len, y0 - len);
        }
        g.stroke({ width: 2, color: PALETTE.warning, alpha: 0.3 });
        const p = 1 - room.buildTicks / total;
        const bw = r.w * 0.6;
        g.roundRect(r.x + (r.w - bw) / 2, r.y + r.h * 0.62, bw, L.rem * 0.5, L.rem * 0.25).fill(PALETTE.paper).stroke({ width: 1.5, color: PALETTE.ink });
        g.roundRect(r.x + (r.w - bw) / 2, r.y + r.h * 0.62, bw * p, L.rem * 0.5, L.rem * 0.25).fill(PALETTE.warning);
        continue;
      }
      if (workerSlots(room) === 0 || room.type === "airlock") continue;
      const n = working.get(room.id) ?? 0;
      if (n === 0) g.rect(r.x, r.y, r.w, r.h).fill({ color: PALETTE.ink, alpha: 0.16 });
      else g.rect(r.x, r.y, r.w, r.h).fill({ color: PALETTE.warning, alpha: 0.035 + 0.02 * Math.sin(this.time * 2 + room.id) });
    }
    // Rush charges: little pips along the bottom of every room you can tap (GDD Section 23).
    const max = BALANCE.rush.maxCharges;
    for (const room of s.rooms) {
      if (!isReady(room) || !rushResource(room) || !(working.get(room.id) ?? 0)) continue;
      const r = cellRect(L, room.floor, room.col);
      const pw = Math.min(L.rem * 0.9, (r.w * 0.5) / max);
      const ph = Math.max(4, L.rem * 0.28);
      const x0 = r.x + r.w - max * (pw + 3) - 4;
      const y0 = r.y + r.h - ph - 4;
      for (let i = 0; i < max; i++) {
        const fill = Math.min(1, Math.max(0, room.charge - i));
        g.roundRect(x0 + i * (pw + 3), y0, pw, ph, ph / 2).fill({ color: PALETTE.paper, alpha: 0.9 }).stroke({ width: 1, color: PALETTE.ink, alpha: 0.6 });
        if (fill > 0) g.roundRect(x0 + i * (pw + 3), y0, pw * fill, ph, ph / 2).fill(fill >= 1 ? PALETTE.warning : PALETTE.ink);
      }
      // Full charge: a soft pulse inviting a tap.
      if (room.charge >= max) g.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2).stroke({ width: 2, color: PALETTE.warning, alpha: 0.25 + 0.2 * Math.sin(this.time * 4 + room.id) });
    }

    // Build mode: free cells and the dig strip.
    if (view.mode === "build") {
      for (let f = 0; f < s.floors; f++) {
        for (let c = 0; c < L.cols; c++) {
          if (s.rooms.some((x) => x.floor === f && x.col === c)) continue;
          const r = cellRect(L, f, c);
          const pulse = 0.55 + 0.45 * Math.sin(this.time * 4);
          g.rect(r.x + 3, r.y + 3, r.w - 6, r.h - 6).fill({ color: PALETTE.paper, alpha: 0.7 }).stroke({ width: 3, color: PALETTE.warning, alpha: pulse });
        }
      }
      const d = L.digRow;
      g.roundRect(d.x, d.y, d.w, d.h, L.rem * 0.4).fill({ color: PALETTE.paper, alpha: 0.85 }).stroke({ width: 2.5, color: PALETTE.ink });
    }
    // Selected room.
    const sel = s.rooms.find((r) => r.id === view.selectedRoom);
    if (sel) {
      const r = cellRect(L, sel.floor, sel.col);
      g.rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4).stroke({ width: 4, color: PALETTE.warning });
    }
    // Assign mode: highlight rooms that take workers.
    if (view.mode === "assign") {
      for (const room of s.rooms) {
        if (!isReady(room) || workerSlots(room) === 0) continue;
        const r = cellRect(L, room.floor, room.col);
        g.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4).stroke({ width: 3, color: PALETTE.warning, alpha: 0.5 + 0.4 * Math.sin(this.time * 5) });
      }
    }
  }

  private drawDoor(): void {
    const L = this.layout;
    if (this.slamAt >= 0) this.doorT = Math.max(0, 1 - (this.time - this.slamAt) / DOOR_SLAM_SECONDS);
    const d = L.door;
    const g = this.door;
    g.clear();
    const visible = d.h * (1 - this.doorT);
    if (visible <= 0.5) return;
    g.rect(d.x, d.y, d.w, visible).fill(CONCRETE).stroke({ width: 2, color: PALETTE.ink });
    const stripe = d.w * 0.9;
    for (let sy = d.y + d.h - visible; sy < d.y + d.h - stripe; sy += stripe * 2) {
      g.poly([d.x, sy, d.x + d.w, sy + stripe * 0.6, d.x + d.w, sy + stripe * 1.4, d.x, sy + stripe * 0.8]).fill({ color: PALETTE.warning, alpha: 0.8 });
    }
    if (visible > d.h * 0.5) g.circle(d.x + d.w / 2, d.y + d.h * 0.5, d.w * 0.32).fill(PALETTE.ink);
  }

  /** Where a dweller should be: their workplace, home, the Clinic, the School, or outside. */
  private placeFor(d: Dweller): { key: string; rect: Rect | null } {
    const s = this.state;
    const L = this.layout;
    const at = (room: Room | undefined) => (room ? { key: `r${room.id}`, rect: cellRect(L, room.floor, room.col) } : null);
    if (d.away) return { key: "away", rect: null };
    if (d.sickness > 0) {
      const clinic = s.rooms.find((r) => r.type === "clinic" && isReady(r));
      const p = at(clinic ?? s.rooms.find((r) => r.id === d.home));
      if (p) return { key: `${p.key}s`, rect: p.rect };
    }
    if (isChild(s, d)) {
      const school = s.rooms.find((r) => r.type === "school" && isReady(r));
      const p = at(school ?? s.rooms.find((r) => r.id === d.home) ?? s.rooms.find((r) => r.type === "quarters"));
      if (p) return p;
    }
    const job = s.rooms.find((r) => r.id === d.job && isReady(r));
    const p = at(job ?? s.rooms.find((r) => r.id === d.home) ?? s.rooms.find((r) => r.type === "quarters"));
    return p ?? { key: "none", rect: null };
  }

  private syncPeople(dt: number): void {
    const s = this.state;
    const L = this.layout;
    const alive = new Set<number>();
    s.dwellers.forEach((d) => {
      alive.add(d.id);
      const child = isChild(s, d);
      const elder = isElder(s, d);
      const size = Math.max(26, L.roomH * 0.42) * (child ? CHILD_SCALE : 1);
      let w = this.walkers.get(d.id);
      if (!w || w.child !== child || w.elder !== elder || Math.abs(w.size - size) > 0.5) {
        if (w) w.view.destroy();
        const view = drawDweller(d.look, { size, shirt: SHIRTS[d.id % SHIRTS.length] ?? PALETTE.warning, elder });
        const hw = Math.max(22, size * 0.32);
        const hh = Math.max(44, size + 6);
        view.hitArea = new Rectangle(-hw, -hh, hw * 2, hh + 6);
        view.eventMode = "static";
        view.cursor = "grab";
        const id = d.id;
        view.on("pointerdown", (e: FederatedPointerEvent) => {
          e.stopPropagation();
          this.press = { kind: "dweller", id, x: e.global.x, y: e.global.y, dragging: false, at: performance.now() };
          window.clearTimeout(this.longPressTimer);
          this.longPressTimer = window.setTimeout(() => {
            if (this.press?.kind === "dweller" && this.press.id === id && !this.press.dragging) this.o.onDwellerTap(id);
          }, LONG_PRESS_MS);
        });
        this.people.addChild(view);
        w = { id, view, size, child, elder, roomKey: "", room: null, x: 0, target: 0, pause: 0, phase: hash(id) * 6 };
        this.walkers.set(id, w);
      }
      const dragging = this.press?.kind === "dweller" && this.press.id === d.id && this.press.dragging;
      if (dragging) return;
      const place = this.placeFor(d);
      if (place.key !== w.roomKey) {
        w.roomKey = place.key;
        w.room = place.rect;
        if (place.rect) {
          w.x = place.rect.x + place.rect.w * (0.18 + hash(d.id * 13) * 0.64);
          w.target = w.x;
          w.pause = hash(d.id * 5) * 2;
        }
      }
      w.view.visible = !!w.room;
      if (!w.room) return;
      const sick = place.key.endsWith("s");
      w.phase += dt;
      let moving = false;
      if (!sick) {
        if (w.pause > 0) w.pause -= dt;
        else {
          const dir = Math.sign(w.target - w.x);
          const speed = L.rem * 1.6;
          w.x += dir * speed * dt;
          moving = true;
          if (Math.abs(w.target - w.x) < speed * dt * 1.5) {
            w.x = w.target;
            w.pause = 1.5 + Math.random() * 3;
            w.target = w.room.x + w.room.w * (0.14 + Math.random() * 0.72);
          }
          w.view.scale.x = dir < 0 ? -1 : 1;
        }
      }
      const bob = moving ? Math.abs(Math.sin(w.phase * 9)) * L.rem * 0.12 : Math.sin(w.phase * 1.8) * L.rem * 0.03;
      w.view.rotation = sick ? -Math.PI / 2 : 0;
      w.view.position.set(w.x, w.room.y + w.room.h - (sick ? w.size * 0.25 : 0) - bob);
    });
    for (const [id, w] of this.walkers) {
      if (alive.has(id)) continue;
      w.view.destroy();
      this.walkers.delete(id);
    }
  }

  private drawMarks(view: SceneView): void {
    const L = this.layout;
    const m = this.marks;
    m.clear();
    for (const w of this.walkers.values()) {
      if (!w.view.visible) continue;
      const top = w.view.y - w.size;
      if (w.id === view.selectedDweller) {
        m.ellipse(w.view.x, w.view.y, L.rem * 1.3, L.rem * 0.35).stroke({ width: 2.5, color: PALETTE.warning });
        const bob = Math.sin(this.time * 5) * L.rem * 0.15;
        m.poly([w.view.x - L.rem * 0.4, top - L.rem * 0.9 + bob, w.view.x + L.rem * 0.4, top - L.rem * 0.9 + bob, w.view.x, top - L.rem * 0.3 + bob]).fill(PALETTE.warning);
      } else if (w.id === view.hintDweller) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
        m.circle(w.view.x, w.view.y - w.size * 0.5, w.size * (0.6 + pulse * 0.12)).stroke({ width: 3, color: PALETTE.warning, alpha: 0.4 + pulse * 0.5 });
      }
    }
  }
}
