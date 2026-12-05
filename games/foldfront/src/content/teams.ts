/** Team palettes (paper colours). Index = TeamId. */
export interface TeamPalette {
  readonly key: string;
  /** Main paper colour. */
  readonly base: string;
  readonly light: string;
  readonly dark: string;
  /** Hue/sat/light for generated shades. */
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

export const TEAM_PALETTES: readonly TeamPalette[] = [
  { key: "ember", base: "#ff5b4a", light: "#ffb0a3", dark: "#9c2318", h: 6, s: 100, l: 64 },
  { key: "tide", base: "#2fd9c2", light: "#a6f5ea", dark: "#0d7a6c", h: 172, s: 70, l: 52 },
  { key: "sun", base: "#ffc23d", light: "#ffe4a1", dark: "#a26a00", h: 41, s: 100, l: 62 },
];

/** Confetti colours for loose scraps and effects. */
export const PAPER_CONFETTI: readonly string[] = ["#f4efe4", "#ffd6e0", "#cde7ff", "#d7f5d0", "#fff1b8", "#e8dcff"];

export const COLORS = {
  table: "#121830",
  tableEdge: "#070a15",
  crease: "rgba(190, 205, 255, 0.07)",
  creaseValley: "rgba(190, 205, 255, 0.045)",
  ink: "#0b0f1f",
  gold: "#ffd34d",
  goldDark: "#b8860b",
  kraft: ["#e6d3ad", "#f1ece1", "#d3dbe8", "#e9dccb"],
  white: "#fbf7ee",
} as const;

/** Palette for a team id (falls back to the first team). */
export function palette(team: number): TeamPalette {
  return (TEAM_PALETTES[team] ?? TEAM_PALETTES[0]) as TeamPalette;
}
