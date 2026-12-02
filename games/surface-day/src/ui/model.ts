import type { Translate } from "@studio/platform";
import type { RoomType } from "../content/rooms";
import type { SceneLayout } from "../render/layout";
import type { SceneMode } from "../render/scene";
import type { RingId } from "../sim/state";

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
  /** Scouts ticked in the Surface panel. */
  readonly party: readonly number[];
}

/** Everything the UI can ask for. main.tsx turns these into simulation commands. */
export interface Actions {
  readonly t: Translate;
  readonly locale: string;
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
  readonly toggleScout: (id: number) => void;
  readonly sendExpedition: (ring: RingId) => void;
  readonly dismissMoment: (id: number) => void;
  readonly introTap: () => void;
}
