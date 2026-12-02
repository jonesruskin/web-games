/**
 * Face parts (GDD Section 18): 6 head shapes, 12 hairstyles, 8 skin tones,
 * 6 eye styles and 4 accessories. Faces are inherited (GDD Section 6, rule 6).
 */
export const HEADS = ["round", "oval", "square", "heart", "long", "wide"] as const;
export const HAIRSTYLES = [
  "bald", "short", "coily", "ponytail", "sidePart", "bun",
  "messy", "bob", "curly", "braids", "long", "crop",
] as const;
export const EYES = ["dot", "round", "sleepy", "wide", "smile", "lash"] as const;
export const ACCESSORIES = ["glasses", "freckles", "beard", "scarf"] as const;

/** 8 skin tones. */
export const SKIN_TONES = [0xf6d7c3, 0xeec1a0, 0xd9a07a, 0xc38463, 0xa86b4a, 0x8a5536, 0x6b3f27, 0x4e2c1b] as const;
/** Hair colours (not a GDD count; part of the hairstyle look). */
export const HAIR_COLORS = [0x2b1d16, 0x5a3a24, 0xb5772f, 0xd9b26a, 0xa9a39a, 0xa8432a] as const;

export type Head = (typeof HEADS)[number];
export type Hairstyle = (typeof HAIRSTYLES)[number];
export type Eyes = (typeof EYES)[number];
export type Accessory = (typeof ACCESSORIES)[number];

export interface FaceLook {
  readonly head: Head;
  readonly hair: Hairstyle;
  /** Index into HAIR_COLORS. */
  readonly hairColor: number;
  /** Index into SKIN_TONES. */
  readonly skin: number;
  readonly eyes: Eyes;
  readonly accessory: Accessory | null;
}

/** Family crests (GDD Section 18): shape + symbol + colour, one per family name. */
export const CREST_SHAPES = ["shield", "circle", "diamond", "banner"] as const;
export const CREST_SYMBOLS = ["leaf", "drop", "star", "key", "book", "sun", "wave", "bird"] as const;
export const CREST_COLORS = [0x1f4e5a, 0xd9483b, 0x6a994e, 0x8a5536, 0x3e7a86, 0xb8694f] as const;
