import type { Translate } from "@studio/platform";
import type { RoomType } from "../content/rooms";
import type { SceneLayout } from "../render/layout";
import type { SceneMode } from "../render/scene";
import type { ZoneId } from "../content/zones";
import type { QuietSummary } from "../sim/quiet";
import type { ExpeditionResult, Resources } from "../sim/state";

export type PanelId = "build" | "family" | "surface" | "archive";

/** A moment card: births, passings, couples, returns (GDD Sections 3, 6, 10, 11). */
export interface Moment {
  readonly id: number;
  readonly kind: "birth" | "passing" | "lost" | "info";
  readonly text: string;
  readonly sub?: string;
  /** Dweller ids whose faces the card shows. */
  readonly faces?: readonly number[];
}

export interface UiState {
  /** Index of the intro line on screen, or -1 once play has begun. */
  readonly introStep: number;
  readonly panel: PanelId | null;
  readonly selectedDweller: number | null;
  readonly selectedRoom: number | null;
  readonly mode: SceneMode;
  readonly buildType: RoomType | null;
  /** First person picked for an introduction (Family panel shows partners for them). */
  readonly introduceFor: number | null;
  readonly hint: "tapMira" | "drag" | "build" | null;
  readonly toast: { readonly id: number; readonly text: string } | null;
  readonly moments: readonly Moment[];
  readonly scroll: number;
  readonly layout: SceneLayout;
  /** Scout picked in the Surface panel. */
  readonly scout: number | null;
  /** The baby being revealed (GDD Section 6: every child is a surprise). */
  readonly reveal: number | null;
  /** The last sweep's result card. */
  readonly sweepResult: ExpeditionResult | null;
  /** Rush combo shown on screen (count and when it fades). */
  readonly combo: { readonly n: number; readonly until: number };
  readonly muted: boolean;
  /** The welcome-back screen after the Quiet Years, and what "Double it" added. */
  readonly quiet: QuietSummary | null;
  readonly quietDoubled: Resources | null;
  /** The device's local date ("YYYY-MM-DD"), for the daily gift. */
  readonly today: string;
}

/** Everything the UI can ask for. main.tsx turns these into simulation commands. */
export interface Actions {
  readonly t: Translate;
  readonly locale: string;
  /** Live mute state (for the button's icon). */
  readonly muted: boolean;
  readonly openPanel: (p: PanelId | null) => void;
  readonly selectDweller: (id: number | null) => void;
  readonly selectRoom: (id: number | null) => void;
  readonly startBuild: (type: RoomType) => void;
  readonly cancelMode: () => void;
  readonly startAssign: (dweller: number) => void;
  readonly unassign: (dweller: number) => void;
  readonly upgrade: (room: number) => void;
  readonly festival: () => void;
  readonly startIntroduce: (dweller: number) => void;
  readonly introduce: (a: number, b: number) => void;
  readonly moveHomeTo: (dweller: number, partner: number) => void;
  readonly pickScout: (id: number) => void;
  readonly startSweep: (zone: ZoneId) => void;
  readonly reveal: (tile: number) => void;
  readonly goHome: () => void;
  readonly closeSweepResult: () => void;
  readonly claim: (mission: string, x: number, y: number) => void;
  readonly closeReveal: () => void;
  readonly toggleMute: () => void;
  readonly doubleQuiet: () => void;
  readonly closeQuiet: () => void;
  readonly claimGift: (x: number, y: number) => void;
  readonly openRoom: (id: number) => void;
  readonly dismissMoment: (id: number) => void;
  readonly introTap: () => void;
}
