import { BALANCE } from "../content/balance";
import { BUILD_MENU, BUILDINGS } from "../content/buildings";
import { ISLANDS, THIMBLE } from "../content/islands";
import { QUESTS } from "../content/quests";
import { UPGRADES, modsFor } from "../content/upgrades";
import type { Sound } from "../audio/synth";
import type { MetaSave, RippleSave, RunSave } from "../platform/save-schema";
import { placeProblem, suggestSite, type PlaceProblem } from "../sim/commands";
import { parseIsland, type Island } from "../sim/island";
import { legacy, type Legacy } from "../sim/legacy";
import { activeQuests, fadedQuests, questProgress, type QuestDef, type QuestProgress } from "../sim/quests";
import { Sim } from "../sim/sim";
import { people, yearOf } from "../sim/state";
import type { Building, BuildingKind, Resource, SimEvent } from "../sim/types";
import { buildingAt, buildingStatus, floodTiles, storage, type BuildingStatus } from "../sim/world";
import { Store } from "./store";

export interface Toast {
  readonly id: number;
  readonly key: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly tone: "good" | "bad" | "info";
}

export interface Pop {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly kind: Resource | "heart" | "built";
}

export interface BuildOption {
  readonly kind: BuildingKind;
  readonly problem: PlaceProblem | null;
  readonly hinted: boolean;
}

export type Menu =
  | null
  | { readonly kind: "build"; readonly tile: number; readonly x: number; readonly y: number; readonly options: readonly BuildOption[] }
  | {
      readonly kind: "info";
      readonly tile: number;
      readonly x: number;
      readonly y: number;
      readonly building: Building;
      readonly status: BuildingStatus;
      readonly workers: number;
      readonly residents: number;
    };

export interface Letter {
  readonly def: QuestDef;
  readonly progress: QuestProgress;
}

export interface Mark {
  readonly year: number;
  readonly kind: "flood" | "winter";
  /** Within foresight (known), or only a rumour. */
  readonly known: boolean;
  /** For floods already past: buildings lost. */
  readonly losses?: number;
}

export interface Badge {
  readonly tile: number;
  readonly x: number;
  readonly y: number;
  readonly status: BuildingStatus;
}

export interface EndView {
  readonly legacy: Legacy;
  readonly year: number;
  readonly reason: "finished" | "collapse";
  readonly best: boolean;
}

/** Everything the HUD draws, refreshed about ten times a second. */
export interface GameView {
  readonly year: number;
  readonly yearFraction: number;
  readonly era: number;
  readonly resources: Readonly<Record<Resource, number>>;
  readonly storage: number;
  readonly people: number;
  readonly idle: number;
  /** Beds in finished houses, and how many are taken. */
  readonly beds: number;
  readonly happiness: number;
  readonly charges: number;
  readonly speed: number;
  readonly menu: Menu;
  readonly hint: { readonly tile: number; readonly building: BuildingKind } | null;
  readonly letters: readonly Letter[];
  readonly faded: readonly QuestDef[];
  readonly winter: { readonly food: number; readonly wood: number; readonly harsh: boolean };
  readonly marks: readonly Mark[];
  readonly foresight: number;
  readonly badges: readonly Badge[];
  readonly toasts: readonly Toast[];
  readonly pops: readonly Pop[];
  readonly banner: { readonly era: number } | null;
  readonly rewindOpen: boolean;
  readonly rewindTargets: readonly { readonly years: number; readonly year: number }[];
  /** Rewinding (for the sepia flash), and whether the player should consider it (pulse). */
  readonly rewinding: boolean;
  readonly rewindNudge: boolean;
  readonly end: EndView | null;
  readonly shopOpen: boolean;
  readonly meta: MetaSave;
  readonly muted: boolean;
}

export interface GameHooks {
  /** Screen point of a tile (null without a scene). */
  tilePoint(tile: number): { x: number; y: number } | null;
  play(sound: Sound, volume?: number): void;
  save(data: RippleSave): void;
  celebrate(): void;
  setMuted(muted: boolean): void;
  /** The run ended or a new one began (for the platform's gameplay start/stop). */
  playing(active: boolean): void;
}

const PUBLISH_SECONDS = 0.1;
const TOAST_SECONDS = 4.5;
const POP_SECONDS = 1.3;
const BANNER_SECONDS = 4;
const REWIND_FLASH_SECONDS = 1.3;
const REWIND_NUDGE_SECONDS = 12;
const MAX_STEPS_PER_FRAME = 40;
const MAX_TOASTS = 4;
const MAX_POPS = 24;
const SEED_RANGE = 1_000_000;
const TUTORIAL_LETTERS = 3;
const DEFAULT_SPEED = 1;
const FLOOD_WARNING_YEARS = 2;
const FLOOD_GLOW = 1;

/**
 * The game controller: owns the run (a Sim), turns real time into sim steps at the chosen speed,
 * turns sim events into sounds, toasts and number pops, and handles every player action.
 */
export class Game {
  readonly view: Store<GameView>;
  sim: Sim;
  island: Island;
  meta: MetaSave;
  seed: number;
  menu: Menu = null;
  speed = DEFAULT_SPEED;
  alpha = 0;
  private acc = 0;
  private clock = 0;
  private lastPublish = -1;
  private nextId = 1;
  private toasts: (Toast & { until: number })[] = [];
  private pops: (Pop & { until: number })[] = [];
  private banner: { era: number; until: number } | null = null;
  private rewindUntil = 0;
  private nudgeUntil = 0;
  private rewindOpen = false;
  private shopOpen = false;
  private end: EndView | null = null;
  private hintCache = { key: "", tile: -1 };
  private glowCache: { key: string; glow: Float32Array | null } = { key: "", glow: null };

  constructor(
    save: RippleSave,
    private readonly hooks: GameHooks,
  ) {
    this.meta = save.meta;
    const run = save.run;
    const islandDef = (run && ISLANDS[run.island]) || THIMBLE;
    this.island = parseIsland(islandDef);
    if (run) {
      this.seed = run.seed;
      this.sim = new Sim(this.island, run.state.mods, run.seed, QUESTS, { state: run.state, rng: run.rng, charges: run.charges });
      this.sim.echoes = run.echoes;
    } else {
      this.seed = this.newSeed();
      this.sim = new Sim(this.island, modsFor(this.meta.upgrades), this.seed);
    }
    this.view = new Store(this.makeView());
  }

  private newSeed(): number {
    return 1 + Math.floor(Math.random() * SEED_RANGE);
  }

  // -------------------------------------------------------------------------------------------
  // Time

  /** Advance by `dt` real seconds. */
  tick(dt: number): void {
    this.clock += dt;
    const sim = this.sim;
    if (!sim.state.ended && !this.end) {
      this.acc += dt * BALANCE.time.speeds[this.speed]! * BALANCE.time.ticksPerSecond;
      let steps = 0;
      while (this.acc >= 1 && steps < MAX_STEPS_PER_FRAME) {
        this.acc -= 1;
        steps++;
        sim.step();
        this.handle(sim.drain());
        if (this.end) break;
      }
      if (steps === MAX_STEPS_PER_FRAME) this.acc = Math.min(this.acc, 1);
      this.alpha = Math.min(1, this.acc);
    }
    if (this.clock - this.lastPublish >= PUBLISH_SECONDS) this.publish();
  }

  publish(): void {
    this.lastPublish = this.clock;
    this.toasts = this.toasts.filter((t) => t.until > this.clock);
    this.pops = this.pops.filter((p) => p.until > this.clock);
    if (this.banner && this.banner.until <= this.clock) this.banner = null;
    if (this.menu) this.menu = this.refreshMenu(this.menu);
    this.view.set(this.makeView());
  }

  setSpeed(index: number): void {
    this.speed = Math.max(0, Math.min(BALANCE.time.speeds.length - 1, index));
    this.hooks.play("tap");
    this.publish();
  }

  togglePause(): void {
    this.setSpeed(this.speed === 0 ? DEFAULT_SPEED : 0);
  }

  // -------------------------------------------------------------------------------------------
  // Events → feedback

  private handle(events: readonly SimEvent[]): void {
    const play = (sound: Sound, volume?: number) => this.hooks.play(sound, volume);
    for (const e of events) {
      switch (e.kind) {
        case "chop":
          play("chop", 0.7);
          break;
        case "plant":
          play("plant");
          break;
        case "placed":
          play("hammer");
          break;
        case "gain":
          play("coin", 0.6);
          this.pop(e.tile, `+${e.amount}`, e.resource);
          break;
        case "built":
          play("built");
          this.pop(e.tile, "✓", "built");
          break;
        case "born":
          this.toast("toast.born", { family: e.family }, "good");
          break;
        case "arrive":
          play("arrive");
          this.toast("toast.arrive", { family: e.family }, "good");
          break;
        case "leave":
          play("leave");
          this.toast("toast.leave", { family: e.family }, "bad");
          this.nudgeRewind();
          break;
        case "retire":
          break;
        case "winter":
          play("winter");
          if (e.shortFood > 0 || e.shortWood > 0) {
            this.toast(e.harsh ? "toast.harshWinterShort" : "toast.winterShort", { food: e.shortFood, wood: e.shortWood }, "bad");
            this.nudgeRewind();
          } else if (e.harsh) this.toast("toast.harshWinterOk", {}, "good");
          break;
        case "flood":
          play("flood");
          if (e.losses > 0) {
            this.toast("toast.flood", { year: e.year, losses: e.losses }, "bad");
            this.nudgeRewind();
          } else this.toast("toast.floodSafe", { year: e.year }, "good");
          break;
        case "ruined":
          break;
        case "era":
          play("era");
          this.banner = { era: e.era, until: this.clock + BANNER_SECONDS };
          this.hooks.celebrate();
          break;
        case "quest": {
          play("quest");
          const q = QUESTS.find((x) => x.id === e.id);
          this.toast(q?.charge ? "toast.questCharge" : "toast.quest", { name: q ? q.from.name : "", family: q ? q.from.family : "", chrono: q?.chrono ?? 0 }, "good");
          const doneTutorial = QUESTS.slice(0, TUTORIAL_LETTERS).every((t) => this.sim.state.questsDone.includes(t.id));
          if (doneTutorial && !this.meta.tutorialDone) this.meta.tutorialDone = true;
          break;
        }
        case "end":
          this.finish(e.reason);
          break;
      }
    }
  }

  private toast(key: string, params: Record<string, string | number>, tone: Toast["tone"]): void {
    this.toasts.push({ id: this.nextId++, key, params, tone, until: this.clock + TOAST_SECONDS });
    if (this.toasts.length > MAX_TOASTS) this.toasts.shift();
  }

  private pop(tile: number, text: string, kind: Pop["kind"]): void {
    const p = this.hooks.tilePoint(tile);
    if (!p) return;
    this.pops.push({ id: this.nextId++, x: p.x, y: p.y, text, kind, until: this.clock + POP_SECONDS });
    if (this.pops.length > MAX_POPS) this.pops.shift();
  }

  private nudgeRewind(): void {
    if (this.sim.canRewind()) this.nudgeUntil = this.clock + REWIND_NUDGE_SECONDS;
  }

  // -------------------------------------------------------------------------------------------
  // Building

  tapTile(tile: number, x: number, y: number): void {
    if (this.end) return;
    this.rewindOpen = false;
    if (this.menu && this.menu.tile === tile) {
      this.closeMenu();
      return;
    }
    const b = buildingAt(this.sim.state, tile);
    this.hooks.play("tap");
    this.menu = b ? this.infoMenu(b, tile, x, y) : { kind: "build", tile, x, y, options: this.buildOptions(tile) };
    this.publish();
  }

  closeMenu(): void {
    if (!this.menu && !this.rewindOpen) return;
    this.menu = null;
    this.rewindOpen = false;
    this.publish();
  }

  private buildOptions(tile: number): BuildOption[] {
    const hint = this.currentHint();
    return BUILD_MENU.filter((k) => BUILDINGS[k].era <= this.sim.state.era + 1).map((kind) => ({
      kind,
      problem: placeProblem(this.island, this.sim.state, kind, tile),
      hinted: hint?.building === kind,
    }));
  }

  private infoMenu(b: Building, tile: number, x: number, y: number): Menu {
    const s = this.sim.state;
    return {
      kind: "info",
      tile,
      x,
      y,
      building: b,
      status: buildingStatus(this.island, s, b),
      workers: b.workers.length,
      residents: s.villagers.filter((v) => v.home === b.id && v.phase !== "leave").length,
    };
  }

  private refreshMenu(m: NonNullable<Menu>): Menu {
    const b = buildingAt(this.sim.state, m.tile);
    if (m.kind === "build") return b ? this.infoMenu(b, m.tile, m.x, m.y) : { ...m, options: this.buildOptions(m.tile) };
    return b ? this.infoMenu(b, m.tile, m.x, m.y) : { kind: "build", tile: m.tile, x: m.x, y: m.y, options: this.buildOptions(m.tile) };
  }

  build(kind: BuildingKind): void {
    const m = this.menu;
    if (!m || m.kind !== "build") return;
    const problem = this.sim.place(kind, m.tile);
    if (problem) {
      this.hooks.play("deny");
      return;
    }
    this.handle(this.sim.drain());
    this.menu = null;
    this.hintCache.key = "";
    this.publish();
  }

  demolish(): void {
    const m = this.menu;
    if (!m || m.kind !== "info") return;
    if (this.sim.demolish(m.tile)) this.hooks.play("hammer");
    this.menu = null;
    this.publish();
  }

  /** The tutorial hint: where to put what the first letters ask for. */
  private currentHint(): { tile: number; building: BuildingKind } | null {
    const s = this.sim.state;
    const first = activeQuests(this.island, s, QUESTS)[0];
    if (!first || first.goal.kind !== "build") return null;
    const tutorial = QUESTS.slice(0, TUTORIAL_LETTERS).some((q) => q.id === first.id);
    if (!tutorial) return null;
    const kind = first.goal.building;
    // Hint only until a site for it is placed.
    if (s.buildings.some((b) => b.kind === kind && b.ruin === 0)) return null;
    const key = `${kind}|${s.buildings.length}|${Math.floor(s.tick / BALANCE.time.ticksPerYear)}`;
    if (key !== this.hintCache.key) this.hintCache = { key, tile: suggestSite(this.island, s, kind) };
    return this.hintCache.tile >= 0 ? { tile: this.hintCache.tile, building: kind } : null;
  }

  // -------------------------------------------------------------------------------------------
  // Time travel

  toggleRewind(): void {
    if (this.end) return;
    this.menu = null;
    this.rewindOpen = !this.rewindOpen;
    this.hooks.play("tap");
    this.publish();
  }

  rewind(years: number): void {
    if (!this.sim.rewind(years)) {
      this.hooks.play("deny");
      return;
    }
    this.hooks.play("rewind");
    this.rewindOpen = false;
    this.menu = null;
    this.acc = 0;
    this.rewindUntil = this.clock + REWIND_FLASH_SECONDS;
    this.nudgeUntil = 0;
    this.pops = [];
    this.toast("toast.rewound", { year: this.sim.year }, "info");
    this.save();
    this.publish();
  }

  // -------------------------------------------------------------------------------------------
  // The end of a run, the shop, a new timeline

  private finish(reason: "finished" | "collapse"): void {
    const l = legacy(this.sim.state);
    const best = l.score > this.meta.bestLegacy;
    this.meta.chrono += l.chrono;
    this.meta.bestLegacy = Math.max(this.meta.bestLegacy, l.score);
    this.meta.runs += 1;
    this.end = { legacy: l, year: this.sim.year, reason, best };
    this.menu = null;
    this.rewindOpen = false;
    this.hooks.play(reason === "finished" ? "fanfare" : "leave");
    if (reason === "finished") this.hooks.celebrate();
    this.hooks.playing(false);
    this.save();
    this.publish();
  }

  /** End the run now (from the menu), banking its legacy. */
  retire(): void {
    if (this.end) return;
    this.finish("collapse");
  }

  openShop(open: boolean): void {
    this.shopOpen = open;
    this.publish();
  }

  upgradeCost(id: string): number | null {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u) return null;
    return u.costs[this.meta.upgrades[id] ?? 0] ?? null;
  }

  buy(id: string): void {
    const cost = this.upgradeCost(id);
    if (cost === null || cost > this.meta.chrono) {
      this.hooks.play("deny");
      return;
    }
    this.meta.chrono -= cost;
    this.meta.upgrades[id] = (this.meta.upgrades[id] ?? 0) + 1;
    this.hooks.play("quest");
    this.save();
    this.publish();
  }

  newRun(): void {
    this.seed = this.newSeed();
    this.sim = new Sim(this.island, modsFor(this.meta.upgrades), this.seed);
    this.end = null;
    this.shopOpen = false;
    this.menu = null;
    this.toasts = [];
    this.pops = [];
    this.acc = 0;
    this.speed = DEFAULT_SPEED;
    this.hintCache.key = "";
    this.hooks.playing(true);
    this.save();
    this.publish();
  }

  toggleMute(): void {
    this.meta.muted = !this.meta.muted;
    this.hooks.setMuted(this.meta.muted);
    this.save();
    this.publish();
  }

  /** Glow on the land the next flood will reach, in the last years before it comes. */
  floodGlow(): Float32Array | null {
    const s = this.sim.state;
    const year = yearOf(s);
    const next = this.island.def.floodYears.find((y) => y >= year);
    if (next === undefined || next - year > FLOOD_WARNING_YEARS || (next === year && s.flood?.struck)) return null;
    const key = `${year}|${s.buildings.length}|${s.buildings.filter((b) => b.built).length}`;
    if (key !== this.glowCache.key) {
      const g = new Float32Array(this.island.grid.size);
      for (const tile of floodTiles(this.island, s)) g[tile] = FLOOD_GLOW;
      this.glowCache = { key, glow: g };
    }
    return this.glowCache.glow;
  }

  /** Test hook: a good spot for a building. */
  suggest(kind: string): number {
    return kind in BUILDINGS ? suggestSite(this.island, this.sim.state, kind as BuildingKind) : -1;
  }

  /** Test hook: run the sim forward without rendering. */
  skip(years: number): void {
    const until = this.sim.tick + years * BALANCE.time.ticksPerYear;
    while (this.sim.tick < until && !this.sim.state.ended && !this.end) {
      this.sim.step();
      this.handle(this.sim.drain());
    }
    this.publish();
  }

  saveData(): RippleSave {
    const run: RunSave | null = this.end || this.sim.state.ended ? null : { seed: this.seed, island: this.island.def.id, ...this.sim.serialize(), echoes: [...this.sim.echoes] };
    return { meta: this.meta, run };
  }

  save(): void {
    this.hooks.save(this.saveData());
  }

  // -------------------------------------------------------------------------------------------
  // The view

  private makeView(): GameView {
    const sim = this.sim;
    const s = sim.state;
    const year = yearOf(s);
    const folk = s.villagers.filter((v) => v.phase !== "leave");
    const idle = folk.filter((v) => v.age >= BALANCE.villagers.workAge && v.job < 0).length;
    const harsh = this.island.harshWinters.has(year);
    const factor = harsh ? BALANCE.economy.harshWinterFactor : 1;
    const homes = new Set(folk.map((v) => v.home).filter((h) => h >= 0)).size;
    const foresight = s.mods.foresight;
    const marks: Mark[] = [];
    for (const y of this.island.def.floodYears) {
      const losses = s.floodLosses[String(y)];
      marks.push({ year: y, kind: "flood", known: y <= year + foresight, ...(losses !== undefined ? { losses } : {}) });
    }
    for (const y of this.island.def.harshWinters) marks.push({ year: y, kind: "winter", known: y <= year + foresight });
    const badges: Badge[] = [];
    for (const b of s.buildings) {
      if (b.kind === "dock") continue;
      const status = buildingStatus(this.island, s, b);
      if (status === "ok" || status === "building") continue;
      const p = this.hooks.tilePoint(b.tile);
      if (p) badges.push({ tile: b.tile, x: p.x, y: p.y, status });
    }
    const hint = this.end ? null : this.currentHint();
    return {
      year,
      yearFraction: (s.tick % BALANCE.time.ticksPerYear) / BALANCE.time.ticksPerYear,
      era: s.era,
      resources: { ...s.resources },
      storage: storage(s),
      people: people(s),
      idle,
      beds: s.buildings.filter((b) => b.kind === "house" && b.built && b.ruin === 0).length * BUILDINGS.house.residents,
      happiness: Math.round(s.happiness),
      charges: sim.charges,
      speed: this.speed,
      menu: this.menu,
      hint,
      letters: activeQuests(this.island, s, QUESTS).map((def) => ({ def, progress: questProgress(this.island, s, def) })),
      faded: fadedQuests(this.island, s, QUESTS),
      winter: { food: folk.length * BALANCE.economy.foodPerPerson * factor, wood: homes * BALANCE.economy.woodPerHouse * factor, harsh },
      marks,
      foresight,
      badges,
      toasts: this.toasts,
      pops: this.pops,
      banner: this.banner,
      rewindOpen: this.rewindOpen,
      rewindTargets: BALANCE.timeline.rewindYears.map((years) => ({ years, year: sim.rewindTarget(years) })),
      rewinding: this.clock < this.rewindUntil,
      rewindNudge: this.clock < this.nudgeUntil && sim.canRewind(),
      end: this.end,
      shopOpen: this.shopOpen,
      meta: this.meta,
      muted: this.meta.muted,
    };
  }
}
