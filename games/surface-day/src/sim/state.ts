/**
 * The simulation's state: plain JSON, so it can be saved, copied and compared.
 * Everything here is owned by src/sim; the UI only reads it.
 */
import type { RngState } from "@studio/core";
import type { FaceLook } from "../content/faces";
import type { RoomType } from "../content/rooms";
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
  /** On an expedition (can't work). */
  away: boolean;
}

export type RingId = "ring1" | "ring2" | "ring3";

export interface Expedition {
  readonly ring: RingId;
  readonly members: readonly number[];
  /** Surface dose when they left (GDD worked example uses it). */
  readonly doseAtDeparture: number;
  ticksLeft: number;
}

export interface ExpeditionResult {
  readonly tick: number;
  readonly ring: RingId;
  readonly scrap: number;
  readonly doses: readonly { readonly dweller: number; readonly dose: number; readonly outcome: "fine" | "sick" | "severe" | "lost" }[];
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
  | { readonly tick: number; readonly type: "birth"; readonly dweller: number; readonly twins: boolean }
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
  /** Ticks with food or water at zero. */
  shortageTicks: number;
  /** Tick of the first event of each kind, for pacing (null until it happens). */
  firstBirthTick: number | null;
  firstComingOfAgeTick: number | null;
  firstIllnessTick: number | null;
  firstExpeditionTick: number | null;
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
  expedition: Expedition | null;
  suits: number;
  /** Ticks in a row with food or water at zero (for illness). */
  zeroStoreTicks: number;
  festivalReadyTick: number;
  /** Tick at which the opening's scripted pregnancy starts (null once done). */
  openingPregnancyTick: number | null;
  firstExpedition: boolean;
  stats: SimStats;
  events: SimEvent[];
}
