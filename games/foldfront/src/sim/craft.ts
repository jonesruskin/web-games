/**
 * Craft stats, movement and chain rope-follow. Pure functions shared by the server simulation and
 * the client (prediction of the player's own craft, chain drawing for every craft).
 */
import { BALANCE } from "../content/balance";
import type { AbilitySpec, FormId, WeaponSpec } from "../content/forms";
import { FORMS } from "../content/forms";
import { len } from "../lib/math";
import type { Link } from "./types";
import { CREASE_CHAIN, CREASE_DARTS, CREASE_HULL, CREASE_WINGS } from "./types";

export interface CraftStats {
  readonly maxHp: number;
  readonly regen: number;
  readonly speed: number;
  readonly accel: number;
  readonly radius: number;
  readonly chainCap: number;
  readonly chainDrag: number;
  readonly damageMult: number;
  readonly rateMult: number;
  readonly weapon: WeaponSpec;
  readonly ability: AbilitySpec;
}

const C = BALANCE.creases;

export function statsFor(form: FormId, creases: readonly number[]): CraftStats {
  const f = FORMS[form];
  const hull = creases[CREASE_HULL] ?? 0;
  const darts = creases[CREASE_DARTS] ?? 0;
  const wings = creases[CREASE_WINGS] ?? 0;
  const chain = creases[CREASE_CHAIN] ?? 0;
  return {
    maxHp: f.hp * (1 + C.hullPerLevel * hull),
    regen: f.regen * (1 + C.hullPerLevel * hull),
    speed: f.speed * (1 + C.wingsPerLevel * wings),
    accel: f.accel * (1 + C.wingsPerLevel * wings),
    radius: f.radius,
    chainCap: f.chainCap + C.chainLinksPerLevel * chain,
    chainDrag: f.chainDrag,
    damageMult: 1 + C.dartDamagePerLevel * darts,
    rateMult: 1 + C.dartRatePerLevel * darts,
    weapon: f.weapon,
    ability: f.ability,
  };
}

export interface Motion {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface MotionParams {
  /** Top speed after chain drag. */
  readonly speed: number;
  readonly accel: number;
  /** Active dash direction (unit vector) and speed multiplier; dashMult 0 = no dash. */
  readonly dashX: number;
  readonly dashY: number;
  readonly dashMult: number;
  /** Boost multiplier on top speed (1 = none). */
  readonly boost: number;
}

/** Top speed with the chain-drag penalty applied. */
export function effectiveSpeed(stats: CraftStats, links: number): number {
  const fill = stats.chainCap > 0 ? Math.min(1, links / stats.chainCap) : 0;
  return stats.speed * (1 - stats.chainDrag * fill);
}

/** Advance one craft's position by `dt` given its movement input. Mutates `m`. */
export function stepMotion(m: Motion, mx: number, my: number, p: MotionParams, dt: number): void {
  const W = BALANCE.world;
  if (p.dashMult > 0) {
    const s = p.speed * p.dashMult;
    m.vx = p.dashX * s;
    m.vy = p.dashY * s;
  } else {
    let ix = mx;
    let iy = my;
    const il = len(ix, iy);
    if (il > 1) {
      ix /= il;
      iy /= il;
    }
    const top = p.speed * p.boost;
    const tx = ix * top;
    const ty = iy * top;
    let dx = tx - m.vx;
    let dy = ty - m.vy;
    const dl = len(dx, dy);
    const maxStep = p.accel * p.boost * dt;
    if (dl > maxStep) {
      dx = (dx / dl) * maxStep;
      dy = (dy / dl) * maxStep;
    }
    m.vx += dx;
    m.vy += dy;
    if (il === 0) {
      const keep = Math.pow(BALANCE.craft.dragPerSecond, dt);
      m.vx *= keep;
      m.vy *= keep;
    }
  }
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  // Soft table edge.
  const lim = W.halfSize - W.edgeMargin;
  if (m.x > lim) m.vx -= W.edgePush * dt;
  if (m.x < -lim) m.vx += W.edgePush * dt;
  if (m.y > lim) m.vy -= W.edgePush * dt;
  if (m.y < -lim) m.vy += W.edgePush * dt;
  const hard = W.halfSize;
  if (m.x > hard) m.x = hard;
  if (m.x < -hard) m.x = -hard;
  if (m.y > hard) m.y = hard;
  if (m.y < -hard) m.y = -hard;
}

/**
 * Rope-follow: link 0 trails the craft at (radius + gap), each further link trails the one before at
 * the chain spacing. Deterministic given the craft's track.
 */
export function followChain(links: Link[], x: number, y: number, radius: number): void {
  const spacing = BALANCE.chain.spacing;
  let px = x;
  let py = y;
  let gap = radius + BALANCE.chain.gap;
  for (const l of links) {
    const dx = l.x - px;
    const dy = l.y - py;
    const d = len(dx, dy);
    if (d > gap) {
      l.x = px + (dx / d) * gap;
      l.y = py + (dy / d) * gap;
    }
    px = l.x;
    py = l.y;
    gap = spacing;
  }
}
