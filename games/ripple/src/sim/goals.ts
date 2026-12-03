import type { Snapshot } from "./history";
import { BUILDING_BY_ID, Terrain, type BuildingId } from "./types";

/** One wish in a commission, checked against the island in a given year. */
export type Goal =
  | { readonly kind: "forest"; readonly min: number }
  | { readonly kind: "building"; readonly building: BuildingId; readonly min: number }
  | { readonly kind: "family"; readonly family: string }
  | { readonly kind: "households"; readonly min: number };

/** How far along a goal is in a snapshot: `have` out of `need`. */
export interface GoalProgress {
  readonly met: boolean;
  readonly have: number;
  readonly need: number;
}

export function goalProgress(goal: Goal, s: Snapshot): GoalProgress {
  switch (goal.kind) {
    case "forest": {
      let have = 0;
      for (const t of s.terrain) if (t === Terrain.Forest) have++;
      return { met: have >= goal.min, have, need: goal.min };
    }
    case "building": {
      const kind = BUILDING_BY_ID[goal.building];
      let have = 0;
      for (const b of s.building) if (b === kind) have++;
      return { met: have >= goal.min, have, need: goal.min };
    }
    case "family": {
      const have = s.families.includes(goal.family) ? 1 : 0;
      return { met: have === 1, have, need: 1 };
    }
    case "households":
      return { met: s.households >= goal.min, have: s.households, need: goal.min };
  }
}
