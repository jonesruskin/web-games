import { Application, Container, Graphics } from "pixi.js";
// Lets PixiJS run on pages whose security policy forbids eval (embedded or sandboxed portals).
import "pixi.js/unsafe-eval";
import { BALANCE } from "../content/balance";
import type { SimSnapshot } from "../sim/simulation";
import { gaugePosition } from "../ui/gauge";
import { PALETTE } from "../ui/palette";

/**
 * M0 placeholder backdrop: a riso-print cutaway of the library and the shelter
 * below it, drawn entirely in code. The sky's halftone dots shrink and turn from
 * red to green as the surface dose falls. The real shelter view arrives in M2.
 */

/** Riso misregistration: the red layer is printed slightly off the ink layer. */
const MISREGISTER = { x: 1.5, y: 1 };
const GROUND = 0.34; // ground line, as a share of the height
const LEFT_SHARE = 0.5; // the cutaway fills the left half

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export class ShelterScene {
  private readonly sky = new Graphics();
  private readonly misprint = new Graphics();
  private readonly ink = new Graphics();
  private width = 0;
  private height = 0;
  private lastDoseBucket = -1;

  private constructor(private readonly app: Application) {
    const root = new Container();
    root.addChild(this.sky, this.misprint, this.ink);
    app.stage.addChild(root);
  }

  static async create(host: HTMLElement): Promise<ShelterScene> {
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
    const scene = new ShelterScene(app);
    app.renderer.on("resize", () => scene.layout());
    scene.layout();
    return scene;
  }

  private layout(): void {
    this.width = this.app.renderer.width / this.app.renderer.resolution;
    this.height = this.app.renderer.height / this.app.renderer.resolution;
    this.lastDoseBucket = -1;
    this.drawStatic();
  }

  /** Library, ground and shelter: drawn twice, red then ink, offset like a riso print. */
  private drawStatic(): void {
    const { width: w, height: h } = this;
    const groundY = h * GROUND;
    const areaW = w * LEFT_SHARE;
    const unit = Math.min(areaW / 20, h / 12);
    const lineW = Math.max(2, unit * 0.12);

    for (const [g, color, dx, dy, alpha] of [
      [this.misprint, PALETTE.warning, MISREGISTER.x, MISREGISTER.y, 0.5],
      [this.ink, PALETTE.ink, 0, 0, 1],
    ] as const) {
      g.clear();
      const stroke = { width: lineW, color, alpha, join: "round" as const };

      // Ground band.
      g.rect(dx, groundY + dy, w, h - groundY).fill({ color: PALETTE.paper, alpha: g === this.ink ? 1 : 0 });
      g.moveTo(dx, groundY + dy).lineTo(w + dx, groundY + dy).stroke(stroke);

      // Library: body, pediment, columns, door.
      const libW = unit * 9;
      const libH = unit * 3.6;
      const libX = areaW * 0.5 - libW / 2 + dx;
      const libY = groundY - libH + dy;
      g.rect(libX, libY, libW, libH).stroke(stroke);
      g.poly([libX - unit * 0.5, libY, libX + libW / 2, libY - unit * 1.6, libX + libW + unit * 0.5, libY]).stroke(stroke);
      for (let i = 0; i < 4; i++) {
        const cx = libX + unit * 1.2 + i * unit * 2.2;
        g.rect(cx, libY + unit * 0.5, unit * 0.45, libH - unit * 0.5).stroke(stroke);
      }

      // Shaft from the library floor down to the shelter's blast door.
      const shaftX = libX + libW / 2 - unit * 0.4;
      const shelterTop = groundY + unit * 1.6;
      g.rect(shaftX, groundY + dy, unit * 0.8, shelterTop - groundY).stroke(stroke);

      // Shelter: 2 floors × 3 rooms (GDD Section 8).
      const roomW = unit * 4.2;
      const roomH = unit * 2.4;
      const gridX = areaW * 0.5 - (roomW * 3) / 2 + dx;
      for (let floor = 0; floor < 2; floor++) {
        for (let col = 0; col < 3; col++) {
          const x = gridX + col * roomW;
          const y = shelterTop + floor * roomH + dy;
          g.rect(x, y, roomW, roomH).stroke(stroke);
          if (g === this.ink) {
            g.rect(x + lineW, y + lineW, roomW - lineW * 2, roomH - lineW * 2).fill({ color: PALETTE.ink, alpha: 0.06 });
          }
        }
      }

      // Six founders as small rounded figures, spread through the rooms.
      if (g === this.ink) {
        for (let i = 0; i < 6; i++) {
          const col = i % 3;
          const floor = Math.floor(i / 3);
          const fx = gridX + col * roomW + roomW * (0.35 + 0.3 * (i % 2));
          const fy = shelterTop + floor * roomH + roomH - unit * 0.35;
          g.roundRect(fx - unit * 0.3, fy - unit * 0.9, unit * 0.6, unit * 0.9, unit * 0.3).fill(PALETTE.ink);
          g.circle(fx, fy - unit * 1.2, unit * 0.32).fill(PALETTE.ink);
        }
      }
    }
  }

  /** Redraw the sky's halftone when the dose has moved enough to show. */
  update(snap: SimSnapshot): void {
    const healed = gaugePosition(snap.dose); // 0 = deadly, 1 = clean
    const bucket = Math.round(healed * 200);
    if (bucket !== this.lastDoseBucket) {
      this.lastDoseBucket = bucket;
      this.drawSky(healed, snap.dose);
    }
    this.app.render();
  }

  private drawSky(healed: number, dose: number): void {
    const { width: w, height: h } = this;
    const groundY = h * GROUND;
    const greenFrom = BALANCE.radiation.thresholds[0]?.dose ?? 0;
    // Green only enters the palette once the dose is below Ring 1's threshold (GDD Section 18).
    const greenMix = dose <= greenFrom ? Math.min(1, (healed - gaugePosition(greenFrom)) / 0.5) : 0;
    const color = lerpColor(PALETTE.warning, PALETTE.healing, greenMix);
    const spacing = Math.max(10, Math.min(w, h) / 28);
    const maxR = spacing * 0.36;
    const r = Math.max(spacing * 0.08, maxR * (1 - healed * 0.8));
    this.sky.clear();
    let row = 0;
    for (let y = spacing / 2; y < groundY - spacing * 0.3; y += spacing, row++) {
      const fade = 1 - y / groundY; // dots thin out towards the horizon
      const offset = row % 2 ? spacing / 2 : 0;
      for (let x = offset; x < w + spacing; x += spacing) {
        this.sky.circle(x, y, r * (0.45 + 0.55 * fade));
      }
    }
    this.sky.fill({ color, alpha: 0.28 });
  }
}
