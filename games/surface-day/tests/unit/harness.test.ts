import { makeJobs, runSerial, summarize } from "@studio/balance-kit";
import { describe, expect, it } from "vitest";
import { TICKS_PER_MINUTE } from "../../src/sim/units";
import { STYLES, type Style } from "../../tools/balance/bots";
import { METRICS, MILESTONES, playOne } from "../../tools/balance/play";

describe("balancing harness (quick run)", () => {
  const play = (job: { seed: number; style: string }) => playOne(job.seed, job.style as Style, { minutes: 12 });

  it("is deterministic for a given seed and style", () => {
    expect(play({ seed: 99, style: "greedy" })).toEqual(play({ seed: 99, style: "greedy" }));
  });

  it("plays all three styles and reports the early GDD Section 4 milestones", () => {
    const results = runSerial(makeJobs(6, STYLES, "test"), {}, play);
    const report = summarize(results, {
      title: "t",
      unit: "min",
      ticksToUnit: (t) => t / TICKS_PER_MINUTE,
      milestones: MILESTONES,
      metrics: METRICS,
      settings: {},
      sampleUnit: "min",
      sampleStep: 1,
    });
    const ms = Object.fromEntries(report.milestones.map((m) => [m.id, m.all]));
    expect(ms.firstHalving?.p50).toBeCloseTo(0.68, 1); // 40.5 s
    expect(ms.firstBirth?.p50).toBeCloseTo(1.62, 1); // scripted opening, 0:52 + 0:45
    expect(ms.ring1?.p50).toBeCloseTo(5.16, 1);
    expect(ms.firstBirth?.reached).toBe(1);
    // Shortages are soft: nobody dies of hunger, nobody is lost early.
    for (const r of results) expect(r.metrics.lostToStorm).toBe(0);
  });
});
