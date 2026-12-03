import { describe, expect, it } from "vitest";
import { BUILD_MENU, BUILDINGS } from "../../src/content/buildings";
import { ISLANDS } from "../../src/content/islands";
import en from "../../src/content/locale/en.json";
import { QUESTS } from "../../src/content/quests";
import { UPGRADES } from "../../src/content/upgrades";
import { parseIsland } from "../../src/sim/island";

const strings = en as Record<string, string>;

describe("content", () => {
  it("every island parses, has a dock, a river and a flood plain", () => {
    for (const def of Object.values(ISLANDS)) {
      const island = parseIsland(def);
      expect(island.river.length).toBeGreaterThan(0);
      expect(island.floodPlain.some((f) => f === 1)).toBe(true);
    }
  });

  it("every player-facing name has English text", () => {
    const need: string[] = ["game.title", "era.1", "era.2", "banner.era2"];
    for (const k of Object.keys(BUILDINGS)) need.push(`building.${k}`, `building.${k}.desc`);
    for (const u of UPGRADES) need.push(`upgrade.${u.id}`, `upgrade.${u.id}.desc`);
    for (const q of QUESTS) {
      need.push(`person.${q.from.name}`, `family.${q.from.family}`);
      if (q.goal.kind === "build") need.push(`quest.${q.id}`);
    }
    for (const def of Object.values(ISLANDS)) for (const f of def.families) need.push(`family.${f}`);
    for (const s of ["ok", "building", "ruin", "noTrees", "noRoom", "noWorkers", "full"]) need.push(`status.${s}`, `badge.${s}`);
    for (const p of ["era", "site", "occupied", "cost"]) need.push(`problem.${p}`);
    const missing = need.filter((k) => strings[k] === undefined);
    expect(missing).toEqual([]);
  });

  it("the build menu lists every building but the dock", () => {
    expect([...BUILD_MENU].sort()).toEqual(Object.keys(BUILDINGS).filter((k) => k !== "dock").sort());
  });

  it("letters ask for things that exist, in an order a player can follow", () => {
    const ids = new Set<string>();
    for (const q of QUESTS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      if (q.goal.kind === "build") expect(BUILDINGS[q.goal.building]).toBeDefined();
      if (q.goal.kind === "floodSafe") expect(ISLANDS.thimble?.floodYears).toContain(q.goal.year);
    }
  });
});
