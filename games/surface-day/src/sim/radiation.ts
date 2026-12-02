import type { DoseThreshold, IsotopeGroup } from "../content/balance";
import { BALANCE } from "../content/balance";

const GROUPS = BALANCE.radiation.isotopeGroups;
const THRESHOLDS = BALANCE.radiation.thresholds;
const HALF = 0.5;
const SOLVER = BALANCE.radiation.solver;

/** Dose one isotope group contributes at a game year. */
export function groupDose(group: IsotopeGroup, year: number): number {
  return group.initialDose * Math.pow(HALF, year / group.halfLifeYears);
}

/** Raw surface dose D(t), GDD Section 5. */
export function surfaceDose(year: number, groups: readonly IsotopeGroup[] = GROUPS): number {
  let total = 0;
  for (const g of groups) total += groupDose(g, year);
  return total;
}

/** The isotope group contributing the most dose right now. */
export function dominantGroup(year: number, groups: readonly IsotopeGroup[] = GROUPS): IsotopeGroup {
  let best = groups[0];
  if (!best) throw new RangeError("No isotope groups configured");
  for (const g of groups) if (groupDose(g, year) > groupDose(best, year)) best = g;
  return best;
}

/**
 * Year of the next "halving": the next half-life boundary of the dominant group
 * (GDD Sections 3 and 5). At the run start (year 0.55) this is year 1, 40 s away.
 */
export function nextHalvingYear(year: number, groups: readonly IsotopeGroup[] = GROUPS): number {
  const hl = dominantGroup(year, groups).halfLifeYears;
  return (Math.floor(year / hl) + 1) * hl;
}

/** The next threshold the dose has not yet reached, or null once all have opened. */
export function nextThreshold(
  dose: number,
  thresholds: readonly DoseThreshold[] = THRESHOLDS,
): DoseThreshold | null {
  for (const t of thresholds) if (dose > t.dose) return t;
  return null;
}

/**
 * The game year at which the raw surface dose first falls to `target` or below,
 * searching forward from `fromYear`. Null if it never gets there (within the solver's range).
 */
export function yearWhenDoseAtMost(
  target: number,
  fromYear: number,
  groups: readonly IsotopeGroup[] = GROUPS,
): number | null {
  if (surfaceDose(fromYear, groups) <= target) return fromYear;
  let lo = fromYear;
  let hi = fromYear + SOLVER.maxYearsAhead;
  if (surfaceDose(hi, groups) > target) return null;
  for (let i = 0; i < SOLVER.iterations; i++) {
    const mid = lo + (hi - lo) * HALF;
    if (surfaceDose(mid, groups) > target) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Geiger clicks per second for a dose (GDD Section 18). */
export function geigerTicksPerSecond(dose: number): number {
  const g = BALANCE.geiger;
  return Math.min(g.maxTicksPerSecond, Math.max(g.minTicksPerSecond, dose / g.dosePerTickPerSecond));
}
