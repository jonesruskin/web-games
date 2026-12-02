import { FixedStepClock } from "@studio/core";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { Simulation } from "../../src/sim/simulation";
import { tickAtYear, yearAtTick } from "../../src/sim/time";

describe("time model — GDD Section 5", () => {
  it("starts at year 0.55 and runs 1 game year per 90 s at 10 Hz", () => {
    expect(yearAtTick(0)).toBe(0.55);
    expect(yearAtTick(900)).toBeCloseTo(1.55, 10); // 900 steps = 90 s
    expect(tickAtYear(0.55)).toBe(0);
    expect(tickAtYear(1)).toBe(405); // first halving 40.5 s in
    expect(tickAtYear(-5)).toBe(0);
  });

  it("opens Ring 2 just after Handover 1 (year 25.4, GDD Section 5)", () => {
    const atHandover = Simulation.create(1, tickAtYear(25)).snapshot();
    expect(atHandover.nextThreshold?.id).toBe("ring2");
    const sim = Simulation.create(1, tickAtYear(25));
    while (sim.snapshot().nextThreshold?.id === "ring2") sim.step();
    const opened = sim.snapshot().year;
    expect(opened).toBeGreaterThan(25.3);
    expect(opened).toBeLessThan(25.5);
  });

  it("counts down to Ring 1 opening about 5 minutes in (GDD Section 4)", () => {
    const snap = Simulation.create(1).snapshot();
    expect(snap.nextThreshold?.id).toBe("ring1");
    expect(snap.secondsToNextThreshold! / 60).toBeCloseTo(5.16, 1); // (3.99 − 0.55) × 90 s
    expect(Simulation.create(1, tickAtYear(200)).snapshot().secondsToNextThreshold).toBeNull();
  });

  it("puts the first halving 40 s into the session (GDD Section 3)", () => {
    const sim = Simulation.create(1);
    expect(Math.floor(sim.snapshot().secondsToNextHalving)).toBe(40);
    for (let i = 0; i < 30; i++) sim.step(); // 3 seconds
    expect(Math.floor(sim.snapshot().secondsToNextHalving)).toBe(37);
  });
});

describe("Simulation determinism — 60, 144 and 165 Hz (GDD Section 20)", () => {
  function playFor(seconds: number, hz: number) {
    const sim = Simulation.create(2026);
    const clock = new FixedStepClock({
      stepsPerSecond: BALANCE.time.simStepsPerSecond,
      maxFrameSeconds: BALANCE.time.maxFrameSeconds,
    });
    const target = seconds * BALANCE.time.simStepsPerSecond;
    while (sim.tick < target) clock.advance(1 / hz, () => sim.tick < target && sim.step());
    return sim;
  }

  it("reaches the same state at every refresh rate", () => {
    const at60 = playFor(300, 60);
    const at144 = playFor(300, 144);
    const at165 = playFor(300, 165);
    expect(at144.snapshot()).toEqual(at60.snapshot());
    expect(at165.snapshot()).toEqual(at60.snapshot());
    expect(at144.save()).toEqual(at60.save());
    expect(at165.save()).toEqual(at60.save());
    expect(at60.snapshot().year).toBeCloseTo(0.55 + 300 / 90, 10);
  });
});

describe("Simulation determinism with commands", () => {
  function scripted(seed: number) {
    const sim = Simulation.create(seed);
    const ids = sim.state.dwellers.map((d) => d.id);
    for (let i = 0; i < 20 * 600; i++) {
      if (i === 700) sim.command({ type: "build", room: "storage", floor: 1, col: 2 });
      if (i === 900) sim.command({ type: "introduce", a: ids[2]!, b: ids[3]! });
      if (i === 3200) sim.command({ type: "sweep", zone: "stacks", scout: ids[5]! });
      if (i > 3200 && i < 3260 && i % 10 === 0) sim.command({ type: "reveal", tile: 17 - (i - 3200) / 10 });
      sim.step();
    }
    return sim;
  }

  it("gives the same state for the same seed and commands", () => {
    expect(scripted(11).save()).toEqual(scripted(11).save());
  });

  it("diverges for different seeds", () => {
    expect(scripted(11).save()).not.toEqual(scripted(12).save());
  });
});

describe("Simulation save state", () => {
  it("restores exactly, including the random number sequence", () => {
    const a = Simulation.create(77);
    for (let i = 0; i < 123; i++) a.step();
    a.rng.next();
    const b = Simulation.restore(JSON.parse(JSON.stringify(a.save())) as ReturnType<typeof a.save>);
    expect(b.snapshot()).toEqual(a.snapshot());
    expect(b.rng.next()).toBe(a.rng.next());
  });
});
