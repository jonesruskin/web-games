import { Simulation } from "../../src/sim/simulation";
import type { Dweller, SimState } from "../../src/sim/state";
import { TICKS_PER_MINUTE } from "../../src/sim/units";

/** Run the sim for some minutes of active play. */
export function runMinutes(sim: Simulation, minutes: number): void {
  const ticks = Math.round(minutes * TICKS_PER_MINUTE);
  for (let i = 0; i < ticks; i++) sim.step();
}

/**
 * Mutable access to a fresh simulation's state, for arranging test scenarios.
 * By default the scripted opening (Ana and Theo's couple and first child) is
 * switched off, so systems can be tested on their own.
 */
export function fresh(seed = 1, opts: { opening?: boolean } = {}): { sim: Simulation; s: SimState } {
  const sim = Simulation.create(seed);
  const s = sim.state as SimState;
  if (!opts.opening) {
    s.openingPregnancyTick = null;
    for (const d of s.dwellers) d.partner = null;
  }
  return { sim, s };
}

export function founder(s: SimState, id: string): Dweller {
  const d = s.dwellers.find((x) => x.founderId === id);
  if (!d) throw new Error(`no founder ${id}`);
  return d;
}

export const roomOf = (s: SimState, type: string) => {
  const r = s.rooms.find((x) => x.type === type);
  if (!r) throw new Error(`no room ${type}`);
  return r;
};
