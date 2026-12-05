/**
 * Everything drawn in code: origami craft sprites, crumples, the crease-pattern table, fort hearts.
 * Sprites are rendered once to offscreen canvases and reused.
 */
import type { FormId } from "../content/forms";
import { FORMS } from "../content/forms";
import { COLORS, TEAM_PALETTES } from "../content/teams";
import { TAU } from "../lib/math";

/** Pixels per world unit in cached sprites. */
export const SPRITE_RES = 2.2;

export function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(1)}%, ${a})`;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [c, ctx];
}

export interface Sprite {
  readonly canvas: HTMLCanvasElement;
  /** Size in world units of the canvas (square) and its centre. */
  readonly worldSize: number;
}

const craftCache = new Map<string, Sprite>();

/** Draw an origami silhouette (both halves) into ctx at the origin, facing +x, scale = radius in px. */
export function drawOrigami(ctx: CanvasRenderingContext2D, form: FormId, team: number, scale: number, alpha = 1): void {
  const p = TEAM_PALETTES[team] ?? TEAM_PALETTES[0];
  if (!p) return;
  const f = FORMS[form];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  for (const side of [1, -1]) {
    for (const facet of f.half) {
      const shade = side === 1 ? facet.shade : facet.shade * 0.72;
      ctx.beginPath();
      facet.pts.forEach(([x, y], i) => {
        const px = x * scale;
        const py = y * scale * side;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = hsl(p.h, p.s * (0.75 + shade * 0.25), p.l * (0.55 + shade * 0.55));
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = Math.max(1, scale * 0.045);
      ctx.stroke();
    }
  }
  // Centre crease.
  let nose = 0;
  let tail = 0;
  for (const facet of f.half) {
    for (const [x] of facet.pts) {
      nose = Math.max(nose, x);
      tail = Math.min(tail, x);
    }
  }
  ctx.strokeStyle = hsl(p.h, p.s, p.l * 0.4, 0.9);
  ctx.lineWidth = Math.max(1, scale * 0.06);
  ctx.beginPath();
  ctx.moveTo(nose * scale, 0);
  ctx.lineTo(tail * scale * 0.8, 0);
  ctx.stroke();
  ctx.restore();
}

export function craftSprite(form: FormId, team: number): Sprite {
  const key = `${form}:${team}`;
  let s = craftCache.get(key);
  if (s) return s;
  const r = FORMS[form].radius;
  const worldSize = r * 3.4;
  const px = worldSize * SPRITE_RES;
  const [canvas, ctx] = makeCanvas(px, px);
  ctx.translate(px / 2, px / 2);
  // Soft shadow under the paper.
  ctx.save();
  ctx.translate(r * 0.12 * SPRITE_RES, r * 0.18 * SPRITE_RES);
  ctx.globalAlpha = 0.35;
  ctx.filter = "blur(3px)";
  drawOrigami(ctx, form, team, r * SPRITE_RES);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = "#000";
  ctx.globalAlpha = 0.6;
  ctx.fillRect(-px, -px, px * 2, px * 2);
  ctx.restore();
  drawOrigami(ctx, form, team, r * SPRITE_RES);
  s = { canvas, worldSize };
  craftCache.set(key, s);
  return s;
}

// ───────────────────────────── crumples ─────────────────────────────

const crumpleCache = new Map<string, Sprite>();
export const CRUMPLE_VARIANTS = 6;

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export function crumpleSprite(size: number, variant: number, radius: number): Sprite {
  const key = `${size}:${variant}`;
  let s = crumpleCache.get(key);
  if (s) return s;
  const rnd = seeded(size * 97 + variant * 13 + 7);
  const worldSize = radius * 2.6;
  const px = worldSize * SPRITE_RES;
  const [canvas, ctx] = makeCanvas(px, px);
  ctx.translate(px / 2, px / 2);
  const R = radius * SPRITE_RES;
  const gold = size === 3;
  const base = gold ? COLORS.gold : (COLORS.kraft[variant % COLORS.kraft.length] ?? COLORS.white);
  const n = 11 + Math.floor(rnd() * 4);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd() * 0.3;
    const rr = R * (0.78 + rnd() * 0.3);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  // Shadow.
  ctx.save();
  ctx.translate(R * 0.08, R * 0.12);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.filter = "blur(4px)";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
  ctx.restore();
  // Facets from an off-centre "peak".
  const cx = (rnd() - 0.5) * R * 0.3;
  const cy = (rnd() - 0.5) * R * 0.3;
  for (let i = 0; i < n; i++) {
    const a = pts[i] as [number, number];
    const b = pts[(i + 1) % n] as [number, number];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.closePath();
    // Light from the top-left.
    const mid = Math.atan2((a[1] + b[1]) / 2 - cy, (a[0] + b[0]) / 2 - cx);
    const light = 0.5 + 0.5 * Math.cos(mid + Math.PI * 0.75);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.fillStyle = light > 0.5 ? `rgba(255,255,255,${(light - 0.5) * 0.5})` : `rgba(20,20,40,${(0.5 - light) * 0.55})`;
    ctx.fill();
  }
  // Crumple lines.
  ctx.strokeStyle = gold ? "rgba(140,90,0,0.45)" : "rgba(60,50,40,0.28)";
  ctx.lineWidth = Math.max(1, R * 0.03);
  for (let i = 0; i < Math.ceil(n / 3); i++) {
    const a = pts[Math.floor(rnd() * n)] as [number, number];
    const b = pts[Math.floor(rnd() * n)] as [number, number];
    ctx.beginPath();
    ctx.moveTo(a[0] * 0.9, a[1] * 0.9);
    ctx.lineTo(b[0] * 0.9, b[1] * 0.9);
    ctx.stroke();
  }
  ctx.strokeStyle = gold ? "rgba(255,240,180,0.9)" : "rgba(255,255,255,0.5)";
  ctx.lineWidth = Math.max(1, R * 0.04);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
  s = { canvas, worldSize };
  crumpleCache.set(key, s);
  return s;
}

// ───────────────────────────── table pattern ─────────────────────────────

/** A crease-pattern tile, `tile` world units square, drawn at 1 px per unit. */
export function tableTile(tile: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(tile, tile);
  ctx.fillStyle = COLORS.table;
  ctx.fillRect(0, 0, tile, tile);
  // Paper fibres.
  const rnd = seeded(4242);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * tile;
    const y = rnd() * tile;
    const a = rnd() * TAU;
    const l = 2 + rnd() * 9;
    ctx.strokeStyle = `rgba(200,210,255,${0.015 + rnd() * 0.03})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // Crease pattern: square grid with alternating diagonals (mountain solid, valley dashed).
  const cell = tile / 4;
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    ctx.strokeStyle = COLORS.crease;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, tile);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(tile, i * cell);
    ctx.stroke();
  }
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x = gx * cell;
      const y = gy * cell;
      const mountain = (gx + gy) % 2 === 0;
      ctx.strokeStyle = mountain ? COLORS.crease : COLORS.creaseValley;
      ctx.setLineDash(mountain ? [] : [8, 7]);
      ctx.beginPath();
      if (mountain) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y + cell);
      } else {
        ctx.moveTo(x + cell, y);
        ctx.lineTo(x, y + cell);
      }
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  return canvas;
}

/** A small preview of a form for HUD cards. */
export function formPreview(form: FormId, team: number, px: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(px, px);
  ctx.translate(px / 2, px / 2);
  ctx.rotate(-Math.PI / 2);
  drawOrigami(ctx, form, team, px * 0.32);
  return canvas;
}
