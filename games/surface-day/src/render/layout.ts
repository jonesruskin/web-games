/**
 * Screen geometry shared by the PixiJS scene and the HTML overlay, so labels sit
 * exactly on the things they name. All values are CSS pixels.
 */
import { START_LAYOUT } from "../content/shelter";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Landmark {
  /** Centre x of the landmark group on the horizon. */
  readonly x: number;
  /** Scale: nearer rings are drawn bigger. */
  readonly scale: number;
  /** Where its HTML label is centred. */
  readonly labelX: number;
  readonly labelY: number;
  readonly labelMaxW: number;
}

export interface SceneLayout {
  readonly w: number;
  readonly h: number;
  /** The UI's root font size (matches styles.css). */
  readonly rem: number;
  readonly topBarH: number;
  readonly groundY: number;
  readonly library: Rect;
  readonly shaft: Rect;
  readonly door: Rect;
  readonly bunker: Rect;
  readonly wall: number;
  /** rooms[floor][col] interior rectangles. */
  readonly rooms: readonly (readonly Rect[])[];
  readonly landmarks: readonly [Landmark, Landmark, Landmark];
  /** The free soil to the right of the bunker, for cards. */
  readonly sidePanel: Rect;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Same formula as `:root { font-size }` in styles.css. */
export function rootFontSize(w: number, h: number): number {
  return clamp(Math.min(h * 0.032, w * 0.022), 14, 22);
}

export function computeLayout(w: number, h: number): SceneLayout {
  const rem = rootFontSize(w, h);
  const topBarH = Math.round(rem * 3.2);
  const groundY = Math.round(topBarH + h * 0.3);
  const margin = Math.round(w * 0.035);

  const floors = START_LAYOUT.length;
  const cols = START_LAYOUT[0]?.length ?? 3;
  const wall = Math.max(6, Math.round(h * 0.02));
  const shaftW = Math.max(28, Math.round(w * 0.04));

  const bunkerTop = groundY + Math.round(h * 0.07);
  const bunkerMaxH = h - bunkerTop - Math.round(h * 0.045);
  const bunkerMaxW = w * 0.6 - shaftW;
  let roomH = (bunkerMaxH - wall * (floors + 1)) / floors;
  let roomW = Math.min(roomH * 1.6, (bunkerMaxW - wall * (cols + 1)) / cols);
  roomH = Math.min(roomH, roomW / 1.25);
  roomW = Math.round(roomW);
  roomH = Math.round(roomH);

  const bunker: Rect = {
    x: margin + shaftW,
    y: bunkerTop,
    w: roomW * cols + wall * (cols + 1),
    h: roomH * floors + wall * (floors + 1),
  };
  const rooms = START_LAYOUT.map((row, f) =>
    row.map((_, c) => ({
      x: bunker.x + wall + c * (roomW + wall),
      y: bunker.y + wall + f * (roomH + wall),
      w: roomW,
      h: roomH,
    })),
  );

  const shaft: Rect = { x: margin, y: groundY, w: shaftW, h: bunker.y + wall + roomH - groundY };
  const doorH = Math.round(roomH * 0.78);
  const door: Rect = { x: bunker.x - wall * 0.2, y: bunker.y + wall + roomH - doorH, w: wall * 1.4, h: doorH };

  const surfaceH = groundY - topBarH;
  const libW = Math.round(Math.min(roomW * 1.6, w * 0.3));
  const libH = Math.round(surfaceH * 0.5);
  const library: Rect = { x: margin - shaftW * 0.3, y: groundY - libH, w: libW, h: libH };

  const sideX = bunker.x + bunker.w + Math.round(w * 0.03);
  const sidePanel: Rect = { x: sideX, y: groundY + Math.round(rem * 0.8), w: w - sideX - margin, h: h - groundY - rem * 1.6 };

  // The three rings sit on the horizon, nearest first, to the right of the library.
  const span = w - (library.x + library.w) - margin;
  const labelMaxW = Math.min(span / 3 - rem * 0.4, rem * 11);
  const labelY = topBarH + rem * 0.5;
  const makeLandmark = (share: number, scale: number): Landmark => {
    const x = library.x + library.w + span * share;
    return { x, scale, labelX: x, labelY, labelMaxW };
  };
  const landmarks: [Landmark, Landmark, Landmark] = [
    makeLandmark(1 / 6, 1),
    makeLandmark(3 / 6, 0.72),
    makeLandmark(5 / 6, 0.52),
  ];

  return { w, h, rem, topBarH, groundY, library, shaft, door, bunker, wall, rooms, landmarks, sidePanel };
}
