/**
 * Brute-force solver for commissions (GDD Section 10). Tries every single nudge (and, if asked,
 * every pair of nudges from a shortlist) and reports which ones complete the commission.
 * Used by the unit tests and by `pnpm --filter ripple solve` to design and check levels.
 */
import { BALANCE } from "../../src/content/balance";
import { judge, type CommissionDef } from "../../src/sim/commission";
import { computeHistory, snapshotAt } from "../../src/sim/history";
import type { Nudge } from "../../src/sim/types";
import { canNudge, type Island } from "../../src/sim/world";

/** Every nudge the commission's verbs allow, on years that are a multiple of `yearStep`. */
export function candidateNudges(island: Island, def: CommissionDef, yearStep: number, base: readonly Nudge[] = []): Nudge[] {
  const history = computeHistory(island, base);
  const out: Nudge[] = [];
  const { startYear, endYear } = BALANCE.time;
  for (let year = startYear; year < endYear; year += yearStep) {
    const s = snapshotAt(history, year);
    for (let tile = 0; tile < island.grid.size; tile++) {
      if (def.verbs.includes("plant")) {
        const n: Nudge = { verb: "plant", year, tile };
        if (canNudge(island, s, n)) out.push(n);
      }
      if (def.verbs.includes("move") && s.boulder[tile] === 1) {
        for (const to of island.grid.neighbors[tile] ?? []) {
          const n: Nudge = { verb: "move", year, tile, to };
          if (canNudge(island, s, n)) out.push(n);
        }
      }
    }
  }
  return out;
}

export interface SearchResult {
  readonly tried: number;
  readonly solutions: readonly (readonly Nudge[])[];
}

/** Does the commission complete with these nudges? */
export function solves(island: Island, def: CommissionDef, nudges: readonly Nudge[]): boolean {
  return judge(def, computeHistory(island, nudges)).complete;
}

/** Try every single nudge. */
export function searchSingles(island: Island, def: CommissionDef, yearStep: number): SearchResult {
  const candidates = candidateNudges(island, def, yearStep);
  const solutions = candidates.filter((n) => solves(island, def, [n])).map((n) => [n]);
  return { tried: candidates.length, solutions };
}
