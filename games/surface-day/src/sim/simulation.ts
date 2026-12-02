import { Rng } from "@studio/core";
import { BALANCE, type DoseThreshold } from "../content/balance";
import { FOUNDERS } from "../content/founders";
import { OPENING_COUPLE } from "../content/opening";
import { START_LAYOUT } from "../content/shelter";
import { applyCommand, type Command, type CommandResult } from "./commands";
import { applyRates, type Derived, driftMorale, recalc } from "./economy";
import { rechargeRooms } from "./rush";
import {
  startOpeningPregnancy,
  rollPassingAge,
  updateAges,
  updateBonds,
  updateBuilds,
  updateConception,
  updateIllness,
  updatePregnancies,
  validateJobs,
} from "./life";
import {
  dominantGroup,
  geigerTicksPerSecond,
  nextHalvingYear,
  nextThreshold,
  surfaceDose,
  yearWhenDoseAtMost,
} from "./radiation";
import type { Dweller, Room, SimState } from "./state";
import { activeSecondsBetween, yearAtTick } from "./time";

/** The full simulation state as plain JSON: what saves store. */
export type SimSaveState = SimState;

/** A read-only view for the renderer and UI. */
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
  readonly population: number;
}

const RECALC = BALANCE.economy.rateRecalcTicks;

/** The starting shelter (GDD Sections 6–8): 2 floors, 5 rooms, the six founders. */
export function createInitialState(seed: number, startTick = 0): SimState {
  const rng = new Rng(seed);
  let nextId = 1;
  const rooms: Room[] = [];
  START_LAYOUT.forEach((row, floor) =>
    row.forEach((type, col) => {
      if (type) rooms.push({ id: nextId++, type, floor, col, level: 1, buildTicks: 0, charge: BALANCE.rush.maxCharges });
    }),
  );
  const dwellers: Dweller[] = FOUNDERS.map((f) => ({
    id: nextId++,
    firstName: f.firstName,
    surname: f.surname,
    birthYear: BALANCE.time.runStartYear - f.age,
    traits: [...f.traits],
    hobby: f.hobby,
    generation: 1,
    guardians: null,
    founderId: f.id,
    look: { ...f.look },
    passingAge: rollPassingAge(rng, f.traits),
    partner: null,
    job: rooms.find((r) => r.type === f.startJob)?.id ?? null,
    home: null,
    moraleBase: BALANCE.morale.start,
    despair: false,
    sickness: 0,
    grief: 0,
    children: 0,
    lastChildYear: null,
    cameOfAge: f.age >= BALANCE.life.adultAge,
    lifetimeDose: 0,
    away: false,
  }));
  // Ana and Theo arrive as a couple (GDD Section 3, 0:52 "Ana & Theo are expecting").
  const [pa, pb] = OPENING_COUPLE.map((id) => dwellers.find((d) => d.founderId === id));
  if (pa && pb) {
    pa.partner = pb.id;
    pb.partner = pa.id;
  }
  return {
    seed,
    tick: startTick,
    rng: rng.getState(),
    nextId,
    resources: { ...BALANCE.economy.start },
    floors: START_LAYOUT.length,
    rooms,
    dwellers,
    bonds: [],
    pregnancies: [],
    memorials: [],
    missionsClaimed: [],
    sweep: null,
    airlockReadyTick: 0,
    zeroStoreTicks: 0,
    festivalReadyTick: 0,
    combo: { count: 0, lastTick: -1_000_000 },
    openingPregnancyTick: startTick === 0 ? BALANCE.opening.firstPregnancyAtSeconds * BALANCE.time.simStepsPerSecond : null,
    firstExpedition: false,
    stats: {
      births: 0,
      passings: 0,
      comingsOfAge: 0,
      illnesses: 0,
      couples: 0,
      festivals: 0,
      expeditions: 0,
      lostToStorm: 0,
      scrapFromExpeditions: 0,
      tilesRevealed: 0,
      hotspotsHit: 0,
      bestHaul: 0,
      zoneSweeps: {},
      shortageTicks: 0,
      firstBirthTick: null,
      firstComingOfAgeTick: null,
      firstIllnessTick: null,
      firstExpeditionTick: null,
      rushes: 0,
    },
    events: [],
  };
}

/**
 * The pure simulation core. One `step()` = one fixed 10 Hz tick. The UI and bots
 * change it only through `command()`.
 */
export class Simulation {
  private readonly s: SimState;
  readonly rng: Rng;
  private cache: Derived;
  private dirty = true;

  private constructor(state: SimState) {
    this.s = state;
    this.rng = Rng.fromState(state.rng);
    this.cache = recalc(state);
  }

  static create(seed: number, startTick = 0): Simulation {
    return new Simulation(createInitialState(seed, startTick));
  }

  static restore(state: SimSaveState): Simulation {
    return new Simulation(structuredClone(state));
  }

  get tick(): number {
    return this.s.tick;
  }

  get seed(): number {
    return this.s.seed;
  }

  /** Read-only access to the live state. Never mutate it from outside src/sim. */
  get state(): Readonly<SimState> {
    return this.s;
  }

  /** Rates, power and effective morale, as of the last recalculation. */
  get derived(): Derived {
    if (this.dirty) this.refresh();
    return this.cache;
  }

  private refresh(): void {
    validateJobs(this.s);
    this.cache = recalc(this.s);
    this.dirty = false;
  }

  step(): void {
    const s = this.s;
    if (this.dirty || s.tick % RECALC === 0) {
      this.refresh();
      updateAges(s);
      updateConception(s, this.rng, RECALC);
    }
    const d = this.cache;
    const people = s.dwellers.length;
    const sick = s.stats.illnesses;
    if (s.openingPregnancyTick !== null && s.tick >= s.openingPregnancyTick) startOpeningPregnancy(s);
    applyRates(s, d);
    updateIllness(s, d);
    driftMorale(s, d);
    updateBonds(s, d);
    updatePregnancies(s, this.rng);
    rechargeRooms(s);
    // Births, deaths, illness and finished rooms change the rates straight away.
    if (updateBuilds(s) || s.dwellers.length !== people || s.stats.illnesses !== sick) this.dirty = true;
    s.tick++;
  }

  command(cmd: Command): CommandResult {
    const result = applyCommand(this.s, cmd, this.derived, this.rng);
    if (result.ok) this.dirty = true;
    return result;
  }

  snapshot(): SimSnapshot {
    const year = yearAtTick(this.s.tick);
    const dose = surfaceDose(year);
    const halving = nextHalvingYear(year);
    const threshold = nextThreshold(dose);
    const thresholdYear = threshold ? yearWhenDoseAtMost(threshold.dose, year) : null;
    return {
      tick: this.s.tick,
      year,
      dose,
      dominantGroupId: dominantGroup(year).id,
      nextHalvingYear: halving,
      secondsToNextHalving: activeSecondsBetween(year, halving),
      nextThreshold: threshold,
      secondsToNextThreshold: thresholdYear === null ? null : activeSecondsBetween(year, thresholdYear),
      geigerTicksPerSecond: geigerTicksPerSecond(dose),
      population: this.s.dwellers.length,
    };
  }

  /** A deep copy of the full state, with the RNG's current position. */
  save(): SimSaveState {
    this.s.rng = this.rng.getState();
    return structuredClone(this.s);
  }
}
