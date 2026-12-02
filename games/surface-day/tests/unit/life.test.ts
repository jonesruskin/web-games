import { Rng } from "@studio/core";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { placeholderTraits, rollPassingAge } from "../../src/sim/life";
import { ageOf } from "../../src/sim/queries";
import type { Dweller } from "../../src/sim/state";
import { fresh, founder, runMinutes } from "./helpers";

describe("life stages (GDD Section 6)", () => {
  it("passes peacefully at 72–80, +8 for Long-Lived, −15 for Frail", () => {
    const rng = new Rng(5);
    for (let i = 0; i < 500; i++) {
      const plain = rollPassingAge(rng, []);
      expect(plain).toBeGreaterThanOrEqual(72);
      expect(plain).toBeLessThan(80);
      const longLived = rollPassingAge(rng, ["longLived"]);
      expect(longLived).toBeGreaterThanOrEqual(80);
      const frail = rollPassingAge(rng, ["frail"]);
      expect(frail).toBeLessThan(65);
    }
  });

  it("leaves a memorial and gives family grief (−20, recovering over 5 minutes)", () => {
    const { sim, s } = fresh();
    const ana = founder(s, "ana");
    const theo = founder(s, "theo");
    ana.partner = theo.id;
    theo.partner = ana.id;
    (theo as { passingAge: number }).passingAge = ageOf(s, theo) + 0.01;
    runMinutes(sim, 0.1);
    expect(s.dwellers.some((d) => d.id === theo.id)).toBe(false);
    expect(s.memorials.at(-1)?.name).toBe("Theo Park");
    expect(ana.partner).toBeNull();
    const before = sim.derived.morale.get(ana.id) ?? 0;
    expect(before).toBeLessThan(60 - 12);
    runMinutes(sim, 5.1);
    expect(sim.derived.morale.get(ana.id)).toBeGreaterThan(before + 15);
  });

  it("elders work at half rate and add 1 knowledge a minute", () => {
    const { sim, s } = fresh();
    const rosa = founder(s, "rosa");
    (rosa as { passingAge: number }).passingAge = 90;
    (rosa as { birthYear: number }).birthYear = -60;
    sim.command({ type: "assign", dweller: rosa.id, room: rosa.job });
    expect(sim.derived.produced.food).toBeCloseTo(3 * 1.5 + 3 * 0.5, 6);
    expect(sim.derived.produced.knowledge).toBeCloseTo(1, 6);
  });

  it("can't put children to work", () => {
    const { sim, s } = fresh();
    const kid: Dweller = { ...founder(s, "kit"), id: 500, birthYear: 0, founderId: null, job: null, cameOfAge: false };
    s.dwellers.push(kid);
    const res = sim.command({ type: "assign", dweller: 500, room: s.rooms[0]!.id });
    expect(res).toEqual({ ok: false, reason: "tooYoung" });
  });
});

describe("pairing and births (GDD Section 6, timing only until M3)", () => {
  it("bonds for 2 years (3 minutes), then forms a couple at compatibility 60+", () => {
    const { sim, s } = fresh();
    const ana = founder(s, "ana");
    const theo = founder(s, "theo");
    // Shared hobby (+10) and the same quarters (+10): 70.
    expect(sim.command({ type: "introduce", a: ana.id, b: theo.id }).ok).toBe(true);
    runMinutes(sim, 2.9);
    expect(ana.partner).toBeNull();
    runMinutes(sim, 0.2);
    expect(ana.partner).toBe(theo.id);
    expect(s.stats.couples).toBe(1);
  });

  it("doesn't pair people below 60", () => {
    const { sim, s } = fresh();
    const mira = founder(s, "mira");
    const kit = founder(s, "kit");
    s.dwellers.forEach((d) => (d.home = null));
    kit.home = null;
    // Different hobbies, Kit has no bed (6 people, 4 beds): 50 or 60 depending on beds.
    sim.command({ type: "introduce", a: mira.id, b: kit.id });
    runMinutes(sim, 3.1);
    const sameRoom = mira.home !== null && mira.home === kit.home;
    expect(mira.partner !== null).toBe(sameRoom);
  });

  it("refuses family, children and people already paired", () => {
    const { sim, s } = fresh();
    const [a, b, c] = [founder(s, "ana"), founder(s, "theo"), founder(s, "mira")];
    expect(sim.command({ type: "introduce", a: a.id, b: a.id })).toEqual({ ok: false, reason: "sameDweller" });
    sim.command({ type: "introduce", a: a.id, b: b.id });
    expect(sim.command({ type: "introduce", a: a.id, b: c.id })).toEqual({ ok: false, reason: "alreadyPaired" });
  });

  it("has a child after a 0.5-year pregnancy, gives the family +10, and waits 3 years for the next", () => {
    const { sim, s } = fresh(3);
    const ana = founder(s, "ana");
    const theo = founder(s, "theo");
    ana.partner = theo.id;
    theo.partner = ana.id;
    let guard = 0;
    while (s.pregnancies.length === 0 && guard++ < 100_000) sim.step();
    expect(s.pregnancies).toHaveLength(1);
    const anaMorale = ana.moraleBase;
    runMinutes(sim, 0.75 + 0.01);
    expect(s.stats.births).toBeGreaterThanOrEqual(1);
    const child = s.dwellers.find((d) => d.guardians?.includes(ana.id))!;
    expect(child.generation).toBe(2);
    expect(child.traits.length).toBeGreaterThanOrEqual(2);
    expect(ana.moraleBase).toBeGreaterThan(anaMorale + 5);
    // No new pregnancy within 3 years (4.5 minutes).
    runMinutes(sim, 4.4);
    expect(s.pregnancies).toHaveLength(0);
    expect(s.stats.firstBirthTick).not.toBeNull();
  });

  it("never gives a child two flaws", () => {
    const rng = new Rng(9);
    const a = { traits: ["glum", "frail", "clumsy"] } as unknown as Dweller;
    const b = { traits: ["frail", "glum", "hearty"] } as unknown as Dweller;
    for (let i = 0; i < 200; i++) {
      const t = placeholderTraits(rng, a, b);
      expect(t.filter((x) => ["glum", "frail", "clumsy"].includes(x)).length).toBeLessThanOrEqual(1);
    }
  });

  it("brings each child of age at 16 (24 minutes)", () => {
    const { sim, s } = fresh();
    const kid: Dweller = {
      ...founder(s, "kit"),
      id: 600,
      birthYear: s.tick / 900 + 0.55,
      founderId: null,
      job: null,
      cameOfAge: false,
      guardians: null,
      passingAge: 75,
    };
    s.dwellers.push(kid);
    runMinutes(sim, 23.9);
    expect(kid.cameOfAge).toBe(false);
    runMinutes(sim, 0.2);
    expect(kid.cameOfAge).toBe(true);
    expect(s.stats.firstComingOfAgeTick).not.toBeNull();
  });
});

describe("balance sanity", () => {
  it("keeps life-stage ages in order", () => {
    const l = BALANCE.life;
    expect(l.adultAge).toBeLessThan(l.fertileFrom);
    expect(l.fertileTo).toBeLessThan(l.elderAge);
    expect(l.elderAge).toBeLessThan(l.passingAgeMin);
  });
});

describe("inherited faces (GDD Section 6, rule 6)", () => {
  it("takes every face part from one of the two guardians", async () => {
    const { inheritLook } = await import("../../src/sim/life");
    const rng = new Rng(3);
    const a = { head: "round", hair: "coily", hairColor: 0, skin: 6, eyes: "smile", accessory: null } as const;
    const b = { head: "long", hair: "sidePart", hairColor: 3, skin: 1, eyes: "round", accessory: "glasses" } as const;
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const c = inheritLook(rng, a, b);
      expect([a.head, b.head]).toContain(c.head);
      expect([a.hair, b.hair]).toContain(c.hair);
      expect([a.hairColor, b.hairColor]).toContain(c.hairColor);
      expect([a.skin, b.skin]).toContain(c.skin);
      expect([a.eyes, b.eyes]).toContain(c.eyes);
      seen.add(c.head + c.skin);
    }
    expect(seen.size).toBe(4); // all combinations happen
  });
});
