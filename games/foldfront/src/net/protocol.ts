/**
 * Wire format. Hot paths are binary (inputs, snapshots); rare messages are JSON text.
 * Positions are quantised to 16 bits over the table, angles to 8 bits.
 */
import { BALANCE } from "../content/balance";
import type { AbilityKind, FormId } from "../content/forms";
import { FORM_IDS } from "../content/forms";
import { TAU, wrapAngle } from "../lib/math";
import type { Command, GameEvent, TeamId } from "../sim/types";

export const PROTOCOL_VERSION = 1;

export const MSG_INPUT = 1;
export const MSG_SNAPSHOT = 2;

const H = BALANCE.world.halfSize;
const Q16 = 65535;
const Q8 = 255;
const ANGLE_STEPS = 256;

export const qPos = (v: number): number => Math.max(0, Math.min(Q16, Math.round(((v + H) / (H + H)) * Q16)));
export const dqPos = (q: number): number => (q / Q16) * (H + H) - H;
export const qAngle = (a: number): number => Math.round((wrapAngle(a) / TAU) * ANGLE_STEPS) & Q8;
export const dqAngle = (q: number): number => wrapAngle((q / ANGLE_STEPS) * TAU);
export const qFrac = (f: number): number => Math.max(0, Math.min(Q8, Math.round(f * Q8)));
export const dqFrac = (q: number): number => q / Q8;

export const ABILITY_KINDS: readonly AbilityKind[] = [
  "boost",
  "magnet",
  "volley",
  "snip",
  "veil",
  "shell",
  "leap",
  "lance",
  "glow",
  "ram",
  "bloom",
  "streamer",
  "swarm",
];

// ───────────────────────────── byte writer / reader ─────────────────────────────

export class Writer {
  private buf: ArrayBuffer;
  private view: DataView;
  private pos = 0;

  constructor(size = 4096) {
    this.buf = new ArrayBuffer(size);
    this.view = new DataView(this.buf);
  }

  private ensure(n: number): void {
    if (this.pos + n <= this.buf.byteLength) return;
    let size = this.buf.byteLength * 2;
    while (size < this.pos + n) size *= 2;
    const next = new ArrayBuffer(size);
    new Uint8Array(next).set(new Uint8Array(this.buf, 0, this.pos));
    this.buf = next;
    this.view = new DataView(next);
  }

  u8(v: number): this {
    this.ensure(1);
    this.view.setUint8(this.pos, v);
    this.pos += 1;
    return this;
  }
  i8(v: number): this {
    this.ensure(1);
    this.view.setInt8(this.pos, v);
    this.pos += 1;
    return this;
  }
  u16(v: number): this {
    this.ensure(2);
    this.view.setUint16(this.pos, v);
    this.pos += 2;
    return this;
  }
  u32(v: number): this {
    this.ensure(4);
    this.view.setUint32(this.pos, v >>> 0);
    this.pos += 4;
    return this;
  }
  f32(v: number): this {
    this.ensure(4);
    this.view.setFloat32(this.pos, v);
    this.pos += 4;
    return this;
  }
  /** Reserve a u16 and return a function that fills it in later. */
  placeholder16(): (v: number) => void {
    this.ensure(2);
    const at = this.pos;
    this.pos += 2;
    return (v) => this.view.setUint16(at, v);
  }
  placeholder8(): (v: number) => void {
    this.ensure(1);
    const at = this.pos;
    this.pos += 1;
    return (v) => this.view.setUint8(at, v);
  }
  reset(): void {
    this.pos = 0;
  }
  finish(): ArrayBuffer {
    return this.buf.slice(0, this.pos);
  }
}

export class Reader {
  private readonly view: DataView;
  pos = 0;
  constructor(buf: ArrayBuffer) {
    this.view = new DataView(buf);
  }
  get remaining(): number {
    return this.view.byteLength - this.pos;
  }
  u8(): number {
    const v = this.view.getUint8(this.pos);
    this.pos += 1;
    return v;
  }
  i8(): number {
    const v = this.view.getInt8(this.pos);
    this.pos += 1;
    return v;
  }
  u16(): number {
    const v = this.view.getUint16(this.pos);
    this.pos += 2;
    return v;
  }
  u32(): number {
    const v = this.view.getUint32(this.pos);
    this.pos += 4;
    return v;
  }
  f32(): number {
    const v = this.view.getFloat32(this.pos);
    this.pos += 4;
    return v;
  }
}

// ───────────────────────────── inputs ─────────────────────────────

const STICK = 127;
const BTN_FIRE = 1;
const BTN_ABILITY = 2;
const SEQ_MASK = 0xffff;

export interface WireInput {
  seq: number;
  mx: number;
  my: number;
  aim: number;
  fire: boolean;
  ability: boolean;
}

export function encodeInput(i: WireInput): ArrayBuffer {
  const w = new Writer(16);
  w.u8(MSG_INPUT)
    .u16(i.seq & SEQ_MASK)
    .i8(Math.round(Math.max(-1, Math.min(1, i.mx)) * STICK))
    .i8(Math.round(Math.max(-1, Math.min(1, i.my)) * STICK))
    .u16(Math.round(((wrapAngle(i.aim) + Math.PI) / TAU) * Q16))
    .u8((i.fire ? BTN_FIRE : 0) | (i.ability ? BTN_ABILITY : 0));
  return w.finish();
}

export function decodeInput(r: Reader): WireInput {
  const seq = r.u16();
  const mx = r.i8() / STICK;
  const my = r.i8() / STICK;
  const aim = (r.u16() / Q16) * TAU - Math.PI;
  const b = r.u8();
  return { seq, mx, my, aim, fire: (b & BTN_FIRE) !== 0, ability: (b & BTN_ABILITY) !== 0 };
}

// ───────────────────────────── snapshots ─────────────────────────────

export const FLAG_VEIL = 1;
export const FLAG_SHELL = 2;
export const FLAG_DASH = 4;
export const FLAG_SHIELD = 8;
export const FLAG_BOOST = 16;
export const FLAG_MAGNET = 32;
export const FLAG_BOT = 64;

export interface SnapCraft {
  id: number;
  team: TeamId;
  form: FormId;
  x: number;
  y: number;
  aim: number;
  hp: number;
  links: number;
  flags: number;
}
export interface SnapDart {
  id: number;
  x: number;
  y: number;
  angle: number;
  kind: number;
  team: TeamId;
}
export interface SnapCrumple {
  id: number;
  x: number;
  y: number;
  rot: number;
  size: number;
  hp: number;
}
export interface SnapScrap {
  id: number;
  x: number;
  y: number;
  gold: boolean;
}
export interface SnapLotus {
  id: number;
  x: number;
  y: number;
  team: TeamId;
  aim: number;
}
export interface SnapFort {
  hp: number;
  maxHp: number;
  level: number;
  alive: boolean;
  fund: number;
  turretAngle: number;
}
export interface SnapYou {
  id: number;
  alive: boolean;
  respawnIn: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  wallet: number;
  form: FormId;
  creases: [number, number, number, number];
  links: number;
  cap: number;
  abilityCd: number;
  abilityActive: boolean;
  kills: number;
  score: number;
  keepForm: boolean;
  team: TeamId;
  veil: boolean;
}

export interface Snapshot {
  tick: number;
  ack: number;
  phase: "play" | "intermission";
  time: number;
  phaseLeft: number;
  winner: TeamId | -1;
  matchNumber: number;
  you: SnapYou | null;
  forts: SnapFort[];
  crafts: SnapCraft[];
  darts: SnapDart[];
  crumples: SnapCrumple[];
  scraps: SnapScrap[];
  lotuses: SnapLotus[];
  events: GameEvent[];
}

const TENTHS = 10;
const EV = {
  hit: 1,
  break: 2,
  snip: 3,
  unfold: 4,
  bank: 5,
  pickup: 6,
  ability: 7,
  refold: 8,
  fortDown: 9,
  fortLevel: 10,
  ceasefireEnd: 11,
  matchEnd: 12,
  matchStart: 13,
} as const;
const HIT_WHAT = ["craft", "crumple", "fort", "link", "lotus"] as const;
const NO_ID = 0xffff;

function formAt(i: number): FormId {
  return FORM_IDS[i] ?? "dart";
}

export function encodeSnapshot(s: Snapshot, w: Writer = new Writer()): ArrayBuffer {
  w.reset();
  w.u8(MSG_SNAPSHOT)
    .u32(s.tick)
    .u16(s.ack & SEQ_MASK)
    .u8(s.phase === "play" ? 0 : 1)
    .u16(Math.round(s.time * TENTHS))
    .u16(Math.max(0, Math.round(s.phaseLeft * TENTHS)))
    .i8(s.winner)
    .u16(s.matchNumber);
  const y = s.you;
  if (!y) w.u16(NO_ID);
  else {
    w.u16(y.id)
      .u8(y.alive ? 1 : 0)
      .u8(Math.round(Math.max(0, y.respawnIn) * TENTHS))
      .f32(y.x)
      .f32(y.y)
      .f32(y.vx)
      .f32(y.vy)
      .f32(y.hp)
      .f32(y.maxHp)
      .u32(y.wallet)
      .u8(FORM_IDS.indexOf(y.form))
      .u8(y.creases[0])
      .u8(y.creases[1])
      .u8(y.creases[2])
      .u8(y.creases[3])
      .u8(y.links)
      .u8(y.cap)
      .u8(qFrac(y.abilityCd))
      .u8((y.abilityActive ? 1 : 0) | (y.keepForm ? 2 : 0) | (y.veil ? 4 : 0))
      .u16(y.kills)
      .u32(Math.round(y.score))
      .u8(y.team);
  }
  for (const f of s.forts) {
    w.u16(Math.max(0, Math.round(f.hp))).u16(Math.round(f.maxHp)).u8(f.level).u8(f.alive ? 1 : 0).u16(Math.min(Q16, Math.round(f.fund))).u8(qAngle(f.turretAngle));
  }
  w.u8(s.crafts.length);
  for (const c of s.crafts) {
    w.u16(c.id).u8(c.team).u8(FORM_IDS.indexOf(c.form)).u16(qPos(c.x)).u16(qPos(c.y)).u8(qAngle(c.aim)).u8(qFrac(c.hp)).u8(c.links).u8(c.flags);
  }
  w.u16(s.darts.length);
  for (const d of s.darts) w.u16(d.id).u16(qPos(d.x)).u16(qPos(d.y)).u8(qAngle(d.angle)).u8(d.kind).u8(d.team);
  w.u16(s.crumples.length);
  for (const k of s.crumples) w.u16(k.id).u16(qPos(k.x)).u16(qPos(k.y)).u8(qAngle(k.rot)).u8(k.size).u8(qFrac(k.hp));
  w.u16(s.scraps.length);
  for (const sc of s.scraps) w.u16(sc.id).u16(qPos(sc.x)).u16(qPos(sc.y)).u8(sc.gold ? 1 : 0);
  w.u8(s.lotuses.length);
  for (const l of s.lotuses) w.u16(l.id).u16(qPos(l.x)).u16(qPos(l.y)).u8(l.team).u8(qAngle(l.aim));
  const setCount = w.placeholder8();
  let n = 0;
  for (const e of s.events) {
    if (n >= Q8) break;
    n++;
    switch (e.t) {
      case "hit":
        w.u8(EV.hit).u16(qPos(e.x)).u16(qPos(e.y)).u8(HIT_WHAT.indexOf(e.what));
        break;
      case "break":
        w.u8(EV.break).u16(qPos(e.x)).u16(qPos(e.y)).u8(e.size);
        break;
      case "snip":
        w.u8(EV.snip).u16(e.craft).u8(Math.min(Q8, e.index)).u16(e.by < 0 ? NO_ID : e.by);
        break;
      case "unfold":
        w.u8(EV.unfold).u16(e.victim).u16(e.killer < 0 ? NO_ID : e.killer).u16(qPos(e.x)).u16(qPos(e.y));
        break;
      case "bank":
        w.u8(EV.bank).u16(e.craft).u16(e.value);
        break;
      case "pickup":
        w.u8(EV.pickup).u16(e.craft).u8(e.gold ? 1 : 0);
        break;
      case "ability":
        w.u8(EV.ability).u16(e.craft).u8(ABILITY_KINDS.indexOf(e.kind));
        break;
      case "refold":
        w.u8(EV.refold).u16(e.craft).u8(FORM_IDS.indexOf(e.form));
        break;
      case "fortDown":
        w.u8(EV.fortDown).u8(e.team).u8(e.by);
        break;
      case "fortLevel":
        w.u8(EV.fortLevel).u8(e.team).u8(e.level);
        break;
      case "ceasefireEnd":
        w.u8(EV.ceasefireEnd);
        break;
      case "matchEnd":
        w.u8(EV.matchEnd).u8(e.winner);
        break;
      case "matchStart":
        w.u8(EV.matchStart);
        break;
    }
  }
  setCount(n);
  return w.finish();
}

const asTeam = (n: number): TeamId => (n === 1 ? 1 : n === 2 ? 2 : 0);

/** Decode a snapshot. The leading message-type byte must already have been read. */
export function decodeSnapshot(r: Reader): Snapshot {
  const tick = r.u32();
  const ack = r.u16();
  const phase = r.u8() === 0 ? "play" : "intermission";
  const time = r.u16() / TENTHS;
  const phaseLeft = r.u16() / TENTHS;
  const wv = r.i8();
  const winner: TeamId | -1 = wv < 0 ? -1 : asTeam(wv);
  const matchNumber = r.u16();
  const yid = r.u16();
  let you: SnapYou | null = null;
  if (yid !== NO_ID) {
    const alive = r.u8() === 1;
    const respawnIn = r.u8() / TENTHS;
    const x = r.f32();
    const y = r.f32();
    const vx = r.f32();
    const vy = r.f32();
    const hp = r.f32();
    const maxHp = r.f32();
    const wallet = r.u32();
    const form = formAt(r.u8());
    const creases: [number, number, number, number] = [r.u8(), r.u8(), r.u8(), r.u8()];
    const links = r.u8();
    const cap = r.u8();
    const abilityCd = dqFrac(r.u8());
    const bits = r.u8();
    const kills = r.u16();
    const score = r.u32();
    const team = asTeam(r.u8());
    you = {
      id: yid,
      alive,
      respawnIn,
      x,
      y,
      vx,
      vy,
      hp,
      maxHp,
      wallet,
      form,
      creases,
      links,
      cap,
      abilityCd,
      abilityActive: (bits & 1) !== 0,
      keepForm: (bits & 2) !== 0,
      veil: (bits & 4) !== 0,
      kills,
      score,
      team,
    };
  }
  const forts: SnapFort[] = [];
  for (let i = 0; i < BALANCE.teams.count; i++) {
    forts.push({ hp: r.u16(), maxHp: r.u16(), level: r.u8(), alive: r.u8() === 1, fund: r.u16(), turretAngle: dqAngle(r.u8()) });
  }
  const crafts: SnapCraft[] = [];
  for (let i = r.u8(); i > 0; i--) {
    crafts.push({
      id: r.u16(),
      team: asTeam(r.u8()),
      form: formAt(r.u8()),
      x: dqPos(r.u16()),
      y: dqPos(r.u16()),
      aim: dqAngle(r.u8()),
      hp: dqFrac(r.u8()),
      links: r.u8(),
      flags: r.u8(),
    });
  }
  const darts: SnapDart[] = [];
  for (let i = r.u16(); i > 0; i--) {
    darts.push({ id: r.u16(), x: dqPos(r.u16()), y: dqPos(r.u16()), angle: dqAngle(r.u8()), kind: r.u8(), team: asTeam(r.u8()) });
  }
  const crumples: SnapCrumple[] = [];
  for (let i = r.u16(); i > 0; i--) {
    crumples.push({ id: r.u16(), x: dqPos(r.u16()), y: dqPos(r.u16()), rot: dqAngle(r.u8()), size: r.u8(), hp: dqFrac(r.u8()) });
  }
  const scraps: SnapScrap[] = [];
  for (let i = r.u16(); i > 0; i--) scraps.push({ id: r.u16(), x: dqPos(r.u16()), y: dqPos(r.u16()), gold: r.u8() === 1 });
  const lotuses: SnapLotus[] = [];
  for (let i = r.u8(); i > 0; i--) {
    lotuses.push({ id: r.u16(), x: dqPos(r.u16()), y: dqPos(r.u16()), team: asTeam(r.u8()), aim: dqAngle(r.u8()) });
  }
  const events: GameEvent[] = [];
  for (let i = r.u8(); i > 0; i--) {
    const t = r.u8();
    switch (t) {
      case EV.hit:
        events.push({ t: "hit", x: dqPos(r.u16()), y: dqPos(r.u16()), what: HIT_WHAT[r.u8()] ?? "craft" });
        break;
      case EV.break:
        events.push({ t: "break", x: dqPos(r.u16()), y: dqPos(r.u16()), size: r.u8() });
        break;
      case EV.snip: {
        const craft = r.u16();
        const index = r.u8();
        const by = r.u16();
        events.push({ t: "snip", craft, index, by: by === NO_ID ? -1 : by });
        break;
      }
      case EV.unfold: {
        const victim = r.u16();
        const killer = r.u16();
        events.push({ t: "unfold", victim, killer: killer === NO_ID ? -1 : killer, x: dqPos(r.u16()), y: dqPos(r.u16()) });
        break;
      }
      case EV.bank:
        events.push({ t: "bank", craft: r.u16(), value: r.u16() });
        break;
      case EV.pickup:
        events.push({ t: "pickup", craft: r.u16(), gold: r.u8() === 1 });
        break;
      case EV.ability:
        events.push({ t: "ability", craft: r.u16(), kind: ABILITY_KINDS[r.u8()] ?? "boost" });
        break;
      case EV.refold:
        events.push({ t: "refold", craft: r.u16(), form: formAt(r.u8()) });
        break;
      case EV.fortDown:
        events.push({ t: "fortDown", team: asTeam(r.u8()), by: asTeam(r.u8()) });
        break;
      case EV.fortLevel:
        events.push({ t: "fortLevel", team: asTeam(r.u8()), level: r.u8() });
        break;
      case EV.ceasefireEnd:
        events.push({ t: "ceasefireEnd" });
        break;
      case EV.matchEnd:
        events.push({ t: "matchEnd", winner: asTeam(r.u8()) });
        break;
      case EV.matchStart:
        events.push({ t: "matchStart" });
        break;
      default:
        return { tick, ack, phase, time, phaseLeft, winner, matchNumber, you, forts, crafts, darts, crumples, scraps, lotuses, events };
    }
  }
  return { tick, ack, phase, time, phaseLeft, winner, matchNumber, you, forts, crafts, darts, crumples, scraps, lotuses, events };
}

// ───────────────────────────── JSON messages ─────────────────────────────

export interface RosterEntry {
  readonly id: number;
  readonly name: string;
  readonly team: TeamId;
  readonly bot: boolean;
}

export type ServerText =
  | { readonly t: "welcome"; readonly you: number; readonly room: string; readonly version: number; readonly online: boolean }
  | { readonly t: "roster"; readonly crews: readonly RosterEntry[] }
  | {
      readonly t: "meta";
      /** Top crews: [id, score, kills]. */
      readonly lb: readonly (readonly [number, number, number])[];
      readonly rank: number;
      /** Allies for the minimap: [x, y] in world units / 10. */
      readonly allies: readonly (readonly [number, number])[];
      readonly crews: number;
    }
  | { readonly t: "pong"; readonly c: number }
  | { readonly t: "full" };

export type ClientText =
  | { readonly t: "hello"; readonly name: string; readonly version: number; readonly vw: number; readonly vh: number }
  | { readonly t: "view"; readonly vw: number; readonly vh: number }
  | { readonly t: "cmd"; readonly cmd: Command }
  | { readonly t: "ping"; readonly c: number };

const NAME_RE = /[^A-Za-z0-9._-]/g;

export function sanitizeName(raw: unknown): string {
  const s = typeof raw === "string" ? raw.replace(NAME_RE, "").slice(0, BALANCE.craft.nameMaxLength) : "";
  return s.length > 0 ? s : "Paper";
}

const TRACKS = new Set([0, 1, 2, 3]);

/** Parse and validate a client text message. Returns null for anything malformed. */
export function parseClientText(text: string): ClientText | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  switch (o.t) {
    case "hello":
      return { t: "hello", name: sanitizeName(o.name), version: num(o.version), vw: num(o.vw), vh: num(o.vh) };
    case "view":
      return { t: "view", vw: num(o.vw), vh: num(o.vh) };
    case "ping":
      return { t: "ping", c: num(o.c) };
    case "cmd": {
      const c = o.cmd as Record<string, unknown> | null;
      if (!c || typeof c !== "object") return null;
      if (c.type === "refold" && typeof c.form === "string" && (FORM_IDS as readonly string[]).includes(c.form)) {
        return { t: "cmd", cmd: { type: "refold", form: c.form as FormId } };
      }
      if (c.type === "crease" && typeof c.track === "number" && TRACKS.has(c.track)) {
        return { t: "cmd", cmd: { type: "crease", track: c.track as 0 | 1 | 2 | 3 } };
      }
      if (c.type === "keepForm") return { t: "cmd", cmd: { type: "keepForm" } };
      return null;
    }
    default:
      return null;
  }
}
