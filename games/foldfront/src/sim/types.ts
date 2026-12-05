import type { AbilityKind, FormId } from "../content/forms";

// eslint-disable-next-line no-magic-numbers -- type literals: the three team ids
export type TeamId = 0 | 1 | 2;
export const TEAM_IDS: readonly TeamId[] = [0, 1, 2]; // eslint-disable-line no-magic-numbers -- the three teams

/** What a crew does this step. Movement is a vector in [-1, 1]; aim is an angle in radians. */
export interface Input {
  readonly mx: number;
  readonly my: number;
  readonly aim: number;
  readonly fire: boolean;
  readonly ability: boolean;
  /** Sequence number of the input message (for prediction reconciliation). */
  readonly seq: number;
}

export const IDLE_INPUT: Input = { mx: 0, my: 0, aim: 0, fire: false, ability: false, seq: 0 };

// eslint-disable-next-line no-magic-numbers -- type literals: the four crease tracks
export type CreaseTrack = 0 | 1 | 2 | 3;
export const CREASE_TRACKS: readonly CreaseTrack[] = [0, 1, 2, 3]; // eslint-disable-line no-magic-numbers -- the four tracks
export const CREASE_HULL: CreaseTrack = 0;
export const CREASE_DARTS: CreaseTrack = 1;
export const CREASE_WINGS = CREASE_TRACKS[2] as CreaseTrack;  
export const CREASE_CHAIN = CREASE_TRACKS[3] as CreaseTrack;  

export type Command =
  | { readonly type: "refold"; readonly form: FormId }
  | { readonly type: "crease"; readonly track: CreaseTrack }
  /** Rewarded ad finished on the unfold screen: respawn without losing a tier. */
  | { readonly type: "keepForm" };

export interface Link {
  x: number;
  y: number;
  gold: boolean;
}

export interface Craft {
  readonly id: number;
  name: string;
  readonly bot: boolean;
  team: TeamId;
  form: FormId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  hp: number;
  alive: boolean;
  respawnIn: number;
  spawnShield: number;
  sinceHit: number;
  lastAttacker: number;
  wallet: number;
  score: number;
  kills: number;
  creases: [number, number, number, number];
  fireCd: number;
  abilityCd: number;
  /** Seconds left on the active signature fold (0 = none). */
  abilityTime: number;
  activeAbility: AbilityKind | null;
  veil: number;
  dashX: number;
  dashY: number;
  /** Crafts already hit by the current dash. */
  dashHits: number[];
  links: Link[];
  bankTimer: number;
  input: Input;
  keepForm: boolean;
  /** Seconds this craft has been alive in this life (bots use it). */
  lifeTime: number;
}

export const DART_NORMAL = 0;
 
export const DART_LANCE = 1;
export const DART_STREAMER = 2;
export const DART_TURRET = 3;
export const DART_SWARM = 4;
 

export interface Dart {
  readonly id: number;
  /** Craft id, or -1 for Fort turrets and lotuses. */
  readonly owner: number;
  readonly team: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  readonly damage: number;
  readonly radius: number;
  pierce: number;
  readonly homing: number;
  readonly kind: number;
  readonly hits: number[];
}

export const CRUMPLE_GOLD = 3;  

export interface Crumple {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  readonly spin: number;
  /** 0 small, 1 medium, 2 large, 3 golden. */
  readonly size: number;
  hp: number;
  /** Craft that last damaged it (gets no special rights; for stats). */
  lastHitBy: number;
}

export interface Scrap {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  readonly gold: boolean;
  readonly dropper: number;
  lock: number;
}

export interface Fort {
  readonly team: TeamId;
  readonly x: number;
  readonly y: number;
  hp: number;
  maxHp: number;
  level: number;
  fund: number;
  alive: boolean;
  sinceHit: number;
  turretAngle: number;
  turretCds: number[];
  lastAttackerTeam: TeamId | -1;
}

export interface Lotus {
  readonly id: number;
  readonly owner: number;
  readonly team: TeamId;
  readonly x: number;
  readonly y: number;
  life: number;
  hp: number;
  cd: number;
  aim: number;
}

export type Phase = "play" | "intermission";

export type GameEvent =
  | { readonly t: "hit"; readonly x: number; readonly y: number; readonly what: "craft" | "crumple" | "fort" | "link" | "lotus" }
  | { readonly t: "break"; readonly x: number; readonly y: number; readonly size: number }
  | { readonly t: "snip"; readonly craft: number; readonly index: number; readonly by: number }
  | { readonly t: "unfold"; readonly victim: number; readonly killer: number; readonly x: number; readonly y: number }
  | { readonly t: "bank"; readonly craft: number; readonly value: number }
  | { readonly t: "pickup"; readonly craft: number; readonly gold: boolean }
  | { readonly t: "ability"; readonly craft: number; readonly kind: AbilityKind }
  | { readonly t: "refold"; readonly craft: number; readonly form: FormId }
  | { readonly t: "fortDown"; readonly team: TeamId; readonly by: TeamId }
  | { readonly t: "fortLevel"; readonly team: TeamId; readonly level: number }
  | { readonly t: "ceasefireEnd" }
  | { readonly t: "matchEnd"; readonly winner: TeamId }
  | { readonly t: "matchStart" };
