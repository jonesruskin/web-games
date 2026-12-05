/**
 * Client-side view of the room: buffered snapshots for interpolation, the roster, the leaderboard,
 * and prediction of the player's own craft (replaying unacknowledged inputs on each snapshot).
 */
import { BALANCE } from "../content/balance";
import type { FormId } from "../content/forms";
import { FORMS } from "../content/forms";
import { lerp, lerpAngle } from "../lib/math";
import type { RosterEntry, ServerText, SnapCraft, SnapYou, Snapshot } from "../net/protocol";
import { FLAG_BOOST, FLAG_DASH, MSG_SNAPSHOT, Reader, decodeSnapshot } from "../net/protocol";
import type { Motion } from "../sim/craft";
import { effectiveSpeed, statsFor, stepMotion } from "../sim/craft";
import type { GameEvent, TeamId } from "../sim/types";

const SPS = BALANCE.sim.stepsPerSecond;
const DT = 1 / SPS;
const MAX_BUFFER = 40;
const SEQ_WRAP = 0x10000;
const SEQ_HALF = 0x8000;

export interface PendingInput {
  seq: number;
  mx: number;
  my: number;
  aim: number;
}

export interface ViewCraft extends SnapCraft {
  /** Display velocity, for effects. */
  vx: number;
  vy: number;
}

export interface Positioned {
  id: number;
  x: number;
  y: number;
}

export class NetState {
  you = -1;
  roomId = "";
  online = false;
  roster = new Map<number, RosterEntry>();
  leaderboard: (readonly [number, number, number])[] = [];
  rank = 0;
  crewCount = 0;
  allies: (readonly [number, number])[] = [];
  latest: Snapshot | null = null;
  /** Events from snapshots not yet consumed by the renderer/HUD. */
  events: GameEvent[] = [];
  full = false;

  private buffer: { snap: Snapshot; at: number }[] = [];
  /** Estimated (server tick - local seconds * SPS), smoothed. */
  private tickOffset: number | null = null;
  readonly delayTicks: number;

  // Prediction of our own craft.
  predicted: Motion = { x: 0, y: 0, vx: 0, vy: 0 };
  /** Visual error offset after a correction, decays to zero. */
  private errX = 0;
  private errY = 0;
  private pending: PendingInput[] = [];
  private hasPrediction = false;

  constructor(delayMs: number) {
    this.delayTicks = (delayMs / 1000) * SPS;
  }

  receive(data: ArrayBuffer | string, nowSeconds: number): void {
    if (typeof data === "string") {
      let m: ServerText;
      try {
        m = JSON.parse(data) as ServerText;
      } catch {
        return;
      }
      this.text(m);
      return;
    }
    const r = new Reader(data);
    if (r.u8() !== MSG_SNAPSHOT) return;
    const snap = decodeSnapshot(r);
    this.onSnapshot(snap, nowSeconds);
  }

  private text(m: ServerText): void {
    switch (m.t) {
      case "welcome":
        this.you = m.you;
        this.roomId = m.room;
        this.online = m.online;
        break;
      case "roster":
        this.roster = new Map(m.crews.map((c) => [c.id, c]));
        break;
      case "meta":
        this.leaderboard = [...m.lb];
        this.rank = m.rank;
        this.allies = [...m.allies];
        this.crewCount = m.crews;
        break;
      case "full":
        this.full = true;
        break;
      case "pong":
        break;
    }
  }

  private onSnapshot(snap: Snapshot, now: number): void {
    const offset = snap.tick - now * SPS;
    if (this.tickOffset === null || Math.abs(offset - this.tickOffset) > SPS) this.tickOffset = offset;
    // Follow the newest arrival quickly when packets come early, slowly when late (absorbs jitter).
    else this.tickOffset += (offset - this.tickOffset) * (offset > this.tickOffset ? 0.2 : 0.02);
    this.buffer.push({ snap, at: now });
    if (this.buffer.length > MAX_BUFFER) this.buffer.shift();
    this.latest = snap;
    this.events.push(...snap.events);
    if (snap.you) this.reconcile(snap.you, snap.ack);
  }

  // ───────────────────────────── interpolation ─────────────────────────────

  /** The fractional server tick being displayed now. */
  renderTick(now: number): number {
    if (this.tickOffset === null) return 0;
    return now * SPS + this.tickOffset - this.delayTicks;
  }

  /** The two snapshots around the render tick and the blend factor. */
  frames(now: number): { a: Snapshot; b: Snapshot; t: number } | null {
    if (this.buffer.length === 0) return null;
    const rt = this.renderTick(now);
    const buf = this.buffer;
    const first = buf[0] as { snap: Snapshot };
    if (rt <= first.snap.tick) return { a: first.snap, b: first.snap, t: 0 };
    for (let i = buf.length - 1; i > 0; i--) {
      const a = (buf[i - 1] as { snap: Snapshot }).snap;
      const b = (buf[i] as { snap: Snapshot }).snap;
      if (a.tick <= rt && rt <= b.tick) return { a, b, t: b.tick > a.tick ? (rt - a.tick) / (b.tick - a.tick) : 1 };
    }
    const last = (buf[buf.length - 1] as { snap: Snapshot }).snap;
    return { a: last, b: last, t: 1 };
  }

  /** Interpolated crafts (only ones present in the newer frame). */
  crafts(now: number): ViewCraft[] {
    const f = this.frames(now);
    if (!f) return [];
    const prev = new Map(f.a.crafts.map((c) => [c.id, c]));
    const span = Math.max(1, f.b.tick - f.a.tick) * DT;
    return f.b.crafts.map((cb) => {
      const ca = prev.get(cb.id);
      if (!ca) return { ...cb, vx: 0, vy: 0 };
      return {
        ...cb,
        x: lerp(ca.x, cb.x, f.t),
        y: lerp(ca.y, cb.y, f.t),
        aim: lerpAngle(ca.aim, cb.aim, f.t),
        hp: lerp(ca.hp, cb.hp, f.t),
        vx: (cb.x - ca.x) / span,
        vy: (cb.y - ca.y) / span,
      };
    });
  }

  /** Interpolate any id'd list between the two frames. */
  lerpList<T extends Positioned>(now: number, pick: (s: Snapshot) => T[]): T[] {
    const f = this.frames(now);
    if (!f) return [];
    const prev = new Map(pick(f.a).map((e) => [e.id, e]));
    return pick(f.b).map((eb) => {
      const ea = prev.get(eb.id);
      if (!ea) return eb;
      return { ...eb, x: lerp(ea.x, eb.x, f.t), y: lerp(ea.y, eb.y, f.t) };
    });
  }

  /** Darts are fast and straight: extrapolate them to "now" so they line up with the predicted craft. */
  darts(now: number): Snapshot["darts"] {
    const f = this.frames(now);
    if (!f || this.tickOffset === null) return [];
    const prev = new Map(f.a.darts.map((d) => [d.id, d]));
    const span = Math.max(1, f.b.tick - f.a.tick);
    const ahead = (now * SPS + this.tickOffset - f.b.tick) / span;
    return f.b.darts.map((db) => {
      const da = prev.get(db.id);
      if (!da) return db;
      const k = Math.min(ahead, 2);
      return { ...db, x: db.x + (db.x - da.x) * k, y: db.y + (db.y - da.y) * k };
    });
  }

  // ───────────────────────────── prediction ─────────────────────────────

  /** Record a sent input and apply it to the predicted craft immediately. */
  predict(input: PendingInput, you: SnapYou | null): void {
    this.pending.push(input);
    if (this.pending.length > SPS * 2) this.pending.shift();
    if (you && you.alive && this.hasPrediction) this.applyInput(input, you);
  }

  private applyInput(input: PendingInput, you: SnapYou): void {
    const stats = statsFor(you.form, you.creases);
    const ab = FORMS[you.form].ability;
    const craft = this.latest?.crafts.find((c) => c.id === you.id);
    const flags = craft ? craft.flags : 0;
    const dashing = (flags & FLAG_DASH) !== 0 && (ab.kind === "snip" || ab.kind === "ram");
    const boosting = (flags & FLAG_BOOST) !== 0 && ab.kind === "boost";
    stepMotion(
      this.predicted,
      input.mx,
      input.my,
      {
        speed: effectiveSpeed(stats, you.links),
        accel: stats.accel,
        dashX: Math.cos(input.aim),
        dashY: Math.sin(input.aim),
        dashMult: dashing && (ab.kind === "snip" || ab.kind === "ram") ? ab.speedMult : 0,
        boost: boosting && ab.kind === "boost" ? ab.speedMult : 1,
      },
      DT,
    );
  }

  private reconcile(you: SnapYou, ack: number): void {
    const before = { x: this.predicted.x + this.errX, y: this.predicted.y + this.errY };
    // Drop inputs the server has processed.
    this.pending = this.pending.filter((p) => {
      const d = (p.seq - ack + SEQ_WRAP) % SEQ_WRAP;
      return d > 0 && d < SEQ_HALF;
    });
    this.predicted = { x: you.x, y: you.y, vx: you.vx, vy: you.vy };
    if (you.alive) for (const p of this.pending) this.applyInput(p, you);
    const jump = Math.hypot(before.x - this.predicted.x, before.y - this.predicted.y);
    if (!this.hasPrediction || !you.alive || jump > BALANCE.client.predictionSnap) {
      this.errX = 0;
      this.errY = 0;
    } else {
      this.errX = before.x - this.predicted.x;
      this.errY = before.y - this.predicted.y;
    }
    this.hasPrediction = you.alive;
  }

  /** Where to draw our own craft this frame. */
  ownPosition(dtSeconds: number): { x: number; y: number } {
    const k = Math.exp(-BALANCE.client.predictionBlendPerSecond * dtSeconds);
    this.errX *= k;
    this.errY *= k;
    return { x: this.predicted.x + this.errX, y: this.predicted.y + this.errY };
  }

  // ───────────────────────────── helpers ─────────────────────────────

  name(id: number): string {
    return this.roster.get(id)?.name ?? "?";
  }

  teamOf(id: number): TeamId | undefined {
    return this.roster.get(id)?.team;
  }

  form(): FormId {
    return this.latest?.you?.form ?? "dart";
  }
}
