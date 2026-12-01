import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { dominantGroup, nextHalvingYear, nextThreshold, surfaceDose } from "../../src/sim/radiation";

describe("surfaceDose — GDD Section 5", () => {
  it("matches the milestone values the GDD calls out", () => {
    expect(surfaceDose(4)).toBeCloseTo(200, -1); // ≈ 200 (199.6): Ring 1 opens
    expect(surfaceDose(25)).toBeCloseTo(41, 0); // ≈ 41 (40.8)
    expect(surfaceDose(50)).toBeCloseTo(15, 0); // ≈ 15 (14.7): Ring 3 opens
  });

  it("matches every column of the GDD's dose table", () => {
    // [year, dose as printed in the GDD table]
    const table: [number, number][] = [
      [0, 1000], [1, 586], [2, 373], [3, 261], [4, 200], [6, 142], [8, 116], [10, 100],
      [15, 72], [20, 54], [25, 41], [30, 32], [40, 21], [50, 15], [60, 11], [75, 7.3],
      [90, 5.1], [105, 3.5], [120, 2.5], [130, 2.0],
    ];
    // Two GDD entries are rounded inconsistently: year 20 (D = 53.48, printed 54) and
    // year 105 (D = 3.553, printed 3.5). The formula is the source of truth (see M0.md).
    const knownRoundingSlips = new Map([
      [20, 1],
      [105, 0.1],
    ]);
    for (const [year, printed] of table) {
      const dose = surfaceDose(year);
      // The table rounds to whole numbers above 10 and to one decimal below.
      const tolerance = knownRoundingSlips.get(year) ?? (printed >= 10 ? 0.5 : 0.05);
      expect(Math.abs(dose - printed), `year ${year}: D=${dose.toFixed(3)}, GDD ${printed}`).toBeLessThanOrEqual(
        tolerance + 1e-9,
      );
    }
  });

  it("is the exact formula 800·2^(−t/1) + 160·2^(−t/8) + 40·2^(−t/30)", () => {
    for (const t of [0, 0.55, 1.3, 7, 33.3, 99]) {
      const expected = 800 * 2 ** (-t / 1) + 160 * 2 ** (-t / 8) + 40 * 2 ** (-t / 30);
      expect(surfaceDose(t)).toBeCloseTo(expected, 10);
    }
  });

  it("starts the run at D(0.55) ≈ 738.5 (the GDD's opening shows 739)", () => {
    expect(surfaceDose(BALANCE.time.runStartYear)).toBeCloseTo(738.47, 2);
  });

  it("only ever falls", () => {
    let prev = Infinity;
    for (let t = 0; t <= 200; t += 0.1) {
      const d = surfaceDose(t);
      expect(d).toBeLessThan(prev);
      prev = d;
    }
  });
});

describe("thresholds — GDD Sections 5 and 10", () => {
  it("names the next threshold not yet reached", () => {
    expect(nextThreshold(surfaceDose(0.55))?.id).toBe("ring1");
    expect(nextThreshold(surfaceDose(4))?.id).toBe("ring2"); // 199.6 ≤ 200: Ring 1 is open
    expect(nextThreshold(surfaceDose(25))?.id).toBe("ring2"); // 40.8 > 40
    expect(nextThreshold(surfaceDose(26))?.id).toBe("ring3");
    expect(nextThreshold(surfaceDose(50))?.id).toBe("surfaceDay"); // 14.7 ≤ 15
    expect(nextThreshold(surfaceDose(130))).toBeNull(); // 1.99 ≤ 2
  });
});

describe("next halving — GDD Sections 3 and 5", () => {
  it("follows the dominant isotope group", () => {
    expect(dominantGroup(0.55).id).toBe("short");
    expect(dominantGroup(2.6).id).toBe("short");
    expect(dominantGroup(2.7).id).toBe("mid");
    expect(dominantGroup(21.7).id).toBe("mid");
    expect(dominantGroup(21.9).id).toBe("long");
  });

  it("is the dominant group's next half-life boundary", () => {
    expect(nextHalvingYear(0.55)).toBe(1); // 40.5 s away at 90 s/year
    expect(nextHalvingYear(1)).toBe(2);
    expect(nextHalvingYear(2.7)).toBe(8);
    expect(nextHalvingYear(9)).toBe(16);
    expect(nextHalvingYear(22)).toBe(30);
    expect(nextHalvingYear(80)).toBe(90);
  });
});
