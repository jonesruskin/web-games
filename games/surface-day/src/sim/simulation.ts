import type { RngState } from "@studio/core";
import { Rng } from "@studio/core";
import type { DoseThreshold } from "../content/balance";
import { dominantGroup, geigerTicksPerSecond, nextHalvingYear, nextThreshold, surfaceDose, yearWhenDoseAtMost } from "./radiation";
import { activeSecondsBetween, yearAtTick } from "./time";

/** Everything needed to restore a simulation exactly. Plain JSON. */
export interface SimSaveState {
  readonly seed: number;
  readonly tick: number;
  readonly rng: RngState;
}

/** A read-only view of the simulation for the renderer and UI. */
export interface SimSnapshot {
  readonly tick: number;
  readonly year: number;
  readonly dose: number;
  readonly dominantGroupId: string;
  readonly nextHalvingYear: number;
  /** Real seconds of active play until the next halving. */
  readonly secondsToNextHalving: number;
  readonly nextThreshold: DoseThreshold | null;
  /** Real seconds of active play until the next threshold opens (null if none left). */
  readonly secondsToNextThreshold: number | null;
  readonly geigerTicksPerSecond: number;
}

/**
 * The pure simulation core. Runs one fixed step per `step()` (10 Hz, driven by
 * the FixedStepClock outside). In M0 it only advances time; resources, rooms
 * and dwellers arrive in M1.
 */
export class Simulation {
  private tickCount: number;
  readonly seed: number;
  readonly rng: Rng;

  private constructor(seed: number, tick: number, rng: Rng) {
    this.seed = seed;
    this.tickCount = tick;
    this.rng = rng;
  }

  static create(seed: number, startTick = 0): Simulation {
    return new Simulation(seed, startTick, new Rng(seed));
  }

  static restore(state: SimSaveState): Simulation {
    return new Simulation(state.seed, state.tick, Rng.fromState(state.rng));
  }

  get tick(): number {
    return this.tickCount;
  }

  step(): void {
    this.tickCount++;
  }

  snapshot(): SimSnapshot {
    const year = yearAtTick(this.tickCount);
    const dose = surfaceDose(year);
    const halving = nextHalvingYear(year);
    const threshold = nextThreshold(dose);
    const thresholdYear = threshold ? yearWhenDoseAtMost(threshold.dose, year) : null;
    return {
      tick: this.tickCount,
      year,
      dose,
      dominantGroupId: dominantGroup(year).id,
      nextHalvingYear: halving,
      secondsToNextHalving: activeSecondsBetween(year, halving),
      nextThreshold: threshold,
      secondsToNextThreshold: thresholdYear === null ? null : activeSecondsBetween(year, thresholdYear),
      geigerTicksPerSecond: geigerTicksPerSecond(dose),
    };
  }

  save(): SimSaveState {
    return { seed: this.seed, tick: this.tickCount, rng: this.rng.getState() };
  }
}
