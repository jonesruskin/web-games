/**
 * Twin-stick controls. Desktop: WASD/arrows move, mouse aims, left button fires (E toggles autofire),
 * Space/Shift/right button for the signature fold. Touch: left thumb moves, right thumb aims and fires.
 */

export interface Controls {
  mx: number;
  my: number;
  /** Aim angle in radians, in world space (screen y down = world y down). */
  aim: number;
  fire: boolean;
  ability: boolean;
}

interface Stick {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

const STICK_RADIUS = 60;
const AIM_DEADZONE = 0.25;

export class Input {
  readonly keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private mouseDown = false;
  private rightDown = false;
  autofire = false;
  touchMode = false;
  private moveStick: Stick | null = null;
  private aimStick: Stick | null = null;
  private lastAim = 0;
  /** Set by the HUD's touch ability button. */
  abilityButton = false;
  /** Called on the first user gesture (to unlock audio). */
  onGesture: () => void = () => {};
  /** Called for one-shot keys (R, 1-4, digits) when not typing. */
  onKey: (key: string) => void = () => {};

  constructor(private readonly target: HTMLElement) {
    window.addEventListener("keydown", (e) => {
      this.onGesture();
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) {
        if (k === "e") this.autofire = !this.autofire;
        this.onKey(k);
      }
      this.keys.add(k);
      if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mouseDown = false;
      this.rightDown = false;
    });
    target.addEventListener("mousemove", (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.touchMode = false;
    });
    target.addEventListener("mousedown", (e) => {
      this.onGesture();
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) this.mouseDown = true;
      if (e.button === 2) this.rightDown = true;
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.rightDown = false;
    });
    target.addEventListener("contextmenu", (e) => e.preventDefault());
    target.addEventListener("touchstart", (e) => this.touch(e, "start"), { passive: false });
    target.addEventListener("touchmove", (e) => this.touch(e, "move"), { passive: false });
    target.addEventListener("touchend", (e) => this.touch(e, "end"), { passive: false });
    target.addEventListener("touchcancel", (e) => this.touch(e, "end"), { passive: false });
  }

  private touch(e: TouchEvent, phase: "start" | "move" | "end"): void {
    e.preventDefault();
    this.onGesture();
    this.touchMode = true;
    const half = this.target.clientWidth / 2;
    for (const t of Array.from(e.changedTouches)) {
      if (phase === "start") {
        const s: Stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
        if (t.clientX < half && !this.moveStick) this.moveStick = s;
        else if (t.clientX >= half && !this.aimStick) this.aimStick = s;
      } else {
        for (const s of [this.moveStick, this.aimStick]) {
          if (s && s.id === t.identifier) {
            s.x = t.clientX;
            s.y = t.clientY;
          }
        }
        if (phase === "end") {
          if (this.moveStick?.id === t.identifier) this.moveStick = null;
          if (this.aimStick?.id === t.identifier) this.aimStick = null;
        }
      }
    }
  }

  /** Virtual sticks for drawing: [ox, oy, x, y] in CSS px. */
  sticks(): { move: Stick | null; aim: Stick | null } {
    return { move: this.moveStick, aim: this.aimStick };
  }

  /** Sample controls. `cx, cy` is our craft's position on screen in CSS px. */
  sample(cx: number, cy: number): Controls {
    let mx = 0;
    let my = 0;
    let aim = this.lastAim;
    let fire = false;
    if (this.touchMode) {
      const m = this.moveStick;
      if (m) {
        const dx = m.x - m.ox;
        const dy = m.y - m.oy;
        const d = Math.hypot(dx, dy);
        const k = Math.min(1, d / STICK_RADIUS) / (d || 1);
        mx = dx * k;
        my = dy * k;
      }
      const a = this.aimStick;
      if (a) {
        const dx = a.x - a.ox;
        const dy = a.y - a.oy;
        const d = Math.hypot(dx, dy);
        if (d / STICK_RADIUS > AIM_DEADZONE) {
          aim = Math.atan2(dy, dx);
          fire = true;
        }
      } else if (mx !== 0 || my !== 0) aim = Math.atan2(my, mx);
      fire = fire || this.autofire;
    } else {
      const k = this.keys;
      if (k.has("w") || k.has("arrowup") || k.has("z")) my -= 1;
      if (k.has("s") || k.has("arrowdown")) my += 1;
      if (k.has("a") || k.has("arrowleft") || k.has("q")) mx -= 1;
      if (k.has("d") || k.has("arrowright")) mx += 1;
      aim = Math.atan2(this.mouseY - cy, this.mouseX - cx);
      fire = this.mouseDown || this.autofire;
    }
    this.lastAim = aim;
    const ability = this.rightDown || this.keys.has(" ") || this.keys.has("shift") || this.abilityButton;
    return { mx, my, aim, fire, ability };
  }
}
