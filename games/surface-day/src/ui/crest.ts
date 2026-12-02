import { hashSeed } from "@studio/core";
import { CREST_COLORS, CREST_SHAPES, CREST_SYMBOLS } from "../content/faces";

export interface Crest {
  readonly shape: (typeof CREST_SHAPES)[number];
  readonly symbol: (typeof CREST_SYMBOLS)[number];
  readonly color: number;
}

/** Each family name always gets the same crest (GDD Section 18). */
export function crestFor(surname: string): Crest {
  const h = hashSeed(`crest:${surname}`);
  return {
    shape: CREST_SHAPES[h % CREST_SHAPES.length] ?? "shield",
    symbol: CREST_SYMBOLS[Math.floor(h / CREST_SHAPES.length) % CREST_SYMBOLS.length] ?? "leaf",
    color: CREST_COLORS[Math.floor(h / (CREST_SHAPES.length * CREST_SYMBOLS.length)) % CREST_COLORS.length] ?? 0x1f4e5a,
  };
}
