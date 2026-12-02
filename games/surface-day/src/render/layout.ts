/**
 * Screen and world geometry shared by the PixiJS scene and the HTML overlay.
 * The world (surface strip + soil + shelter) scrolls vertically between the top
 * and bottom bars once the shelter is deeper than the screen. CSS pixels.
 */
import { BALANCE } from "../content/balance";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Landmark {
  readonly x: number;
  readonly scale: number;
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
  readonly bottomBarH: number;
  /** Height of the scrollable view between the bars. */
  readonly viewH: number;
  /** World coordinates from here on (y = 0 at the top of the view). */
  readonly groundY: number;
  readonly library: Rect;
  readonly shaft: Rect;
  readonly door: Rect;
  readonly bunker: Rect;
  readonly wall: number;
  readonly roomW: number;
  readonly roomH: number;
  readonly cols: number;
  readonly floors: number;
  /** The "dig the next floor" strip under the shelter. */
  readonly digRow: Rect;
  readonly landmarks: readonly [Landmark, Landmark, Landmark];
  /** Total world height; scrolling covers worldH − viewH. */
  readonly worldH: number;
  readonly maxScroll: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Same formula as `:root { font-size }` in styles.css. */
export function rootFontSize(w: number, h: number): number {
  return clamp(Math.min(h * 0.032, w * 0.022), 14, 22);
}

/** A room's rectangle in world coordinates. */
export function cellRect(L: SceneLayout, floor: number, col: number): Rect {
  return {
    x: L.bunker.x + L.wall + col * (L.roomW + L.wall),
    y: L.bunker.y + L.wall + floor * (L.roomH + L.wall),
    w: L.roomW,
    h: L.roomH,
  };
}

/** Which cell a world point falls in, if any. */
export function cellAt(L: SceneLayout, x: number, y: number): { floor: number; col: number } | null {
  const col = Math.floor((x - L.bunker.x - L.wall / 2) / (L.roomW + L.wall));
  const floor = Math.floor((y - L.bunker.y - L.wall / 2) / (L.roomH + L.wall));
  if (col < 0 || col >= L.cols || floor < 0 || floor >= L.floors) return null;
  return { floor, col };
}

export function computeLayout(w: number, h: number, floors = 2): SceneLayout {
  const rem = rootFontSize(w, h);
  const topBarH = Math.round(rem * 3.2);
  const bottomBarH = Math.round(Math.max(56, rem * 3.6));
  const viewH = h - topBarH - bottomBarH;
  const cols = BALANCE.building.gridWidth;

  const surfaceH = Math.round(viewH * 0.38);
  const groundY = surfaceH;
  const wall = Math.max(6, Math.round(viewH * 0.022));
  const shaftW = Math.max(26, Math.round(w * 0.035));

  // Size rooms so two floors fill the view below the ground; more floors scroll.
  const topGap = Math.round(viewH * 0.08);
  const below = viewH - groundY - topGap - Math.round(viewH * 0.04);
  let roomH = Math.floor((below - wall * 3) / 2);
  const maxBunkerW = w * 0.8 - shaftW;
  let roomW = Math.floor(Math.min(roomH * 1.75, (maxBunkerW - wall * (cols + 1)) / cols));
  roomH = Math.max(44, Math.min(roomH, Math.floor(roomW / 1.2)));
  roomW = Math.max(roomW, 44);

  const bunkerW = roomW * cols + wall * (cols + 1);
  const bunkerH = roomH * floors + wall * (floors + 1);
  const bunkerX = Math.round((w - bunkerW) / 2 + shaftW / 2);
  const bunker: Rect = { x: bunkerX, y: groundY + topGap, w: bunkerW, h: bunkerH };

  const shaft: Rect = { x: bunker.x - shaftW - wall * 0.6, y: groundY, w: shaftW, h: bunker.y + wall + roomH - groundY };
  const doorH = Math.round(roomH * 0.78);
  const door: Rect = { x: bunker.x - wall * 0.2, y: bunker.y + wall + roomH - doorH, w: wall * 1.4, h: doorH };

  const libW = Math.round(Math.min(roomW * 1.5, w * 0.26));
  const libH = Math.round(surfaceH * 0.42);
  const library: Rect = { x: shaft.x + shaftW / 2 - libW * 0.3, y: groundY - libH, w: libW, h: libH };

  const digRow: Rect = { x: bunker.x + wall, y: bunker.y + bunkerH + wall, w: bunkerW - wall * 2, h: Math.max(44, Math.round(roomH * 0.45)) };
  const worldH = Math.max(viewH, digRow.y + digRow.h + wall * 2);

  const left = library.x + library.w;
  const span = w - left - rem;
  const labelMaxW = Math.min(span / 3 - rem * 0.4, rem * 11);
  const labelY = rem * 0.5;
  const landmark = (share: number, scale: number): Landmark => {
    const x = left + span * share;
    return { x, scale, labelX: x, labelY, labelMaxW };
  };

  return {
    w,
    h,
    rem,
    topBarH,
    bottomBarH,
    viewH,
    groundY,
    library,
    shaft,
    door,
    bunker,
    wall,
    roomW,
    roomH,
    cols,
    floors,
    digRow,
    landmarks: [landmark(1 / 6, 1), landmark(3 / 6, 0.72), landmark(5 / 6, 0.52)],
    worldH,
    maxScroll: Math.max(0, worldH - viewH),
  };
}
