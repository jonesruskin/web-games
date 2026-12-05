/**
 * The fold lattice: every craft form, its stats, weapon, signature fold and shape.
 * Shapes are the LEFT half (y <= 0) of a top-down origami silhouette in units of the craft radius,
 * nose pointing +x. The renderer mirrors them; each facet has a shade (0 dark .. 1 light).
 */

export type FormId =
  | "dart"
  | "swallow"
  | "junk"
  | "crane"
  | "swift"
  | "moth"
  | "tortoise"
  | "ark"
  | "frog"
  | "heron"
  | "bat"
  | "lantern"
  | "whale"
  | "lotus"
  | "dragon"
  | "phoenix";

export type AbilitySpec =
  | { readonly kind: "boost"; readonly cooldown: number; readonly duration: number; readonly speedMult: number }
  | { readonly kind: "magnet"; readonly cooldown: number; readonly duration: number; readonly radius: number }
  | { readonly kind: "volley"; readonly cooldown: number; readonly duration: number; readonly rateMult: number }
  | {
      readonly kind: "snip";
      readonly cooldown: number;
      readonly duration: number;
      readonly speedMult: number;
      /** Seconds of veil after the dash (Bat). */
      readonly veilAfter: number;
    }
  | { readonly kind: "veil"; readonly cooldown: number; readonly duration: number }
  | { readonly kind: "shell"; readonly cooldown: number; readonly duration: number; readonly reduction: number }
  | { readonly kind: "leap"; readonly cooldown: number; readonly distance: number }
  | {
      readonly kind: "lance";
      readonly cooldown: number;
      readonly damage: number;
      readonly speed: number;
      readonly life: number;
      readonly pierce: number;
    }
  | { readonly kind: "glow"; readonly cooldown: number; readonly radius: number; readonly healFraction: number }
  | { readonly kind: "ram"; readonly cooldown: number; readonly duration: number; readonly speedMult: number }
  | { readonly kind: "bloom"; readonly cooldown: number }
  | {
      readonly kind: "streamer";
      readonly cooldown: number;
      readonly duration: number;
      readonly perStep: number;
      readonly spread: number;
      readonly damage: number;
    }
  | { readonly kind: "swarm"; readonly cooldown: number; readonly count: number; readonly damage: number };

export type AbilityKind = AbilitySpec["kind"];

export interface WeaponSpec {
  readonly count: number;
  /** Total fan angle (radians) across all darts. */
  readonly spread: number;
  /** Sideways spacing between parallel darts (world units). */
  readonly parallel: number;
  readonly speed: number;
  readonly damage: number;
  readonly reload: number;
  readonly life: number;
  readonly radius: number;
  readonly pierce: number;
  /** Turn rate (rad/s) toward the nearest enemy; 0 = straight. */
  readonly homing: number;
  /** Extra darts fired backwards. */
  readonly rear: number;
}

export interface Facet {
  readonly pts: readonly (readonly [number, number])[];
  readonly shade: number;
}

export interface FormSpec {
  readonly id: FormId;
  readonly tier: 1 | 2 | 3 | 4;
  readonly parents: readonly FormId[];
  readonly hp: number;
  readonly regen: number;
  readonly speed: number;
  readonly accel: number;
  readonly radius: number;
  readonly chainCap: number;
  readonly chainDrag: number;
  readonly weapon: WeaponSpec;
  readonly ability: AbilitySpec;
  readonly half: readonly Facet[];
}

const w = (p: Partial<WeaponSpec> & Pick<WeaponSpec, "damage" | "reload">): WeaponSpec => ({
  count: 1,
  spread: 0,
  parallel: 0,
  speed: 850,
  life: 0.7,
  radius: 5,
  pierce: 0,
  homing: 0,
  rear: 0,
  ...p,
});

export const FORMS: Readonly<Record<FormId, FormSpec>> = {
  dart: {
    id: "dart",
    tier: 1,
    parents: [],
    hp: 100,
    regen: 6,
    speed: 300,
    accel: 900,
    radius: 18,
    chainCap: 20,
    chainDrag: 0.25,
    weapon: w({ damage: 10, reload: 0.28, speed: 820 }),
    ability: { kind: "boost", cooldown: 5, duration: 0.45, speedMult: 2.1 },
    half: [{ pts: [[1.25, 0], [-0.95, -0.9], [-0.55, 0]], shade: 0.9 }],
  },
  swallow: {
    id: "swallow",
    tier: 2,
    parents: ["dart"],
    hp: 120,
    regen: 7,
    speed: 360,
    accel: 1100,
    radius: 18,
    chainCap: 22,
    chainDrag: 0.3,
    weapon: w({ damage: 11, reload: 0.22, speed: 900, life: 0.65 }),
    ability: { kind: "boost", cooldown: 4, duration: 0.5, speedMult: 2.3 },
    half: [
      { pts: [[1.25, 0], [0.05, -1.0], [-0.25, -0.25]], shade: 0.9 },
      { pts: [[1.25, 0], [-0.25, -0.25], [-1.3, -0.7], [-0.8, 0]], shade: 0.7 },
    ],
  },
  junk: {
    id: "junk",
    tier: 2,
    parents: ["dart"],
    hp: 190,
    regen: 8,
    speed: 270,
    accel: 700,
    radius: 24,
    chainCap: 40,
    chainDrag: 0.15,
    weapon: w({ count: 2, spread: 0.12, damage: 9, reload: 0.38 }),
    ability: { kind: "magnet", cooldown: 8, duration: 2.5, radius: 260 },
    half: [
      { pts: [[1.1, 0], [0.6, -0.7], [-0.9, -0.75], [-1.0, 0]], shade: 0.8 },
      { pts: [[0.6, -0.7], [0.2, -0.3], [-0.6, -0.35], [-0.9, -0.75]], shade: 0.55 },
    ],
  },
  crane: {
    id: "crane",
    tier: 2,
    parents: ["dart"],
    hp: 140,
    regen: 7,
    speed: 300,
    accel: 900,
    radius: 20,
    chainCap: 26,
    chainDrag: 0.3,
    weapon: w({ count: 2, parallel: 14, damage: 12, reload: 0.26, life: 0.8 }),
    ability: { kind: "volley", cooldown: 9, duration: 1.4, rateMult: 2.5 },
    half: [
      { pts: [[1.3, -0.05], [0.4, -0.12], [0.1, 0]], shade: 0.85 },
      { pts: [[0.4, -0.12], [-0.3, -1.1], [-0.5, -0.2], [0.1, 0]], shade: 0.9 },
      { pts: [[0.1, 0], [-0.5, -0.2], [-1.2, -0.08], [-1.1, 0]], shade: 0.6 },
    ],
  },
  swift: {
    id: "swift",
    tier: 3,
    parents: ["swallow"],
    hp: 150,
    regen: 8,
    speed: 410,
    accel: 1300,
    radius: 18,
    chainCap: 26,
    chainDrag: 0.28,
    weapon: w({ damage: 14, reload: 0.2, speed: 950, life: 0.6 }),
    ability: { kind: "snip", cooldown: 6, duration: 0.35, speedMult: 3, veilAfter: 0 },
    half: [
      { pts: [[1.4, 0], [-0.4, -0.6], [-1.2, -1.0], [-0.7, 0]], shade: 0.9 },
      { pts: [[1.4, 0], [-0.7, 0], [-0.3, -0.25]], shade: 0.6 },
    ],
  },
  moth: {
    id: "moth",
    tier: 3,
    parents: ["swallow"],
    hp: 170,
    regen: 9,
    speed: 360,
    accel: 1100,
    radius: 20,
    chainCap: 28,
    chainDrag: 0.25,
    weapon: w({ count: 2, spread: 0.08, damage: 12, reload: 0.26 }),
    ability: { kind: "veil", cooldown: 12, duration: 3 },
    half: [
      { pts: [[0.9, 0], [0.6, -0.9], [-0.1, -1.15], [-0.3, -0.3], [0.0, 0]], shade: 0.85 },
      { pts: [[0, 0], [-0.3, -0.3], [-0.9, -0.85], [-1.0, -0.2], [-0.6, 0]], shade: 0.6 },
    ],
  },
  tortoise: {
    id: "tortoise",
    tier: 3,
    parents: ["junk"],
    hp: 320,
    regen: 12,
    speed: 250,
    accel: 650,
    radius: 28,
    chainCap: 50,
    chainDrag: 0.12,
    weapon: w({ count: 3, spread: 0.25, damage: 10, reload: 0.42 }),
    ability: { kind: "shell", cooldown: 11, duration: 2.5, reduction: 0.8 },
    half: [
      { pts: [[0.9, -0.6], [1.25, -0.85], [1.15, -0.45]], shade: 0.5 },
      { pts: [[-0.7, -0.6], [-1.15, -0.8], [-1.0, -0.4]], shade: 0.5 },
      { pts: [[1.05, 0], [0.55, -0.85], [-0.55, -0.85], [-1.05, 0]], shade: 0.85 },
      { pts: [[0.5, 0], [0.25, -0.42], [-0.25, -0.42], [-0.5, 0]], shade: 0.6 },
    ],
  },
  ark: {
    id: "ark",
    tier: 3,
    parents: ["junk"],
    hp: 260,
    regen: 10,
    speed: 265,
    accel: 700,
    radius: 30,
    chainCap: 70,
    chainDrag: 0.08,
    weapon: w({ count: 2, spread: 0.1, damage: 11, reload: 0.34, rear: 1 }),
    ability: { kind: "magnet", cooldown: 8, duration: 3, radius: 380 },
    half: [
      { pts: [[1.2, -0.15], [0.9, -0.8], [-1.1, -0.8], [-1.2, -0.15]], shade: 0.8 },
      { pts: [[0.8, 0], [0.6, -0.4], [-0.8, -0.4], [-0.9, 0]], shade: 0.55 },
      { pts: [[0.3, 0], [0.1, -0.2], [-0.4, -0.2], [-0.5, 0]], shade: 0.95 },
    ],
  },
  frog: {
    id: "frog",
    tier: 3,
    parents: ["crane"],
    hp: 210,
    regen: 9,
    speed: 310,
    accel: 950,
    radius: 22,
    chainCap: 32,
    chainDrag: 0.25,
    weapon: w({ count: 5, spread: 0.45, damage: 9, reload: 0.55, life: 0.45, speed: 800 }),
    ability: { kind: "leap", cooldown: 6, distance: 280 },
    half: [
      { pts: [[1.0, 0], [0.85, -0.5], [0.3, -0.65], [-0.1, 0]], shade: 0.85 },
      { pts: [[0.7, -0.45], [1.25, -0.75], [1.0, -0.95], [0.55, -0.6]], shade: 0.6 },
      { pts: [[-0.1, 0], [0.3, -0.65], [-0.6, -0.7], [-0.8, 0]], shade: 0.7 },
      { pts: [[-0.5, -0.6], [-1.2, -1.0], [-1.3, -0.55], [-0.75, -0.35]], shade: 0.55 },
    ],
  },
  heron: {
    id: "heron",
    tier: 3,
    parents: ["crane"],
    hp: 170,
    regen: 8,
    speed: 300,
    accel: 900,
    radius: 20,
    chainCap: 28,
    chainDrag: 0.28,
    weapon: w({ damage: 34, reload: 0.7, speed: 1300, life: 0.95, pierce: 1, radius: 6 }),
    ability: { kind: "lance", cooldown: 7, damage: 120, speed: 1600, life: 1.0, pierce: 4 },
    half: [
      { pts: [[1.5, 0], [0.6, -0.08], [0.3, 0]], shade: 0.95 },
      { pts: [[0.5, -0.08], [-0.1, -1.2], [-0.35, -0.15], [0.3, 0]], shade: 0.8 },
      { pts: [[0.3, 0], [-0.35, -0.15], [-1.3, -0.12], [-1.2, 0]], shade: 0.55 },
    ],
  },
  bat: {
    id: "bat",
    tier: 4,
    parents: ["swift", "moth"],
    hp: 210,
    regen: 10,
    speed: 420,
    accel: 1350,
    radius: 20,
    chainCap: 34,
    chainDrag: 0.25,
    weapon: w({ count: 2, spread: 0.06, damage: 15, reload: 0.2, speed: 950, life: 0.6 }),
    ability: { kind: "snip", cooldown: 7, duration: 0.4, speedMult: 3, veilAfter: 2 },
    half: [
      {
        pts: [[1.0, 0], [0.5, -0.3], [0.3, -1.1], [-0.1, -0.75], [-0.4, -1.05], [-0.6, -0.6], [-1.0, -0.7], [-0.7, 0]],
        shade: 0.8,
      },
      { pts: [[1.0, 0], [0.4, -0.2], [-0.7, 0]], shade: 0.55 },
    ],
  },
  lantern: {
    id: "lantern",
    tier: 4,
    parents: ["moth", "tortoise"],
    hp: 300,
    regen: 14,
    speed: 320,
    accel: 1000,
    radius: 26,
    chainCap: 46,
    chainDrag: 0.18,
    weapon: w({ count: 2, parallel: 16, damage: 13, reload: 0.3 }),
    ability: { kind: "glow", cooldown: 12, radius: 300, healFraction: 0.35 },
    half: [
      { pts: [[1.0, 0], [0.7, -0.7], [0, -1.0], [-0.7, -0.7], [-1.0, 0]], shade: 0.8 },
      { pts: [[0.55, 0], [0.4, -0.4], [0, -0.55], [-0.4, -0.4], [-0.55, 0]], shade: 0.98 },
      { pts: [[1.3, 0], [1.0, -0.14], [1.0, 0]], shade: 0.6 },
    ],
  },
  whale: {
    id: "whale",
    tier: 4,
    parents: ["tortoise", "ark"],
    hp: 520,
    regen: 16,
    speed: 245,
    accel: 650,
    radius: 38,
    chainCap: 100,
    chainDrag: 0.06,
    weapon: w({ count: 4, spread: 0.5, damage: 12, reload: 0.45 }),
    ability: { kind: "ram", cooldown: 8, duration: 0.8, speedMult: 2.6 },
    half: [
      { pts: [[1.15, 0], [0.9, -0.6], [0.0, -0.75], [-0.8, -0.4], [-1.0, 0]], shade: 0.8 },
      { pts: [[-0.8, -0.15], [-1.35, -0.65], [-1.2, -0.1], [-1.0, 0]], shade: 0.6 },
      { pts: [[1.15, 0], [0.9, -0.6], [0.5, -0.25]], shade: 0.55 },
    ],
  },
  lotus: {
    id: "lotus",
    tier: 4,
    parents: ["ark", "frog"],
    hp: 300,
    regen: 12,
    speed: 290,
    accel: 850,
    radius: 26,
    chainCap: 60,
    chainDrag: 0.12,
    weapon: w({ count: 3, spread: 0.2, damage: 13, reload: 0.36 }),
    ability: { kind: "bloom", cooldown: 10 },
    half: [
      { pts: [[1.1, 0], [0.5, -0.45], [0.1, 0]], shade: 0.9 },
      { pts: [[0.6, -0.6], [0.65, -1.05], [0.0, -0.5]], shade: 0.8 },
      { pts: [[-0.2, -0.6], [-0.5, -1.05], [-0.5, -0.3]], shade: 0.7 },
      { pts: [[-0.6, -0.3], [-1.1, -0.4], [-0.8, 0]], shade: 0.6 },
      { pts: [[0.45, 0], [0.2, -0.35], [-0.35, -0.3], [-0.5, 0]], shade: 0.95 },
    ],
  },
  dragon: {
    id: "dragon",
    tier: 4,
    parents: ["frog", "heron"],
    hp: 330,
    regen: 12,
    speed: 295,
    accel: 900,
    radius: 28,
    chainCap: 40,
    chainDrag: 0.22,
    weapon: w({ count: 3, spread: 0.15, damage: 17, reload: 0.3, speed: 900 }),
    ability: { kind: "streamer", cooldown: 9, duration: 1.8, perStep: 2, spread: 0.6, damage: 7 },
    half: [
      { pts: [[1.35, 0], [1.0, -0.25], [0.6, -0.15], [0.4, 0]], shade: 0.9 },
      { pts: [[0.5, -0.15], [0.2, -1.15], [-0.2, -0.55], [-0.55, -1.0], [-0.7, -0.2], [0.4, 0]], shade: 0.8 },
      { pts: [[0.4, 0], [-0.7, -0.2], [-1.45, -0.25], [-1.25, 0]], shade: 0.6 },
    ],
  },
  phoenix: {
    id: "phoenix",
    tier: 4,
    parents: ["heron", "swift"],
    hp: 240,
    regen: 10,
    speed: 380,
    accel: 1200,
    radius: 22,
    chainCap: 34,
    chainDrag: 0.25,
    weapon: w({ count: 2, spread: 0.1, damage: 15, reload: 0.24, speed: 900, homing: 2.5 }),
    ability: { kind: "swarm", cooldown: 8, count: 6, damage: 22 },
    half: [
      { pts: [[1.3, 0], [0.3, -0.3], [0.0, 0]], shade: 0.95 },
      { pts: [[0.3, -0.3], [0.1, -1.25], [-0.5, -0.9], [-0.25, -0.3]], shade: 0.8 },
      { pts: [[0, 0], [-0.25, -0.3], [-1.3, -0.65], [-0.9, -0.2], [-1.35, -0.15], [-1.0, 0]], shade: 0.6 },
    ],
  },
};

/** Stable order, used for network ids. */
export const FORM_IDS: readonly FormId[] = [
  "dart",
  "swallow",
  "junk",
  "crane",
  "swift",
  "moth",
  "tortoise",
  "ark",
  "frog",
  "heron",
  "bat",
  "lantern",
  "whale",
  "lotus",
  "dragon",
  "phoenix",
];

/** Forms one refold away from `id`. */
export function childrenOf(id: FormId): FormId[] {
  return FORM_IDS.filter((f) => FORMS[f].parents.includes(id));
}

/** The form you respawn as after unfolding (first parent, or itself at tier 1). */
export function parentOf(id: FormId): FormId {
  return FORMS[id].parents[0] ?? id;
}

export function formIndex(id: FormId): number {
  return FORM_IDS.indexOf(id);
}
