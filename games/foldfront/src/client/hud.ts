/** The DOM HUD: Forts, timer, leaderboard, feed, vitals, signature fold, creases, refold cards, overlays. */
import type { Translate } from "@studio/platform";
import { BALANCE } from "../content/balance";
import type { FormId } from "../content/forms";
import { FORMS, childrenOf, parentOf } from "../content/forms";
import { TEAM_PALETTES } from "../content/teams";
import type { RosterEntry, SnapFort, SnapYou } from "../net/protocol";
import type { CreaseTrack, TeamId } from "../sim/types";
import { formPreview } from "./sprites";

export interface HudModel {
  you: SnapYou | null;
  forts: SnapFort[];
  phase: "play" | "intermission";
  time: number;
  phaseLeft: number;
  winner: TeamId | -1;
  leaderboard: (readonly [number, number, number])[];
  rank: number;
  crews: number;
  roster: Map<number, RosterEntry>;
  online: boolean;
  touch: boolean;
}

export interface HudActions {
  crease(track: CreaseTrack): void;
  refold(form: FormId): void;
  keepForm(): void;
  setAbilityButton(down: boolean): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const TOAST_SECONDS = 3.2;
const FEED_SECONDS = 5;
const MAX_TOASTS = 3;
const MAX_FEED = 4;
const LEADERBOARD_ROWS = 8;
/** A paper clip: marks bot crews honestly without extra text. */
const BOT_ICON =
  '<svg viewBox="0 0 10 18" width="0.6em" height="1em" aria-hidden="true"><path d="M7 5v8a2 2 0 0 1-4 0V4a3 3 0 0 1 6 0v9a4 4 0 0 1-8 0V6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

export class Hud {
  readonly root: HTMLElement;
  readonly minimap: HTMLCanvasElement;
  private readonly fortRows: { row: HTMLElement; bar: HTMLElement; lvl: HTMLElement; name: HTMLElement }[] = [];
  private readonly timer: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly board: HTMLElement;
  private readonly feed: HTMLElement;
  private readonly hull: HTMLElement;
  private readonly chain: HTMLElement;
  private readonly chainText: HTMLElement;
  private readonly folds: HTMLElement;
  private readonly abilityBtn: HTMLButtonElement;
  private readonly abilityCd: HTMLElement;
  private readonly abilityName: HTMLElement;
  private readonly creaseBtns: { btn: HTMLButtonElement; pips: HTMLElement[]; cost: HTMLElement }[] = [];
  private readonly refoldBtn: HTMLButtonElement;
  private readonly refoldPanel: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly death: HTMLElement;
  private readonly deathBy: HTMLElement;
  private readonly deathTimer: HTMLElement;
  private readonly deathAs: HTMLElement;
  private readonly adBtn: HTMLButtonElement;
  private readonly end: HTMLElement;
  private readonly endTitle: HTMLElement;
  private readonly endStats: HTMLElement;
  private readonly endNext: HTMLElement;
  private readonly hint: HTMLElement;
  private hintText: string | null = null;
  private panelOpen = false;
  private panelKey = "";
  private lastKey = "";
  private killerName = "";
  /** Rewarded ad offer is shown only when the platform can serve one. */
  adsAvailable = true;

  constructor(
    parent: HTMLElement,
    private readonly t: Translate,
    private readonly actions: HudActions,
  ) {
    this.root = el("div", "", parent);
    this.root.id = "hud";
    const r = this.root;

    const forts = el("div", "panel", r);
    forts.id = "forts";
    forts.dataset.testid = "forts";
    for (let i = 0; i < BALANCE.teams.count; i++) {
      const p = TEAM_PALETTES[i] as (typeof TEAM_PALETTES)[number];
      const row = el("div", "fort-row", forts);
      const chip = el("i", "chip", row);
      chip.style.background = p.base;
      const name = el("span", "fort-name", row, t(`team.${p.key}`));
      const bar = el("div", "bar", row);
      const fill = el("i", "", bar);
      fill.style.background = p.base;
      const lvl = el("span", "fort-lvl", row);
      this.fortRows.push({ row, bar: fill, lvl, name });
    }

    this.timer = el("div", "panel", r);
    this.timer.id = "timer";
    this.timer.dataset.testid = "timer";
    this.toasts = el("div", "", r);
    this.toasts.id = "toasts";

    this.board = el("div", "panel", r);
    this.board.id = "board";
    this.board.dataset.testid = "leaderboard";
    this.feed = el("div", "", r);
    this.feed.id = "feed";

    const vitals = el("div", "panel", r);
    vitals.id = "vitals";
    vitals.dataset.testid = "vitals";
    const hv = el("div", "vital", vitals);
    el("span", "", hv, t("hud.hull"));
    this.hull = el("i", "", el("div", "bar", hv));
    this.hull.style.background = "#7CF29A";
    const cv = el("div", "vital", vitals);
    this.chainText = el("span", "", cv, t("hud.chain"));
    this.chain = el("i", "", el("div", "bar", cv));
    this.chain.style.background = "#fbf7ee";
    this.folds = el("div", "folds", vitals);
    this.folds.dataset.testid = "folds";

    const acts = el("div", "", r);
    acts.id = "actions";
    this.abilityBtn = el("button", "ability", acts);
    this.abilityBtn.dataset.testid = "ability";
    this.abilityCd = el("i", "cd", this.abilityBtn);
    this.abilityName = el("span", "ab-name", this.abilityBtn);
    const press = (down: boolean) => (e: Event) => {
      e.preventDefault();
      this.actions.setAbilityButton(down);
    };
    this.abilityBtn.addEventListener("pointerdown", press(true));
    this.abilityBtn.addEventListener("pointerup", press(false));
    this.abilityBtn.addEventListener("pointerleave", press(false));
    for (let i = 0; i < 4; i++) {
      const btn = el("button", "crease", acts);
      btn.dataset.testid = `crease-${i}`;
      el("div", "", btn, t(`crease.${i}`));
      const pipsBox = el("div", "pips", btn);
      const pips = Array.from({ length: BALANCE.creases.maxLevel }, () => el("i", "", pipsBox));
      const cost = el("div", "cost", btn);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.actions.crease(i as CreaseTrack);
      });
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
      this.creaseBtns.push({ btn, pips, cost });
    }
    this.refoldBtn = el("button", "refold-btn hidden", acts);
    this.refoldBtn.dataset.testid = "refold";
    this.refoldBtn.addEventListener("click", () => this.toggleRefold());

    this.refoldPanel = el("div", "panel hidden", r);
    this.refoldPanel.id = "refold-panel";
    this.refoldPanel.dataset.testid = "refold-panel";
    el("div", "title", this.refoldPanel, t("hud.chooseForm"));
    this.cards = el("div", "cards", this.refoldPanel);

    this.minimap = el("canvas", "panel", r);
    this.minimap.id = "minimap";

    this.death = el("div", "overlay hidden", r);
    this.death.dataset.testid = "death";
    const db = el("div", "box panel", this.death);
    el("h2", "", db, t("death.title"));
    this.deathBy = el("div", "sub", db);
    this.deathTimer = el("div", "", db);
    this.deathAs = el("div", "sub", db);
    this.adBtn = el("button", "ad-btn", db);
    this.adBtn.addEventListener("click", () => this.actions.keepForm());

    this.end = el("div", "overlay hidden", r);
    this.end.dataset.testid = "end";
    const eb = el("div", "box panel", this.end);
    this.endTitle = el("h2", "", eb);
    this.endStats = el("div", "sub", eb);
    this.endNext = el("div", "", eb);

    this.hint = el("div", "panel hidden", r);
    this.hint.id = "hint";
    this.hint.dataset.testid = "hint";
  }

  // ───────────────────────────── transient messages ─────────────────────────────

  toast(text: string, color = "#fbf7ee"): void {
    const d = el("div", "toast panel", this.toasts, text);
    d.style.color = color;
    while (this.toasts.children.length > MAX_TOASTS) this.toasts.firstElementChild?.remove();
    setTimeout(() => d.remove(), TOAST_SECONDS * 1000);
  }

  feedLine(text: string, color: string): void {
    const d = el("div", "feed-line panel", this.feed, text);
    d.style.color = color;
    while (this.feed.children.length > MAX_FEED) this.feed.firstElementChild?.remove();
    setTimeout(() => d.remove(), FEED_SECONDS * 1000);
  }

  setHint(text: string | null): void {
    this.hintText = text;
    if (text && this.hint.textContent !== text) this.hint.textContent = text;
    this.syncHint();
  }

  /** The hint sits above the action bar; hide it whenever the refold card panel would share that space. */
  private syncHint(): void {
    this.hint.classList.toggle("hidden", !this.hintText || this.panelOpen);
  }

  setKiller(name: string): void {
    this.killerName = name;
  }

  get refoldOpen(): boolean {
    return this.panelOpen;
  }

  toggleRefold(open = !this.panelOpen): void {
    this.panelOpen = open;
    this.refoldPanel.classList.toggle("hidden", !open);
    this.syncHint();
  }

  // ───────────────────────────── per-frame update ─────────────────────────────

  update(m: HudModel): void {
    const t = this.t;
    const y = m.you;
    // Forts.
    m.forts.forEach((f, i) => {
      const r = this.fortRows[i];
      if (!r) return;
      r.bar.style.width = `${f.maxHp > 0 ? (100 * f.hp) / f.maxHp : 0}%`;
      r.lvl.textContent = f.alive ? t("hud.lvl", { level: f.level }) : "×";
      r.row.classList.toggle("down", !f.alive);
      r.row.classList.toggle("mine", y?.team === i);
    });
    // Timer.
    const cease = m.phase === "play" && m.time < BALANCE.match.ceasefireSeconds;
    this.timer.classList.toggle("ceasefire", cease);
    this.timer.textContent = cease
      ? t("hud.ceasefire", { time: clock(BALANCE.match.ceasefireSeconds - m.time) })
      : t("hud.time", { time: clock(m.phase === "play" ? BALANCE.match.durationSeconds - m.time : 0) });
    // Leaderboard (rebuilt only when it changes).
    const key = JSON.stringify([m.leaderboard, m.rank, y?.id, [...m.roster.values()].map((c) => c.team).join("")]);
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.board.replaceChildren();
      const head = el("div", "lb-head", this.board);
      el("span", "", head, m.online ? t("hud.online") : t("hud.local"));
      el("span", "lb-score", head, m.rank > 0 ? t("hud.rank", { rank: m.rank, crews: m.crews }) : "");
      m.leaderboard.slice(0, LEADERBOARD_ROWS).forEach(([id, score], i) => {
        const c = m.roster.get(id);
        const row = el("div", `lb-row${id === y?.id ? " me" : ""}`, this.board);
        el("span", "", row, `${i + 1}`);
        const name = el("span", "lb-name", row, c?.name ?? "?");
        if (c) name.style.color = id === y?.id ? "" : (TEAM_PALETTES[c.team]?.light ?? "");
        if (c?.bot) {
          const clip = el("i", "lb-bot", name);
          clip.title = t("badge.bot");
          clip.innerHTML = BOT_ICON;
        }
        el("span", "lb-score", row, String(score));
      });
      this.root.style.setProperty("--board-h", `${this.board.offsetHeight + 8}px`);
    }
    // Vitals.
    if (y) {
      this.hull.style.width = `${Math.max(0, (100 * y.hp) / y.maxHp)}%`;
      this.chain.style.width = `${y.cap > 0 ? (100 * y.links) / y.cap : 0}%`;
      this.chain.style.background = y.links >= y.cap ? "#ffd34d" : "#fbf7ee";
      this.chainText.textContent = `${y.links}/${y.cap}`;
      this.folds.replaceChildren(document.createTextNode(`${y.wallet} `), el("small", "", undefined, t("hud.folds")));
      // Signature fold.
      const ab = FORMS[y.form].ability;
      this.abilityName.replaceChildren(
        document.createTextNode(t(`ability.${ab.kind}`)),
        el("span", "ab-key", undefined, m.touch ? "" : "Space"),
      );
      const ready = y.abilityCd <= 0 && y.alive;
      this.abilityBtn.classList.toggle("ready", ready);
      const deg = Math.round(360 * y.abilityCd);
      this.abilityCd.style.background = deg > 0 ? `conic-gradient(rgba(5,8,20,0.75) ${deg}deg, transparent 0)` : "transparent";
      // Creases.
      this.creaseBtns.forEach((b, i) => {
        const level = y.creases[i] ?? 0;
        const cost = BALANCE.creases.costs[level];
        b.pips.forEach((p, j) => p.classList.toggle("on", j < level));
        const maxed = cost === undefined;
        b.cost.textContent = maxed ? t("hud.max") : m.touch ? `${cost}` : `${cost} · ${i + 1}`;
        b.btn.disabled = maxed || !y.alive || m.phase !== "play";
        b.btn.classList.toggle("afford", !maxed && y.wallet >= cost);
      });
      // Refold.
      const kids = childrenOf(y.form);
      const cost = kids[0] ? (BALANCE.refold.costs[FORMS[kids[0]].tier - 1] ?? 0) : 0;
      const canRefold = kids.length > 0 && y.alive && y.wallet >= cost && m.phase === "play";
      this.refoldBtn.classList.toggle("hidden", !canRefold);
      this.refoldBtn.textContent = `${t("hud.refold")} ▸ ${m.touch ? "" : "R"}`;
      if (!canRefold && this.panelOpen) this.toggleRefold(false);
      const pk = `${y.form}:${y.team}`;
      if (pk !== this.panelKey) {
        this.panelKey = pk;
        this.cards.replaceChildren();
        kids.forEach((k, i) => {
          const card = el("button", "card", this.cards);
          card.dataset.testid = `card-${k}`;
          card.appendChild(formPreview(k, y.team, 96));
          el("div", "c-name", card, `${t(`form.${k}`)}${m.touch ? "" : ` · ${i + 1}`}`);
          el("div", "c-role", card, t(`role.${k}`));
          el("div", "c-ab", card, t(`ability.${FORMS[k].ability.kind}`));
          card.addEventListener("click", () => {
            this.actions.refold(k);
            this.toggleRefold(false);
          });
        });
      }
      // Death overlay.
      const dead = !y.alive && m.phase === "play";
      this.death.classList.toggle("hidden", !dead);
      if (dead) {
        this.deathBy.textContent = this.killerName ? t("death.by", { name: this.killerName }) : "";
        this.deathTimer.textContent = t("death.respawn", { time: y.respawnIn.toFixed(1) });
        const loses = parentOf(y.form) !== y.form && !y.keepForm;
        this.deathAs.textContent = t("death.as", { form: t(`form.${y.keepForm ? y.form : parentOf(y.form)}`) });
        this.adBtn.classList.toggle("hidden", !loses || !this.adsAvailable);
        this.adBtn.textContent = `▶ ${t("death.keep", { form: t(`form.${y.form}`) })}`;
      }
    }
    // End of match.
    const ended = m.phase === "intermission";
    this.end.classList.toggle("hidden", !ended);
    if (ended && m.winner !== -1) {
      const p = TEAM_PALETTES[m.winner];
      const mine = y?.team === m.winner;
      this.endTitle.textContent = mine ? t("end.yourTeam") : t("end.win", { team: t(`team.${p?.key ?? "ember"}`) });
      this.endTitle.style.color = p?.base ?? "";
      this.endStats.textContent = t("end.stats", { score: Math.round(y?.score ?? 0), kills: y?.kills ?? 0 });
      this.endNext.textContent = t("end.next", { time: clock(m.phaseLeft) });
      this.death.classList.add("hidden");
    }
  }
}
