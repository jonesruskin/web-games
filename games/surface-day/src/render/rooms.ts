/**
 * Room interiors (GDD Section 8), drawn in code into the cached scenery layer.
 * Each function draws one room in either the red "misprint" pass or the ink pass.
 */
import type { Graphics } from "pixi.js";
import type { RoomType } from "../content/rooms";
import type { Rect } from "./layout";
import { PALETTE } from "../ui/palette";

export interface Pass {
  readonly ink: boolean;
  readonly dx: number;
  readonly dy: number;
  readonly stroke: { width: number; color: number; alpha: number };
}

export function drawRoomInterior(g: Graphics, type: RoomType, level: number, r: Rect, p: Pass): void {
  const x = r.x + p.dx;
  const y = r.y + p.dy;
  const w = r.w;
  const floor = y + r.h;
  const u = r.h / 10;
  const thin = { ...p.stroke, width: Math.max(1.2, p.stroke.width * 0.7) };
  const solid = (alpha: number) => ({ color: PALETTE.ink, alpha: p.ink ? alpha : 0 });
  const warm = (alpha: number) => ({ color: PALETTE.warning, alpha: p.ink ? alpha : 0 });

  // Ceiling lamp and its light.
  g.moveTo(x + w / 2, y).lineTo(x + w / 2, y + u * 0.8).stroke(thin);
  g.ellipse(x + w / 2, y + u * 1.0, u * 0.6, u * 0.3).fill(solid(0.9));
  if (p.ink) g.poly([x + w / 2 - u * 0.5, y + u * 1.1, x + w / 2 + u * 0.5, y + u * 1.1, x + w * 0.8, floor, x + w * 0.2, floor]).fill(warm(0.05));

  switch (type) {
    case "airlock": {
      for (let i = 0; i < 2; i++) {
        const sx = x + w * (0.55 + i * 0.17);
        g.circle(sx, y + u * 3.2, u * 0.9).stroke(thin);
        g.roundRect(sx - u * 1.0, y + u * 4.1, u * 2.0, u * 3.2, u * 0.6).stroke(thin);
        g.circle(sx, y + u * 3.2, u * 0.5).fill(solid(0.3));
      }
      g.moveTo(x + w * 0.45, y + u * 2.2).lineTo(x + w * 0.95, y + u * 2.2).stroke(thin);
      g.rect(x + w - u * 1.2, floor - u * 6.5, u * 1.0, u * 6.5).stroke(thin);
      break;
    }
    case "quarters": {
      const bunks = level + 1; // 2, 3, 4 bunks for 4, 6, 8 beds
      const bw = (w * 0.78) / bunks;
      for (let i = 0; i < bunks; i++) {
        const bx = x + w * 0.04 + i * (bw + w * 0.02);
        g.rect(bx, floor - u * 6.6, bw * 0.92, u * 6.6).stroke(thin);
        g.rect(bx, floor - u * 3.6, bw * 0.92, u * 0.6).fill(solid(0.25)).stroke(thin);
        g.rect(bx, floor - u * 6.6, bw * 0.92, u * 0.6).fill(solid(0.25)).stroke(thin);
        g.roundRect(bx + u * 0.2, floor - u * 4.3, Math.min(u * 1.2, bw * 0.4), u * 0.7, u * 0.3).fill(solid(0.4));
      }
      const sx = x + w * 0.86;
      g.rect(sx, floor - u * 5.5, w * 0.1, u * 5.5).stroke(thin);
      for (let s = 1; s < 4; s++) g.moveTo(sx, floor - u * 1.4 * s).lineTo(sx + w * 0.1, floor - u * 1.4 * s).stroke(thin);
      break;
    }
    case "hydroponics": {
      for (let i = 0; i < 2; i++) {
        const ry = floor - u * (2.0 + i * 3.3);
        g.moveTo(x + w * 0.06, ry).lineTo(x + w * 0.94, ry).stroke(p.stroke);
        for (let k = 0; k < 7; k++) {
          const px = x + w * (0.11 + k * 0.13);
          g.moveTo(px, ry).lineTo(px, ry - u * 1.2).stroke(thin);
          g.ellipse(px - u * 0.45, ry - u * 1.1, u * 0.45, u * 0.22).fill(solid(0.85));
          g.ellipse(px + u * 0.45, ry - u * 1.4, u * 0.45, u * 0.22).fill(solid(0.85));
        }
      }
      break;
    }
    case "water": {
      for (let i = 0; i < 2; i++) {
        const tx = x + w * (0.12 + i * 0.42);
        g.roundRect(tx, floor - u * 6.8, w * 0.3, u * 6.8, u * 1.2).stroke(p.stroke);
        if (p.ink) g.roundRect(tx + 2, floor - u * 4.2, w * 0.3 - 4, u * 4.2 - 2, u * 1.0).fill(solid(0.22));
      }
      g.moveTo(x + w * 0.42, floor - u * 5).lineTo(x + w * 0.54, floor - u * 5).stroke(p.stroke);
      break;
    }
    case "generator": {
      g.roundRect(x + w * 0.08, floor - u * 4.6, w * 0.42, u * 4.6, u * 0.5).fill(solid(0.18)).stroke(p.stroke);
      for (let k = 0; k < 4; k++) g.moveTo(x + w * (0.13 + k * 0.09), floor - u * 3.8).lineTo(x + w * (0.13 + k * 0.09), floor - u * 1.2).stroke(thin);
      g.circle(x + w * 0.72, floor - u * 3.4, u * 2.6).stroke(p.stroke);
      g.moveTo(x + w * 0.3, floor - u * 4.6).lineTo(x + w * 0.3, y).stroke(thin);
      break;
    }
    case "storage": {
      // Stacked crates and jerrycans.
      const crates = 3 + level;
      for (let k = 0; k < crates; k++) {
        const cx = x + w * 0.08 + (k % 4) * w * 0.2;
        const cy = floor - u * 2.4 * (1 + Math.floor(k / 4));
        g.rect(cx, cy, w * 0.17, u * 2.3).fill(solid(0.12)).stroke(thin);
        g.moveTo(cx, cy).lineTo(cx + w * 0.17, cy + u * 2.3).stroke({ ...thin, alpha: thin.alpha * 0.6 });
      }
      break;
    }
    case "commons": {
      // A long table with benches and a string of lights.
      g.rect(x + w * 0.15, floor - u * 2.8, w * 0.7, u * 0.5).fill(solid(0.4)).stroke(thin);
      g.moveTo(x + w * 0.2, floor - u * 2.3).lineTo(x + w * 0.2, floor).moveTo(x + w * 0.8, floor - u * 2.3).lineTo(x + w * 0.8, floor).stroke(thin);
      g.moveTo(x + w * 0.05, y + u * 2.2).quadraticCurveTo(x + w / 2, y + u * 3.6, x + w * 0.95, y + u * 2.2).stroke(thin);
      for (let k = 1; k < 8; k++) g.circle(x + w * (0.05 + k * 0.1125), y + u * (2.2 + Math.sin((k / 8) * Math.PI) * 1.05), u * 0.25).fill(warm(0.9));
      break;
    }
    case "school": {
      // A chalkboard and little desks.
      g.rect(x + w * 0.1, y + u * 2.0, w * 0.45, u * 3.0).fill(solid(0.75)).stroke(thin);
      if (p.ink) {
        g.moveTo(x + w * 0.15, y + u * 3.0).lineTo(x + w * 0.3, y + u * 3.0).moveTo(x + w * 0.15, y + u * 3.8).lineTo(x + w * 0.42, y + u * 3.8).stroke({ width: 1.5, color: PALETTE.paper });
      }
      for (let k = 0; k < 3; k++) g.rect(x + w * (0.12 + k * 0.28), floor - u * 2.2, w * 0.18, u * 0.4).fill(solid(0.4)).stroke(thin);
      break;
    }
    case "archive": {
      // Theo's book stacks (GDD Section 15).
      for (let s = 0; s < 3; s++) {
        const sx = x + w * (0.06 + s * 0.31);
        g.rect(sx, floor - u * 7, w * 0.27, u * 7).stroke(thin);
        for (let shelf = 1; shelf < 4; shelf++) {
          const sy = floor - u * 1.75 * shelf;
          g.moveTo(sx, sy).lineTo(sx + w * 0.27, sy).stroke(thin);
          for (let b = 0; b < 5; b++) g.rect(sx + u * 0.2 + b * w * 0.05, sy - u * 1.3, w * 0.035, u * 1.3).fill(solid(0.35 + ((b + shelf) % 3) * 0.15));
        }
      }
      break;
    }
    case "clinic": {
      // Two cots and a cabinet with a leaf sign (no medical cross emblem).
      for (let k = 0; k < 2; k++) {
        const bx = x + w * (0.08 + k * 0.38);
        g.rect(bx, floor - u * 2.2, w * 0.32, u * 0.7).fill(solid(0.2)).stroke(thin);
        g.moveTo(bx, floor - u * 1.5).lineTo(bx, floor).moveTo(bx + w * 0.32, floor - u * 1.5).lineTo(bx + w * 0.32, floor).stroke(thin);
        g.roundRect(bx + u * 0.2, floor - u * 2.7, u * 1.4, u * 0.6, u * 0.3).fill(solid(0.35));
      }
      g.rect(x + w * 0.84, floor - u * 5.2, w * 0.12, u * 5.2).stroke(thin);
      g.ellipse(x + w * 0.9, y + u * 2.4, u * 0.9, u * 0.5).fill(warm(0.8));
      break;
    }
    case "workshop": {
      // A workbench with a vice, gears and a pegboard of tools.
      g.rect(x + w * 0.08, floor - u * 3.0, w * 0.6, u * 0.5).fill(solid(0.4)).stroke(thin);
      g.moveTo(x + w * 0.12, floor - u * 2.5).lineTo(x + w * 0.12, floor).moveTo(x + w * 0.64, floor - u * 2.5).lineTo(x + w * 0.64, floor).stroke(thin);
      g.rect(x + w * 0.1, y + u * 2.0, w * 0.55, u * 2.6).stroke(thin);
      for (let k = 0; k < 4; k++) g.moveTo(x + w * (0.16 + k * 0.13), y + u * 2.5).lineTo(x + w * (0.16 + k * 0.13), y + u * 4.0).stroke(p.stroke);
      g.circle(x + w * 0.82, floor - u * 2.2, u * 1.4).stroke(p.stroke);
      g.circle(x + w * 0.82, floor - u * 2.2, u * 0.5).fill(warm(0.9));
      break;
    }
  }
}
