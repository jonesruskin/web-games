import { Container, Graphics } from "pixi.js";
import type { FaceLook } from "../content/founders";
import { HAIR_COLORS, SKIN_TONES } from "../content/founders";
import { PALETTE } from "../ui/palette";

/**
 * A dweller drawn from face parts (GDD Section 18): head shape, hair, skin tone,
 * accessory. `size` is the full figure height in pixels. Origin = feet, centre.
 */
export function drawDweller(look: FaceLook, size: number, shirt: number): Container {
  const c = new Container();
  const g = new Graphics();
  const u = size / 10; // figure unit
  const skin = SKIN_TONES[look.skin] ?? SKIN_TONES[0];
  const hair = HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0];
  const ink = PALETTE.ink;
  const line = { width: Math.max(1.2, u * 0.28), color: ink };

  // Shadow.
  g.ellipse(0, 0, u * 2.2, u * 0.5).fill({ color: ink, alpha: 0.18 });
  // Legs and body.
  g.roundRect(-u * 1.3, -u * 2.2, u * 1.0, u * 2.2, u * 0.4).fill(ink);
  g.roundRect(u * 0.3, -u * 2.2, u * 1.0, u * 2.2, u * 0.4).fill(ink);
  g.roundRect(-u * 2, -u * 5.6, u * 4, u * 3.8, u * 1.4).fill(shirt).stroke(line);
  // Head.
  const hy = -u * 7.4;
  if (look.head === "square") g.roundRect(-u * 1.75, hy - u * 1.8, u * 3.5, u * 3.6, u * 1.0);
  else if (look.head === "oval") g.ellipse(0, hy, u * 1.65, u * 1.95);
  else g.circle(0, hy, u * 1.85);
  g.fill(skin).stroke(line);

  // Hair.
  switch (look.hair) {
    case "coily":
      for (let i = -3; i <= 3; i++) g.circle(i * u * 0.55, hy - u * 1.75 + Math.abs(i) * u * 0.25, u * 0.75);
      g.fill(hair);
      break;
    case "short":
      g.roundRect(-u * 1.8, hy - u * 2.05, u * 3.6, u * 1.3, u * 0.6).fill(hair);
      break;
    case "ponytail":
      g.roundRect(-u * 1.7, hy - u * 2.1, u * 3.4, u * 1.4, u * 0.7).fill(hair);
      g.ellipse(u * 2.0, hy - u * 0.6, u * 0.6, u * 1.4).fill(hair);
      break;
    case "sidePart":
      g.poly([-u * 1.8, hy - u * 0.6, -u * 1.6, hy - u * 2.1, u * 1.7, hy - u * 2.0, u * 1.8, hy - u * 1.0, -u * 0.2, hy - u * 1.3]).fill(hair);
      break;
    case "bun":
      g.roundRect(-u * 1.75, hy - u * 2.0, u * 3.5, u * 1.2, u * 0.6).fill(hair);
      g.circle(0, hy - u * 2.4, u * 0.9).fill(hair);
      break;
    case "messy":
      g.poly([-u * 2.0, hy - u * 0.8, -u * 1.5, hy - u * 2.5, -u * 0.6, hy - u * 1.9, 0, hy - u * 2.7, u * 0.7, hy - u * 1.9, u * 1.6, hy - u * 2.4, u * 2.0, hy - u * 0.8, u * 1.2, hy - u * 1.4, -u * 1.2, hy - u * 1.4]).fill(hair);
      break;
    case "bald":
      break;
  }

  // Eyes and a small smile.
  g.circle(-u * 0.6, hy, u * 0.24).fill(ink);
  g.circle(u * 0.6, hy, u * 0.24).fill(ink);
  // moveTo first, so the arc doesn't join the previous shape with a stray line.
  g.moveTo(u * 0.55 * Math.cos(0.2), hy + u * 0.5 + u * 0.55 * Math.sin(0.2));
  g.arc(0, hy + u * 0.5, u * 0.55, 0.2, Math.PI - 0.2).stroke({ width: Math.max(1, u * 0.18), color: ink });

  switch (look.accessory) {
    case "glasses":
      g.circle(-u * 0.6, hy, u * 0.55).stroke({ width: Math.max(1, u * 0.18), color: ink });
      g.circle(u * 0.6, hy, u * 0.55).stroke({ width: Math.max(1, u * 0.18), color: ink });
      break;
    case "beard":
      g.moveTo(u * 1.5 * Math.cos(0.15), hy + u * 0.2 + u * 1.5 * Math.sin(0.15));
      g.arc(0, hy + u * 0.2, u * 1.5, 0.15, Math.PI - 0.15).closePath().fill({ color: hair });
      g.moveTo(-u * 0.5, hy + u * 0.9).lineTo(u * 0.5, hy + u * 0.9).stroke({ width: Math.max(1, u * 0.18), color: skin });
      break;
    case "freckles":
      for (const [fx, fy] of [[-1, 0.5], [-0.7, 0.75], [0.7, 0.75], [1, 0.5]] as const) {
        g.circle(fx * u, hy + fy * u, u * 0.12).fill(PALETTE.warning);
      }
      break;
    default:
      break;
  }
  c.addChild(g);
  return c;
}
