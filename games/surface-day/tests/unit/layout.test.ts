import { describe, expect, it } from "vitest";
import { cellAt, cellRect, computeLayout, rootFontSize } from "../../src/render/layout";
import { crestFor } from "../../src/ui/crest";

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
    it(`fits the starting shelter between the bars at ${w}×${h}`, () => {
      const L = computeLayout(w, h, 2);
      expect(L.topBarH + L.viewH + L.bottomBarH).toBe(h);
      expect(L.bunker.x).toBeGreaterThan(L.shaft.x);
      expect(L.bunker.x + L.bunker.w).toBeLessThanOrEqual(w);
      // Two floors are fully visible without scrolling; the dig strip may need a scroll.
      expect(L.bunker.y + L.bunker.h).toBeLessThanOrEqual(L.viewH);
      expect(L.roomH).toBeGreaterThanOrEqual(44);
      const [a, b, c] = L.landmarks;
      expect(a.labelX + a.labelMaxW / 2).toBeLessThanOrEqual(b.labelX - b.labelMaxW / 2 + 1);
      expect(b.labelX + b.labelMaxW / 2).toBeLessThanOrEqual(c.labelX - c.labelMaxW / 2 + 1);
    });
  }

  it("grows downward and scrolls as floors are dug", () => {
    const two = computeLayout(800, 450, 2);
    const six = computeLayout(800, 450, 6);
    expect(six.roomH).toBe(two.roomH);
    expect(six.worldH).toBeGreaterThan(two.worldH);
    expect(six.maxScroll).toBeGreaterThan(two.maxScroll);
  });

  it("maps points to cells and back", () => {
    const L = computeLayout(1080, 607, 3);
    for (let f = 0; f < 3; f++) {
      for (let c = 0; c < 3; c++) {
        const r = cellRect(L, f, c);
        expect(cellAt(L, r.x + r.w / 2, r.y + r.h / 2)).toEqual({ floor: f, col: c });
      }
    }
    expect(cellAt(L, 0, 0)).toBeNull();
  });
});

describe("family crests (GDD Section 18)", () => {
  it("are stable per family name and vary between families", () => {
    expect(crestFor("Okafor")).toEqual(crestFor("Okafor"));
    const all = ["Okafor", "Varga", "Lindqvist", "Park", "Mendes", "Halloran"].map((n) => JSON.stringify(crestFor(n)));
    expect(new Set(all).size).toBeGreaterThan(3);
  });
});
