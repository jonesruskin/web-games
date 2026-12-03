import { BALANCE } from "../content/balance";
import { BUILD_MENU, BUILDINGS } from "../content/buildings";
import { CHRONICLE } from "../content/chronicle";
import { ACHIEVEMENT_GOALS, ACHIEVEMENTS } from "../content/achievements";
import { DAILY, dailyPlan, dayKey, previousDay, withTwists, type DailyPlan } from "../content/daily";
import { ISLAND_ORDER, ISLANDS, THIMBLE } from "../content/islands";
import { QUESTS } from "../content/quests";
import { UPGRADES, modsFor } from "../content/upgrades";
import type { Sound } from "../audio/synth";
import type { MetaSave, RippleSave, RunSave } from "../platform/save-schema";
import { placeProblem, protects, suggestSite, upgradeProblem, type PlaceProblem } from "../sim/commands";
import { disasterYears, parseIsland, type Island } from "../sim/island";
import { legacy, type Legacy } from "../sim/legacy";
import { activeQuests, fadedQuests, questProgress, type QuestDef, type QuestProgress } from "../sim/quests";
import { Sim } from "../sim/sim";
import { lossesOf, people, yearOf } from "../sim/state";
import { DISASTERS, type BuildCategory, type Building, type BuildingKind, type Disaster, type Phase, type Resource, type SimEvent } from "../sim/types";
import {
  blightRisk,
  buildingAt,
  buildingById,
  buildingStatus,
  eraProgress,
  fireRisk,
  floodTiles,
  foresight,
  houseBeds,
  storage,
  stormTiles,
  workSpeed,
  type BuildingStatus,
  type EraRequirement,
} from "../sim/world";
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
  /** Defences: how many buildings it would protect here. */
  readonly protects?: number;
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
      readonly beds: number;
      /** Houses: why it cannot become a townhouse (null: it can; undefined: not a house). */
      readonly upgrade?: "era" | "cost" | "site" | null;
    };

/** The villager the player tapped. */
export interface VillagerView {
  readonly id: number;
  readonly family: string;
  /** Index into the first-name list (`name.N`). */
  readonly name: number;
  readonly age: number;
  readonly job: BuildingKind | "builder" | null;
  readonly phase: Phase;
  readonly carry: Resource | null;
  readonly home: boolean;
  readonly kin: number;
  readonly arrived: number | undefined;
  readonly following: boolean;
}

export interface Letter {
  readonly def: QuestDef;
  readonly progress: QuestProgress;
}

export interface Mark {
  readonly year: number;
  readonly kind: Disaster | "winter";
  /** Within foresight (known), or only a rumour. */
  readonly known: boolean;
  /** For disasters already past: what was lost. */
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
  /** Chronicle entries found this run. */
  readonly discovered: readonly string[];
  /** Achievements earned this run. */
  readonly achieved: readonly string[];
  /** Daily island: the streak bonus paid, and the streak. */
  readonly dailyBonus: number;
  /** The Chrono was doubled by a rewarded ad. */
  readonly doubled: boolean;
}

/** An island in the picker. */
export interface IslandChoice {
  readonly id: string;
  readonly unlocked: boolean;
  readonly finished: boolean;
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
  readonly faded: readonly Letter[];
  readonly winter: { readonly food: number; readonly wood: number; readonly harsh: boolean };
  readonly marks: readonly Mark[];
  readonly foresight: number;
  readonly badges: readonly Badge[];
  readonly toasts: readonly Toast[];
  readonly pops: readonly Pop[];
  readonly banner: { readonly era: number } | null;
  readonly rewindOpen: boolean;
  /** Each rewind choice: where it lands, and letter-writers' families who may never arrive (the paradox). */
  readonly rewindTargets: readonly { readonly years: number; readonly year: number; readonly risk: readonly string[] }[];
  readonly tab: BuildCategory;
  readonly nextEra: readonly EraRequirement[];
  readonly villager: VillagerView | null;
  readonly chronicleOpen: boolean;
  /** Work speed from tools and the school (1 = none). */
  readonly speedBonus: number;
  /** The disaster whose warning glows on the island now. */
  readonly danger: Disaster | null;
  /** Rewinding (for the sepia flash), and whether the player should consider it (pulse). */
  readonly rewinding: boolean;
  readonly rewindNudge: boolean;
  readonly end: EndView | null;
  readonly shopOpen: boolean;
  readonly meta: MetaSave;
  readonly muted: boolean;
  readonly island: string;
  /** Today's daily island, and the plan this run follows if it is a daily run. */
  readonly today: DailyPlan;
  readonly daily: DailyPlan | null;
  readonly dailyDoneToday: boolean;
  readonly islands: readonly IslandChoice[];
  /** A rewarded ad can grant a rewind now (no charges left, not used this run). */
  readonly adCharge: boolean;
  readonly adBusy: boolean;
  readonly achievementsOpen: boolean;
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
  /** Show a rewarded ad the player asked for; resolves true if they earned the reward. */
  rewarded(): Promise<boolean>;
  /** A natural break between runs: the platform may show an ad (its rules decide). */
  midgame(): Promise<void>;
  /** Rebuild the 3D scene for the current island (after switching islands: it is built per island). */
  reload(): void;
  /** Today's date (injected for tests). */
  now(): Date;
}

const PUBLISH_SECONDS = 0.1;
/** First names in the locale (`name.0` … `name.N-1`). */
export const NAMES = 40;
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
const GLOW = 1;
/** Chrono energy for each new Chronicle entry. */
const CHRONICLE_CHRONO = 1;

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
  private tab: BuildCategory = "living";
  private villager = -1;
  private following = false;
  private chronicleOpen = false;
  private discovered: string[] = [];
  private achieved: string[] = [];
  private day: string | undefined;
  private runRewinds = 0;
  private adChargeUsed = false;
  private adBusy = false;
  private achievementsOpen = false;
  private adPaused = false;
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
      this.day = run.day;
      this.runRewinds = run.rewinds;
      this.adChargeUsed = run.adCharge;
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
    if (!sim.state.ended && !this.end && !this.adPaused) {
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
          this.discover(`build:${e.building}`);
          if (e.building === "wonder") this.achieve("orrery");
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
          this.checkLive();
          play("winter");
          if (e.shortFood > 0 || e.shortWood > 0) {
            this.toast(e.harsh ? "toast.harshWinterShort" : "toast.winterShort", { food: e.shortFood, wood: e.shortWood }, "bad");
            this.nudgeRewind();
          } else if (e.harsh) this.toast("toast.harshWinterOk", {}, "good");
          break;
        case "flood":
        case "storm":
        case "blight":
          play(e.kind === "blight" ? "leave" : e.kind);
          if (e.losses > 0) {
            this.toast(`toast.${e.kind}`, { year: e.year, losses: e.losses }, "bad");
            this.nudgeRewind();
          } else {
            this.toast(`toast.${e.kind}Safe`, { year: e.year }, "good");
            this.discover(`safe:${e.kind}`);
          }
          break;
        case "fire":
          play("fire");
          this.toast("toast.fire", { year: e.year }, "bad");
          break;
        case "fireOut":
          if (e.losses > 0) {
            this.toast("toast.fireOut", { losses: e.losses }, "bad");
            this.nudgeRewind();
          }
          break;
        case "fireStopped":
          this.toast("toast.fireSafe", { year: e.year }, "good");
          this.discover("safe:fire");
          break;
        case "upgraded":
          play("built");
          this.pop(e.tile, "✓", "built");
          this.discover("townhouse");
          this.checkLive();
          break;
        case "ruined":
          break;
        case "era":
          play("era");
          this.banner = { era: e.era, until: this.clock + BANNER_SECONDS };
          this.hooks.celebrate();
          this.discover(`era:${e.era}`);
          this.meta.bestEra = Math.max(this.meta.bestEra, e.era);
          if (e.era >= BALANCE.eras.length - 1) {
            this.achieve("city");
            if (this.sim.year < ACHIEVEMENT_GOALS.cityBefore) this.achieve("cityFast");
          }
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
          if (e.reason === "finished") this.discover("finish");
          this.finish(e.reason);
          break;
      }
    }
  }

  /** A first: add it to the Chronicle (kept across runs) for a little Chrono. */
  private discover(id: string): void {
    if (this.meta.chronicle.includes(id) || !CHRONICLE.includes(id)) return;
    this.meta.chronicle.push(id);
    this.meta.chrono += CHRONICLE_CHRONO;
    this.discovered.push(id);
    this.toast("toast.chronicle", { entry: `chronicle.${id}` }, "info");
    if (this.meta.chronicle.length >= ACHIEVEMENT_GOALS.chronicle) this.achieve("chronicle20");
  }

  /** Earn an achievement once, ever: Chrono and a toast. */
  private achieve(id: string): void {
    if (this.meta.achievements.includes(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    this.meta.achievements.push(id);
    this.meta.chrono += a.chrono;
    this.achieved.push(id);
    this.hooks.play("quest");
    this.toast("toast.achievement", { entry: `achievement.${id}`, chrono: a.chrono }, "good");
  }

  /** Achievements that can happen any time in a run. */
  private checkLive(): void {
    const s = this.sim.state;
    const G = ACHIEVEMENT_GOALS;
    if (s.peakPeople >= G.people) this.achieve("people100");
    if (new Set(s.villagers.filter((v) => v.phase !== "leave").map((v) => v.family)).size >= G.families) this.achieve("families15");
    if (s.buildings.filter((b) => b.kind === "house" && b.level > 1 && b.ruin === 0).length >= G.townhouses) this.achieve("townhouses10");
    if (s.resources.gold >= G.gold) this.achieve("gold150");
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
    this.villager = -1;
    this.following = false;
    if (!b) {
      const hint = this.currentHint();
      if (hint && hint.tile === tile) this.tab = BUILDINGS[hint.building].category;
    }
    this.menu = b ? this.infoMenu(b, tile, x, y) : { kind: "build", tile, x, y, options: this.buildOptions(tile) };
    this.publish();
  }

  closeMenu(): void {
    if (!this.menu && !this.rewindOpen) return;
    this.menu = null;
    this.rewindOpen = false;
    this.publish();
  }

  setTab(tab: BuildCategory): void {
    this.tab = tab;
    this.hooks.play("tap");
    this.publish();
  }

  private buildOptions(tile: number): BuildOption[] {
    const hint = this.currentHint();
    return BUILD_MENU.filter((k) => BUILDINGS[k].era <= Math.max(2, this.sim.state.era + 1)).map((kind) => ({
      kind,
      problem: placeProblem(this.island, this.sim.state, kind, tile),
      hinted: hint?.building === kind,
      ...(BUILDINGS[kind].category === "defence" ? { protects: protects(this.island, this.sim.state, kind, tile) } : {}),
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
      beds: b.kind === "house" ? houseBeds(b) : 0,
      ...(b.kind === "house" ? { upgrade: upgradeProblem(s, tile) } : {}),
    };
  }

  /** Rebuild the selected cottage as a townhouse. */
  upgrade(): void {
    const m = this.menu;
    if (!m || m.kind !== "info") return;
    if (!this.sim.upgrade(m.tile)) {
      this.hooks.play("deny");
      return;
    }
    this.handle(this.sim.drain());
    this.publish();
  }

  /** Tap on a villager: show who they are. */
  selectVillager(id: number): void {
    if (this.end) return;
    this.menu = null;
    this.rewindOpen = false;
    this.villager = id;
    this.following = false;
    this.hooks.play("tap");
    this.publish();
  }

  closeVillager(): void {
    this.villager = -1;
    this.following = false;
    this.publish();
  }

  toggleFollow(): void {
    this.following = !this.following;
    this.hooks.play("tap");
    this.publish();
  }

  /** The villager the camera follows, or -1. */
  get followId(): number {
    return this.following ? this.villager : -1;
  }

  get selectedVillager(): number {
    return this.villager;
  }

  openChronicle(open: boolean): void {
    this.chronicleOpen = open;
    this.hooks.play("tap");
    this.publish();
  }

  private villagerView(): VillagerView | null {
    const s = this.sim.state;
    const v = s.villagers.find((x) => x.id === this.villager);
    if (!v) return null;
    const job = buildingById(s, v.job);
    return {
      id: v.id,
      family: v.family,
      name: v.id % NAMES,
      age: Math.floor(v.age),
      job: job ? (job.built ? job.kind : "builder") : null,
      phase: v.phase,
      carry: v.carry,
      home: v.home >= 0,
      kin: s.villagers.filter((o) => o.family === v.family && o.phase !== "leave").length,
      arrived: s.arrivals[v.family],
      following: this.following,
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
    const erased = fadedQuests(this.island, this.sim.state, QUESTS).filter((q) => questProgress(this.island, this.sim.state, q).erased !== undefined);
    if (!this.sim.rewind(years)) {
      this.hooks.play("deny");
      return;
    }
    this.discover("rewind");
    this.runRewinds += 1;
    if (erased.some((q) => questProgress(this.island, this.sim.state, q).erased === undefined)) this.discover("paradox");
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
    this.checkLive();
    let dailyBonus = 0;
    if (reason === "finished") {
      const id = this.island.def.id;
      if (!this.meta.finishedOn.includes(id)) this.meta.finishedOn.push(id);
      this.achieve("finish");
      if (id === "fernholm") this.achieve("fernholm");
      if (id === "cinder") this.achieve("cinder");
      if (ISLAND_ORDER.every((x) => this.meta.finishedOn.includes(x))) this.achieve("allIslands");
      if (this.runRewinds === 0) this.achieve("noRewind");
      const lost = Object.entries(this.sim.state.losses).reduce((n, [k, v]) => (k.startsWith("blight:") ? n : n + v), 0);
      if (lost === 0) this.achieve("unscathed");
      if (this.day) dailyBonus = this.finishDaily(this.day, l.score);
    }
    this.end = { legacy: l, year: this.sim.year, reason, best, discovered: [...this.discovered], achieved: [...this.achieved], dailyBonus, doubled: false };
    this.menu = null;
    this.rewindOpen = false;
    this.hooks.play(reason === "finished" ? "fanfare" : "leave");
    if (reason === "finished") this.hooks.celebrate();
    this.hooks.playing(false);
    this.save();
    this.publish();
  }

  /** A daily island reached 2100: keep the day's best, grow the streak, pay the streak bonus. */
  private finishDaily(day: string, score: number): number {
    const m = this.meta;
    let bonus = 0;
    if (m.dailyLast !== day) {
      m.dailyStreak = m.dailyLast === previousDay(day) ? m.dailyStreak + 1 : 1;
      m.dailyLast = day;
      m.dailyBest = 0;
      bonus = DAILY.bonusPerStreakDay * Math.min(m.dailyStreak, DAILY.maxStreak);
      m.chrono += bonus;
    }
    m.dailyBest = Math.max(m.dailyBest, score);
    this.achieve("daily");
    if (m.dailyStreak >= ACHIEVEMENT_GOALS.streak) this.achieve("streak3");
    return bonus;
  }

  /** The rewarded ad in the rewind menu: one extra rewind per run, only when none are left. */
  async adForCharge(): Promise<void> {
    if (this.adBusy || this.adChargeUsed || this.sim.charges > 0 || this.end) return;
    this.adBusy = true;
    this.publish();
    const ok = await this.hooks.rewarded();
    this.adBusy = false;
    if (ok) {
      this.adChargeUsed = true;
      this.sim.charges += 1;
      this.hooks.play("quest");
      this.toast("toast.adCharge", {}, "good");
      this.save();
    }
    this.publish();
  }

  /** The rewarded ad on the end screen: the run's Chrono again. */
  async adForChrono(): Promise<void> {
    const end = this.end;
    if (this.adBusy || !end || end.doubled) return;
    this.adBusy = true;
    this.publish();
    const ok = await this.hooks.rewarded();
    this.adBusy = false;
    if (ok && this.end === end) {
      this.meta.chrono += end.legacy.chrono;
      this.end = { ...end, doubled: true };
      this.hooks.play("quest");
      this.save();
    }
    this.publish();
  }

  /** Freeze time while an ad plays (the ads manager calls this). */
  setAdPaused(paused: boolean): void {
    this.adPaused = paused;
  }

  openAchievements(open: boolean): void {
    this.achievementsOpen = open;
    this.publish();
  }

  /** Whether a timeline can start on this island yet. */
  islandUnlocked(id: string): boolean {
    if (id === "fernholm") return this.meta.runs >= 1;
    if (id === "cinder") return this.meta.bestEra >= BALANCE.eras.length - 1;
    return id in ISLANDS;
  }

  private today(): DailyPlan {
    return dailyPlan(dayKey(this.hooks.now()));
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

  /** Start a new timeline: on the same island, another unlocked one, or today's daily island. */
  async newRun(choice: { island?: string; daily?: boolean } = {}): Promise<void> {
    if (this.adBusy) return;
    const plan = choice.daily ? this.today() : null;
    const islandId = plan ? plan.island : choice.island && this.islandUnlocked(choice.island) ? choice.island : this.island.def.id;
    const def = ISLANDS[islandId] ?? THIMBLE;
    if (this.end) {
      // A natural break between timelines: the only place an unasked-for ad may appear.
      this.adBusy = true;
      this.publish();
      await this.hooks.midgame();
      this.adBusy = false;
    }
    const switching = def.id !== this.island.def.id;
    this.island = switching ? parseIsland(def) : this.island;
    this.seed = plan ? plan.seed : this.newSeed();
    this.day = plan?.day;
    this.runRewinds = 0;
    this.adChargeUsed = false;
    this.achieved = [];
    this.achievementsOpen = false;
    const mods = modsFor(this.meta.upgrades);
    this.sim = new Sim(this.island, plan ? withTwists(mods, plan) : mods, this.seed);
    this.end = null;
    if (switching) this.hooks.reload();
    this.shopOpen = false;
    this.menu = null;
    this.toasts = [];
    this.pops = [];
    this.acc = 0;
    this.speed = DEFAULT_SPEED;
    this.hintCache.key = "";
    this.discovered = [];
    this.villager = -1;
    this.following = false;
    this.chronicleOpen = false;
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

  /** The disaster that comes within the warning years (the nearest first), if any. */
  danger(): { kind: Disaster; year: number } | null {
    const s = this.sim.state;
    const year = yearOf(s);
    let best: { kind: Disaster; year: number } | null = null;
    for (const kind of DISASTERS) {
      const next = disasterYears(this.island, kind).find((y) => y >= year && lossesOf(s, kind, y) === undefined);
      if (next === undefined || next - year > BALANCE.warnYears) continue;
      if (!best || next < best.year) best = { kind, year: next };
    }
    return best;
  }

  /** Glow on the land the coming disaster would strike, in the last years before it comes. */
  floodGlow(): Float32Array | null {
    const d = this.danger();
    if (!d) return null;
    const s = this.sim.state;
    const key = `${d.kind}|${yearOf(s)}|${s.buildings.length}|${s.buildings.filter((b) => b.built).length}|${s.tick >> 3}`;
    if (key !== this.glowCache.key) {
      const g = new Float32Array(this.island.grid.size);
      let tiles: number[];
      if (d.kind === "flood") tiles = floodTiles(this.island, s);
      else if (d.kind === "storm") tiles = stormTiles(this.island, s);
      else if (d.kind === "fire") tiles = s.buildings.filter((b) => fireRisk(this.island, s, b)).map((b) => b.tile);
      else tiles = s.buildings.filter((b) => blightRisk(this.island, s, b)).map((b) => b.tile);
      for (const tile of tiles) g[tile] = GLOW;
      this.glowCache = { key, glow: g };
    }
    return this.glowCache.glow;
  }

  /** Test hook: a good spot for a building. */
  suggest(kind: string): number {
    return kind in BUILDINGS ? suggestSite(this.island, this.sim.state, kind as BuildingKind) : -1;
  }

  /** Test hook: add resources and (optionally) jump to an era, to reach late content quickly. */
  grant(res: Partial<Record<string, number>>, era?: number): void {
    const s = this.sim.state;
    for (const [k, n] of Object.entries(res)) if (k in s.resources && typeof n === "number") s.resources[k as Resource] += n;
    if (era !== undefined) s.era = Math.max(s.era, Math.min(BALANCE.eras.length - 1, era));
    this.meta.bestEra = Math.max(this.meta.bestEra, s.era);
    this.publish();
  }

  /** Test hook: build `kind` on its suggested plot, if it can go there. */
  placeSuggested(kind: string): boolean {
    if (!(kind in BUILDINGS)) return false;
    const tile = suggestSite(this.island, this.sim.state, kind as BuildingKind);
    const ok = tile >= 0 && this.sim.place(kind as BuildingKind, tile) === null;
    this.handle(this.sim.drain());
    this.publish();
    return ok;
  }

  /** Test hook: run the sim forward without rendering. */
  skip(years: number): void {
    this.skipTicks(years * BALANCE.time.ticksPerYear);
  }

  /** Test hook: run `ticks` sim ticks, handling events as play would. */
  skipTicks(ticks: number): void {
    const until = this.sim.tick + ticks;
    while (this.sim.tick < until && !this.sim.state.ended && !this.end) {
      this.sim.step();
      this.handle(this.sim.drain());
    }
    this.publish();
  }

  saveData(): RippleSave {
    const run: RunSave | null =
      this.end || this.sim.state.ended
        ? null
        : {
            seed: this.seed,
            island: this.island.def.id,
            ...this.sim.serialize(),
            echoes: [...this.sim.echoes],
            rewinds: this.runRewinds,
            adCharge: this.adChargeUsed,
            ...(this.day ? { day: this.day } : {}),
          };
    return { meta: this.meta, run };
  }

  save(): void {
    this.hooks.save(this.saveData());
  }

  // -------------------------------------------------------------------------------------------
  // The view

  /**
   * Families of letter-writers who arrived after `year`: rewinding before their arrival may mean
   * they never come (newcomers depend on the village), and their letters vanish with them.
   */
  private paradoxRisk(year: number): string[] {
    const s = this.sim.state;
    const writers = new Set(QUESTS.filter((q) => !s.questsDone.includes(q.id)).map((q) => q.from.family));
    return Object.entries(s.arrivals)
      .filter(([fam, y]) => y > year && writers.has(fam))
      .map(([fam]) => fam)
      .sort();
  }

  private makeView(): GameView {
    const sim = this.sim;
    const s = sim.state;
    const year = yearOf(s);
    const folk = s.villagers.filter((v) => v.phase !== "leave");
    const idle = folk.filter((v) => v.age >= BALANCE.villagers.workAge && v.job < 0).length;
    const harsh = this.island.harshWinters.has(year);
    const factor = (harsh ? BALANCE.economy.harshWinterFactor : 1) * (1 - s.mods.hardy);
    const homes = new Set(folk.map((v) => v.home).filter((h) => h >= 0)).size;
    const sight = foresight(s);
    const marks: Mark[] = [];
    for (const kind of DISASTERS) {
      for (const y of disasterYears(this.island, kind)) {
        const losses = lossesOf(s, kind, y);
        marks.push({ year: y, kind, known: y <= year + sight, ...(losses !== undefined ? { losses } : {}) });
      }
    }
    for (const y of this.island.def.harshWinters) marks.push({ year: y, kind: "winter", known: y <= year + sight });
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
      beds: s.buildings.filter((b) => b.kind === "house" && b.built && b.ruin === 0).reduce((n, b) => n + houseBeds(b), 0),
      happiness: Math.round(s.happiness),
      charges: sim.charges,
      speed: this.speed,
      menu: this.menu,
      hint,
      letters: activeQuests(this.island, s, QUESTS).map((def) => ({ def, progress: questProgress(this.island, s, def) })),
      faded: fadedQuests(this.island, s, QUESTS).map((def) => ({ def, progress: questProgress(this.island, s, def) })),
      winter: { food: Math.ceil(folk.length * BALANCE.economy.foodPerPerson * factor), wood: Math.ceil(homes * BALANCE.economy.woodPerHouse * factor), harsh },
      marks,
      foresight: sight,
      badges,
      toasts: this.toasts,
      pops: this.pops,
      banner: this.banner,
      rewindOpen: this.rewindOpen,
      rewindTargets: BALANCE.timeline.rewindYears.map((years) => {
        const to = sim.rewindTarget(years);
        return { years, year: to, risk: this.paradoxRisk(to) };
      }),
      tab: this.tab,
      nextEra: eraProgress(s, s.era + 1),
      villager: this.villagerView(),
      chronicleOpen: this.chronicleOpen,
      speedBonus: workSpeed(s),
      danger: this.danger()?.kind ?? null,
      rewinding: this.clock < this.rewindUntil,
      rewindNudge: this.clock < this.nudgeUntil && sim.canRewind(),
      end: this.end,
      shopOpen: this.shopOpen,
      meta: this.meta,
      muted: this.meta.muted,
      island: this.island.def.id,
      today: this.today(),
      daily: this.day ? dailyPlan(this.day) : null,
      dailyDoneToday: this.meta.dailyLast === this.today().day,
      islands: ISLAND_ORDER.map((id) => ({ id, unlocked: this.islandUnlocked(id), finished: this.meta.finishedOn.includes(id) })),
      adCharge: !this.adChargeUsed && sim.charges === 0 && !this.end && !s.ended,
      adBusy: this.adBusy,
      achievementsOpen: this.achievementsOpen,
    };
  }
}
