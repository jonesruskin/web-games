import { describe, expect, it } from "vitest";
import { makeJobs, percentiles, playPlayer, renderHtml, renderText, runSerial, seedFor, summarize } from "../src";

/** A toy "game": a counter that a bot pushes up; milestone when it passes 10. */
class Counter {
  tick = 0;
  value = 0;
  constructor(readonly speed: number) {}
  step() {
    this.tick++;
  }
}

const play = (job: { seed: number; style: string }) =>
  playPlayer(
    {
      sim: new Counter(job.style === "fast" ? 2 : 1),
      bot: { decide: (s: Counter) => (s.value += s.speed) },
      decideEvery: 1,
      maxTicks: 20,
      probes: [{ id: "ten", reached: (s: Counter) => s.value >= 10 }],
      metrics: (s) => ({ final: s.value }),
      sample: (s) => ({ value: s.value }),
      sampleEvery: 5,
    },
    job.seed,
    job.style,
  );

describe("balance-kit", () => {
  it("derives reproducible seeds and splits styles evenly", () => {
    expect(seedFor("run", 3)).toBe(seedFor("run", 3));
    expect(seedFor("run", 3)).not.toBe(seedFor("run", 4));
    const jobs = makeJobs(6, ["a", "b", "c"], "x");
    expect(jobs.map((j) => j.style)).toEqual(["a", "b", "c", "a", "b", "c"]);
  });

  it("records the first tick a probe is reached, metrics and samples", () => {
    const r = play({ seed: 1, style: "fast" });
    expect(r.milestones.ten).toBe(4); // value 10 seen before the 5th step
    expect(r.metrics.final).toBe(40);
    expect(r.samples.value).toEqual([2, 12, 22, 32]);
    expect(play({ seed: 1, style: "slow" }).milestones.ten).toBe(9);
  });

  it("computes percentiles and the share that reached a milestone", () => {
    const p = percentiles([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null, null]);
    expect(p.p50).toBe(5.5);
    expect(p.p10).toBeCloseTo(1.9, 6);
    expect(p.reached).toBeCloseTo(10 / 12, 6);
    expect(percentiles([null]).p50).toBeNull();
  });

  it("summarizes and renders text and a self-contained HTML page", () => {
    const results = runSerial(makeJobs(10, ["fast", "slow"], 1), {}, (j) => play(j));
    const report = summarize(results, {
      title: "Toy pacing",
      unit: "ticks",
      ticksToUnit: (t) => t,
      milestones: [{ id: "ten", label: "Reach ten", target: 6, targetText: "~6" }],
      metrics: [{ id: "final", label: "Final value" }],
      settings: { ticks: 20 },
      sampleUnit: "ticks",
      sampleStep: 5,
    });
    expect(report.milestones[0]?.byStyle.fast?.p50).toBe(4);
    expect(report.milestones[0]?.byStyle.slow?.p50).toBe(9);
    expect(renderText(report)).toContain("Reach ten");
    const html = renderHtml(report);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).not.toMatch(/<script|https?:\/\//);
  });
});
