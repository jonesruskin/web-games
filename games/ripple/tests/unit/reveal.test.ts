import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { Reveal } from "../../src/ui/reveal";

/** Play a reveal at a display refresh rate; return the seconds it took and the years shown at 1 s. */
function play(hz: number, from: number, to: number) {
  const r = new Reveal(from, to);
  let t = 0;
  let atOne = from;
  while (!r.done && t < 30) {
    r.advance(1 / hz);
    t += 1 / hz;
    if (Math.abs(t - 1) < 0.5 / hz) atOne = r.year;
  }
  return { seconds: t, atOne, end: r.year };
}

describe("fast-forward reveal", () => {
  it("lasts the same time and shows the same years at 60, 144 and 165 Hz", () => {
    const runs = [60, 144, 165].map((hz) => play(hz, 1905, 2100));
    for (const r of runs) {
      expect(r.end).toBe(2100);
      expect(Math.abs(r.seconds - runs[0]!.seconds)).toBeLessThan(0.03);
      expect(Math.abs(r.atOne - runs[0]!.atOne)).toBeLessThan(1.5);
    }
  });

  it("takes about five seconds for a whole century and never less than the minimum", () => {
    expect(play(60, 1900, 2100).seconds).toBeCloseTo(BALANCE.reveal.seconds, 1);
    expect(play(60, 2090, 2100).seconds).toBeGreaterThanOrEqual(BALANCE.reveal.minSeconds - 0.02);
  });

  it("survives a long stall without skipping straight to the end", () => {
    const r = new Reveal(1900, 2100);
    r.advance(10);
    expect(r.done).toBe(false);
  });
});
