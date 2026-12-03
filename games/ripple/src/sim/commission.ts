import { BALANCE } from "../content/balance";
import { goalProgress, type Goal, type GoalProgress } from "./goals";
import { snapshotAt, type History } from "./history";
import type { NudgeVerb } from "./types";

/** A request from a citizen of the last year. Content data. */
export interface CommissionDef {
  readonly id: string;
  readonly island: string;
  /** Who asks. Their family must still be on the island in the last year, or they never existed. */
  readonly from: { readonly name: string; readonly family: string };
  readonly wishes: readonly Goal[];
  /** How many nudges the player may place. */
  readonly charges: number;
  /** Nudges an elegant solution needs. */
  readonly par: number;
  readonly verbs: readonly NudgeVerb[];
}

export interface CommissionResult {
  readonly wishes: readonly GoalProgress[];
  /** The commissioner's family is on the island in the last year. */
  readonly commissionerExists: boolean;
  readonly complete: boolean;
}

/** Judge a commission in a given year (the last year decides; earlier years show progress). */
export function judge(def: CommissionDef, history: History, year: number = BALANCE.time.endYear): CommissionResult {
  const s = snapshotAt(history, year);
  const wishes = def.wishes.map((g) => goalProgress(g, s));
  const commissionerExists = s.families.includes(def.from.family);
  return { wishes, commissionerExists, complete: commissionerExists && wishes.every((w) => w.met) };
}
