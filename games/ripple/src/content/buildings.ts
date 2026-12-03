import type { BuildCategory, BuildingDef, BuildingKind } from "../sim/types";

/**
 * Buildings (GDD Section 5). Eras: 1 Settlement, 2 Village, 3 Town, 4 City. Costs are paid when
 * the site is placed; builders then haul the loads and do the work, so every building visibly rises.
 */
export const BUILDINGS: Readonly<Record<BuildingKind, BuildingDef>> = {
  dock: { kind: "dock", era: 0, category: "living", limit: 0, cost: {}, hauls: 0, work: 0, workers: 0, residents: 0, site: "shore" },
  house: { kind: "house", era: 1, category: "living", limit: 0, cost: { wood: 10 }, hauls: 1, work: 24, workers: 0, residents: 4, site: "land" },
  woodcutter: { kind: "woodcutter", era: 1, category: "industry", limit: 0, cost: { wood: 8 }, hauls: 1, work: 20, workers: 2, residents: 0, site: "land" },
  forester: { kind: "forester", era: 1, category: "industry", limit: 0, cost: { wood: 8 }, hauls: 1, work: 20, workers: 1, residents: 0, site: "land" },
  farm: { kind: "farm", era: 1, category: "food", limit: 0, cost: { wood: 6 }, hauls: 1, work: 16, workers: 2, residents: 0, site: "land" },
  fisher: { kind: "fisher", era: 1, category: "food", limit: 0, cost: { wood: 8 }, hauls: 1, work: 20, workers: 2, residents: 0, site: "shore" },
  storehouse: { kind: "storehouse", era: 1, category: "industry", limit: 0, cost: { wood: 16 }, hauls: 3, work: 50, workers: 0, residents: 0, site: "land" },
  levee: { kind: "levee", era: 1, category: "defence", limit: 0, cost: { wood: 12 }, hauls: 3, work: 50, workers: 0, residents: 0, site: "river" },
  quarry: { kind: "quarry", era: 2, category: "industry", limit: 0, cost: { wood: 12 }, hauls: 2, work: 40, workers: 3, residents: 0, site: "rock" },
  mill: { kind: "mill", era: 2, category: "food", limit: 0, cost: { wood: 20, stone: 10 }, hauls: 4, work: 70, workers: 1, residents: 0, site: "land" },
  well: { kind: "well", era: 1, category: "defence", limit: 0, cost: { wood: 10 }, hauls: 2, work: 30, workers: 0, residents: 0, site: "land" },
  bakery: { kind: "bakery", era: 2, category: "food", limit: 0, cost: { wood: 14, stone: 8 }, hauls: 3, work: 50, workers: 1, residents: 0, site: "land" },
  workshop: { kind: "workshop", era: 3, category: "industry", limit: 0, cost: { wood: 24, stone: 16 }, hauls: 4, work: 70, workers: 2, residents: 0, site: "land" },
  market: { kind: "market", era: 3, category: "industry", limit: 2, cost: { wood: 20, stone: 12 }, hauls: 3, work: 60, workers: 1, residents: 0, site: "land" },
  school: { kind: "school", era: 3, category: "living", limit: 1, cost: { wood: 24, stone: 20, gold: 10 }, hauls: 4, work: 80, workers: 0, residents: 0, site: "land" },
  harbour: { kind: "harbour", era: 3, category: "food", limit: 2, cost: { wood: 30, stone: 14, gold: 6 }, hauls: 4, work: 80, workers: 2, residents: 0, site: "shore" },
  seawall: { kind: "seawall", era: 1, category: "defence", limit: 0, cost: { wood: 14 }, hauls: 3, work: 50, workers: 0, residents: 0, site: "shore" },
  lighthouse: { kind: "lighthouse", era: 4, category: "defence", limit: 1, cost: { wood: 20, stone: 40, gold: 20 }, hauls: 6, work: 110, workers: 0, residents: 0, site: "shore" },
  clocktower: { kind: "clocktower", era: 4, category: "living", limit: 1, cost: { wood: 30, stone: 40, gold: 30, tools: 6 }, hauls: 6, work: 120, workers: 0, residents: 0, site: "land" },
  wonder: { kind: "wonder", era: 4, category: "living", limit: 1, cost: { wood: 120, stone: 100, gold: 60, tools: 16 }, hauls: 12, work: 360, workers: 0, residents: 0, site: "land" },
};

/** Build-menu tabs, in order, and the buildings on each. */
export const BUILD_TABS: readonly { readonly id: BuildCategory; readonly kinds: readonly BuildingKind[] }[] = [
  { id: "living", kinds: ["house", "school", "clocktower", "wonder"] },
  { id: "food", kinds: ["farm", "fisher", "mill", "bakery", "harbour"] },
  { id: "industry", kinds: ["woodcutter", "forester", "storehouse", "quarry", "workshop", "market"] },
  { id: "defence", kinds: ["levee", "well", "seawall", "lighthouse"] },
];

/** Every building the player can build, in menu order. */
export const BUILD_MENU: readonly BuildingKind[] = BUILD_TABS.flatMap((t) => t.kinds);
