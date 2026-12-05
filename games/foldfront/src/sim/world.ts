/**
 * The authoritative Foldfront simulation. Pure and deterministic: a seed and a sequence of inputs
 * and commands always give the same world. Steps at BALANCE.sim.stepsPerSecond.
 */
import { Rng } from "@studio/core";
import { BALANCE } from "../content/balance";
import type { AbilitySpec, FormId } from "../content/forms";
import { FORMS, childrenOf, parentOf } from "../content/forms";
import { HALF, TAU, clamp, dist2, len, wrapAngle } from "../lib/math";
import type { CraftStats } from "./craft";
import { effectiveSpeed, followChain, statsFor, stepMotion } from "./craft";
import { Grid } from "./grid";
import type { Command, Craft, Crumple, Dart, Fort, GameEvent, Input, Lotus, Phase, Scrap, TeamId } from "./types";
import { CRUMPLE_GOLD, TEAM_IDS, DART_LANCE, DART_NORMAL, DART_STREAMER, DART_SWARM, DART_TURRET, IDLE_INPUT } from "./types";

const DT = 1 / BALANCE.sim.stepsPerSecond;
const W = BALANCE.world;
const CR = BALANCE.craft;
const CH = BALANCE.chain;
const SC = BALANCE.scrap;
const CU = BALANCE.crumples;
const FO = BALANCE.forts;
const AB = BALANCE.abilities;
const TEAMS = TEAM_IDS;
const SIZES: readonly (typeof CU.sizes)[number][] = CU.sizes;
/** Network ids are 16-bit. */
const ID_LIMIT = BALANCE.sim.idLimit;

type IdKind = "craft" | "dart" | "crumple" | "scrap" | "lotus";

interface LinkRef {
  craft: Craft;
  index: number;
}

export class World {
  readonly rng: Rng;
  tick = 0;
  /** Seconds since the current match started. */
  time = 0;
  phase: Phase = "play";
  /** Seconds left in the intermission. */
  phaseLeft = 0;
  matchNumber = 1;
  winner: TeamId | -1 = -1;
  readonly crafts: Craft[] = [];
  darts: Dart[] = [];
  crumples: Crumple[] = [];
  scraps: Scrap[] = [];
  lotuses: Lotus[] = [];
  forts: Fort[] = [];
  /** Events produced since the last `drainEvents()`. */
  events: GameEvent[] = [];

  private readonly byId = new Map<number, Craft>();
  private ids: Record<IdKind, number> = { craft: 0, dart: 0, crumple: 0, scrap: 0, lotus: 0 };
  private ceasefireOver = false;
  private readonly crumpleGrid = new Grid(W.halfSize, W.cellSize);
  private readonly craftGrid = new Grid(W.halfSize, W.cellSize);
  private readonly scrapGrid = new Grid(W.halfSize, W.cellSize);
  private readonly linkGrid = new Grid(W.halfSize, W.cellSize);
  private linkRefs: LinkRef[] = [];
  private readonly statsCache = new Map<number, CraftStats>();

  constructor(seed: number | string) {
    this.rng = new Rng(seed);
    this.setupMatch();
  }

  // ───────────────────────────── public API ─────────────────────────────

  craft(id: number): Craft | undefined {
    return this.byId.get(id);
  }

  stats(c: Craft): CraftStats {
    let s = this.statsCache.get(c.id);
    if (!s) {
      s = statsFor(c.form, c.creases);
      this.statsCache.set(c.id, s);
    }
    return s;
  }

  get ceasefire(): boolean {
    return this.time < BALANCE.match.ceasefireSeconds;
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  addCraft(name: string, bot: boolean): Craft {
    const id = this.nextId("craft", (i) => this.byId.has(i));
    const team = this.smallestTeam();
    const c: Craft = {
      id,
      name,
      bot,
      team,
      form: "dart",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      aim: 0,
      hp: FORMS.dart.hp,
      alive: true,
      respawnIn: 0,
      spawnShield: 0,
      sinceHit: 0,
      lastAttacker: -1,
      wallet: 0,
      score: 0,
      kills: 0,
      creases: [0, 0, 0, 0],
      fireCd: 0,
      abilityCd: 0,
      abilityTime: 0,
      activeAbility: null,
      veil: 0,
      dashX: 0,
      dashY: 0,
      dashHits: [],
      links: [],
      bankTimer: 0,
      input: IDLE_INPUT,
      keepForm: false,
      lifeTime: 0,
    };
    this.crafts.push(c);
    this.byId.set(id, c);
    this.spawn(c);
    return c;
  }

  removeCraft(id: number): void {
    const c = this.byId.get(id);
    if (!c) return;
    if (c.alive) this.scatterChain(c, 0);
    this.byId.delete(id);
    this.statsCache.delete(id);
    const i = this.crafts.indexOf(c);
    if (i >= 0) this.crafts.splice(i, 1);
    this.lotuses = this.lotuses.filter((l) => l.owner !== id);
  }

  setInput(id: number, input: Input): void {
    const c = this.byId.get(id);
    if (c) c.input = input;
  }

  /** Apply a crew command. Returns true if it changed anything. */
  command(id: number, cmd: Command): boolean {
    const c = this.byId.get(id);
    if (!c || this.phase !== "play") return false;
    switch (cmd.type) {
      case "refold": {
        if (!c.alive || !childrenOf(c.form).includes(cmd.form)) return false;
        const cost = BALANCE.refold.costs[FORMS[cmd.form].tier - 1] ?? 0;
        if (c.wallet < cost) return false;
        const before = this.stats(c);
        const frac = c.hp / before.maxHp;
        c.wallet -= cost;
        c.form = cmd.form;
        this.statsCache.delete(c.id);
        const after = this.stats(c);
        c.hp = Math.max(frac, HALF) * after.maxHp;
        c.abilityCd = 0;
        c.abilityTime = 0;
        c.activeAbility = null;
        this.events.push({ t: "refold", craft: c.id, form: cmd.form });
        return true;
      }
      case "crease": {
        const level = c.creases[cmd.track];
        if (level >= BALANCE.creases.maxLevel) return false;
        const cost = BALANCE.creases.costs[level] ?? Infinity;
        if (c.wallet < cost) return false;
        const before = this.stats(c);
        c.wallet -= cost;
        c.creases[cmd.track] = level + 1;
        this.statsCache.delete(c.id);
        const after = this.stats(c);
        c.hp += after.maxHp - before.maxHp;
        return true;
      }
      case "keepForm": {
        if (c.alive) return false;
        c.keepForm = true;
        return true;
      }
    }
  }

  step(): void {
    this.tick++;
    if (this.phase === "intermission") {
      this.phaseLeft -= DT;
      for (const s of this.scraps) this.moveScrap(s);
      if (this.phaseLeft <= 0) this.setupMatch();
      return;
    }
    this.time += DT;
    if (!this.ceasefireOver && !this.ceasefire) {
      this.ceasefireOver = true;
      this.events.push({ t: "ceasefireEnd" });
    }
    for (const c of this.crafts) this.updateCraft(c);
    for (const d of this.darts) this.moveDart(d);
    for (const k of this.crumples) this.moveCrumple(k);
    for (const s of this.scraps) this.moveScrap(s);
    for (const l of this.lotuses) this.updateLotus(l);
    for (const f of this.forts) this.updateFort(f);
    this.buildGrids();
    this.collideDarts();
    this.collideCrafts();
    this.pickups();
    this.banking();
    this.resolveDeaths();
    this.cleanup();
    this.replenishCrumples(DT);
    this.checkMatchEnd();
  }

  // ───────────────────────────── match flow ─────────────────────────────

  private setupMatch(): void {
    this.time = 0;
    this.phase = "play";
    this.winner = -1;
    this.ceasefireOver = false;
    this.darts = [];
    this.scraps = [];
    this.lotuses = [];
    this.crumples = [];
    this.forts = TEAMS.map((team) => {
      const a = BALANCE.teams.fortAngles[team];
      const hp = FO.baseHp;
      return {
        team,
        x: Math.cos(a) * W.fortDistance,
        y: Math.sin(a) * W.fortDistance,
        hp,
        maxHp: hp,
        level: 1,
        fund: 0,
        alive: true,
        sinceHit: FO.regenDelaySeconds,
        turretAngle: 0,
        turretCds: [],
        lastAttackerTeam: -1,
      };
    });
    while (this.crumples.length < CU.target) this.spawnCrumple();
    // Balanced teams: humans first (spread evenly), then bots.
    const order = [...this.crafts.filter((c) => !c.bot), ...this.crafts.filter((c) => c.bot)];
    order.forEach((c, i) => {
      c.team = TEAMS[i % TEAMS.length] ?? 0;
      c.form = "dart";
      c.wallet = 0;
      c.score = 0;
      c.kills = 0;
      c.creases = [0, 0, 0, 0];
      c.links = [];
      c.keepForm = false;
      this.statsCache.delete(c.id);
      this.spawn(c);
    });
    if (this.tick > 0) {
      this.matchNumber++;
      this.events.push({ t: "matchStart" });
    }
  }

  private checkMatchEnd(): void {
    const alive = this.forts.filter((f) => f.alive);
    let winner: TeamId | -1 = -1;
    if (alive.length <= 1) winner = alive[0]?.team ?? 0;
    else if (this.time >= BALANCE.match.durationSeconds) {
      let best = alive[0] as Fort;
      for (const f of alive) {
        const r = f.hp / f.maxHp;
        const b = best.hp / best.maxHp;
        if (r > b || (r === b && f.fund > best.fund)) best = f;
      }
      winner = best.team;
    }
    if (winner === -1) return;
    this.winner = winner;
    this.phase = "intermission";
    this.phaseLeft = BALANCE.match.intermissionSeconds;
    this.darts = [];
    this.events.push({ t: "matchEnd", winner });
  }

  private smallestTeam(): TeamId {
    const alive = this.forts.filter((f) => f.alive).map((f) => f.team);
    const pool = alive.length > 0 ? alive : TEAMS;
    // Fewest crews first; on a tie, fewest humans (so players spread across teams).
    let best = pool[0] ?? 0;
    let bestCount = Infinity;
    let bestHumans = Infinity;
    for (const t of pool) {
      const n = this.crafts.filter((c) => c.team === t).length;
      const h = this.crafts.filter((c) => c.team === t && !c.bot).length;
      if (n < bestCount || (n === bestCount && h < bestHumans)) {
        best = t;
        bestCount = n;
        bestHumans = h;
      }
    }
    return best;
  }

  // ───────────────────────────── crafts ─────────────────────────────

  private spawn(c: Craft): void {
    const f = this.forts[c.team] as Fort;
    const a = this.rng.range(0, TAU);
    const r = this.rng.range(0, FO.dockRadius * HALF);
    c.x = f.x + Math.cos(a) * r;
    c.y = f.y + Math.sin(a) * r;
    c.vx = 0;
    c.vy = 0;
    c.aim = Math.atan2(-f.y, -f.x);
    c.alive = true;
    c.hp = this.stats(c).maxHp;
    c.spawnShield = CR.spawnShieldSeconds;
    c.sinceHit = CR.regenDelaySeconds;
    c.fireCd = 0;
    c.abilityCd = 0;
    c.abilityTime = 0;
    c.activeAbility = null;
    c.veil = 0;
    c.links = [];
    c.lifeTime = 0;
    c.lastAttacker = -1;
  }

  private updateCraft(c: Craft): void {
    if (!c.alive) {
      c.respawnIn -= DT;
      if (c.respawnIn <= 0) {
        if (!c.keepForm) {
          const lost = FORMS[c.form].tier;
          const parent = parentOf(c.form);
          if (parent !== c.form) c.wallet += Math.floor((BALANCE.refold.costs[lost - 1] ?? 0) * CR.unfoldRefund);
          c.form = parent;
        }
        c.keepForm = false;
        this.statsCache.delete(c.id);
        this.spawn(c);
      }
      return;
    }
    const s = this.stats(c);
    const inp = c.input;
    c.lifeTime += DT;
    c.spawnShield = Math.max(0, c.spawnShield - DT);
    c.sinceHit += DT;
    c.fireCd -= DT;
    c.abilityCd = Math.max(0, c.abilityCd - DT);
    if (c.veil > 0) c.veil = Math.max(0, c.veil - DT);
    if (c.hp > 0 && c.sinceHit > CR.regenDelaySeconds) c.hp = Math.min(s.maxHp, c.hp + s.regen * DT);
    c.aim = wrapAngle(inp.aim);

    if (inp.ability && c.abilityCd <= 0) this.activateAbility(c, s.ability);
    if (c.abilityTime > 0) {
      c.abilityTime -= DT;
      this.tickAbility(c, s.ability);
      if (c.abilityTime <= 0) this.endAbility(c, s.ability);
    }

    const dashing = c.abilityTime > 0 && (c.activeAbility === "snip" || c.activeAbility === "ram");
    const boosting = c.abilityTime > 0 && c.activeAbility === "boost";
    const ab = s.ability;
    stepMotion(
      c,
      inp.mx,
      inp.my,
      {
        speed: effectiveSpeed(s, c.links.length),
        accel: s.accel,
        dashX: c.dashX,
        dashY: c.dashY,
        dashMult: dashing && (ab.kind === "snip" || ab.kind === "ram") ? ab.speedMult : 0,
        boost: boosting && ab.kind === "boost" ? ab.speedMult : 1,
      },
      DT,
    );
    if (inp.fire && c.fireCd <= 0) this.fire(c, s);
    followChain(c.links, c.x, c.y, s.radius);
  }

  private fire(c: Craft, s: CraftStats): void {
    const wp = s.weapon;
    const volley = c.abilityTime > 0 && s.ability.kind === "volley" ? s.ability.rateMult : 1;
    c.fireCd = wp.reload / (s.rateMult * volley);
    c.veil = 0;
    const dmg = wp.damage * s.damageMult;
    const n = wp.count;
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) - HALF : 0;
      const a = c.aim + t * wp.spread;
      const off = t * wp.parallel * (n - 1);
      const px = c.x + Math.cos(c.aim) * s.radius - Math.sin(c.aim) * off;
      const py = c.y + Math.sin(c.aim) * s.radius + Math.cos(c.aim) * off;
      this.addDart(c.id, c.team, px, py, a, wp.speed, wp.life, dmg, wp.radius, wp.pierce, wp.homing, DART_NORMAL);
    }
    for (let i = 0; i < wp.rear; i++) {
      const a = c.aim + Math.PI;
      this.addDart(c.id, c.team, c.x, c.y, a, wp.speed, wp.life, dmg, wp.radius, wp.pierce, 0, DART_NORMAL);
    }
  }

  private addDart(
    owner: number,
    team: TeamId,
    x: number,
    y: number,
    angle: number,
    speed: number,
    life: number,
    damage: number,
    radius: number,
    pierce: number,
    homing: number,
    kind: number,
  ): void {
    if (this.darts.length >= BALANCE.darts.max) return;
    this.darts.push({
      id: this.nextId("dart"),
      owner,
      team,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life,
      damage,
      radius,
      pierce,
      homing,
      kind,
      hits: [],
    });
  }

  private activateAbility(c: Craft, ab: AbilitySpec): void {
    c.abilityCd = ab.cooldown;
    this.events.push({ t: "ability", craft: c.id, kind: ab.kind });
    const ax = Math.cos(c.aim);
    const ay = Math.sin(c.aim);
    switch (ab.kind) {
      case "boost":
      case "magnet":
      case "volley":
      case "shell":
      case "streamer":
        c.abilityTime = ab.duration;
        c.activeAbility = ab.kind;
        break;
      case "veil":
        c.veil = ab.duration;
        break;
      case "snip":
      case "ram":
        c.abilityTime = ab.duration;
        c.activeAbility = ab.kind;
        c.dashX = ax;
        c.dashY = ay;
        c.dashHits = [];
        break;
      case "leap": {
        const lim = W.halfSize - W.edgeMargin;
        c.x = clamp(c.x + ax * ab.distance, -lim, lim);
        c.y = clamp(c.y + ay * ab.distance, -lim, lim);
        break;
      }
      case "lance": {
        const s = this.stats(c);
        this.addDart(c.id, c.team, c.x, c.y, c.aim, ab.speed, ab.life, ab.damage * s.damageMult, AB.lanceRadius, ab.pierce, 0, DART_LANCE);
        break;
      }
      case "glow": {
        const r2 = ab.radius * ab.radius;
        for (const o of this.crafts) {
          if (!o.alive || o.team !== c.team || dist2(o.x, o.y, c.x, c.y) > r2) continue;
          const m = this.stats(o).maxHp;
          o.hp = Math.min(m, o.hp + m * ab.healFraction);
        }
        break;
      }
      case "bloom": {
        const mine = this.lotuses.filter((l) => l.owner === c.id);
        if (mine.length >= AB.lotusMax) {
          const oldest = mine[0];
          this.lotuses = this.lotuses.filter((l) => l !== oldest);
        }
        this.lotuses.push({
          id: this.nextId("lotus"),
          owner: c.id,
          team: c.team,
          x: c.x,
          y: c.y,
          life: AB.lotusLife,
          hp: AB.lotusHp,
          cd: 0,
          aim: c.aim,
        });
        break;
      }
      case "swarm": {
        const s = this.stats(c);
        for (let i = 0; i < ab.count; i++) {
          const t = ab.count > 1 ? i / (ab.count - 1) - HALF : 0;
          this.addDart(c.id, c.team, c.x, c.y, c.aim + t * AB.swarmSpread, AB.swarmSpeed, AB.swarmLife, ab.damage * s.damageMult, FORMS[c.form].weapon.radius, 0, AB.swarmHoming, DART_SWARM);
        }
        break;
      }
    }
  }

  private tickAbility(c: Craft, ab: AbilitySpec): void {
    if (ab.kind === "streamer") {
      const s = this.stats(c);
      for (let i = 0; i < ab.perStep; i++) {
        const a = c.aim + this.rng.range(-ab.spread, ab.spread) * HALF;
        this.addDart(c.id, c.team, c.x, c.y, a, AB.streamerSpeed, AB.streamerLife, ab.damage * s.damageMult, FORMS[c.form].weapon.radius, 0, 0, DART_STREAMER);
      }
    }
  }

  private endAbility(c: Craft, ab: AbilitySpec): void {
    c.abilityTime = 0;
    c.activeAbility = null;
    if (ab.kind === "snip" && ab.veilAfter > 0) c.veil = ab.veilAfter;
    if (ab.kind === "snip" || ab.kind === "ram") {
      const s = this.stats(c);
      c.vx = c.dashX * s.speed;
      c.vy = c.dashY * s.speed;
    }
  }

  /** Damage a craft. Returns the damage actually dealt. */
  private damageCraft(c: Craft, amount: number, attacker: number): number {
    if (!c.alive || c.spawnShield > 0) return 0;
    let a = amount;
    const ab = FORMS[c.form].ability;
    if (c.abilityTime > 0 && c.activeAbility === "shell" && ab.kind === "shell") a *= 1 - ab.reduction;
    c.hp -= a;
    c.sinceHit = 0;
    if (attacker >= 0) c.lastAttacker = attacker;
    return a;
  }

  private resolveDeaths(): void {
    for (const c of this.crafts) {
      if (!c.alive || c.hp > 0) continue;
      const tier = FORMS[c.form].tier;
      c.alive = false;
      c.respawnIn = CR.respawnSeconds;
      this.scatterChain(c, 0);
      const extra = CR.unfoldScraps[tier - 1] ?? 0;
      for (let i = 0; i < extra; i++) this.scatterScrap(c.x, c.y, false, c.id);
      const killer = this.byId.get(c.lastAttacker);
      if (killer && killer.team !== c.team) {
        const bounty = CR.killBounty[tier - 1] ?? 0;
        killer.wallet += bounty;
        killer.score += bounty;
        killer.kills++;
      }
      this.events.push({ t: "unfold", victim: c.id, killer: killer ? killer.id : -1, x: c.x, y: c.y });
    }
  }

  // ───────────────────────────── chain and scraps ─────────────────────────────

  /** Scatter links from `index` to the end of the chain as loose scraps. */
  private scatterChain(c: Craft, index: number): void {
    const cut = c.links.splice(index);
    for (const l of cut) this.scatterScrap(l.x, l.y, l.gold, c.id);
  }

  private scatterScrap(x: number, y: number, gold: boolean, dropper: number): void {
    const a = this.rng.range(0, TAU);
    const sp = this.rng.range(HALF, 1) * CH.scatterSpeed;
    this.addScrap(x, y, Math.cos(a) * sp, Math.sin(a) * sp, gold, dropper);
  }

  private addScrap(x: number, y: number, vx: number, vy: number, gold: boolean, dropper: number): void {
    if (this.scraps.length >= SC.max) return;
    this.scraps.push({
      id: this.nextId("scrap"),
      x,
      y,
      vx,
      vy,
      life: SC.lifeSeconds,
      gold,
      dropper,
      lock: dropper >= 0 ? SC.dropperLockSeconds : 0,
    });
  }

  private moveScrap(s: Scrap): void {
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    const keep = Math.pow(SC.friction, DT);
    s.vx *= keep;
    s.vy *= keep;
    s.life -= DT;
    s.lock = Math.max(0, s.lock - DT);
    const lim = W.halfSize;
    s.x = clamp(s.x, -lim, lim);
    s.y = clamp(s.y, -lim, lim);
  }

  private snip(c: Craft, index: number, by: number): void {
    if (index >= c.links.length) return;
    this.scatterChain(c, index);
    this.events.push({ t: "snip", craft: c.id, index, by });
  }

  private pickups(): void {
    for (const c of this.crafts) {
      if (!c.alive) continue;
      const s = this.stats(c);
      const ab = s.ability;
      const magnet = c.abilityTime > 0 && c.activeAbility === "magnet" && ab.kind === "magnet" ? ab.radius : 0;
      const reach = s.radius + CR.pickupReach;
      const q = Math.max(reach, magnet);
      this.scrapGrid.query(c.x, c.y, q, (i) => {
        const sc = this.scraps[i];
        if (!sc || sc.life <= 0) return;
        if (sc.lock > 0 && sc.dropper === c.id) return;
        const d2 = dist2(sc.x, sc.y, c.x, c.y);
        if (c.links.length >= s.chainCap) return;
        if (d2 <= reach * reach) {
          const tail = c.links[c.links.length - 1];
          c.links.push({ x: tail ? tail.x : c.x, y: tail ? tail.y : c.y, gold: sc.gold });
          sc.life = 0;
          this.events.push({ t: "pickup", craft: c.id, gold: sc.gold });
        } else if (magnet > 0 && d2 <= magnet * magnet) {
          const d = Math.sqrt(d2);
          sc.vx = ((c.x - sc.x) / d) * AB.magnetPull;
          sc.vy = ((c.y - sc.y) / d) * AB.magnetPull;
        }
      });
    }
  }

  private banking(): void {
    const r2 = FO.dockRadius * FO.dockRadius;
    for (const c of this.crafts) {
      if (!c.alive || c.links.length === 0) {
        c.bankTimer = 0;
        continue;
      }
      const f = this.forts[c.team];
      if (!f || !f.alive || dist2(c.x, c.y, f.x, f.y) > r2) {
        c.bankTimer = 0;
        continue;
      }
      c.bankTimer -= DT;
      let value = 0;
      while (c.bankTimer <= 0 && c.links.length > 0) {
        const l = c.links.shift() as (typeof c.links)[number];
        value += l.gold ? CH.goldValue : 1;
        c.bankTimer += CH.bankInterval;
      }
      if (value > 0) {
        c.wallet += value;
        c.score += value;
        this.addFund(f, value);
        this.events.push({ t: "bank", craft: c.id, value });
      }
    }
  }

  private addFund(f: Fort, value: number): void {
    f.fund += value;
    let level = 1;
    FO.levelFund.forEach((need, i) => {
      if (f.fund >= need) level = i + 1;
    });
    if (level > f.level) {
      const oldMax = f.maxHp;
      f.level = level;
      f.maxHp = FO.baseHp + FO.hpPerLevel * (level - 1);
      f.hp += f.maxHp - oldMax;
      this.events.push({ t: "fortLevel", team: f.team, level });
    }
  }

  // ───────────────────────────── darts ─────────────────────────────

  private moveDart(d: Dart): void {
    if (d.homing > 0) {
      let best: Craft | null = null;
      let bestD = AB.homingRange * AB.homingRange;
      for (const c of this.crafts) {
        if (!c.alive || c.team === d.team || c.veil > 0) continue;
        const dd = dist2(c.x, c.y, d.x, d.y);
        if (dd < bestD) {
          bestD = dd;
          best = c;
        }
      }
      if (best) {
        const sp = len(d.vx, d.vy);
        const cur = Math.atan2(d.vy, d.vx);
        const want = Math.atan2(best.y - d.y, best.x - d.x);
        const turn = clamp(wrapAngle(want - cur), -d.homing * DT, d.homing * DT);
        d.vx = Math.cos(cur + turn) * sp;
        d.vy = Math.sin(cur + turn) * sp;
      }
    }
    d.x += d.vx * DT;
    d.y += d.vy * DT;
    d.life -= DT;
  }

  private collideDarts(): void {
    const ceasefire = this.ceasefire;
    for (const d of this.darts) {
      if (d.life <= 0) continue;
      // Crumples.
      this.crumpleGrid.query(d.x, d.y, d.radius + CU.sizes[2].radius, (i) => {
        const k = this.crumples[i];
        if (!k || k.hp <= 0 || d.life <= 0 || d.hits.includes(-k.id - 1)) return;
        const r = (CU.sizes[k.size]?.radius ?? 0) + d.radius;
        if (dist2(k.x, k.y, d.x, d.y) > r * r) return;
        k.hp -= d.damage * BALANCE.darts.crumpleMultiplier;
        k.lastHitBy = d.owner;
        this.events.push({ t: "hit", x: d.x, y: d.y, what: "crumple" });
        if (k.hp <= 0) this.breakCrumple(k);
        this.consume(d, -k.id - 1);
      });
      if (d.life <= 0) continue;
      // Crafts.
      this.craftGrid.query(d.x, d.y, d.radius + W.cellSize, (i) => {
        const c = this.crafts[i];
        if (!c || !c.alive || c.team === d.team || d.life <= 0 || d.hits.includes(c.id)) return;
        const r = this.stats(c).radius + d.radius;
        if (dist2(c.x, c.y, d.x, d.y) > r * r) return;
        if (this.damageCraft(c, d.damage, d.owner) > 0) this.events.push({ t: "hit", x: d.x, y: d.y, what: "craft" });
        this.consume(d, c.id);
      });
      if (d.life <= 0) continue;
      // Chains: a dart snips the first enemy link it touches.
      this.linkGrid.query(d.x, d.y, d.radius + CH.linkRadius, (i) => {
        const ref = this.linkRefs[i];
        if (!ref || d.life <= 0 || ref.craft.team === d.team || !ref.craft.alive) return;
        const l = ref.craft.links[ref.index];
        if (!l) return;
        const r = d.radius + CH.linkRadius;
        if (dist2(l.x, l.y, d.x, d.y) > r * r) return;
        this.events.push({ t: "hit", x: d.x, y: d.y, what: "link" });
        this.snip(ref.craft, ref.index, d.owner);
        d.life = 0;
      });
      if (d.life <= 0) continue;
      // Lotuses.
      for (const l of this.lotuses) {
        if (l.team === d.team || l.hp <= 0 || d.life <= 0) continue;
        const r = AB.lotusRadius + d.radius;
        if (dist2(l.x, l.y, d.x, d.y) > r * r) continue;
        l.hp -= d.damage;
        this.events.push({ t: "hit", x: d.x, y: d.y, what: "lotus" });
        d.life = 0;
      }
      if (d.life <= 0) continue;
      // Forts.
      for (const f of this.forts) {
        if (!f.alive || f.team === d.team || d.life <= 0) continue;
        const r = FO.heartRadius + d.radius;
        if (dist2(f.x, f.y, d.x, d.y) > r * r) continue;
        if (!ceasefire) this.damageFort(f, d.damage * BALANCE.darts.fortMultiplier, d.team, d.owner);
        this.events.push({ t: "hit", x: d.x, y: d.y, what: "fort" });
        d.life = 0;
      }
    }
  }

  private consume(d: Dart, hitId: number): void {
    if (d.pierce > 0) {
      d.pierce--;
      d.hits.push(hitId);
    } else d.life = 0;
  }

  // ───────────────────────────── crumples ─────────────────────────────

  private spawnCrumple(): void {
    const lim = W.halfSize - W.edgeMargin;
    let x = 0;
    let y = 0;
    let centre: boolean;
    for (;;) {
      centre = this.rng.chance(CU.centreBias);
      if (centre) {
        const a = this.rng.range(0, TAU);
        const r = Math.sqrt(this.rng.next()) * W.centreZoneRadius;
        x = Math.cos(a) * r;
        y = Math.sin(a) * r;
      } else {
        x = this.rng.range(-lim, lim);
        y = this.rng.range(-lim, lim);
      }
      const clear = this.forts.every((f) => dist2(f.x, f.y, x, y) > CU.fortClearance * CU.fortClearance);
      if (clear) break;
    }
    const golds = this.crumples.filter((k) => k.size === CRUMPLE_GOLD).length;
    const size =
      centre && golds < CU.maxGold && this.rng.chance(CU.goldChance)
        ? CRUMPLE_GOLD
        : this.rng.weighted(CU.spawnWeights.map((w, i) => [i, w] as const));
    this.addCrumple(x, y, size);
  }

  private addCrumple(x: number, y: number, size: number): Crumple {
    const a = this.rng.range(0, TAU);
    const sp = this.rng.range(CU.speedMin, CU.speedMax);
    const k: Crumple = {
      id: this.nextId("crumple"),
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      rot: this.rng.range(0, TAU),
      spin: this.rng.range(-CU.spinMax, CU.spinMax),
      size,
      hp: CU.sizes[size]?.hp ?? 1,
      lastHitBy: -1,
    };
    this.crumples.push(k);
    return k;
  }

  private moveCrumple(k: Crumple): void {
    k.x += k.vx * DT;
    k.y += k.vy * DT;
    k.rot += k.spin * DT;
    const lim = W.halfSize - (CU.sizes[k.size]?.radius ?? 0);
    if ((k.x > lim && k.vx > 0) || (k.x < -lim && k.vx < 0)) k.vx = -k.vx;
    if ((k.y > lim && k.vy > 0) || (k.y < -lim && k.vy < 0)) k.vy = -k.vy;
  }

  private breakCrumple(k: Crumple): void {
    const spec = CU.sizes[k.size];
    if (!spec) return;
    this.events.push({ t: "break", x: k.x, y: k.y, size: k.size });
    for (let i = 0; i < spec.scraps; i++) this.scatterScrap(k.x, k.y, false, -1);
    for (let i = 0; i < spec.gold; i++) this.scatterScrap(k.x, k.y, true, -1);
    const child = SIZES[spec.splitInto];
    if (child) {
      for (let i = 0; i < spec.splitCount; i++) {
        const a = this.rng.range(0, TAU);
        const c = this.addCrumple(k.x + Math.cos(a) * child.radius, k.y + Math.sin(a) * child.radius, spec.splitInto);
        c.vx += Math.cos(a) * CU.speedMax;
        c.vy += Math.sin(a) * CU.speedMax;
      }
    }
  }

  private crumpleBudget = 0;
  private replenishCrumples(dt: number): void {
    if (this.crumples.length >= CU.target) return;
    this.crumpleBudget += CU.respawnPerSecond * dt;
    while (this.crumpleBudget >= 1 && this.crumples.length < CU.target) {
      this.crumpleBudget -= 1;
      this.spawnCrumple();
    }
  }

  // ───────────────────────────── forts and lotuses ─────────────────────────────

  private updateFort(f: Fort): void {
    if (!f.alive) return;
    f.sinceHit += DT;
    if (f.sinceHit > FO.regenDelaySeconds && this.time < FO.regenEndsAtSeconds) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * FO.regenFractionPerSecond * DT);
    f.turretAngle += FO.turretSpin * DT;
    const n = FO.baseTurrets + f.level - 1;
    while (f.turretCds.length < n) f.turretCds.push(0);
    const range2 = FO.turretRange * FO.turretRange;
    for (let i = 0; i < n; i++) {
      const cd = (f.turretCds[i] ?? 0) - DT;
      f.turretCds[i] = cd;
      if (cd > 0) continue;
      const a = f.turretAngle + (i / n) * TAU;
      const tx = f.x + Math.cos(a) * FO.turretOrbit;
      const ty = f.y + Math.sin(a) * FO.turretOrbit;
      const target = this.nearestEnemy(tx, ty, f.team, range2);
      if (!target) continue;
      f.turretCds[i] = FO.turretReload;
      const dmg = FO.turretBaseDamage + FO.turretDamagePerLevel * (f.level - 1);
      const ang = this.leadAngle(tx, ty, target, FO.turretDartSpeed);
      this.addDart(-1, f.team, tx, ty, ang, FO.turretDartSpeed, FO.turretDartLife, dmg, AB.turretDartRadius, 0, 0, DART_TURRET);
    }
  }

  private updateLotus(l: Lotus): void {
    l.life -= DT;
    l.cd -= DT;
    if (l.cd > 0) return;
    const t = this.nearestEnemy(l.x, l.y, l.team, AB.lotusRange * AB.lotusRange);
    if (!t) return;
    l.cd = AB.lotusReload;
    l.aim = this.leadAngle(l.x, l.y, t, FO.turretDartSpeed);
    this.addDart(l.owner, l.team, l.x, l.y, l.aim, FO.turretDartSpeed, FO.turretDartLife, AB.lotusDamage, AB.turretDartRadius, 0, 0, DART_TURRET);
  }

  private nearestEnemy(x: number, y: number, team: TeamId, range2: number): Craft | null {
    let best: Craft | null = null;
    let bestD = range2;
    for (const c of this.crafts) {
      if (!c.alive || c.team === team || c.veil > 0) continue;
      const d = dist2(c.x, c.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  /** Aim angle that leads a moving target. */
  leadAngle(x: number, y: number, t: { x: number; y: number; vx: number; vy: number }, speed: number): number {
    const d = Math.sqrt(dist2(x, y, t.x, t.y));
    const time = d / speed;
    return Math.atan2(t.y + t.vy * time - y, t.x + t.vx * time - x);
  }

  private damageFort(f: Fort, amount: number, team: TeamId, attacker: number): void {
    f.hp -= amount;
    f.sinceHit = 0;
    f.lastAttackerTeam = team;
    const a = this.byId.get(attacker);
    if (a) a.score += amount * BALANCE.scoring.fortDamage;
    if (f.hp <= 0) this.fortDown(f);
  }

  private fortDown(f: Fort): void {
    f.alive = false;
    f.hp = 0;
    let by: TeamId = f.lastAttackerTeam === -1 ? f.team : f.lastAttackerTeam;
    if (by === f.team || !this.forts[by]?.alive) by = this.smallestTeam();
    this.lotuses = this.lotuses.filter((l) => l.team !== f.team);
    for (const c of this.crafts) {
      if (c.team !== f.team) continue;
      if (c.alive) this.scatterChain(c, 0);
      c.team = by;
      c.alive = false;
      c.respawnIn = CR.respawnSeconds;
      c.keepForm = true;
    }
    this.events.push({ t: "fortDown", team: f.team, by });
  }

  // ───────────────────────────── craft contacts ─────────────────────────────

  private buildGrids(): void {
    this.crumpleGrid.clear();
    this.crumples.forEach((k, i) => this.crumpleGrid.insert(i, k.x, k.y));
    this.craftGrid.clear();
    this.crafts.forEach((c, i) => {
      if (c.alive) this.craftGrid.insert(i, c.x, c.y);
    });
    this.scrapGrid.clear();
    this.scraps.forEach((s, i) => this.scrapGrid.insert(i, s.x, s.y));
    this.linkGrid.clear();
    this.linkRefs = [];
    for (const c of this.crafts) {
      if (!c.alive) continue;
      c.links.forEach((l, index) => {
        this.linkGrid.insert(this.linkRefs.length, l.x, l.y);
        this.linkRefs.push({ craft: c, index });
      });
    }
  }

  private collideCrafts(): void {
    const big = CU.sizes[2].radius;
    for (const c of this.crafts) {
      if (!c.alive) continue;
      const s = this.stats(c);
      // Crumples push crafts out and scuff them.
      this.crumpleGrid.query(c.x, c.y, s.radius + big, (i) => {
        const k = this.crumples[i];
        if (!k || k.hp <= 0) return;
        const r = (CU.sizes[k.size]?.radius ?? 0) + s.radius;
        const d2 = dist2(c.x, c.y, k.x, k.y);
        if (d2 >= r * r || d2 === 0) return;
        const d = Math.sqrt(d2);
        const nx = (c.x - k.x) / d;
        const ny = (c.y - k.y) / d;
        c.x = k.x + nx * r;
        c.y = k.y + ny * r;
        c.vx += nx * CR.crumplePush * DT;
        c.vy += ny * CR.crumplePush * DT;
        const dashing = c.abilityTime > 0 && (c.activeAbility === "ram" || c.activeAbility === "snip");
        if (dashing) {
          k.hp -= AB.snipDamage;
          if (k.hp <= 0) this.breakCrumple(k);
        } else this.damageCraft(c, CR.crumpleContactDps * DT, -1);
      });
      // Crafts nudge each other apart.
      this.craftGrid.query(c.x, c.y, s.radius + W.cellSize, (i) => {
        const o = this.crafts[i];
        if (!o || o === c || !o.alive || o.id < c.id) return;
        const r = s.radius + this.stats(o).radius;
        const d2 = dist2(c.x, c.y, o.x, o.y);
        if (d2 >= r * r || d2 === 0) return;
        const d = Math.sqrt(d2);
        const push = (r - d) * HALF;
        const nx = (c.x - o.x) / d;
        const ny = (c.y - o.y) / d;
        c.x += nx * push;
        c.y += ny * push;
        o.x -= nx * push;
        o.y -= ny * push;
        c.vx += nx * CR.craftPush * DT;
        c.vy += ny * CR.craftPush * DT;
        o.vx -= nx * CR.craftPush * DT;
        o.vy -= ny * CR.craftPush * DT;
      });
      if (c.abilityTime > 0 && (c.activeAbility === "snip" || c.activeAbility === "ram")) this.dashContacts(c, s);
    }
  }

  private dashContacts(c: Craft, s: CraftStats): void {
    const snip = c.activeAbility === "snip";
    const dmg = snip ? AB.snipDamage : AB.ramCraftDamage;
    this.craftGrid.query(c.x, c.y, s.radius + W.cellSize, (i) => {
      const o = this.crafts[i];
      if (!o || !o.alive || o.team === c.team || c.dashHits.includes(o.id)) return;
      const r = s.radius + this.stats(o).radius;
      if (dist2(c.x, c.y, o.x, o.y) > r * r) return;
      c.dashHits.push(o.id);
      this.damageCraft(o, dmg * s.damageMult, c.id);
      o.vx += c.dashX * AB.dashPush;
      o.vy += c.dashY * AB.dashPush;
      this.events.push({ t: "hit", x: o.x, y: o.y, what: "craft" });
    });
    if (snip) {
      const reach = s.radius + CH.linkRadius;
      let target: LinkRef | null = null;
      this.linkGrid.query(c.x, c.y, reach, (i) => {
        const ref = this.linkRefs[i];
        if (!ref || ref.craft.team === c.team || !ref.craft.alive) return;
        const l = ref.craft.links[ref.index];
        if (!l || dist2(l.x, l.y, c.x, c.y) > reach * reach) return;
        if (!target || (ref.craft === target.craft && ref.index < target.index)) target = ref;
      });
      const t = target as LinkRef | null;
      if (t && t.index < t.craft.links.length) {
        this.snip(t.craft, t.index, c.id);
        this.buildGrids();
      }
    } else {
      for (const f of this.forts) {
        const mark = -1 - f.team;
        if (!f.alive || f.team === c.team || c.dashHits.includes(mark)) continue;
        const r = FO.heartRadius + s.radius;
        if (dist2(c.x, c.y, f.x, f.y) > r * r) continue;
        c.dashHits.push(mark);
        if (!this.ceasefire) this.damageFort(f, AB.ramFortDamage, c.team, c.id);
        this.events.push({ t: "hit", x: c.x, y: c.y, what: "fort" });
      }
    }
  }

  // ───────────────────────────── housekeeping ─────────────────────────────

  private cleanup(): void {
    this.darts = this.darts.filter((d) => d.life > 0);
    this.scraps = this.scraps.filter((s) => s.life > 0);
    this.crumples = this.crumples.filter((k) => k.hp > 0);
    this.lotuses = this.lotuses.filter((l) => l.life > 0 && l.hp > 0);
  }

  private nextId(kind: IdKind, taken?: (id: number) => boolean): number {
    for (;;) {
      const id = (this.ids[kind] + 1) % ID_LIMIT;
      this.ids[kind] = id;
      if (!taken || !taken(id)) return id;
    }
  }
}

export { DT as STEP_SECONDS };
export type { FormId };
