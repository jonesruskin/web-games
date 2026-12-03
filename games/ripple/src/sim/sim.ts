import { Rng, type RngState } from "@studio/core";
import { BALANCE } from "../content/balance";
import { QUESTS } from "../content/quests";
import { place as placeBuilding, demolish as demolishBuilding, upgradeHouse, type PlaceProblem } from "./commands";
import type { Island } from "./island";
import { checkQuests, type QuestDef } from "./quests";
import { cloneState, createState, yearOf, type SimState } from "./state";
import type { BuildingKind, RunMods, SimEvent } from "./types";
import { buildingAt, step } from "./world";

/** A building erased by a rewind, shown as an echo of the lost timeline. */
export interface Echo {
  readonly kind: BuildingKind;
  readonly tile: number;
  /** The year it stood in the erased timeline; it fades this many years later. */
  readonly until: number;
}

interface Snapshot {
  readonly state: SimState;
  readonly rng: RngState;
}

const CLOCK = "building:clocktower";

/** Years of snapshots kept behind the furthest year reached (enough for repeated rewinds). */
const KEEP_YEARS = BALANCE.timeline.keepYears;

/**
 * One run: the deterministic world plus the time machine. The world snapshots itself at the start
 * of every year, so a rewind restores a past year exactly; the same choices replay the same way.
 * Rewind charges and echoes live outside the world, so a rewind cannot give them back.
 */
export class Sim {
  state: SimState;
  charges: number;
  echoes: Echo[] = [];
  /** Letters whose rewind reward was already paid this run. */
  private paidCharges = new Set<string>();
  private readonly rng: Rng;
  private snapshots = new Map<number, Snapshot>();
  private pending: SimEvent[] = [];

  constructor(
    readonly island: Island,
    readonly mods: RunMods,
    seed: number,
    readonly quests: readonly QuestDef[] = QUESTS,
    restored?: { state: SimState; rng: RngState; charges: number },
  ) {
    this.rng = new Rng(seed);
    if (restored) {
      this.state = restored.state;
      this.rng.setState(restored.rng);
      this.charges = restored.charges;
      for (const id of this.state.questsDone) this.paidCharges.add(id);
      if (this.state.buildings.some((b) => b.kind === "clocktower" && b.built)) this.paidCharges.add(CLOCK);
    } else {
      this.state = createState(island, mods, this.rng);
      this.charges = mods.charges;
    }
    this.snapshot();
  }

  get tick(): number {
    return this.state.tick;
  }

  get year(): number {
    return yearOf(this.state);
  }

  /** Advance one step (a tenth of a second at 1×). */
  step(): void {
    const s = this.state;
    if (s.ended) return;
    step(this.island, s, this.rng);
    if (s.tick % BALANCE.quests.checkTicks === 0) {
      for (const id of checkQuests(this.island, s, this.quests)) {
        const q = this.quests.find((x) => x.id === id);
        if (q?.charge && !this.paidCharges.has(id)) {
          this.paidCharges.add(id);
          this.charges++;
        }
      }
    }
    // A finished clock tower gives one rewind, once per run (a rewind cannot farm it).
    if (!this.paidCharges.has(CLOCK) && s.events.some((e) => e.kind === "built" && e.building === "clocktower")) {
      this.paidCharges.add(CLOCK);
      this.charges += BALANCE.clocktower.charges;
    }
    if (s.tick % BALANCE.time.ticksPerYear === 0) {
      this.snapshot();
      this.echoes = this.echoes.filter((e) => this.year <= e.until && !buildingAt(s, e.tile));
    }
    this.pending.push(...s.events);
    s.events.length = 0;
  }

  /** Events since the last call (for sounds, toasts and number pops). */
  drain(): SimEvent[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  place(kind: BuildingKind, tile: number): PlaceProblem | null {
    const r = placeBuilding(this.island, this.state, kind, tile);
    this.flushEvents();
    return r;
  }

  upgrade(tile: number): boolean {
    const r = upgradeHouse(this.state, tile);
    this.flushEvents();
    return r;
  }

  demolish(tile: number): boolean {
    const r = demolishBuilding(this.state, tile);
    this.flushEvents();
    return r;
  }

  /** The year a rewind of `years` would land on (start of that year). */
  rewindTarget(years: number): number {
    const start = BALANCE.time.startYear;
    let target = Math.max(start, this.year - years);
    while (target > start && !this.snapshots.has(target)) target--;
    return this.snapshots.has(target) ? target : start;
  }

  canRewind(): boolean {
    return this.charges > 0 && this.state.tick > 0;
  }

  /** Go back in time. Buildings that stood in the erased timeline remain as echoes. */
  rewind(years: number): boolean {
    if (!this.canRewind()) return false;
    const target = this.rewindTarget(years);
    const snap = this.snapshots.get(target);
    if (!snap) return false;
    const from = this.year;
    const lost = this.state.buildings.filter((b) => b.built && b.ruin === 0 && b.kind !== "dock");
    this.state = cloneState(snap.state);
    this.rng.setState(snap.rng);
    for (const y of [...this.snapshots.keys()]) if (y > target) this.snapshots.delete(y);
    const until = from + BALANCE.timeline.echoYears;
    for (const b of lost) {
      const now = buildingAt(this.state, b.tile);
      if (now && now.kind === b.kind) continue;
      if (this.echoes.some((e) => e.tile === b.tile)) continue;
      this.echoes.push({ kind: b.kind, tile: b.tile, until });
    }
    this.charges--;
    this.pending = [];
    return true;
  }

  /** For saving: the world, the random generator and the charges (snapshots are not saved). */
  serialize(): { state: SimState; rng: RngState; charges: number } {
    return { state: cloneState(this.state), rng: this.rng.getState(), charges: this.charges };
  }

  private flushEvents(): void {
    this.pending.push(...this.state.events);
    this.state.events.length = 0;
  }

  private snapshot(): void {
    const year = this.year;
    this.snapshots.set(year, { state: cloneState(this.state), rng: this.rng.getState() });
    for (const y of [...this.snapshots.keys()]) if (y < year - KEEP_YEARS && y !== BALANCE.time.startYear) this.snapshots.delete(y);
  }
}
