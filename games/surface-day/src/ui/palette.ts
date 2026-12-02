/** GDD Section 18 palette (starting values). Shared by the renderer and the UI. */
export const PALETTE = {
  ink: 0x1f4e5a,
  warning: 0xd9483b,
  paper: 0xf2e8d5,
  healing: 0x6a994e,
  sunrise: 0xe9b44c,
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;
