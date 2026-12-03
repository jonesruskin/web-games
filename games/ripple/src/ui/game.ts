import { BALANCE } from "../content/balance";
import { COMMISSIONS } from "../content/commissions";
import { ISLANDS } from "../content/islands";
import { judge, type CommissionDef, type CommissionResult } from "../sim/commission";
import { computeHistory, snapshotAt, type History } from "../sim/history";
import { computeLedger, type LedgerEntry } from "../sim/ledger";
import type { Nudge } from "../sim/types";
import { canNudge, canPlant, canReceiveBoulder, parseIsland, type Island } from "../sim/world";
import { Reveal } from "./reveal";
import { Store } from "./store";

export type Mode =
  | { readonly kind: "explore" }
  | { readonly kind: "menu"; readonly tile: number; readonly x: number; readonly y: number; readonly plant: boolean; readonly move: boolean }
  | { readonly kind: "target"; readonly tile: number; readonly options: readonly number[] }
  | { readonly kind: "reveal" }
  | { readonly kind: "result"; readonly result: CommissionResult; readonly stars: number; readonly ledger: readonly LedgerEntry[] };

/** Everything the HUD and the scene need, as one immutable value. */
export interface GameView {
  readonly index: number;
  readonly def: CommissionDef;
  readonly island: Island;
  readonly baseline: History;
  /** The history on screen (pending nudges are not in it until the fast-forward). */
  readonly shown: History;
  readonly nudges: readonly Nudge[];
  /** How many of `nudges` are already in `shown`. */
  readonly revealed: number;
  readonly year: number;
  readonly mode: Mode;
  /** Judged against the shown history. */
  readonly result: CommissionResult;
  /** Has the player seen this letter fail at least once (shows the hint)? */
  readonly triedOnce: boolean;
  /** Where the ripple wave starts during the reveal, and how far it has spread (0..1). */
  readonly wave: { readonly tile: number; readonly t: number } | null;
  readonly best: Readonly<Record<string, { nudges: number; stars: number }>>;
}

const WAVE_SHARE = 0.45;
const AUTO_REVEAL_DELAY_MS = 450;
const TWO_STARS = 2;

export interface GameHooks {
  /** A letter was answered: save the record, celebrate. */
  onComplete(id: string, nudges: number, stars: number): void;
  onLetterChange(index: number): void;
}

export class Game {
  readonly view: Store<GameView>;
  private reveal: Reveal | null = null;
  private readonly islands = new Map<string, { island: Island; baseline: History }>();
  private autoTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    index: number,
    best: Record<string, { nudges: number; stars: number }>,
    private readonly hooks: GameHooks,
  ) {
    this.view = new Store(this.letterView(Math.min(index, COMMISSIONS.length - 1), best));
  }

  private islandFor(def: CommissionDef): { island: Island; baseline: History } {
    const cached = this.islands.get(def.island);
    if (cached) return cached;
    const islandDef = ISLANDS[def.island];
    if (!islandDef) throw new Error(`Unknown island ${def.island}`);
    const island = parseIsland(islandDef);
    const entry = { island, baseline: computeHistory(island) };
    this.islands.set(def.island, entry);
    return entry;
  }

  private letterView(index: number, best: GameView["best"]): GameView {
    const def = COMMISSIONS[index];
    if (!def) throw new Error(`No letter ${index}`);
    const { island, baseline } = this.islandFor(def);
    return {
      index,
      def,
      island,
      baseline,
      shown: baseline,
      nudges: [],
      revealed: 0,
      year: BALANCE.time.startYear,
      mode: { kind: "explore" },
      result: judge(def, baseline),
      triedOnce: false,
      wave: null,
      best,
    };
  }

  private patch(p: Partial<GameView>): void {
    this.view.set({ ...this.view.value, ...p });
  }

  get chargesLeft(): number {
    const v = this.view.value;
    return v.def.charges - v.nudges.length;
  }

  get pending(): readonly Nudge[] {
    const v = this.view.value;
    return v.nudges.slice(v.revealed);
  }

  get busy(): boolean {
    return this.view.value.mode.kind === "reveal";
  }

  setYear(year: number): void {
    if (this.busy) return;
    const { startYear, endYear } = BALANCE.time;
    const y = Math.max(startYear, Math.min(endYear, Math.round(year)));
    const mode = this.view.value.mode.kind === "result" ? this.view.value.mode : { kind: "explore" as const };
    this.patch({ year: y, mode });
  }

  /** The player tapped a land tile. */
  tapTile(tile: number, x: number, y: number): void {
    const v = this.view.value;
    if (v.mode.kind === "reveal") return;
    if (v.mode.kind === "target") {
      if (v.mode.options.includes(tile)) this.place({ verb: "move", year: v.year, tile: v.mode.tile, to: tile });
      else this.patch({ mode: { kind: "explore" } });
      return;
    }
    if (this.chargesLeft <= 0 || v.year >= BALANCE.time.endYear) {
      this.patch({ mode: { kind: "explore" } });
      return;
    }
    const s = snapshotAt(v.shown, v.year);
    const plant = v.def.verbs.includes("plant") && canPlant(s, tile) && !this.pendingOn(tile);
    const move = v.def.verbs.includes("move") && this.moveTargets(tile).length > 0;
    this.patch({ mode: { kind: "menu", tile, x, y, plant, move } });
  }

  private pendingOn(tile: number): boolean {
    const v = this.view.value;
    return this.pending.some((n) => n.year === v.year && (n.tile === tile || (n.verb === "move" && n.to === tile)));
  }

  /** Where the boulder on `tile` could roll this year (none if there is no boulder). */
  moveTargets(tile: number): number[] {
    const v = this.view.value;
    const s = snapshotAt(v.shown, v.year);
    if (s.boulder[tile] !== 1 || this.pending.some((n) => n.verb === "move" && n.tile === tile)) return [];
    return (v.island.grid.neighbors[tile] ?? []).filter((n) => canReceiveBoulder(s, n) && !this.pendingOn(n));
  }

  closeMenu(): void {
    if (this.busy) return;
    const mode = this.view.value.mode;
    if (mode.kind === "menu" || mode.kind === "target") this.patch({ mode: { kind: "explore" } });
  }

  plant(): void {
    const mode = this.view.value.mode;
    if (mode.kind !== "menu" || !mode.plant) return;
    this.place({ verb: "plant", year: this.view.value.year, tile: mode.tile });
  }

  startMove(): void {
    const mode = this.view.value.mode;
    if (mode.kind !== "menu" || !mode.move) return;
    this.patch({ mode: { kind: "target", tile: mode.tile, options: this.moveTargets(mode.tile) } });
  }

  private place(nudge: Nudge): void {
    const v = this.view.value;
    if (!canNudge(v.island, snapshotAt(v.shown, nudge.year), nudge)) return;
    this.patch({ nudges: [...v.nudges, nudge], mode: { kind: "explore" } });
    // Out of nudges: the fast-forward starts by itself after a short beat.
    if (this.chargesLeft <= 0) {
      if (this.autoTimer) clearTimeout(this.autoTimer);
      this.autoTimer = setTimeout(() => this.fastForward(), AUTO_REVEAL_DELAY_MS);
    }
  }

  /** Reveal the pending nudges (or, with none, simply watch the rest of the century). */
  fastForward(): void {
    if (this.autoTimer) {
      clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
    const v = this.view.value;
    if (v.mode.kind === "reveal") return;
    const pending = this.pending;
    const { endYear } = BALANCE.time;
    if (pending.length > 0) {
      const shown = computeHistory(v.island, v.nudges);
      const from = Math.min(...pending.map((n) => n.year));
      const first = pending.find((n) => n.year === from);
      this.reveal = new Reveal(from, endYear);
      const waveTile = first ? (first.verb === "move" ? first.to : first.tile) : -1;
      this.patch({ shown, revealed: v.nudges.length, year: from, mode: { kind: "reveal" }, wave: waveTile >= 0 ? { tile: waveTile, t: 0 } : null });
    } else {
      if (v.year >= endYear) return;
      this.reveal = new Reveal(v.year, endYear);
      this.patch({ mode: { kind: "reveal" }, wave: null });
    }
  }

  /** Advance the reveal by one frame of real time. */
  tick(frameSeconds: number): void {
    const r = this.reveal;
    if (!r) return;
    r.advance(frameSeconds);
    const v = this.view.value;
    const wave = v.wave ? (r.progress < WAVE_SHARE ? { tile: v.wave.tile, t: r.progress / WAVE_SHARE } : null) : null;
    if (!r.done) {
      this.patch({ year: r.year, wave });
      return;
    }
    this.reveal = null;
    this.finish();
  }

  /** Skip to the end of the reveal (a tap during the time-lapse). */
  skipReveal(): void {
    if (!this.reveal) return;
    this.reveal = null;
    this.finish();
  }

  private finish(): void {
    const v = this.view.value;
    const year = BALANCE.time.endYear;
    const result = judge(v.def, v.shown);
    if (v.nudges.length === 0) {
      this.patch({ year, wave: null, result, mode: { kind: "explore" } });
      return;
    }
    const stars = result.complete ? (v.nudges.length <= v.def.par ? TWO_STARS : 1) : 0;
    const ledger = computeLedger(v.baseline, v.shown, v.def.from.family);
    let best = v.best;
    if (result.complete) {
      const prev = best[v.def.id];
      if (!prev || stars > prev.stars || (stars === prev.stars && v.nudges.length < prev.nudges)) {
        best = { ...best, [v.def.id]: { nudges: v.nudges.length, stars } };
      }
      this.hooks.onComplete(v.def.id, v.nudges.length, stars);
    }
    this.patch({ year, wave: null, result, best, triedOnce: v.triedOnce || !result.complete, mode: { kind: "result", result, stars, ledger } });
  }

  undo(): void {
    if (this.busy) return;
    const v = this.view.value;
    if (v.nudges.length === 0) return;
    const nudges = v.nudges.slice(0, -1);
    const revealed = Math.min(v.revealed, nudges.length);
    const shown = computeHistory(v.island, nudges.slice(0, revealed));
    this.patch({ nudges, revealed, shown, result: judge(v.def, shown), mode: { kind: "explore" } });
  }

  startOver(): void {
    if (this.busy) return;
    const v = this.view.value;
    this.patch({ nudges: [], revealed: 0, shown: v.baseline, result: judge(v.def, v.baseline), year: BALANCE.time.startYear, mode: { kind: "explore" } });
  }

  /** Back to the dial after reading the result, keeping the nudges. */
  dismissResult(): void {
    if (this.view.value.mode.kind === "result") this.patch({ mode: { kind: "explore" } });
  }

  goToLetter(index: number): void {
    if (this.busy || index < 0 || index >= COMMISSIONS.length) return;
    if (this.autoTimer) clearTimeout(this.autoTimer);
    this.view.set(this.letterView(index, this.view.value.best));
    this.hooks.onLetterChange(index);
  }

  /** Tiles the scene should ring as move targets. */
  get targets(): readonly number[] {
    const mode = this.view.value.mode;
    return mode.kind === "target" ? mode.options : [];
  }
}

export const LETTER_COUNT = COMMISSIONS.length;
