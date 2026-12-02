/**
 * The simulation's state: plain JSON, so it can be saved, copied and compared.
 * Everything here is owned by src/sim; the UI only reads it.
 */
import type { RngState } from "@studio/core";
import type { FaceLook } from "../content/faces";
import type { RoomType } from "../content/rooms";
import type { LootKind, ZoneId } from "../content/zones";
import type { TraitId } from "../content/traits";

export interface Resources {
  food: number;
  water: number;
  scrap: number;
  knowledge: number;
}

export interface Room {
  readonly id: number;
  readonly type: RoomType;
  readonly floor: number;
  readonly col: number;
  level: number;
  /** Ticks until a build or upgrade finishes. 0 = working. */
  buildTicks: number;
  /** Rush charges (GDD Section 23). */
  charge: number;
}

export interface Dweller {
  readonly id: number;
  readonly firstName: string;
  surname: string;
  readonly birthYear: number;
  readonly traits: TraitId[];
  readonly hobby: number;
  readonly generation: number;
  readonly guardians: readonly [number, number] | null;
  readonly founderId: string | null;
  /** Face parts, inherited from the guardians (GDD Section 6, rule 6). */
  readonly look: FaceLook;
  /** Age at which they pass peacefully (GDD Section 6). */
  readonly passingAge: number;
  partner: number | null;
  /** Room they work in. */
  job: number | null;
  /** Quarters they sleep in. */
  home: number | null;
  /** Morale before room and crowding modifiers. */
  moraleBase: number;
  despair: boolean;
  /** Remaining illness, in "healthy ticks" (0 = well). */
  sickness: number;
  /** Remaining grief ticks after a death in the family. */
  grief: number;
  children: number;
  lastChildYear: number | null;
  cameOfAge: boolean;
  /** Radiation collected over a lifetime (every 25 costs a year, GDD Section 10). */
  lifetimeDose: number;
  /** Out on a sweep (can't work). */
  away: boolean;
}

export type RingId = "ring1" | "ring2" | "ring3";

/** One square of a Geiger Sweep grid (GDD Section 23). */
export interface Tile {
  readonly kind: "hotspot" | "find";
  readonly loot: LootKind;
  readonly amount: number;
  /** Hotspots among the 8 neighbours (the Geiger clicks shown once uncovered). */
  near: number;
  revealed: boolean;
}

export interface SweepRun {
  readonly zone: ZoneId;
  readonly scout: number;
  readonly tiles: Tile[];
  dose: number;
  loot: Resources;
  /** Pathfinder: steps that cost no dose. */
  freeSteps: number;
  readonly startTick: number;
}

export type SweepOutcome = "fine" | "sick" | "severe" | "lost";

export interface ExpeditionResult {
  readonly zone: ZoneId;
  readonly scout: number;
  readonly loot: Resources;
  readonly dose: number;
  readonly outcome: SweepOutcome;
}

export interface Bond {
  readonly a: number;
  readonly b: number;
  ticksLeft: number;
}

export interface Pregnancy {
  readonly a: number;
  readonly b: number;
  ticksLeft: number;
  /** Set for the opening's scripted birth (GDD Section 3). */
  readonly scripted?: boolean;
}

export interface Memorial {
  readonly id: number;
  readonly name: string;
  readonly birthYear: number;
  readonly deathYear: number;
  readonly traits: readonly TraitId[];
  readonly lostToStorm: boolean;
}

export type SimEvent =
  | {
      readonly tick: number;
      readonly type: "birth";
      readonly dweller: number;
      readonly twins: boolean;
      /** Traits seen in this shelter for the first time (codex discoveries), and the scrap they paid. */
      readonly newTraits?: readonly TraitId[];
      readonly codexScrap?: number;
    }
  | { readonly tick: number; readonly type: "passing"; readonly dweller: number; readonly age: number }
  | { readonly tick: number; readonly type: "comingOfAge"; readonly dweller: number }
  | { readonly tick: number; readonly type: "couple"; readonly a: number; readonly b: number }
  | { readonly tick: number; readonly type: "noSpark"; readonly a: number; readonly b: number }
  | { readonly tick: number; readonly type: "expecting"; readonly a: number; readonly b: number }
  | { readonly tick: number; readonly type: "illness"; readonly dweller: number }
  | { readonly tick: number; readonly type: "recovered"; readonly dweller: number }
  | { readonly tick: number; readonly type: "built"; readonly room: number }
  | { readonly tick: number; readonly type: "festival" }
  | { readonly tick: number; readonly type: "expeditionReturned"; readonly result: ExpeditionResult }
  | { readonly tick: number; readonly type: "lostToStorm"; readonly dweller: number };

export interface SimStats {
  births: number;
  passings: number;
  comingsOfAge: number;
  illnesses: number;
  couples: number;
  festivals: number;
  expeditions: number;
  lostToStorm: number;
  scrapFromExpeditions: number;
  tilesRevealed: number;
  hotspotsHit: number;
  bestHaul: number;
  /** Completed sweeps per zone. */
  zoneSweeps: Record<string, number>;
  /** Ticks with food or water at zero. */
  shortageTicks: number;
  /** Tick of the first event of each kind, for pacing (null until it happens). */
  firstBirthTick: number | null;
  firstComingOfAgeTick: number | null;
  firstIllnessTick: number | null;
  firstExpeditionTick: number | null;
  /** Rush taps that paid out. */
  rushes: number;
}

export interface SimState {
  readonly seed: number;
  tick: number;
  rng: RngState;
  nextId: number;
  resources: Resources;
  floors: number;
  rooms: Room[];
  dwellers: Dweller[];
  bonds: Bond[];
  pregnancies: Pregnancy[];
  memorials: Memorial[];
  /** Missions already claimed (GDD Section 23). */
  missionsClaimed: string[];
  /** The Geiger Sweep in progress, if any. */
  sweep: SweepRun | null;
  /** The airlock's suits recharge between sweeps. */
  airlockReadyTick: number;
  /** Ticks in a row with food or water at zero (for illness). */
  zeroStoreTicks: number;
  festivalReadyTick: number;
  /** Tick at which the opening's scripted pregnancy starts (null once done). */
  openingPregnancyTick: number | null;
  /** Rush combo: taps in quick succession. */
  combo: { count: number; lastTick: number };
  firstExpedition: boolean;
  /** Device-local date ("YYYY-MM-DD") of the last daily gift, and the run of days in a row. */
  lastGiftDay: string | null;
  giftStreak: number;
  /** Resources the last Quiet Years brought in, until the welcome-back screen is closed (for "Double it"). */
  quietBonus: Resources | null;
  /** The trait codex: every trait this shelter has seen, in order of discovery. */
  traitsSeen: TraitId[];
  stats: SimStats;
  events: SimEvent[];
}
