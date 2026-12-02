/**
 * The scripted parts of the first session that the simulation itself plays out
 * (GDD Section 3). Timings live in balance.ts (opening).
 */
import type { TraitId } from "./traits";

/** Ana and Theo arrive as a couple; their first child is the opening's birth reveal. */
export const OPENING_COUPLE = ["ana", "theo"] as const;

/** "Scripted outcome: Steady Hands + Scholar + a Gift, Spark (the only scripted Gift in the game)". */
export const OPENING_CHILD: { readonly traits: readonly TraitId[]; readonly suggestedName: string } = {
  traits: ["steadyHands", "scholar", "spark"],
  suggestedName: "Iris",
};
