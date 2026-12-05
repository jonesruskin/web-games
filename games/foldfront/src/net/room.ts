/**
 * A Room hosts one never-ending series of matches: the world, its human crews, its bot crews and the
 * snapshots each crew sees. It has no I/O of its own: links deliver bytes, and someone calls `step()`
 * at BALANCE.sim.stepsPerSecond. Runs on the Node server and, for the local arena, in the browser.
 */
import { BALANCE } from "../content/balance";
import { BotDriver, botName } from "../sim/bots";
import type { Craft, GameEvent } from "../sim/types";
import { World } from "../sim/world";
import type { ClientText, RosterEntry, ServerText, SnapCraft, Snapshot } from "./protocol";
import {
  FLAG_BOOST,
  FLAG_BOT,
  FLAG_DASH,
  FLAG_MAGNET,
  FLAG_SHELL,
  FLAG_SHIELD,
  FLAG_VEIL,
  MSG_INPUT,
  PROTOCOL_VERSION,
  Reader,
  Writer,
  decodeInput,
  encodeSnapshot,
  parseClientText,
} from "./protocol";

export interface ClientLink {
  send(data: ArrayBuffer | string): void;
  close?(): void;
}

interface Crew {
  readonly id: number;
  readonly link: ClientLink;
  vw: number;
  vh: number;
  ack: number;
}

const R = BALANCE.room;
const META_EVERY = BALANCE.sim.stepsPerSecond >> 1;
const MINIMAP_SCALE = 10;
const LEADERBOARD_SIZE = 10;
/** Positional events further than this outside a crew's view are not sent. */
const EVENT_MARGIN = 400;
const MAX_COMMANDS_PER_SECOND = 20;

export interface RoomOptions {
  readonly id: string;
  readonly seed: number | string;
  readonly online: boolean;
}

export class Room {
  readonly id: string;
  readonly world: World;
  private readonly bots: BotDriver;
  private readonly crews = new Map<number, Crew>();
  private readonly online: boolean;
  private pending: GameEvent[] = [];
  private rosterDirty = true;
  private metaDue = true;
  private readonly writer = new Writer();
  private readonly commandBudget = new Map<number, number>();

  constructor(opts: RoomOptions) {
    this.id = opts.id;
    this.online = opts.online;
    this.world = new World(opts.seed);
    this.bots = new BotDriver(this.world);
    this.fillBots();
  }

  get humans(): number {
    return this.crews.size;
  }

  get full(): boolean {
    return this.crews.size >= R.maxCrews;
  }

  /** A new human crew. Returns its craft id, or -1 when the room is full. */
  join(link: ClientLink, name: string, vw: number, vh: number): number {
    if (this.full) {
      link.send(JSON.stringify({ t: "full" } satisfies ServerText));
      return -1;
    }
    const craft = this.world.addCraft(name, false);
    // Keep the room at its target size: a bot on the joined team steps out.
    if (this.world.crafts.length > R.targetCrews) {
      const bot = this.world.crafts.find((c) => c.bot && c.team === craft.team) ?? this.world.crafts.find((c) => c.bot);
      if (bot) this.removeCraft(bot.id);
    }
    const crew: Crew = { id: craft.id, link, vw: 0, vh: 0, ack: 0 };
    this.setView(crew, vw, vh);
    this.crews.set(craft.id, crew);
    link.send(JSON.stringify({ t: "welcome", you: craft.id, room: this.id, version: PROTOCOL_VERSION, online: this.online } satisfies ServerText));
    this.rosterDirty = true;
    return craft.id;
  }

  leave(id: number): void {
    if (!this.crews.delete(id)) return;
    this.removeCraft(id);
    this.fillBots();
  }

  message(id: number, data: ArrayBuffer | string): void {
    const crew = this.crews.get(id);
    if (!crew) return;
    if (typeof data === "string") {
      const m = parseClientText(data);
      if (m) this.text(crew, m);
      return;
    }
    if (data.byteLength < 1) return;
    const r = new Reader(data);
    if (r.u8() !== MSG_INPUT || r.remaining < BALANCE.room.inputBytes) return;
    const i = decodeInput(r);
    crew.ack = i.seq;
    this.world.setInput(id, { mx: i.mx, my: i.my, aim: i.aim, fire: i.fire, ability: i.ability, seq: i.seq });
  }

  private text(crew: Crew, m: ClientText): void {
    switch (m.t) {
      case "view":
        this.setView(crew, m.vw, m.vh);
        break;
      case "ping":
        crew.link.send(JSON.stringify({ t: "pong", c: m.c } satisfies ServerText));
        break;
      case "cmd": {
        const budget = this.commandBudget.get(crew.id) ?? MAX_COMMANDS_PER_SECOND;
        if (budget <= 0) return;
        this.commandBudget.set(crew.id, budget - 1);
        this.world.command(crew.id, m.cmd);
        break;
      }
      case "hello":
        break;
    }
  }

  step(): void {
    this.bots.update();
    this.world.step();
    for (const e of this.world.drainEvents()) {
      this.pending.push(e);
      if (e.t === "fortDown" || e.t === "matchStart") this.rosterDirty = true;
    }
    const tick = this.world.tick;
    if (tick % BALANCE.sim.stepsPerSecond === 0) this.commandBudget.clear();
    if (this.rosterDirty) {
      this.sendRoster();
      // A new crew should see the leaderboard straight away, not on the next 2 Hz beat.
      this.metaDue = true;
    }
    if (tick % BALANCE.sim.snapshotEvery === 0) {
      for (const crew of this.crews.values()) crew.link.send(this.snapshotFor(crew));
      this.pending = [];
    }
    if (this.metaDue || tick % META_EVERY === 0) {
      this.metaDue = false;
      this.sendMeta();
    }
  }

  // ───────────────────────────── crews and bots ─────────────────────────────

  private setView(crew: Crew, vw: number, vh: number): void {
    crew.vw = Math.min(R.viewHalfWidthMax, Math.max(0, vw)) + R.viewMargin;
    crew.vh = Math.min(R.viewHalfHeightMax, Math.max(0, vh)) + R.viewMargin;
  }

  private removeCraft(id: number): void {
    this.world.removeCraft(id);
    this.bots.forget(id);
    this.rosterDirty = true;
  }

  private fillBots(): void {
    const names = new Set(this.world.crafts.map((c) => c.name));
    while (this.world.crafts.length < R.targetCrews) {
      const n = botName(this.world, names);
      names.add(n);
      this.world.addCraft(n, true);
    }
    this.rosterDirty = true;
  }

  private sendRoster(): void {
    this.rosterDirty = false;
    const crews: RosterEntry[] = this.world.crafts.map((c) => ({ id: c.id, name: c.name, team: c.team, bot: c.bot }));
    const msg = JSON.stringify({ t: "roster", crews } satisfies ServerText);
    for (const crew of this.crews.values()) crew.link.send(msg);
  }

  private sendMeta(): void {
    const sorted = [...this.world.crafts].sort((a, b) => b.score - a.score);
    const lb = sorted.slice(0, LEADERBOARD_SIZE).map((c) => [c.id, Math.round(c.score), c.kills] as const);
    for (const crew of this.crews.values()) {
      const me = this.world.craft(crew.id);
      if (!me) continue;
      const allies = this.world.crafts
        .filter((c) => c.alive && c.team === me.team && c.id !== me.id)
        .map((c) => [Math.round(c.x / MINIMAP_SCALE), Math.round(c.y / MINIMAP_SCALE)] as const);
      const msg: ServerText = { t: "meta", lb, rank: sorted.indexOf(me) + 1, allies, crews: this.world.crafts.length };
      crew.link.send(JSON.stringify(msg));
    }
  }

  // ───────────────────────────── snapshots ─────────────────────────────

  private snapshotFor(crew: Crew): ArrayBuffer {
    const w = this.world;
    const me = w.craft(crew.id);
    const cx = me ? me.x : 0;
    const cy = me ? me.y : 0;
    const inView = (x: number, y: number, pad = 0) => Math.abs(x - cx) <= crew.vw + pad && Math.abs(y - cy) <= crew.vh + pad;
    const crafts: SnapCraft[] = [];
    for (const c of w.crafts) {
      if (!c.alive) continue;
      const enemy = me ? c.team !== me.team : true;
      if (enemy && c.veil > 0) continue;
      // A chain can trail far behind its craft: include crafts whose chain might be on screen.
      const pad = c.links.length * BALANCE.chain.spacing;
      if (!inView(c.x, c.y, pad)) continue;
      crafts.push(this.snapCraft(c));
    }
    let you: Snapshot["you"] = null;
    if (me) {
      const s = w.stats(me);
      you = {
        id: me.id,
        alive: me.alive,
        respawnIn: me.respawnIn,
        x: me.x,
        y: me.y,
        vx: me.vx,
        vy: me.vy,
        hp: me.hp,
        maxHp: s.maxHp,
        wallet: me.wallet,
        form: me.form,
        creases: [...me.creases],
        links: me.links.length,
        cap: s.chainCap,
        abilityCd: s.ability.cooldown > 0 ? me.abilityCd / s.ability.cooldown : 0,
        abilityActive: me.abilityTime > 0,
        kills: me.kills,
        score: me.score,
        keepForm: me.keepForm,
        team: me.team,
        veil: me.veil > 0,
      };
    }
    const events = this.pending.filter((e) => {
      switch (e.t) {
        case "hit":
        case "break":
          return inView(e.x, e.y, EVENT_MARGIN);
        case "unfold":
          return e.victim === crew.id || e.killer === crew.id || inView(e.x, e.y, EVENT_MARGIN);
        case "pickup":
          return e.craft === crew.id;
        default:
          return true;
      }
    });
    const snap: Snapshot = {
      tick: w.tick,
      ack: crew.ack,
      phase: w.phase,
      time: w.time,
      phaseLeft: w.phaseLeft,
      winner: w.winner,
      matchNumber: w.matchNumber,
      you,
      forts: w.forts.map((f) => ({ hp: f.hp, maxHp: f.maxHp, level: f.level, alive: f.alive, fund: f.fund, turretAngle: f.turretAngle })),
      crafts,
      darts: w.darts.filter((d) => inView(d.x, d.y)).map((d) => ({ id: d.id, x: d.x, y: d.y, angle: Math.atan2(d.vy, d.vx), kind: d.kind, team: d.team })),
      crumples: w.crumples.filter((k) => inView(k.x, k.y, BALANCE.crumples.sizes[2].radius)).map((k) => ({
        id: k.id,
        x: k.x,
        y: k.y,
        rot: k.rot,
        size: k.size,
        hp: k.hp / (BALANCE.crumples.sizes[k.size]?.hp ?? 1),
      })),
      scraps: w.scraps.filter((s) => inView(s.x, s.y)).map((s) => ({ id: s.id, x: s.x, y: s.y, gold: s.gold })),
      lotuses: w.lotuses.filter((l) => inView(l.x, l.y)).map((l) => ({ id: l.id, x: l.x, y: l.y, team: l.team, aim: l.aim })),
      events,
    };
    return encodeSnapshot(snap, this.writer);
  }

  private snapCraft(c: Craft): SnapCraft {
    const s = this.world.stats(c);
    const active = c.abilityTime > 0 ? c.activeAbility : null;
    let flags = 0;
    if (c.veil > 0) flags |= FLAG_VEIL;
    if (active === "shell") flags |= FLAG_SHELL;
    if (active === "snip" || active === "ram") flags |= FLAG_DASH;
    if (c.spawnShield > 0) flags |= FLAG_SHIELD;
    if (active === "boost") flags |= FLAG_BOOST;
    if (active === "magnet") flags |= FLAG_MAGNET;
    if (c.bot) flags |= FLAG_BOT;
    return { id: c.id, team: c.team, form: c.form, x: c.x, y: c.y, aim: c.aim, hp: c.hp / s.maxHp, links: c.links.length, flags };
  }
}

