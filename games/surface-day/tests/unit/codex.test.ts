import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { TRAITS, TRAIT_IDS } from "../../src/content/traits";
import en from "../../src/content/locale/en.json";
import type { SimEvent } from "../../src/sim/state";
import { fresh, runMinutes } from "./helpers";

describe("trait codex (GDD Section 23)", () => {
  it("starts with the founders' traits", () => {
    const { s } = fresh(1);
    const founderTraits = new Set(s.dwellers.flatMap((d) => d.traits));
    expect(new Set(s.traitsSeen)).toEqual(founderTraits);
  });

  it("the opening baby's new traits are discoveries that pay scrap by rarity", () => {
    const { sim, s } = fresh(2, { opening: true });
    const seenBefore = [...s.traitsSeen];
    runMinutes(sim, 2);
    const birth = s.events.find((e): e is Extract<SimEvent, { type: "birth" }> => e.type === "birth");
    expect(birth).toBeDefined();
    const baby = s.dwellers.find((d) => d.id === birth!.dweller)!;
    const expected = baby.traits.filter((tr) => !seenBefore.includes(tr));
    expect(birth!.newTraits ?? []).toEqual(expected);
    const pay = expected.reduce((n, tr) => n + BALANCE.codex.discoveryScrap[TRAITS[tr].rarity], 0);
    expect(birth!.codexScrap ?? 0).toBe(pay);
    for (const tr of baby.traits) expect(s.traitsSeen).toContain(tr);
  });

  it("never lists a trait twice, and every trait has a name", () => {
    const { sim, s } = fresh(3, { opening: true });
    runMinutes(sim, 40);
    expect(new Set(s.traitsSeen).size).toBe(s.traitsSeen.length);
    for (const tr of TRAIT_IDS) expect((en as Record<string, string>)[`trait.${tr}`]).toBeTruthy();
  });
});
