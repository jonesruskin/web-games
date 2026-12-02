import { BALANCE } from "../content/balance";

const T = BALANCE.time;
const stepsPerYear = T.simStepsPerSecond * T.activeSecondsPerYear;

/** Game year at a given simulation tick (tick 0 = run start). */
export function yearAtTick(tick: number): number {
  return T.runStartYear + tick / stepsPerYear;
}

/** The first tick at or after a game year (never before the run start). */
export function tickAtYear(year: number): number {
  return Math.max(0, Math.ceil((year - T.runStartYear) * stepsPerYear));
}

/** Real seconds of active play between two game years. */
export function activeSecondsBetween(fromYear: number, toYear: number): number {
  return (toYear - fromYear) * T.activeSecondsPerYear;
}
