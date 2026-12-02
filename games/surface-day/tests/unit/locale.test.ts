import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { FOUNDERS } from "../../src/content/founders";
import en from "../../src/content/locale/en.json";
import { RINGS, START_LAYOUT } from "../../src/content/shelter";

const has = (key: string) => expect(en, key).toHaveProperty([key]);

describe("English locale", () => {
  it("has a goal for every threshold and a name for every ring", () => {
    for (const t of BALANCE.radiation.thresholds) has(`goal.${t.id}`);
    for (const r of RINGS) has(`ring.${r.id}.name`);
  });

  it("names every room in the starting shelter", () => {
    for (const row of START_LAYOUT) for (const id of row) if (id) has(`room.${id}`);
    has("room.empty");
  });

  it("has every founder's role and traits", () => {
    for (const f of FOUNDERS) {
      has(`role.${f.role}`);
      for (const tr of f.traits) has(`trait.${tr}`);
    }
  });

  it("keeps each opening line short enough for one line (GDD Section 3)", () => {
    for (const key of ["intro.line1", "intro.line2", "intro.line3", "intro.tagline"] as const) {
      expect(en[key].length, key).toBeLessThanOrEqual(56);
    }
  });

  it("has no empty strings", () => {
    for (const [key, value] of Object.entries(en)) expect(value.trim(), key).not.toBe("");
  });
});

describe("founders (GDD Section 6)", () => {
  it("are the six from the GDD with their ages and traits", () => {
    expect(FOUNDERS.map((f) => `${f.firstName} ${f.surname} ${f.age}`)).toEqual([
      "Mira Okafor 34",
      "Joss Varga 41",
      "Ana Lindqvist 29",
      "Theo Park 38",
      "Rosa Mendes 52",
      "Kit Halloran 17",
    ]);
    expect(FOUNDERS.find((f) => f.id === "kit")?.traits).toEqual(["restless", "scavenger", "pathfinder"]);
  });

  it("each start in a built room", () => {
    const built = new Set(START_LAYOUT.flat().filter(Boolean));
    for (const f of FOUNDERS) expect(built.has(f.room), f.id).toBe(true);
  });
});
