import { describe, expect, it } from "vitest";
import { BeatTimer } from "../../src/ui/beat-timer";

describe("BeatTimer (scripted beats run on rendered time)", () => {
  it("fires once, when the summed frame time reaches its length", () => {
    const t = new BeatTimer();
    t.start(1);
    expect(t.advance(0.25)).toBe(false);
    expect(t.advance(0.25)).toBe(false);
    expect(t.advance(0.25)).toBe(false);
    expect(t.active).toBe(true);
    expect(t.advance(0.25)).toBe(true);
    expect(t.active).toBe(false);
    expect(t.advance(5)).toBe(false);
  });

  it("never fires before it is started or after it is stopped", () => {
    const t = new BeatTimer();
    expect(t.advance(100)).toBe(false);
    t.start(1);
    t.stop();
    expect(t.advance(100)).toBe(false);
  });

  it("restarting resets the remaining time", () => {
    const t = new BeatTimer();
    t.start(1);
    t.advance(0.9);
    t.start(1);
    expect(t.advance(0.5)).toBe(false);
    expect(t.advance(0.5)).toBe(true);
  });

  it.each([60, 144, 165])("lasts the same at %i Hz", (hz) => {
    const t = new BeatTimer();
    t.start(2.8);
    let frames = 0;
    while (!t.advance(1 / hz)) frames++;
    expect((frames + 1) / hz).toBeCloseTo(2.8, 1);
  });
});
