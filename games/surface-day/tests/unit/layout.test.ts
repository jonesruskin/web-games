import { describe, expect, it } from "vitest";
import { computeLayout, rootFontSize } from "../../src/render/layout";

const SIZES = [
  [800, 450],
  [1080, 607],
  [1280, 720],
  [1920, 1080],
  [2560, 1080],
  [1024, 768],
] as const;

describe("scene layout", () => {
  it("keeps body text at 14 px or more at 800×450", () => {
    expect(rootFontSize(800, 450)).toBeGreaterThanOrEqual(14);
  });

  for (const [w, h] of SIZES) {
    it(`fits everything on screen at ${w}×${h}`, () => {
      const L = computeLayout(w, h);
      const inside = (r: { x: number; y: number; w: number; h: number }) =>
        r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
      expect(inside(L.bunker)).toBe(true);
      for (const row of L.rooms) for (const r of row) expect(inside(r)).toBe(true);
      expect(L.groundY).toBeGreaterThan(L.topBarH);
      expect(L.bunker.y).toBeGreaterThan(L.groundY);
      // The cards' panel sits right of the bunker and is wide enough for a card.
      expect(L.sidePanel.x).toBeGreaterThan(L.bunker.x + L.bunker.w);
      expect(L.sidePanel.w).toBeGreaterThan(L.rem * 12);
      // Ring labels are in order and don't run into each other.
      const [a, b, c] = L.landmarks;
      expect(a.labelX + a.labelMaxW / 2).toBeLessThanOrEqual(b.labelX - b.labelMaxW / 2 + 1);
      expect(b.labelX + b.labelMaxW / 2).toBeLessThanOrEqual(c.labelX - c.labelMaxW / 2 + 1);
      expect(c.labelX + c.labelMaxW / 2).toBeLessThanOrEqual(w);
      // Founders' rooms are big enough to tap (44 px targets).
      expect(L.rooms[0]![0]!.h).toBeGreaterThanOrEqual(44);
    });
  }
});
