/** Core data types of the Ripple simulation. Pure data: no browser code. */

export const Terrain = {
  Sea: 0,
  Meadow: 1,
  Forest: 2,
  Rock: 3,
  Sand: 4,
  River: 5,
  /** Kept for the renderer's height table; the R1 sim makes no ponds. */
  Pond: 6,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export type Resource = "wood" | "food" | "stone" | "tools" | "gold";
export const RESOURCES: readonly Resource[] = ["wood", "food", "stone", "tools", "gold"];
export type Resources = Record<Resource, number>;

export type BuildingKind =
  | "dock"
  | "house"
  | "woodcutter"
  | "forester"
  | "farm"
  | "fisher"
  | "storehouse"
  | "levee"
  | "quarry"
  | "mill"
  | "well"
  | "bakery"
  | "workshop"
  | "market"
  | "school"
  | "harbour"
  | "seawall"
  | "lighthouse"
  | "clocktower"
  | "wonder";

/** Build-menu tabs. */
export type BuildCategory = "living" | "food" | "industry" | "defence";

/** Disasters that strike on fixed years of an island (seen ahead with foresight). */
export type Disaster = "flood" | "storm" | "fire" | "blight";
export const DISASTERS: readonly Disaster[] = ["flood", "storm", "fire", "blight"];

/** Where a building may stand. */
export type SiteRule = "land" | "shore" | "river" | "rock";

/** Building content (src/content/buildings.ts). */
export interface BuildingDef {
  readonly kind: BuildingKind;
  /** 1 Settlement, 2 Village, 3 Town, 4 City. */
  readonly era: number;
  readonly category: BuildCategory;
  /** At most this many on the island (0: no limit). */
  readonly limit: number;
  readonly cost: Readonly<Partial<Resources>>;
  /** Loads builders carry from the store to the site, then steps of building work. */
  readonly hauls: number;
  readonly work: number;
  /** Job places. */
  readonly workers: number;
  /** People a house holds. */
  readonly residents: number;
  readonly site: SiteRule;
}

export const TreeState = { None: 0, Alive: 1, Falling: 2, Stump: 3 } as const;
export type TreeState = (typeof TreeState)[keyof typeof TreeState];

export interface Building {
  readonly id: number;
  readonly kind: BuildingKind;
  readonly tile: number;
  built: boolean;
  /** Loads still to haul, then work steps still to do. */
  hauls: number;
  work: number;
  /** Villager ids working here (or building it). */
  workers: number[];
  /** Farm: share of the way to the next harvest. */
  growth: number;
  /** Years a ruin still stands (0 when not a ruin). */
  ruin: number;
  /** House level: 1 cottage, 2 townhouse. */
  level: number;
  /** Steps a fire still burns here (0: not burning). */
  fire: number;
  /** Farm: blighted this year (no harvest until the new year). */
  blight: boolean;
}

export type Phase = "idle" | "seek" | "go" | "act" | "deliver" | "leave";

export interface Villager {
  readonly id: number;
  readonly family: string;
  /** Age in years (fractional). */
  age: number;
  home: number;
  job: number;
  phase: Phase;
  /** Tile the villager is on, the tile it walks to next, and how far between them (0..1). */
  at: number;
  next: number;
  t: number;
  path: number[];
  /** Where the current task happens: a tile, and (for trees) a tree place index. */
  goalTile: number;
  goalSlot: number;
  carry: Resource | null;
  carryAmount: number;
  timer: number;
}

export interface Flood {
  readonly year: number;
  timer: number;
  /** Tiles under water at the peak. */
  readonly tiles: number[];
  struck: boolean;
}

/** A storm lashing the coast this year. */
export interface Storm {
  readonly year: number;
  timer: number;
  struck: boolean;
}

export type SimEvent =
  | { kind: "built"; tile: number; building: BuildingKind }
  | { kind: "placed"; tile: number; building: BuildingKind }
  | { kind: "chop"; tile: number }
  | { kind: "plant"; tile: number }
  | { kind: "gain"; tile: number; resource: Resource; amount: number }
  | { kind: "winter"; food: number; wood: number; shortFood: number; shortWood: number; harsh: boolean }
  | { kind: "flood"; year: number; losses: number }
  | { kind: "storm"; year: number; losses: number }
  | { kind: "fire"; year: number; tile: number }
  | { kind: "fireOut"; year: number; losses: number }
  | { kind: "fireStopped"; year: number }
  | { kind: "blight"; year: number; losses: number }
  | { kind: "upgraded"; tile: number }
  | { kind: "ruined"; tile: number; building: BuildingKind }
  | { kind: "arrive"; family: string }
  | { kind: "born"; family: string }
  | { kind: "leave"; family: string; reason: "hunger" | "flood" }
  | { kind: "retire"; family: string }
  | { kind: "era"; era: number }
  | { kind: "quest"; id: string }
  | { kind: "end"; reason: "finished" | "collapse" };

/** Bonuses from Chrono upgrades, fixed for one run. */
export interface RunMods {
  readonly walk: number;
  readonly growth: number;
  readonly farm: number;
  readonly foresight: number;
  readonly charges: number;
  readonly startWood: number;
  readonly startFood: number;
  readonly arrival: number;
  /** Construction speed, extra storage, winter needs (share), starting tools, market gold, extra well reach. */
  readonly build: number;
  readonly storage: number;
  readonly hardy: number;
  readonly startTools: number;
  readonly trade: number;
  readonly wellReach: number;
}

/** Island content: the map and its fixed future (floods, harsh winters, newcomer families). */
export interface IslandDef {
  readonly id: string;
  readonly seed: number;
  /**
   * Rows of an odd-r offset hex map, one character per tile, separated by spaces:
   * `~` sea, `.` meadow, `f` forest, `k` rock, `s` sand, `r` river, `R` river source, `D` dock (sand).
   */
  readonly map: readonly string[];
  readonly floodYears: readonly number[];
  readonly harshWinters: readonly number[];
  readonly stormYears: readonly number[];
  readonly fireYears: readonly number[];
  readonly blightYears: readonly number[];
  /** The founding family, then newcomers in order of arrival. */
  readonly families: readonly string[];
}
