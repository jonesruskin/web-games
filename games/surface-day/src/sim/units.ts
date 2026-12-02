import { BALANCE } from "../content/balance";

const SECONDS_PER_MINUTE = 60;

export const TICKS_PER_SECOND = BALANCE.time.simStepsPerSecond;
export const TICKS_PER_MINUTE = TICKS_PER_SECOND * SECONDS_PER_MINUTE;
export const TICKS_PER_YEAR = TICKS_PER_SECOND * BALANCE.time.activeSecondsPerYear;

export const minutesToTicks = (minutes: number): number => Math.round(minutes * TICKS_PER_MINUTE);
export const yearsToTicks = (years: number): number => Math.round(years * TICKS_PER_YEAR);
/** A per-minute rate as a per-tick amount. */
export const perTick = (perMinute: number): number => perMinute / TICKS_PER_MINUTE;
