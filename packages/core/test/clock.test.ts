import { describe, expect, it } from "vitest";
import { FixedStepClock } from "../src/clock";
import { Rng } from "../src/rng";

/** A toy simulation: each step draws random numbers and mutates state. */
function makeToySim(seed: number) {
  const rng = new Rng(seed);
  const state = { tick: 0, value: 0, history: [] as number[] };
  return {
    state,
    step() {
      state.tick++;
      state.value = (state.value * 31 + rng.int(0, 1000)) % 1_000_003;
      if (rng.chance(0.1)) state.history.push(state.value);
    },
    rng,
  };
}

/** Drive a sim with fixed-rate frames until it has run `targetSteps` steps. */
function runAtRefreshRate(hz: number, targetSteps: number, seed = 42) {
  const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
  const sim = makeToySim(seed);
  const frame = 1 / hz;
  let frames = 0;
  while (clock.steps < targetSteps) {
    // Stop exactly at the target, as a snapshot comparison point.
    clock.advance(frame, () => {
      if (sim.state.tick < targetSteps) sim.step();
    });
    frames++;
  }
  return { state: sim.state, rngState: sim.rng.getState(), frames, clock };
}

describe("FixedStepClock", () => {
  it("gives identical simulation results at 60, 144 and 165 Hz", () => {
    const targetSteps = 6000; // 10 minutes of simulation at 10 Hz
    const at60 = runAtRefreshRate(60, targetSteps);
    const at144 = runAtRefreshRate(144, targetSteps);
    const at165 = runAtRefreshRate(165, targetSteps);

    expect(at60.state.tick).toBe(targetSteps);
    expect(at144.state).toEqual(at60.state);
    expect(at165.state).toEqual(at60.state);
    expect(at144.rngState).toEqual(at60.rngState);
    expect(at165.rngState).toEqual(at60.rngState);
    // Sanity: the frame counts really were different refresh rates.
    expect(at60.frames).toBeLessThan(at144.frames);
    expect(at144.frames).toBeLessThan(at165.frames);
  });

  it("runs the same number of steps for the same real time at every refresh rate", () => {
    for (const hz of [30, 60, 75, 120, 144, 165, 240]) {
      const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
      const frames = 60 * hz; // 60 seconds of real time
      for (let i = 0; i < frames; i++) clock.advance(1 / hz, () => {});
      expect(clock.steps, `${hz} Hz`).toBeGreaterThanOrEqual(599);
      expect(clock.steps, `${hz} Hz`).toBeLessThanOrEqual(600);
    }
  });

  it("handles irregular frame times identically", () => {
    const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
    const sim = makeToySim(7);
    const jitter = new Rng(99);
    while (clock.steps < 3000) {
      clock.advance(jitter.range(0.002, 0.05), () => {
        if (sim.state.tick < 3000) sim.step();
      });
    }
    const reference = runAtRefreshRate(60, 3000, 7);
    expect(sim.state).toEqual(reference.state);
  });

  it("clamps long frames so a frozen tab cannot burst through steps", () => {
    const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
    const ran = clock.advance(30, () => {});
    expect(ran).toBe(2); // 0.25 s at 10 Hz = 2 steps (0.05 s left over)
    expect(clock.alpha).toBeCloseTo(0.5, 6);
  });

  it("runs no steps while paused and drops paused time", () => {
    const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
    clock.advance(0.05, () => {});
    clock.setPaused(true);
    expect(clock.advance(0.2, () => {})).toBe(0);
    clock.setPaused(false);
    expect(clock.advance(0.05, () => {})).toBe(0);
    expect(clock.advance(0.05, () => {})).toBe(1);
  });

  it("ignores zero, negative and NaN frame times", () => {
    const clock = new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0.25 });
    expect(clock.advance(0, () => {})).toBe(0);
    expect(clock.advance(-1, () => {})).toBe(0);
    expect(clock.advance(Number.NaN, () => {})).toBe(0);
    expect(clock.steps).toBe(0);
  });

  it("rejects invalid options", () => {
    expect(() => new FixedStepClock({ stepsPerSecond: 0, maxFrameSeconds: 1 })).toThrow(RangeError);
    expect(() => new FixedStepClock({ stepsPerSecond: 10, maxFrameSeconds: 0 })).toThrow(RangeError);
  });
});
