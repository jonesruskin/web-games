import { ACHIEVEMENTS } from "../../src/content/achievements";
import { BANES, BOONS } from "../../src/content/daily";
import { describe, expect, it } from "vitest";
import { BUILD_MENU, BUILD_TABS, BUILDINGS } from "../../src/content/buildings";
import { CHRONICLE } from "../../src/content/chronicle";
import { NAMES } from "../../src/ui/game";
import { ISLAND_ORDER, ISLANDS } from "../../src/content/islands";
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
    const need: string[] = ["game.title", "era.1", "era.2", "era.3", "era.4", "banner.era2", "banner.era3", "banner.era4"];
    for (const id of CHRONICLE) need.push(`chronicle.${id}`);
    for (let i = 0; i < NAMES; i++) need.push(`name.${i}`);
    for (const tab of BUILD_TABS) need.push(`tab.${tab.id}`);
    for (const k of BUILD_MENU) need.push(`job.${k}`);
    for (const d of ["flood", "storm", "fire", "blight"]) need.push(`mark.${d}`, `toast.${d}`, `quest.safe.${d}`, `chronicle.safe:${d}`);
    for (const k of Object.keys(BUILDINGS)) need.push(`building.${k}`, `building.${k}.desc`);
    for (const u of UPGRADES) need.push(`upgrade.${u.id}`, `upgrade.${u.id}.desc`);
    for (const q of QUESTS) {
      need.push(`person.${q.from.name}`, `family.${q.from.family}`);
      if (q.goal.kind === "build") need.push(`quest.${q.id}`);
    }
    for (const def of Object.values(ISLANDS)) for (const f of def.families) need.push(`family.${f}`);
    for (const s of ["ok", "building", "ruin", "burning", "blight", "noTrees", "noRoom", "noWorkers", "full", "noMill", "noInput", "noSale"]) need.push(`status.${s}`, `badge.${s}`);
    for (const p of ["era", "site", "occupied", "cost", "limit"]) need.push(`problem.${p}`);
    for (const id of ISLAND_ORDER) need.push(`island.${id}`, `island.${id}.tag`, `island.${id}.desc`);
    need.push("island.fernholm.unlock", "island.cinder.unlock");
    for (const a of ACHIEVEMENTS) need.push(`achievement.${a.id}`, `achievement.${a.id}.desc`);
    for (const b of BOONS) need.push(`daily.boon.${b.id}`);
    for (const b of BANES) need.push(`daily.bane.${b.id}`);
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
      if (q.goal.kind === "safe") {
        for (const def of Object.values(ISLANDS)) {
          const years = { flood: def.floodYears, storm: def.stormYears, fire: def.fireYears, blight: def.blightYears }[q.goal.disaster];
          expect(years[q.goal.nth], `${q.id} on ${def.id}`).toBeDefined();
        }
      }
    }
  });
});
