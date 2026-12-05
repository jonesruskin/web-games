/** Canvas 2D renderer for the table, Forts, crafts, chains, crumples, scraps, darts and effects. */
import { BALANCE } from "../content/balance";
import { FORMS } from "../content/forms";
import { COLORS, PAPER_CONFETTI, TEAM_PALETTES, palette } from "../content/teams";
import { TAU } from "../lib/math";
import type { SnapCrumple, SnapDart, SnapFort, SnapLotus, SnapScrap } from "../net/protocol";
import { FLAG_BOOST, FLAG_DASH, FLAG_MAGNET, FLAG_SHELL, FLAG_SHIELD, FLAG_VEIL } from "../net/protocol";
import { followChain } from "../sim/craft";
import type { Link, TeamId } from "../sim/types";
import { DART_LANCE, DART_STREAMER, DART_SWARM, DART_TURRET } from "../sim/types";
import type { Fx } from "./fx";
import type { ViewCraft } from "./netstate";
import { CRUMPLE_VARIANTS, SPRITE_RES, craftSprite, crumpleSprite, tableTile } from "./sprites";

const W = BALANCE.world;
const FO = BALANCE.forts;
const TILE = 480;
const NAME_PX = 14;

export interface Camera {
  x: number;
  y: number;
  /** Screen pixels per world unit (CSS px * dpr). */
  scale: number;
  /** Canvas size in device pixels. */
  w: number;
  h: number;
}

export interface Scene {
  now: number;
  you: number;
  yourTeam: TeamId;
  crafts: ViewCraft[];
  darts: SnapDart[];
  crumples: SnapCrumple[];
  scraps: SnapScrap[];
  lotuses: SnapLotus[];
  forts: SnapFort[];
  ceasefire: boolean;
  names: (id: number) => string;
  /** Point to our Fort with an arrow when this is true. */
  showHomeArrow: boolean;
}

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private readonly pattern: CanvasPattern | null;
  private readonly chains = new Map<number, Link[]>();
  private readonly tagBoxes: { x0: number; x1: number; y0: number; y1: number }[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.pattern = ctx.createPattern(tableTile(TILE), "repeat");
  }

  /** Chain links currently drawn for a craft (for effects). */
  chainOf(id: number): Link[] | undefined {
    return this.chains.get(id);
  }

  updateChains(crafts: ViewCraft[]): void {
    const seen = new Set<number>();
    for (const c of crafts) {
      seen.add(c.id);
      let links = this.chains.get(c.id);
      if (!links) {
        links = [];
        this.chains.set(c.id, links);
      }
      while (links.length > c.links) links.pop();
      while (links.length < c.links) {
        const tail = links[links.length - 1];
        links.push({ x: tail ? tail.x : c.x, y: tail ? tail.y : c.y, gold: false });
      }
      followChain(links, c.x, c.y, FORMS[c.form].radius);
    }
    for (const id of this.chains.keys()) if (!seen.has(id)) this.chains.delete(id);
  }

  draw(cam: Camera, s: Scene, fx: Fx): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.tableEdge;
    ctx.fillRect(0, 0, cam.w, cam.h);
    const shakeX = (Math.random() - 0.5) * fx.shake;
    const shakeY = (Math.random() - 0.5) * fx.shake;
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.w / 2 - (cam.x + shakeX) * cam.scale, cam.h / 2 - (cam.y + shakeY) * cam.scale);
    const halfW = cam.w / 2 / cam.scale;
    const halfH = cam.h / 2 / cam.scale;
    const vis = (x: number, y: number, r: number) => Math.abs(x - cam.x) < halfW + r && Math.abs(y - cam.y) < halfH + r;

    this.drawTable(cam);
    this.drawCentreZone(s.now);
    s.forts.forEach((f, team) => {
      const a = BALANCE.teams.fortAngles[team] ?? 0;
      const fx0 = Math.cos(a) * W.fortDistance;
      const fy0 = Math.sin(a) * W.fortDistance;
      if (vis(fx0, fy0, FO.dockRadius + 60)) this.drawFort(fx0, fy0, team as TeamId, f, s, cam.scale);
    });
    for (const sc of s.scraps) if (vis(sc.x, sc.y, 20)) this.drawScrap(sc, s.now);
    for (const k of s.crumples) {
      const r = BALANCE.crumples.sizes[k.size]?.radius ?? 20;
      if (vis(k.x, k.y, r * 1.4)) this.drawCrumple(k, r);
    }
    for (const l of s.lotuses) if (vis(l.x, l.y, 40)) this.drawLotus(l, s.now);
    for (const c of s.crafts) this.drawChain(c, s);
    for (const c of s.crafts) if (vis(c.x, c.y, 80)) this.drawCraft(c, s, cam.scale);
    for (const d of s.darts) if (vis(d.x, d.y, 20)) this.drawDart(d);
    fx.draw(ctx, cam.scale);
    // Name tags: you first, then enemies, then allies; a tag that would sit on top of one already drawn is
    // skipped (its HP bar still shows), so a crowd at the dock stays readable.
    const tagRank = (c: ViewCraft): number => (c.id === s.you ? 0 : c.team !== s.yourTeam ? 1 : 2);
    const tagged = s.crafts.filter((c) => vis(c.x, c.y, 80)).sort((a, b) => tagRank(a) - tagRank(b));
    this.tagBoxes.length = 0;
    for (const c of tagged) this.drawTag(c, s, cam.scale);
    if (s.showHomeArrow) this.drawHomeArrow(cam, s);
  }

  // ───────────────────────────── table ─────────────────────────────

  private drawTable(cam: Camera): void {
    const ctx = this.ctx;
    const H = W.halfSize;
    if (this.pattern) {
      this.pattern.setTransform(new DOMMatrix().translateSelf(-H, -H));
      ctx.fillStyle = this.pattern;
    } else ctx.fillStyle = COLORS.table;
    ctx.fillRect(-H, -H, H * 2, H * 2);
    // Torn paper edge glow.
    ctx.strokeStyle = "rgba(160,180,255,0.25)";
    ctx.lineWidth = 6 / cam.scale;
    ctx.strokeRect(-H, -H, H * 2, H * 2);
    ctx.strokeStyle = "rgba(160,180,255,0.08)";
    ctx.lineWidth = 40 / cam.scale;
    ctx.strokeRect(-H + W.edgeMargin, -H + W.edgeMargin, (H - W.edgeMargin) * 2, (H - W.edgeMargin) * 2);
  }

  private drawCentreZone(now: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = "rgba(255,211,77,0.12)";
    ctx.lineWidth = 4;
    ctx.setLineDash([30, 26]);
    ctx.lineDashOffset = -now * 12;
    ctx.beginPath();
    ctx.arc(0, 0, W.centreZoneRadius, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // ───────────────────────────── forts ─────────────────────────────

  private drawFort(x: number, y: number, team: TeamId, f: SnapFort, s: Scene, scale: number): void {
    const ctx = this.ctx;
    const p = palette(team);
    ctx.save();
    ctx.translate(x, y);
    // Dock ring.
    ctx.save();
    ctx.strokeStyle = f.alive ? p.light : "rgba(150,150,170,0.4)";
    ctx.globalAlpha = team === s.yourTeam ? 0.75 : 0.35;
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 14]);
    ctx.lineDashOffset = s.now * (team === s.yourTeam ? -30 : 10);
    ctx.beginPath();
    ctx.arc(0, 0, FO.dockRadius, 0, TAU);
    ctx.stroke();
    ctx.restore();
    if (team === s.yourTeam && f.alive) {
      ctx.fillStyle = p.base;
      ctx.globalAlpha = 0.06 + 0.03 * Math.sin(s.now * 3);
      ctx.beginPath();
      ctx.arc(0, 0, FO.dockRadius, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (!f.alive) {
      ctx.globalAlpha = 0.45;
      ctx.rotate(0.4);
      this.star(FO.heartRadius * 0.8, 0.5, 210, 10, 50);
      ctx.restore();
      return;
    }
    // Heart: an eight-point origami star.
    ctx.save();
    ctx.rotate(s.now * 0.15);
    this.star(FO.heartRadius, 1, p.h, p.s, p.l);
    ctx.restore();
    // Turrets.
    const n = FO.baseTurrets + f.level - 1;
    for (let i = 0; i < n; i++) {
      const a = f.turretAngle + (i / n) * TAU;
      ctx.save();
      ctx.translate(Math.cos(a) * FO.turretOrbit, Math.sin(a) * FO.turretOrbit);
      ctx.rotate(a);
      ctx.fillStyle = p.dark;
      ctx.strokeStyle = p.light;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(0, -11);
      ctx.lineTo(-10, 0);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Health ring.
    const frac = f.maxHp > 0 ? f.hp / f.maxHp : 0;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(5,8,20,0.7)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, FO.heartRadius + 22, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = frac > 0.35 ? p.base : "#ff4d4d";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, FO.heartRadius + 22, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
    ctx.stroke();
    // Level pips.
    for (let i = 0; i < f.level; i++) {
      const a = -Math.PI / 2 + (i - (f.level - 1) / 2) * 0.22;
      ctx.fillStyle = COLORS.white;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (FO.heartRadius + 40), Math.sin(a) * (FO.heartRadius + 40), 5, 0, TAU);
      ctx.fill();
    }
    if (s.ceasefire) {
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 3 / Math.max(scale, 0.3);
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = s.now * 20;
      ctx.beginPath();
      ctx.arc(0, 0, FO.heartRadius + 8, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private star(r: number, alpha: number, h: number, sat: number, l: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let k = 0; k < 2; k++) {
      ctx.rotate(Math.PI / 4);
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * TAU;
        const a1 = ((i + 1) / 4) * TAU;
        const shade = (i + k) % 2 === 0 ? 1 : 0.7;
        ctx.fillStyle = `hsl(${h}, ${sat}%, ${l * (0.55 + 0.45 * shade) * (k ? 1 : 0.85)}%)`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ───────────────────────────── loose things ─────────────────────────────

  private drawScrap(sc: SnapScrap, now: number): void {
    const ctx = this.ctx;
    const r = BALANCE.scrap.radius;
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.rotate(now * 2 + sc.id);
    if (sc.gold) {
      ctx.fillStyle = "rgba(255,211,77,0.25)";
      ctx.beginPath();
      ctx.arc(0, 0, r * 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rr = i % 2 === 0 ? r * 1.3 : r * 0.55;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      const flip = Math.abs(Math.sin(now * 3 + sc.id * 1.7));
      ctx.scale(1, 0.35 + flip * 0.65);
      ctx.fillStyle = PAPER_CONFETTI[sc.id % PAPER_CONFETTI.length] ?? COLORS.white;
      ctx.fillRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      ctx.lineWidth = 1;
      ctx.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
    }
    ctx.restore();
  }

  private drawCrumple(k: SnapCrumple, r: number): void {
    const ctx = this.ctx;
    const spr = crumpleSprite(k.size, k.id % CRUMPLE_VARIANTS, r);
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.rot);
    // Damaged crumples shrink a touch and flatten.
    const sq = 0.88 + 0.12 * k.hp;
    ctx.scale(sq, sq);
    const sz = spr.worldSize;
    ctx.drawImage(spr.canvas, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  }

  private drawLotus(l: SnapLotus, now: number): void {
    const ctx = this.ctx;
    const p = palette(l.team);
    const r = BALANCE.abilities.lotusRadius;
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(now * 0.6);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ctx.fillStyle = i % 2 ? p.light : p.base;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.6, -r * 0.5, r * 1.2, 0);
      ctx.quadraticCurveTo(r * 0.6, r * 0.5, 0, 0);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.white;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ───────────────────────────── crafts ─────────────────────────────

  private drawChain(c: ViewCraft, s: Scene): void {
    const links = this.chains.get(c.id);
    if (!links || links.length === 0) return;
    const ctx = this.ctx;
    const p = palette(c.team);
    const veiled = (c.flags & FLAG_VEIL) !== 0;
    ctx.save();
    ctx.globalAlpha = veiled ? 0.3 : 1;
    const lr = BALANCE.chain.linkRadius;
    let px = c.x;
    let py = c.y;
    links.forEach((l, i) => {
      const a = Math.atan2(l.y - py, l.x - px);
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(a + (i % 2 ? Math.PI / 2 : 0));
      ctx.strokeStyle = i % 2 ? COLORS.white : p.base;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, lr * 1.25, lr * 0.7, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      px = l.x;
      py = l.y;
    });
    ctx.restore();
    void s;
  }

  private drawCraft(c: ViewCraft, s: Scene, scale: number): void {
    const ctx = this.ctx;
    const f = FORMS[c.form];
    const spr = craftSprite(c.form, c.team);
    const p = palette(c.team);
    const veiled = (c.flags & FLAG_VEIL) !== 0;
    ctx.save();
    ctx.translate(c.x, c.y);
    if ((c.flags & FLAG_MAGNET) !== 0 && f.ability.kind === "magnet") {
      ctx.save();
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 12]);
      ctx.lineDashOffset = -s.now * 80;
      ctx.beginPath();
      ctx.arc(0, 0, f.ability.radius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if ((c.flags & (FLAG_DASH | FLAG_BOOST)) !== 0) {
      ctx.save();
      ctx.rotate(c.aim);
      ctx.strokeStyle = p.light;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        const len = f.radius * (2.2 + Math.random() * 1.5);
        ctx.beginPath();
        ctx.moveTo(-f.radius * 0.8, i * f.radius * 0.3);
        ctx.lineTo(-f.radius * 0.8 - len, i * f.radius * 0.3);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = veiled ? 0.35 : 1;
    ctx.rotate(c.aim);
    const sz = spr.worldSize;
    ctx.drawImage(spr.canvas, -sz / 2, -sz / 2, sz, sz);
    ctx.rotate(-c.aim);
    ctx.globalAlpha = 1;
    if ((c.flags & FLAG_SHIELD) !== 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(s.now * 12)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 1.6, 0, TAU);
      ctx.stroke();
    }
    if ((c.flags & FLAG_SHELL) !== 0) {
      ctx.strokeStyle = COLORS.white;
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + s.now;
        ctx.lineTo(Math.cos(a) * f.radius * 1.5, Math.sin(a) * f.radius * 1.5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (c.id === s.you) {
      // A soft marker so you always find yourself.
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius * 2, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    void SPRITE_RES;
  }

  private drawTag(c: ViewCraft, s: Scene, scale: number): void {
    const ctx = this.ctx;
    const f = FORMS[c.form];
    const px = 1 / scale;
    const y = c.y - f.radius - 16 * px;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.font = `700 ${NAME_PX * px}px system-ui, sans-serif`;
    ctx.lineWidth = 3.5 * px;
    ctx.strokeStyle = "rgba(6,8,20,0.85)";
    const name = s.names(c.id);
    const w = ctx.measureText(name).width;
    const h = NAME_PX * px;
    const box = { x0: c.x - w / 2, x1: c.x + w / 2, y0: y - h, y1: y };
    const clear = !this.tagBoxes.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1);
    if (clear) {
      this.tagBoxes.push(box);
      ctx.strokeText(name, c.x, y);
      ctx.fillStyle = c.team === s.yourTeam ? COLORS.white : (TEAM_PALETTES[c.team]?.light ?? COLORS.white);
      ctx.fillText(name, c.x, y);
    }
    if (c.hp < 0.995) {
      const bw = 44 * px;
      const bh = 5 * px;
      const by = c.y + f.radius + 12 * px;
      ctx.fillStyle = "rgba(6,8,20,0.75)";
      ctx.fillRect(c.x - bw / 2 - px, by - px, bw + 2 * px, bh + 2 * px);
      ctx.fillStyle = c.hp > 0.35 ? "#7CF29A" : "#FF6B6B";
      ctx.fillRect(c.x - bw / 2, by, bw * Math.max(0, c.hp), bh);
    }
    ctx.restore();
  }

  private drawDart(d: SnapDart): void {
    const ctx = this.ctx;
    const p = palette(d.team);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.angle);
    ctx.scale(1.35, 1.35);
    switch (d.kind) {
      case DART_LANCE:
        ctx.strokeStyle = COLORS.white;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-40, 0);
        ctx.stroke();
        ctx.strokeStyle = p.base;
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      case DART_STREAMER:
        ctx.fillStyle = PAPER_CONFETTI[d.id % PAPER_CONFETTI.length] ?? p.light;
        ctx.rotate(d.id);
        ctx.fillRect(-5, -2.5, 10, 5);
        break;
      case DART_TURRET:
        ctx.fillStyle = p.light;
        ctx.strokeStyle = p.dark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(0, -5);
        ctx.lineTo(-8, 0);
        ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case DART_SWARM:
      default: {
        // A tiny paper plane with a trail.
        ctx.strokeStyle = p.base;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(d.kind === DART_SWARM ? -26 : -18, 0);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = COLORS.white;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = p.base;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawHomeArrow(cam: Camera, s: Scene): void {
    const a = BALANCE.teams.fortAngles[s.yourTeam] ?? 0;
    const hx = Math.cos(a) * W.fortDistance;
    const hy = Math.sin(a) * W.fortDistance;
    const dx = hx - cam.x;
    const dy = hy - cam.y;
    const halfW = cam.w / 2 / cam.scale;
    const halfH = cam.h / 2 / cam.scale;
    if (Math.abs(dx) < halfW - 40 / cam.scale && Math.abs(dy) < halfH - 40 / cam.scale) return;
    const ang = Math.atan2(dy, dx);
    const m = 46 / cam.scale;
    const k = Math.min((halfW - m) / Math.abs(Math.cos(ang) || 1e-6), (halfH - m) / Math.abs(Math.sin(ang) || 1e-6));
    const ctx = this.ctx;
    const p = palette(s.yourTeam);
    ctx.save();
    ctx.translate(cam.x + Math.cos(ang) * k, cam.y + Math.sin(ang) * k);
    ctx.rotate(ang);
    const u = 1 / cam.scale;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(s.now * 6);
    ctx.fillStyle = p.base;
    ctx.strokeStyle = COLORS.white;
    ctx.lineWidth = 2.5 * u;
    ctx.beginPath();
    ctx.moveTo(22 * u, 0);
    ctx.lineTo(-12 * u, -16 * u);
    ctx.lineTo(-4 * u, 0);
    ctx.lineTo(-12 * u, 16 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
