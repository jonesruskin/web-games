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
  { id: "flood-1931", from: { name: "ida", family: "brook" }, goal: { kind: "safe", disaster: "flood", year: 1931 }, chrono: 3, charge: true },
  { id: "village", from: { name: "ida", family: "brook" }, goal: { kind: "era", era: 2 }, chrono: 3, charge: false },
  { id: "storm-1938", from: { name: "ada", family: "pell" }, goal: { kind: "safe", disaster: "storm", year: 1938 }, chrono: 3, charge: true },
  { id: "mill", from: { name: "ada", family: "pell" }, goal: { kind: "build", building: "mill", count: 1 }, chrono: 2, charge: false },
  { id: "bakery", from: { name: "tom", family: "moss" }, goal: { kind: "build", building: "bakery", count: 1 }, chrono: 2, charge: false },
  { id: "town", from: { name: "tom", family: "moss" }, goal: { kind: "era", era: 3 }, chrono: 4, charge: false },
  { id: "fire-1952", from: { name: "lena", family: "tamsin" }, goal: { kind: "safe", disaster: "fire", year: 1952 }, chrono: 3, charge: true },
  { id: "flood-1957", from: { name: "lena", family: "tamsin" }, goal: { kind: "safe", disaster: "flood", year: 1957 }, chrono: 3, charge: false },
  { id: "workshop", from: { name: "kit", family: "ivey" }, goal: { kind: "build", building: "workshop", count: 1 }, chrono: 2, charge: false },
  { id: "blight-1964", from: { name: "kit", family: "ivey" }, goal: { kind: "safe", disaster: "blight", year: 1964 }, chrono: 3, charge: false },
  { id: "townhouses", from: { name: "sam", family: "quill" }, goal: { kind: "people", count: 40 }, chrono: 3, charge: false },
  { id: "school", from: { name: "sam", family: "quill" }, goal: { kind: "build", building: "school", count: 1 }, chrono: 3, charge: false },
  { id: "market", from: { name: "nell", family: "lark" }, goal: { kind: "build", building: "market", count: 1 }, chrono: 2, charge: false },
  { id: "city", from: { name: "nell", family: "lark" }, goal: { kind: "era", era: 4 }, chrono: 5, charge: true },
  { id: "storm-1976", from: { name: "rue", family: "voss" }, goal: { kind: "safe", disaster: "storm", year: 1976 }, chrono: 3, charge: false },
  { id: "hales-2000", from: { name: "otto", family: "hale" }, goal: { kind: "family", family: "hale", year: 2000 }, chrono: 5, charge: true },
  { id: "clocktower", from: { name: "rue", family: "voss" }, goal: { kind: "build", building: "clocktower", count: 1 }, chrono: 4, charge: false },
  { id: "seventy", from: { name: "bram", family: "reed" }, goal: { kind: "people", count: 70 }, chrono: 4, charge: false },
  { id: "fire-2017", from: { name: "bram", family: "reed" }, goal: { kind: "safe", disaster: "fire", year: 2017 }, chrono: 4, charge: false },
  { id: "wonder", from: { name: "mae", family: "orr" }, goal: { kind: "build", building: "wonder", count: 1 }, chrono: 10, charge: false },
  { id: "storm-2058", from: { name: "ada", family: "pell" }, goal: { kind: "safe", disaster: "storm", year: 2058 }, chrono: 4, charge: false },
  { id: "hundred", from: { name: "tom", family: "moss" }, goal: { kind: "people", count: 100 }, chrono: 6, charge: false },
  { id: "hales-2100", from: { name: "otto", family: "hale" }, goal: { kind: "family", family: "hale", year: 2100 }, chrono: 8, charge: false },
];
