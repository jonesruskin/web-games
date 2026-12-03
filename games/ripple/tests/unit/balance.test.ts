import { describe, expect, it } from "vitest";
import { BOT_STYLES } from "../../tools/balance/bot";
import { playOne, ticksToMinutes } from "../../tools/balance/play";

/** A quick version of the balancing harness (tools/balance): pacing must stay near the GDD targets. */
describe("balance", () => {
  const runs = BOT_STYLES.flatMap((style) => [11, 22].map((seed) => playOne(seed, style)));

  it("every bot reaches the Village era within 5 minutes", () => {
    for (const r of runs) {
      const village = r.milestones.village;
      expect(village, `${r.style} ${r.seed}`).not.toBeNull();
      expect(ticksToMinutes(village ?? 0)).toBeLessThan(5);
    }
  });

  it("careful players live to 2100 (greedy ones may not)", () => {
    for (const r of runs.filter((x) => x.style !== "greedy")) expect(r.metrics.finished, `${r.style} ${r.seed}`).toBe(1);
  });

  it("the late game opens up: careful players reach the Town era", () => {
    for (const r of runs.filter((x) => x.style !== "greedy")) expect(r.milestones.town, `${r.style} ${r.seed}`).not.toBeNull();
  });

  it("ignoring the floods costs buildings: greedy farming on the flood plain loses more than steady play", () => {
    const losses = (style: string) => runs.filter((r) => r.style === style).reduce((a, r) => a + (r.metrics.floodLosses ?? 0), 0);
    expect(losses("greedy")).toBeGreaterThan(losses("steady"));
  });

  it("a good run earns enough Chrono for a few upgrades, not the whole shop", () => {
    for (const r of runs.filter((x) => x.metrics.finished === 1)) {
      expect(r.metrics.chrono).toBeGreaterThan(40);
      expect(r.metrics.chrono).toBeLessThan(250);
    }
  });
});
