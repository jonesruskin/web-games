/**
 * The starting shelter under Merriwell Library (GDD Section 8: a grid three rooms
 * wide, 2 floors, 5 rooms pre-built) and the surface rings (GDD Section 10).
 */
import type { DoseThreshold } from "./balance";

import type { RoomType } from "./rooms";

/** Room types in the starting shelter. */
export type RoomId = Extract<RoomType, "airlock" | "quarters" | "hydroponics" | "water" | "generator">;

/** Rows are floors (top first), columns left to right. `null` = not dug yet. */
export const START_LAYOUT: readonly (readonly (RoomId | null)[])[] = [
  ["airlock", "quarters", "hydroponics"],
  ["water", "generator", null],
];

export interface Ring {
  readonly id: "ring1" | "ring2" | "ring3";
  /** Which dose threshold reopens it. */
  readonly threshold: DoseThreshold["id"];
}

export const RINGS: readonly Ring[] = [
  { id: "ring1", threshold: "ring1" },
  { id: "ring2", threshold: "ring2" },
  { id: "ring3", threshold: "ring3" },
];
