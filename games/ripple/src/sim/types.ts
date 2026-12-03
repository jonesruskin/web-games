/** Core data types of the Ripple simulation. Pure data: no browser code. */

export const Terrain = {
  Sea: 0,
  Meadow: 1,
  Forest: 2,
  Rock: 3,
  Sand: 4,
  River: 5,
  Pond: 6,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export const Building = {
  None: 0,
  Dock: 1,
  House: 2,
  Farm: 3,
  Mill: 4,
  Bakery: 5,
  Ruin: 6,
} as const;
export type Building = (typeof Building)[keyof typeof Building];

/** Buildings a flood can destroy. */
export const FLOODABLE: ReadonlySet<Building> = new Set([Building.House, Building.Farm, Building.Mill, Building.Bakery]);

/** Named building ids used by content (goals, locale keys). */
export type BuildingId = "house" | "farm" | "mill" | "bakery";
export const BUILDING_BY_ID: Readonly<Record<BuildingId, Building>> = {
  house: Building.House,
  farm: Building.Farm,
  mill: Building.Mill,
  bakery: Building.Bakery,
};

/** One family arriving at the dock in a given year (island content). */
export interface Arrival {
  readonly family: string;
  readonly year: number;
}

/** Island content: the map and its fixed history (arrivals and flood years). */
export interface IslandDef {
  readonly id: string;
  /** Seed for local noise (forest spread). */
  readonly seed: number;
  /**
   * Rows of an odd-r offset hex map, one character per tile, separated by spaces:
   * `~` sea, `.` meadow, `f` forest, `k` rock, `s` sand, `r` river, `R` river source,
   * `D` dock (sand), `o` boulder on meadow.
   */
  readonly map: readonly string[];
  readonly arrivals: readonly Arrival[];
  readonly floodYears: readonly number[];
}

/** A household: one family branch living in one house. */
export interface Household {
  readonly id: number;
  readonly family: string;
  readonly founded: number;
  /** Tile of its house, or -1 when it has none (flooded out and gone). */
  tile: number;
  /** Year it last founded a child household (or its founding year). */
  lastChild: number;
  /** False once the household has left the island. */
  present: boolean;
}

export type NudgeVerb = "plant" | "move";

export interface PlantNudge {
  readonly verb: "plant";
  readonly year: number;
  readonly tile: number;
}

export interface MoveNudge {
  readonly verb: "move";
  readonly year: number;
  /** The tile holding the boulder. */
  readonly tile: number;
  /** An adjacent tile to roll it onto. */
  readonly to: number;
}

export type Nudge = PlantNudge | MoveNudge;

export type EventKind =
  | "plant"
  | "move"
  | "fizzle"
  | "flood"
  | "dam"
  | "arrive"
  | "sailOn"
  | "house"
  | "leave"
  | "farm"
  | "mill"
  | "bakery"
  | "chop";

/** Something that happened in the history. `family` is set for people events. */
export interface HistoryEvent {
  readonly year: number;
  readonly kind: EventKind;
  readonly tile: number;
  readonly family?: string;
  /** For a flood: the building it destroyed. */
  readonly building?: Building;
}
