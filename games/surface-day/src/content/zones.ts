/**
 * Where scouts can sweep (GDD Sections 10 and 23). The Library Stacks are sheltered
 * enough to search from the first minute; the rings open as the surface dose falls.
 */
import type { DoseThreshold } from "./balance";

export type ZoneId = "stacks" | "ring1" | "ring2" | "ring3";

export interface Zone {
  readonly id: ZoneId;
  /** The dose threshold that opens it; null = always open. */
  readonly threshold: DoseThreshold["id"] | null;
}

export const ZONES: readonly Zone[] = [
  { id: "stacks", threshold: null },
  { id: "ring1", threshold: "ring1" },
  { id: "ring2", threshold: "ring2" },
  { id: "ring3", threshold: "ring3" },
];

export type LootKind = "nothing" | "scrap" | "food" | "water" | "knowledge" | "cache";
