/* eslint-disable no-magic-numbers -- integer hash mixing constants, not balance numbers */

/**
 * Stateless noise: the same (seed, year, tile, channel) always gives the same value in [0, 1).
 *
 * Ripple uses this instead of a running random number generator on purpose: a nudge then only
 * changes the random outcomes it actually touches. With a running generator, any nudge would
 * reshuffle every later dice roll on the whole island, and the puzzles could not be learned.
 */
export function noise(seed: number, year: number, tile: number, channel: number): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  h = Math.imul(h ^ year, 0x01000193);
  h = Math.imul(h ^ tile, 0x01000193);
  h = Math.imul(h ^ channel, 0x01000193);
  // Final avalanche (murmur3 fmix32).
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Noise channels, so different systems never share a dice roll. */
export const Channel = {
  ForestSpread: 1,
  WildSeed: 2,
} as const;
