import { describe, expect, it } from "vitest";
import { Rng, hashSeed } from "../src/rng";

describe("Rng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = new Rng(1234);
    const b = new Rng(1234);
    for (let i = 0; i < 1000; i++) expect(a.nextUint32()).toBe(b.nextUint32());
  });

  it("gives different sequences for different seeds", () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const same = Array.from({ length: 100 }, () => a.nextUint32() === b.nextUint32()).filter(Boolean);
    expect(same.length).toBeLessThan(3);
  });

  it("accepts string seeds", () => {
    expect(new Rng("weekly-challenge-1").next()).toBe(new Rng("weekly-challenge-1").next());
    expect(hashSeed("a")).not.toBe(hashSeed("b"));
  });

  it("restores exactly from saved state", () => {
    const a = new Rng(55);
    for (let i = 0; i < 37; i++) a.next();
    const saved = JSON.parse(JSON.stringify(a.getState())) as [number, number, number, number];
    const b = Rng.fromState(saved);
    for (let i = 0; i < 500; i++) expect(b.next()).toBe(a.next());
  });

  it("always keeps its state as unsigned 32-bit integers, so saved state can be restored", () => {
    for (const seed of [0, 1, 709411521, 0xffffffff, "x"]) {
      const rng = new Rng(seed);
      for (let i = 0; i < 5000; i++) {
        rng.next();
        for (const n of rng.getState()) {
          expect(Number.isInteger(n) && n >= 0 && n <= 0xffffffff).toBe(true);
        }
      }
      expect(() => Rng.fromState(rng.getState())).not.toThrow();
    }
  });

  it("rejects invalid state", () => {
    const rng = new Rng(1);
    expect(() => rng.setState([1, 2, 3] as unknown as [number, number, number, number])).toThrow(TypeError);
    expect(() => rng.setState([1, 2, 3, -1])).toThrow(TypeError);
    expect(() => rng.setState([1, 2, 3, 1.5])).toThrow(TypeError);
  });

  it("keeps next() in [0, 1) with a roughly uniform spread", () => {
    const rng = new Rng(9);
    const buckets = new Array<number>(10).fill(0);
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      const x = rng.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      buckets[Math.floor(x * 10)]!++;
    }
    for (const count of buckets) expect(Math.abs(count - n / 10)).toBeLessThan(n / 100);
  });

  it("int() covers both ends and nothing outside", () => {
    const rng = new Rng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(rng.int(1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
    expect(() => rng.int(0.5, 2)).toThrow(RangeError);
  });

  it("chance() matches its probability", () => {
    const rng = new Rng(11);
    let hits = 0;
    for (let i = 0; i < 100_000; i++) if (rng.chance(0.15)) hits++;
    expect(hits / 100_000).toBeCloseTo(0.15, 2);
  });

  it("weighted() follows the weights and skips zero weights", () => {
    const rng = new Rng(21);
    const counts = { common: 0, uncommon: 0, rare: 0, never: 0 };
    const table = [
      ["common", 70],
      ["uncommon", 25],
      ["rare", 5],
      ["never", 0],
    ] as const;
    for (let i = 0; i < 100_000; i++) counts[rng.weighted(table)]++;
    expect(counts.common / 100_000).toBeCloseTo(0.7, 1);
    expect(counts.rare / 100_000).toBeCloseTo(0.05, 1);
    expect(counts.never).toBe(0);
    expect(() => rng.weighted([["x", 0]])).toThrow(RangeError);
  });

  it("pick() and shuffle() are deterministic and complete", () => {
    const items = ["a", "b", "c", "d", "e"];
    expect(new Rng(4).shuffle(items)).toEqual(new Rng(4).shuffle(items));
    expect(new Rng(4).shuffle(items).sort()).toEqual(items);
    expect(items).toContain(new Rng(4).pick(items));
    expect(() => new Rng(4).pick([])).toThrow(RangeError);
  });
});
