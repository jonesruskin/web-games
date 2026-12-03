import type { BuildingDef, BuildingKind } from "../sim/types";

/**
 * Buildings (GDD Section 6). Era 1 is the Settlement, era 2 the Village. Costs are paid when the
 * site is placed; builders then haul the loads and do the work, so every building visibly rises.
 */
export const BUILDINGS: Readonly<Record<BuildingKind, BuildingDef>> = {
  dock: { kind: "dock", era: 0, cost: {}, hauls: 0, work: 0, workers: 0, residents: 0, site: "shore" },
  house: { kind: "house", era: 1, cost: { wood: 10 }, hauls: 1, work: 24, workers: 0, residents: 4, site: "land" },
  woodcutter: { kind: "woodcutter", era: 1, cost: { wood: 8 }, hauls: 1, work: 20, workers: 2, residents: 0, site: "land" },
  forester: { kind: "forester", era: 1, cost: { wood: 8 }, hauls: 1, work: 20, workers: 1, residents: 0, site: "land" },
  farm: { kind: "farm", era: 1, cost: { wood: 6 }, hauls: 1, work: 16, workers: 2, residents: 0, site: "land" },
  fisher: { kind: "fisher", era: 1, cost: { wood: 8 }, hauls: 1, work: 20, workers: 2, residents: 0, site: "shore" },
  storehouse: { kind: "storehouse", era: 1, cost: { wood: 16 }, hauls: 3, work: 50, workers: 0, residents: 0, site: "land" },
  levee: { kind: "levee", era: 1, cost: { wood: 12 }, hauls: 3, work: 50, workers: 0, residents: 0, site: "river" },
  quarry: { kind: "quarry", era: 2, cost: { wood: 12 }, hauls: 2, work: 40, workers: 2, residents: 0, site: "rock" },
  mill: { kind: "mill", era: 2, cost: { wood: 20, stone: 10 }, hauls: 4, work: 70, workers: 1, residents: 0, site: "land" },
  well: { kind: "well", era: 2, cost: { wood: 4, stone: 8 }, hauls: 2, work: 30, workers: 0, residents: 0, site: "land" },
};

/** The order buildings appear in the build menu. */
export const BUILD_MENU: readonly BuildingKind[] = [
  "house",
  "woodcutter",
  "farm",
  "fisher",
  "forester",
  "levee",
  "storehouse",
  "quarry",
  "mill",
  "well",
];
