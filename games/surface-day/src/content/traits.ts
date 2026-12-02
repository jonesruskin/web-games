/** The 30 launch traits (GDD Section 6). Effect sizes live in balance.ts. */
import type { RoomType } from "./rooms";

export const TRAIT_IDS = [
  "greenThumb", "waterwise", "tinkerer", "steadyHands", "wireheart", "scholar", "teacher",
  "warmHeart", "restless", "storyteller", "peacemaker", "matchmaker", "leader",
  "hearty", "nightOwl", "longLived", "radHardy", "twinLine",
  "scavenger", "pathfinder", "builder", "skyReader", "openFieldFarmer",
  "geigerSense", "oldSoul", "spark", "foundersBlood",
  "frail", "glum", "clumsy",
] as const;

export type TraitId = (typeof TRAIT_IDS)[number];
export type TraitType = "work" | "social" | "body" | "surface" | "gift" | "flaw";
export type Rarity = "common" | "uncommon" | "rare" | "gift";

export interface TraitDef {
  readonly type: TraitType;
  readonly rarity: Rarity;
  /** The room whose output this trait boosts (work traits). */
  readonly boostsRoom?: RoomType;
}

export const TRAITS: Readonly<Record<TraitId, TraitDef>> = {
  greenThumb: { type: "work", rarity: "common", boostsRoom: "hydroponics" },
  waterwise: { type: "work", rarity: "common", boostsRoom: "water" },
  tinkerer: { type: "work", rarity: "common", boostsRoom: "workshop" },
  steadyHands: { type: "work", rarity: "common" },
  wireheart: { type: "work", rarity: "uncommon", boostsRoom: "generator" },
  scholar: { type: "work", rarity: "uncommon", boostsRoom: "archive" },
  teacher: { type: "work", rarity: "uncommon" },
  warmHeart: { type: "social", rarity: "common" },
  restless: { type: "social", rarity: "common" },
  storyteller: { type: "social", rarity: "uncommon" },
  peacemaker: { type: "social", rarity: "uncommon" },
  matchmaker: { type: "social", rarity: "uncommon" },
  leader: { type: "social", rarity: "rare" },
  hearty: { type: "body", rarity: "common" },
  nightOwl: { type: "body", rarity: "common" },
  longLived: { type: "body", rarity: "uncommon" },
  radHardy: { type: "body", rarity: "rare" },
  twinLine: { type: "body", rarity: "rare" },
  scavenger: { type: "surface", rarity: "common" },
  pathfinder: { type: "surface", rarity: "uncommon" },
  builder: { type: "surface", rarity: "uncommon" },
  skyReader: { type: "surface", rarity: "rare" },
  openFieldFarmer: { type: "surface", rarity: "rare" },
  geigerSense: { type: "gift", rarity: "gift" },
  oldSoul: { type: "gift", rarity: "gift" },
  spark: { type: "gift", rarity: "gift" },
  foundersBlood: { type: "gift", rarity: "gift" },
  frail: { type: "flaw", rarity: "common" },
  glum: { type: "flaw", rarity: "common" },
  clumsy: { type: "flaw", rarity: "common" },
};
