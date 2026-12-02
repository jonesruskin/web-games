import { Container, Graphics } from "pixi.js";
import { HAIR_COLORS, SKIN_TONES, type FaceLook } from "../content/faces";
import { PALETTE } from "../ui/palette";

const ELDER_HAIR = 0xc9c3b8;

export interface DwellerStyle {
  /** Full figure height in pixels. */
  readonly size: number;
  readonly shirt: number;
  readonly elder?: boolean;
}

/**
 * A dweller assembled from face parts (GDD Section 18). Origin = feet, centre.
 * Elders' hair turns grey; children are simply drawn smaller by the caller.
 */
export function drawDweller(look: FaceLook, style: DwellerStyle): Container {
  const c = new Container();
  const g = new Graphics();
  const u = style.size / 10;
  const ink = PALETTE.ink;
  const skin = SKIN_TONES[look.skin] ?? SKIN_TONES[0];
  const hair = style.elder ? ELDER_HAIR : (HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0]);
  const line = { width: Math.max(1.2, u * 0.28), color: ink };
  const thin = { width: Math.max(1, u * 0.18), color: ink };

  // Shadow, legs, body.
  g.ellipse(0, 0, u * 2.2, u * 0.5).fill({ color: ink, alpha: 0.18 });
  g.roundRect(-u * 1.3, -u * 2.2, u * 1.0, u * 2.2, u * 0.4).fill(ink);
  g.roundRect(u * 0.3, -u * 2.2, u * 1.0, u * 2.2, u * 0.4).fill(ink);
  g.roundRect(-u * 2, -u * 5.6, u * 4, u * 3.8, u * 1.4).fill(style.shirt).stroke(line);
  if (look.accessory === "scarf") g.roundRect(-u * 1.8, -u * 5.7, u * 3.6, u * 0.9, u * 0.4).fill(PALETTE.warning);

  // Hair that sits behind the head.
  const hy = -u * 7.4;
  if (look.hair === "long") g.roundRect(-u * 2.0, hy - u * 1.6, u * 4.0, u * 3.6, u * 1.4).fill(hair);
  if (look.hair === "braids") {
    g.roundRect(-u * 2.3, hy - u * 0.4, u * 0.8, u * 3.0, u * 0.4).fill(hair);
    g.roundRect(u * 1.5, hy - u * 0.4, u * 0.8, u * 3.0, u * 0.4).fill(hair);
  }
  if (look.hair === "ponytail") g.ellipse(u * 2.0, hy - u * 0.6, u * 0.6, u * 1.4).fill(hair);

  // Head.
  switch (look.head) {
    case "square":
      g.roundRect(-u * 1.75, hy - u * 1.8, u * 3.5, u * 3.6, u * 1.0);
      break;
    case "oval":
      g.ellipse(0, hy, u * 1.65, u * 1.95);
      break;
    case "long":
      g.roundRect(-u * 1.55, hy - u * 2.0, u * 3.1, u * 4.0, u * 1.5);
      break;
    case "wide":
      g.ellipse(0, hy + u * 0.1, u * 2.05, u * 1.7);
      break;
    case "heart":
      g.poly([-u * 1.9, hy - u * 0.9, -u * 1.2, hy - u * 1.9, u * 1.2, hy - u * 1.9, u * 1.9, hy - u * 0.9, u * 1.3, hy + u * 1.1, 0, hy + u * 1.9, -u * 1.3, hy + u * 1.1]);
      break;
    default:
      g.circle(0, hy, u * 1.85);
  }
  g.fill(skin).stroke(line);

  // Hair on top.
  const top = hy - u * 1.9;
  switch (look.hair) {
    case "coily":
      for (let i = -3; i <= 3; i++) g.circle(i * u * 0.55, top + u * 0.15 + Math.abs(i) * u * 0.25, u * 0.75);
      g.fill(hair);
      break;
    case "curly":
      for (let i = -2; i <= 2; i++) g.circle(i * u * 0.75, top + u * 0.2 + Math.abs(i) * u * 0.2, u * 0.65);
      g.circle(-u * 1.7, hy - u * 0.5, u * 0.55).circle(u * 1.7, hy - u * 0.5, u * 0.55);
      g.fill(hair);
      break;
    case "short":
    case "long":
    case "braids":
      g.roundRect(-u * 1.8, top - u * 0.15, u * 3.6, u * 1.3, u * 0.6).fill(hair);
      break;
    case "crop":
      g.roundRect(-u * 1.6, top, u * 3.2, u * 0.8, u * 0.4).fill(hair);
      break;
    case "ponytail":
      g.roundRect(-u * 1.7, top - u * 0.2, u * 3.4, u * 1.4, u * 0.7).fill(hair);
      break;
    case "sidePart":
      g.poly([-u * 1.8, hy - u * 0.6, -u * 1.6, top - u * 0.2, u * 1.7, top - u * 0.1, u * 1.8, hy - u * 1.0, -u * 0.2, hy - u * 1.3]).fill(hair);
      break;
    case "bun":
      g.roundRect(-u * 1.75, top - u * 0.1, u * 3.5, u * 1.2, u * 0.6).fill(hair);
      g.circle(0, top - u * 0.5, u * 0.9).fill(hair);
      break;
    case "messy":
      g.poly([-u * 2.0, hy - u * 0.8, -u * 1.5, top - u * 0.6, -u * 0.6, top, 0, top - u * 0.8, u * 0.7, top, u * 1.6, top - u * 0.5, u * 2.0, hy - u * 0.8, u * 1.2, hy - u * 1.4, -u * 1.2, hy - u * 1.4]).fill(hair);
      break;
    case "bob":
      g.roundRect(-u * 2.0, top - u * 0.2, u * 4.0, u * 2.4, u * 1.0).fill(hair);
      g.roundRect(-u * 1.2, top + u * 1.4, u * 2.4, u * 1.4, u * 0.6).fill(skin);
      break;
    case "bald":
      break;
  }

  // Eyes.
  const ex = u * 0.6;
  switch (look.eyes) {
    case "round":
      g.circle(-ex, hy, u * 0.32).circle(ex, hy, u * 0.32).fill(ink);
      break;
    case "sleepy":
      g.moveTo(-ex - u * 0.3, hy).lineTo(-ex + u * 0.3, hy).moveTo(ex - u * 0.3, hy).lineTo(ex + u * 0.3, hy).stroke(thin);
      break;
    case "wide":
      g.circle(-ex, hy, u * 0.42).circle(ex, hy, u * 0.42).fill(0xffffff).stroke(thin);
      g.circle(-ex, hy, u * 0.18).circle(ex, hy, u * 0.18).fill(ink);
      break;
    case "smile":
      g.moveTo(-ex - u * 0.3, hy + u * 0.1).quadraticCurveTo(-ex, hy - u * 0.3, -ex + u * 0.3, hy + u * 0.1);
      g.moveTo(ex - u * 0.3, hy + u * 0.1).quadraticCurveTo(ex, hy - u * 0.3, ex + u * 0.3, hy + u * 0.1);
      g.stroke(thin);
      break;
    case "lash":
      g.circle(-ex, hy, u * 0.26).circle(ex, hy, u * 0.26).fill(ink);
      g.moveTo(-ex - u * 0.4, hy - u * 0.35).lineTo(-ex - u * 0.1, hy - u * 0.25).moveTo(ex + u * 0.4, hy - u * 0.35).lineTo(ex + u * 0.1, hy - u * 0.25).stroke(thin);
      break;
    default:
      g.circle(-ex, hy, u * 0.24).circle(ex, hy, u * 0.24).fill(ink);
  }

  // Mouth (moveTo first, so the arc doesn't join the previous shape).
  g.moveTo(u * 0.55 * Math.cos(0.2), hy + u * 0.6 + u * 0.55 * Math.sin(0.2));
  g.arc(0, hy + u * 0.6, u * 0.55, 0.2, Math.PI - 0.2).stroke(thin);

  switch (look.accessory) {
    case "glasses":
      g.circle(-ex, hy, u * 0.55).circle(ex, hy, u * 0.55).stroke(thin);
      g.moveTo(-ex + u * 0.55, hy).lineTo(ex - u * 0.55, hy).stroke(thin);
      break;
    case "beard":
      g.moveTo(u * 1.5 * Math.cos(0.15), hy + u * 0.2 + u * 1.5 * Math.sin(0.15));
      g.arc(0, hy + u * 0.2, u * 1.5, 0.15, Math.PI - 0.15).closePath().fill(hair);
      g.moveTo(-u * 0.5, hy + u * 0.95).lineTo(u * 0.5, hy + u * 0.95).stroke({ width: Math.max(1, u * 0.18), color: skin });
      break;
    case "freckles":
      for (const [fx, fy] of [[-1, 0.5], [-0.7, 0.75], [0.7, 0.75], [1, 0.5]] as const) g.circle(fx * u, hy + fy * u, u * 0.12);
      g.fill(PALETTE.warning);
      break;
    default:
      break;
  }
  c.addChild(g);
  return c;
}
