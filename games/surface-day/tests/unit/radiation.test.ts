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
      [15, 72], [20, 53], [25, 41], [30, 32], [40, 21], [50, 15], [60, 11], [75, 7.3],
      [90, 5.1], [105, 3.6], [120, 2.5], [130, 2.0],
    ];
    for (const [year, printed] of table) {
      const dose = surfaceDose(year);
      // The table rounds to whole numbers above 10 and to one decimal below.
      const tolerance = printed >= 10 ? 0.5 : 0.05;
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

  it("starts the run at D(0.55) ≈ 738.5 and reads ≈ 726 three seconds in (GDD Section 3)", () => {
    expect(surfaceDose(BALANCE.time.runStartYear)).toBeCloseTo(738.47, 2);
    expect(Math.round(surfaceDose(BALANCE.time.runStartYear + 3 / 90))).toBe(726);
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

describe("time to the next threshold", () => {
  it("finds when the dose reaches each threshold", async () => {
    const { yearWhenDoseAtMost } = await import("../../src/sim/radiation");
    expect(yearWhenDoseAtMost(200, 0.55)).toBeCloseTo(3.99, 2);
    expect(yearWhenDoseAtMost(40, 0.55)).toBeCloseTo(25.38, 2);
    expect(yearWhenDoseAtMost(15, 0.55)).toBeCloseTo(49.38, 2);
    expect(yearWhenDoseAtMost(500, 10)).toBe(10); // already below
    expect(yearWhenDoseAtMost(0, 0.55)).toBeNull(); // never reaches zero
  });

  it("ticks the Geiger counter at dose ÷ 100, clamped to 0.2–8 per second (GDD Section 18)", async () => {
    const { geigerTicksPerSecond } = await import("../../src/sim/radiation");
    expect(geigerTicksPerSecond(1000)).toBe(8);
    expect(geigerTicksPerSecond(400)).toBe(4);
    expect(geigerTicksPerSecond(5)).toBe(0.2);
  });
});
