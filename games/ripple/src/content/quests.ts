import type { QuestDef } from "../sim/quests";

/**
 * Letters from the future (GDD Section 7), in the order they open. The first ones teach the game;
 * the flood letters are where rewinding shines.
 */
export const QUESTS: readonly QuestDef[] = [
  { id: "first-house", from: { name: "otto", family: "hale" }, goal: { kind: "build", building: "house", count: 1 }, chrono: 1, charge: false },
  { id: "first-woodcutter", from: { name: "otto", family: "hale" }, goal: { kind: "build", building: "woodcutter", count: 1 }, chrono: 1, charge: false },
  { id: "first-farm", from: { name: "otto", family: "hale" }, goal: { kind: "build", building: "farm", count: 1 }, chrono: 1, charge: false },
  { id: "fisher", from: { name: "mae", family: "orr" }, goal: { kind: "build", building: "fisher", count: 1 }, chrono: 1, charge: false },
  { id: "ten-people", from: { name: "mae", family: "orr" }, goal: { kind: "people", count: 10 }, chrono: 1, charge: false },
  { id: "forester", from: { name: "jon", family: "finch" }, goal: { kind: "build", building: "forester", count: 1 }, chrono: 1, charge: false },
  { id: "flood-1931", from: { name: "ida", family: "brook" }, goal: { kind: "floodSafe", year: 1931 }, chrono: 3, charge: true },
  { id: "village", from: { name: "ida", family: "brook" }, goal: { kind: "era", era: 2 }, chrono: 3, charge: false },
  { id: "storehouse", from: { name: "ada", family: "pell" }, goal: { kind: "build", building: "storehouse", count: 1 }, chrono: 1, charge: false },
  { id: "mill", from: { name: "ada", family: "pell" }, goal: { kind: "build", building: "mill", count: 1 }, chrono: 2, charge: false },
  { id: "flood-1957", from: { name: "tom", family: "moss" }, goal: { kind: "floodSafe", year: 1957 }, chrono: 3, charge: true },
  { id: "twenty-five", from: { name: "tom", family: "moss" }, goal: { kind: "people", count: 25 }, chrono: 3, charge: false },
  { id: "wells", from: { name: "lena", family: "tamsin" }, goal: { kind: "build", building: "well", count: 2 }, chrono: 2, charge: false },
  { id: "hales-2000", from: { name: "otto", family: "hale" }, goal: { kind: "family", family: "hale", year: 2000 }, chrono: 5, charge: true },
  { id: "flood-1984", from: { name: "kit", family: "ivey" }, goal: { kind: "floodSafe", year: 1984 }, chrono: 3, charge: false },
  { id: "forty", from: { name: "kit", family: "ivey" }, goal: { kind: "people", count: 40 }, chrono: 4, charge: false },
  { id: "flood-2012", from: { name: "sam", family: "quill" }, goal: { kind: "floodSafe", year: 2012 }, chrono: 3, charge: false },
  { id: "sixty", from: { name: "sam", family: "quill" }, goal: { kind: "people", count: 60 }, chrono: 5, charge: false },
  { id: "hales-2100", from: { name: "otto", family: "hale" }, goal: { kind: "family", family: "hale", year: 2100 }, chrono: 8, charge: false },
];
