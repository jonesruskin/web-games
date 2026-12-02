/**
 * The six founders (GDD Section 6, "The founders"). Names, roles and traits are
 * shown through the locale file; this is the data.
 */
import type { RoomType } from "./rooms";
import type { RoomId } from "./shelter";
import type { TraitId } from "./traits";

export type { TraitId } from "./traits";

/** Face parts (GDD Section 18). Indices into FACE_PARTS. */
export interface FaceLook {
  readonly skin: number;
  readonly hair: "short" | "coily" | "ponytail" | "sidePart" | "bun" | "messy" | "bald";
  readonly hairColor: number;
  readonly head: "round" | "oval" | "square";
  readonly accessory?: "glasses" | "beard" | "freckles";
}

export interface Founder {
  readonly id: string;
  readonly firstName: string;
  readonly surname: string;
  readonly age: number;
  readonly traits: readonly [TraitId, TraitId, TraitId];
  /** Locale key suffix for their life before (GDD "Role in the story"). */
  readonly role: string;
  /** Where the shelter view first draws them. */
  readonly room: RoomId;
  /** The room they work in when the run starts (the simulation's starting crew). */
  readonly startJob: RoomType;
  /** One of the 6 cosmetic hobbies (pairing compatibility, GDD Section 6). */
  readonly hobby: number;
  readonly look: FaceLook;
}

/** 8 skin tones (GDD Section 18). */
export const SKIN_TONES = [0xf6d7c3, 0xeec1a0, 0xd9a07a, 0xc38463, 0xa86b4a, 0x8a5536, 0x6b3f27, 0x4e2c1b] as const;
export const HAIR_COLORS = [0x2b1d16, 0x5a3a24, 0xb5772f, 0xd9b26a, 0xa9a39a, 0xa8432a] as const;

export const FOUNDERS: readonly Founder[] = [
  {
    id: "mira", firstName: "Mira", surname: "Okafor", age: 34,
    traits: ["greenThumb", "warmHeart", "hearty"], role: "gardener", room: "hydroponics", startJob: "hydroponics", hobby: 0,
    look: { skin: 6, hair: "coily", hairColor: 0, head: "round" },
  },
  {
    id: "joss", firstName: "Joss", surname: "Varga", age: 41,
    traits: ["tinkerer", "wireheart", "glum"], role: "mechanic", room: "generator", startJob: "generator", hobby: 1,
    look: { skin: 1, hair: "short", hairColor: 1, head: "square", accessory: "beard" },
  },
  {
    id: "ana", firstName: "Ana", surname: "Lindqvist", age: 29,
    traits: ["steadyHands", "peacemaker", "longLived"], role: "nurse", room: "water", startJob: "water", hobby: 3,
    look: { skin: 0, hair: "ponytail", hairColor: 3, head: "oval" },
  },
  {
    id: "theo", firstName: "Theo", surname: "Park", age: 38,
    traits: ["scholar", "storyteller", "nightOwl"], role: "librarian", room: "quarters", startJob: "water", hobby: 3,
    look: { skin: 2, hair: "sidePart", hairColor: 0, head: "oval", accessory: "glasses" },
  },
  {
    id: "rosa", firstName: "Rosa", surname: "Mendes", age: 52,
    traits: ["teacher", "matchmaker", "frail"], role: "teacher", room: "quarters", startJob: "hydroponics", hobby: 2,
    look: { skin: 3, hair: "bun", hairColor: 4, head: "round" },
  },
  {
    id: "kit", firstName: "Kit", surname: "Halloran", age: 17,
    traits: ["restless", "scavenger", "pathfinder"], role: "courier", room: "airlock", startJob: "generator", hobby: 4,
    look: { skin: 0, hair: "messy", hairColor: 5, head: "oval", accessory: "freckles" },
  },
];
