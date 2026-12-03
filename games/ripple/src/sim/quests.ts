import { BALANCE } from "../content/balance";
import { disasterYears, type Island } from "./island";
import { builtCount, familiesPresent, lossesOf, people, yearOf, type SimState } from "./state";
import type { BuildingKind, Disaster, Resource } from "./types";

/** What a letter asks for (GDD Section 7). */
export type QuestGoal =
  | { readonly kind: "build"; readonly building: BuildingKind; readonly count: number }
  | { readonly kind: "people"; readonly count: number }
  | { readonly kind: "era"; readonly era: number }
  | { readonly kind: "stock"; readonly resource: Resource; readonly amount: number }
  /** Nothing lost to the island's nth disaster of this kind (0 = the first), so letters fit every island. */
  | { readonly kind: "safe"; readonly disaster: Disaster; readonly nth: number }
  /** The writer's family is still on the island in that year. */
  | { readonly kind: "family"; readonly family: string; readonly year: number };

export interface QuestDef {
  readonly id: string;
  /** Who writes: a person and their family. */
  readonly from: { readonly name: string; readonly family: string };
  readonly goal: QuestGoal;
  /** Chrono energy banked at the end of the run, and whether it also gives a rewind. */
  readonly chrono: number;
  readonly charge: boolean;
}

export interface QuestProgress {
  readonly value: number;
  readonly target: number;
  readonly done: boolean;
  /** Can no longer be met in this timeline (a rewind can still fix it). */
  readonly failed: boolean;
  /** The writer's family left the island, so the writer is never born: the year they left. */
  readonly erased?: number;
}

/** The year a family left the island for good in this timeline, if it did and is not back. */
export function departedYear(state: SimState, family: string): number | undefined {
  if (familiesPresent(state).includes(family)) return undefined;
  for (const [year, fams] of Object.entries(state.departures)) if (fams.includes(family)) return Number(year);
  return undefined;
}

/** The year a "safe" letter is about: the island's nth disaster of that kind. */
export function safeYear(island: Island, g: { readonly disaster: Disaster; readonly nth: number }): number | undefined {
  return disasterYears(island, g.disaster)[g.nth];
}

export function questProgress(island: Island, state: SimState, q: QuestDef): QuestProgress {
  const p = goalProgress(island, state, q);
  if (p.done) return p;
  // The paradox: if the writer's family has left the island, the writer is never born.
  const gone = departedYear(state, q.from.family);
  return gone === undefined ? p : { ...p, failed: true, erased: gone };
}

function goalProgress(island: Island, state: SimState, q: QuestDef): QuestProgress {
  const g = q.goal;
  const year = yearOf(state);
  switch (g.kind) {
    case "build": {
      const n = builtCount(state, g.building);
      return { value: n, target: g.count, done: n >= g.count, failed: false };
    }
    case "people": {
      const n = people(state);
      return { value: n, target: g.count, done: n >= g.count, failed: false };
    }
    case "era":
      return { value: state.era, target: g.era, done: state.era >= g.era, failed: false };
    case "stock": {
      const n = state.resources[g.resource];
      return { value: n, target: g.amount, done: n >= g.amount, failed: false };
    }
    case "safe": {
      const when = safeYear(island, g);
      if (when === undefined) return { value: 0, target: 0, done: true, failed: false };
      const losses = lossesOf(state, g.disaster, when);
      const past = losses !== undefined;
      return { value: past ? losses : 0, target: 0, done: past && losses === 0, failed: past && losses > 0 };
    }
    case "family": {
      const here = familiesPresent(state).includes(g.family);
      return { value: year, target: g.year, done: here && year >= g.year, failed: !here && island.def.families.includes(g.family) && year > BALANCE.time.startYear };
    }
  }
}

/** The letters open now: the first few neither answered nor faded, in order. */
export function activeQuests(island: Island, state: SimState, all: readonly QuestDef[]): QuestDef[] {
  return all.filter((q) => !state.questsDone.includes(q.id) && !questProgress(island, state, q).failed).slice(0, BALANCE.quests.active);
}

/**
 * Letters that faded: their writer's wish can no longer come true in this timeline (a flood took
 * buildings, the family left). Rewinding to before it happened brings the letter back.
 */
export function fadedQuests(island: Island, state: SimState, all: readonly QuestDef[]): QuestDef[] {
  return all.filter((q) => !state.questsDone.includes(q.id) && questProgress(island, state, q).failed);
}

/** Mark finished letters as answered. Returns the ids answered now. */
export function checkQuests(island: Island, state: SimState, all: readonly QuestDef[]): string[] {
  const answered: string[] = [];
  for (const q of activeQuests(island, state, all)) {
    if (!questProgress(island, state, q).done) continue;
    state.questsDone.push(q.id);
    state.questChrono += q.chrono;
    state.events.push({ kind: "quest", id: q.id });
    answered.push(q.id);
  }
  return answered;
}
