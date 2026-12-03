import type { Translate } from "@studio/platform";
import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { BALANCE } from "../content/balance";
import { BUILD_TABS, BUILDINGS } from "../content/buildings";
import { ACHIEVEMENTS } from "../content/achievements";
import { CHRONICLE } from "../content/chronicle";
import { UPGRADES } from "../content/upgrades";
import type { Island } from "../sim/island";
import { safeYear, type QuestDef, type QuestProgress } from "../sim/quests";
import type { BuildingKind, Resource } from "../sim/types";
import type { Game, GameView, Letter, Menu } from "./game";
import type { Store } from "./store";

function useStore<T>(store: Store<T>): T {
  const [value, setValue] = useState(store.value);
  useEffect(() => store.subscribe(setValue), [store]);
  return value;
}

interface Props {
  readonly game: Game;
  readonly t: Translate;
}

type IconName = Resource | "home" | "people" | "happy" | "idle" | "rewind" | "sound" | "muted" | "winter" | "flood" | "storm" | "fire" | "blight" | "chrono" | "book";

/** Small hand-drawn icons (inline SVG, so they stay crisp at any size). */
export function Icon({ name, size = 18 }: { name: IconName; size?: number }): JSX.Element | null {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, class: `icon icon-${name}` } as const;
  switch (name) {
    case "wood":
      return (
        <svg {...common}>
          <rect x="2" y="8" width="17" height="9" rx="4.5" fill="#9a6a3f" />
          <ellipse cx="18" cy="12.5" rx="4" ry="4.5" fill="#e4c08a" stroke="#9a6a3f" stroke-width="1.4" />
          <ellipse cx="18" cy="12.5" rx="1.6" ry="2" fill="none" stroke="#b5874f" stroke-width="1" />
        </svg>
      );
    case "food":
      return (
        <svg {...common}>
          <path d="M12 21V8" stroke="#c99a3c" stroke-width="2" />
          {[5, 9, 13].map((y) => (
            <g key={y}>
              <ellipse cx="9.2" cy={y + 1} rx="2.2" ry="3.4" transform={`rotate(-30 9.2 ${y + 1})`} fill="#f0c75e" />
              <ellipse cx="14.8" cy={y + 1} rx="2.2" ry="3.4" transform={`rotate(30 14.8 ${y + 1})`} fill="#f0c75e" />
            </g>
          ))}
        </svg>
      );
    case "stone":
      return (
        <svg {...common}>
          <path d="M3 17l3-8 6-3 7 3 2 8-6 3H8z" fill="#a9a59d" stroke="#6f6b64" stroke-width="1.3" />
          <path d="M6 9l6 3 7-3M12 12v8" stroke="#6f6b64" stroke-width="1" fill="none" />
        </svg>
      );
    case "home":
      return (
        <svg {...common}>
          <path d="M3 11l9-7 9 7v10H3z" fill="#e9dcc3" />
          <path d="M1.5 11.5L12 3l10.5 8.5" stroke="#b8432f" stroke-width="2.4" fill="none" stroke-linejoin="round" />
          <rect x="10" y="14" width="4" height="7" fill="#6b4a33" />
        </svg>
      );
    case "people":
      return (
        <svg {...common}>
          <circle cx="12" cy="7" r="3.6" fill="#f2c6a0" />
          <path d="M5 21c0-5 3-8 7-8s7 3 7 8z" fill="#d0574a" />
        </svg>
      );
    case "idle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" />
        </svg>
      );
    case "happy":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="#ffd36b" />
          <circle cx="8.8" cy="10" r="1.3" fill="#3a2a12" />
          <circle cx="15.2" cy="10" r="1.3" fill="#3a2a12" />
          <path d="M7.5 14c1.2 2 2.7 3 4.5 3s3.3-1 4.5-3" stroke="#3a2a12" stroke-width="1.6" fill="none" stroke-linecap="round" />
        </svg>
      );
    case "rewind":
      return (
        <svg {...common}>
          <path d="M11 6L3 12l8 6zM21 6l-8 6 8 6z" fill="currentColor" />
        </svg>
      );
    case "sound":
      return (
        <svg {...common}>
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          <path d="M16 8c1.5 1.2 1.5 6.8 0 8M18.5 5.5c3 2.5 3 10.5 0 13" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" />
        </svg>
      );
    case "muted":
      return (
        <svg {...common}>
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case "winter":
      return (
        <svg {...common}>
          <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" stroke="#cdeeff" stroke-width="2" stroke-linecap="round" />
        </svg>
      );
    case "flood":
      return (
        <svg {...common}>
          <path d="M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z" fill="#6fb6ff" />
        </svg>
      );
    case "tools":
      return (
        <svg {...common}>
          <path d="M14.5 3.5a4.5 4.5 0 0 0-4.3 5.8L3.5 16a2 2 0 1 0 2.9 2.9l6.7-6.7a4.5 4.5 0 0 0 5.8-4.3l-2.6 2.6-2.4-.6-.6-2.4z" fill="#b9c3cc" stroke="#5d6a75" stroke-width="1.2" />
        </svg>
      );
    case "gold":
      return (
        <svg {...common}>
          <ellipse cx="12" cy="15" rx="8" ry="3.5" fill="#b8860b" />
          <ellipse cx="12" cy="13" rx="8" ry="3.5" fill="#e8b923" />
          <ellipse cx="12" cy="10" rx="6.5" ry="2.8" fill="#f6d55c" stroke="#b8860b" stroke-width="1" />
        </svg>
      );
    case "storm":
      return (
        <svg {...common}>
          <path d="M6 12a4 4 0 0 1 1-7.9A5 5 0 0 1 17 5a3.5 3.5 0 0 1 0 7z" fill="#9fb4c8" />
          <path d="M12 11l-3 6h3l-2 5 6-8h-3l2-3z" fill="#ffe066" />
        </svg>
      );
    case "fire":
      return (
        <svg {...common}>
          <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="#ff7a2f" />
          <path d="M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2.5 3-5z" fill="#ffd166" />
        </svg>
      );
    case "blight":
      return (
        <svg {...common}>
          <path d="M12 21V9" stroke="#8a6d3b" stroke-width="2" />
          <ellipse cx="9" cy="10" rx="2.4" ry="3.6" transform="rotate(-30 9 10)" fill="#a58a4a" />
          <ellipse cx="15" cy="10" rx="2.4" ry="3.6" transform="rotate(30 15 10)" fill="#7c6a3a" />
          <circle cx="17" cy="16" r="2" fill="#6b4f2a" />
          <circle cx="7" cy="17" r="1.5" fill="#6b4f2a" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
        </svg>
      );
    case "chrono":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" fill="#173247" stroke="#9fe8ff" stroke-width="2" />
          <path d="M12 6v6l4 3" stroke="#9fe8ff" stroke-width="2" fill="none" stroke-linecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Top bar

function TopBar({ t, v }: Props & { v: GameView }) {
  const winterAt = BALANCE.time.winterTick / BALANCE.time.ticksPerYear;
  const shortFood = v.winter.food > v.resources.food;
  const shortWood = v.winter.wood > v.resources.wood;
  const chip = (name: IconName, value: string, label: string, cls = "") => (
    <div class={`chip ${cls}`} title={label} aria-label={`${label}: ${value}`}>
      <Icon name={name} />
      <span>{value}</span>
    </div>
  );
  return (
    <header class="topbar" data-testid="topbar">
      <div class="when">
        <div class="year" data-testid="year">
          {v.year}
        </div>
        <div class="era">{t(`era.${v.era}`)}</div>
        <div class="season" aria-hidden="true">
          <div class="season-fill" style={{ width: `${v.yearFraction * 100}%` }} />
          <div class="season-winter" style={{ left: `${winterAt * 100}%` }} />
        </div>
      </div>
      <div class="chips">
        {chip("wood", `${v.resources.wood}`, t("res.wood"), v.resources.wood >= v.storage ? "full" : "")}
        {chip("food", `${v.resources.food}`, t("res.food"), v.resources.food >= v.storage ? "full" : "")}
        {v.era >= 2 || v.resources.stone > 0 ? chip("stone", `${v.resources.stone}`, t("res.stone")) : null}
        {v.era >= 3 || v.resources.tools > 0 ? chip("tools", `${v.resources.tools}`, t("res.tools"), v.resources.tools > 0 ? "boost" : "") : null}
        {v.era >= 3 || v.resources.gold > 0 ? chip("gold", `${v.resources.gold}`, t("res.gold")) : null}
        {chip("people", `${v.people}`, t("res.people"))}
        {chip("home", `${Math.min(v.people, v.beds)}/${v.beds}`, t("res.beds"), v.people >= v.beds ? "warn" : "")}
        {v.idle > 0 ? chip("idle", `${v.idle}`, t("res.idle"), "warn") : null}
        {chip("happy", `${v.happiness}`, t("res.happiness"), v.happiness < BALANCE.people.leaveHappiness + 10 ? "warn" : "")}
      </div>
      <div class={`winter-need ${shortFood || shortWood ? "short" : ""} ${v.winter.harsh ? "harsh" : ""}`} data-testid="winter">
        <Icon name="winter" size={16} />
        <span class="winter-label">{t(v.winter.harsh ? "winter.harsh" : "winter.needs")}</span>
        <span class={shortFood ? "bad" : ""}>
          <Icon name="food" size={14} />
          {v.winter.food}
        </span>
        <span class={shortWood ? "bad" : ""}>
          <Icon name="wood" size={14} />
          {v.winter.wood}
        </span>
      </div>
    </header>
  );
}

function Controls({ game, t, v }: Props & { v: GameView }) {
  return (
    <div class="controls">
      {BALANCE.time.speeds.map((sp, i) => (
        <button key={sp} class={`speed ${v.speed === i ? "on" : ""}`} aria-pressed={v.speed === i} aria-label={sp === 0 ? t("speed.pause") : t("speed.x", { x: sp })} onClick={() => game.setSpeed(i)}>
          {sp === 0 ? "❚❚" : `${sp}×`}
        </button>
      ))}
      <button class="icon-btn" aria-label={t("chronicle.title")} title={t("chronicle.title")} onClick={() => game.openChronicle(!v.chronicleOpen)} data-testid="chronicle-btn">
        <Icon name="book" size={20} />
      </button>
      <button class="icon-btn" aria-label={t(v.muted ? "button.unmute" : "button.mute")} onClick={() => game.toggleMute()}>
        <Icon name={v.muted ? "muted" : "sound"} size={20} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Letters from the future

function questText(t: Translate, q: QuestDef, island: Island): string {
  const g = q.goal;
  switch (g.kind) {
    case "build":
      return t(`quest.${q.id}`, { count: g.count });
    case "people":
      return t("quest.people", { count: g.count });
    case "era":
      return t("quest.era", { era: t(`era.${g.era}`) });
    case "stock":
      return t("quest.stock", { amount: g.amount, resource: t(`res.${g.resource}`) });
    case "safe":
      return t(`quest.safe.${g.disaster}`, { year: safeYear(island, g) ?? "" });
    case "family":
      return t("quest.family", { family: t(`family.${g.family}`), year: g.year });
  }
}

function progressText(t: Translate, l: Letter): string {
  const g = l.def.goal;
  if (g.kind === "safe") return l.progress.failed ? t("letter.failed") : t("letter.waiting");
  if (g.kind === "family") return l.progress.done ? "✓" : t("letter.until", { year: g.year });
  if (g.kind === "era") return "";
  return `${Math.min(l.progress.value, l.progress.target)}/${l.progress.target}`;
}

function fadedText(t: Translate, q: QuestDef, p: QuestProgress | undefined): string {
  const who = { name: t(`person.${q.from.name}`), family: t(`family.${q.from.family}`) };
  return p?.erased !== undefined ? t("letter.erased", { ...who, year: p.erased }) : t("letter.faded", who);
}

function EraGoal({ t, v }: Props & { v: GameView }) {
  if (v.nextEra.length === 0) return null;
  return (
    <div class="era-goal" data-testid="era-goal">
      <span class="eg-label">{t("eraGoal.next", { era: t(`era.${v.era + 1}`) })}</span>
      {v.nextEra.map((r) => (
        <span key={r.what} class={`eg-need ${r.have >= r.need ? "met" : ""}`}>
          {r.what === "people" || r.what === "houses" ? `${Math.min(r.have, r.need)}/${r.need} ${t(`eraGoal.${r.what}`)}` : `${r.have >= r.need ? "✓" : "○"} ${t(`building.${r.what}`)}`}
        </span>
      ))}
    </div>
  );
}

function Letters({ game, t, v }: Props & { v: GameView }) {
  const [open, setOpen] = useState(true);
  return (
    <aside class={`letters ${open ? "" : "closed"}`} data-testid="letters">
      <EraGoal game={game} t={t} v={v} />
      <button class="letters-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{t("letters.title")}</span>
        <span class="caret">{open ? "▾" : "▸"}</span>
      </button>
      {open &&
        v.letters.map((l) => (
          <div class="letter-card" key={l.def.id} data-testid={`letter-${l.def.id}`}>
            <div class="seal">{t(`person.${l.def.from.name}`).charAt(0)}</div>
            <div class="letter-body">
              <div class="letter-from">{t("letter.from", { name: t(`person.${l.def.from.name}`), family: t(`family.${l.def.from.family}`) })}</div>
              <div class="letter-ask">{questText(t, l.def, game.island)}</div>
            </div>
            <div class="letter-side">
              <div class="letter-progress">{progressText(t, l)}</div>
              <div class="letter-reward">
                +{l.def.chrono}
                <Icon name="chrono" size={13} />
                {l.def.charge ? (
                  <span class="reward-charge" title={t("letter.chargeReward")}>
                    <Icon name="rewind" size={12} />
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      {open && v.faded.length > 0 ? (
        <div class="faded" data-testid="faded">
          {v.faded.slice(0, 2).map((f) => (
            <div key={f.def.id} class={`faded-line ${f.progress.erased !== undefined ? "erased" : ""}`}>
              {fadedText(t, f.def, f.progress)}
            </div>
          ))}
        </div>
      ) : null}
    </aside>
  );
}

// ---------------------------------------------------------------------------------------------
// Timeline and the time machine

function Timeline({ game, t, v }: Props & { v: GameView }) {
  const { startYear, endYear } = BALANCE.time;
  const span = endYear - startYear;
  const pos = (y: number) => `${((y - startYear) / span) * 100}%`;
  const now = v.year + v.yearFraction;
  return (
    <footer class="timeline" data-testid="timeline">
      <div class="track-wrap">
        <div class="track">
          <div class="track-past" style={{ width: pos(now) }} />
          <div class="track-sight" style={{ left: pos(now), width: `${(Math.min(v.foresight, endYear - now) / span) * 100}%` }} />
          {v.marks.map((m) => {
            const past = m.year < v.year;
            const cls = `mark ${m.kind} ${m.known || past ? "known" : "rumour"} ${past ? "past" : ""} ${m.losses ? "lost" : ""}`;
            const label = t(`mark.${m.kind}`, { year: m.year });
            return (
              <span key={`${m.kind}${m.year}`} class={cls} style={{ left: pos(m.year) }} title={m.known || past ? label : t("mark.unknown")}>
                {m.known || past ? <Icon name={m.kind} size={14} /> : <span class="dot" />}
              </span>
            );
          })}
          <div class="now" style={{ left: pos(now) }} />
        </div>
        <div class="ends">
          <span>{startYear}</span>
          <span class="sight-label">
            {v.daily ? t("timeline.daily", { boon: t(`daily.boon.${v.daily.boon.id}`), bane: t(`daily.bane.${v.daily.bane.id}`) }) : t(`island.${v.island}`)} · {t("timeline.foresight", { years: v.foresight })}
          </span>
          <span>{endYear}</span>
        </div>
      </div>
      <button class={`rewind ${v.rewindNudge ? "nudge" : ""}`} data-testid="rewind" disabled={v.charges <= 0} aria-label={t("rewind.button", { n: v.charges })} onClick={() => game.toggleRewind()}>
        <Icon name="rewind" size={20} />
        <span class="rewind-label">{t("rewind.label")}</span>
        <span class="pips">
          {Array.from({ length: Math.max(v.charges, 1) }, (_, i) => (
            <span key={i} class={`pip ${i < v.charges ? "full" : ""}`} />
          ))}
        </span>
      </button>
      {v.adCharge && !v.rewindOpen ? (
        <button class="ad-btn rewind-ad" disabled={v.adBusy} onClick={() => void game.adForCharge()} data-testid="ad-charge">
          <span class="ad-mark">▶</span> {t("ad.charge")}
        </button>
      ) : null}
      {v.rewindOpen ? (
        <div class="rewind-pop" data-testid="rewind-pop">
          <div class="rewind-title">{t("rewind.title")}</div>
          <div class="rewind-help">{t("rewind.help")}</div>
          <div class="rewind-options">
            {v.rewindTargets.map((r) => (
              <button key={r.years} class="primary" disabled={r.year >= v.year} onClick={() => game.rewind(r.years)} data-testid={`rewind-${r.years}`}>
                <span>{t("rewind.option", { years: r.years, year: r.year })}</span>
                {r.risk.length > 0 && r.year < v.year ? <span class="rewind-risk">{t("rewind.risk", { families: r.risk.map((f) => t(`family.${f}`)).join(", ") })}</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </footer>
  );
}

// ---------------------------------------------------------------------------------------------
// Build menu and building info

const MENU_W = 236;
const NARROW = 1000;
const MENU_W2 = 340;
/** The build menu is a little wider than the info card, to fit its tabs. */
const TAB_EXTRA = 44;
const EDGE = 8;
const TILE_CLEAR = 26;
/** Menus stay between the top bar and the timeline. */
const TOP_BAR = 62;
const BOTTOM_BAR = 74;

function place(menu: NonNullable<Menu>, width: number, height: number): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = menu.x + TILE_CLEAR;
  if (left + width > vw - EDGE) left = menu.x - TILE_CLEAR - width;
  left = Math.max(EDGE, Math.min(vw - width - EDGE, left));
  const top = Math.max(TOP_BAR, Math.min(vh - BOTTOM_BAR - height, menu.y - height / 2));
  return { left, top };
}

function Cost({ kind }: { kind: BuildingKind }) {
  const c = BUILDINGS[kind].cost;
  return (
    <span class="cost">
      {(Object.keys(c) as Resource[]).map((r) => (
        <span key={r}>
          <Icon name={r} size={14} />
          {c[r]}
        </span>
      ))}
    </span>
  );
}

function BuildMenu({ game, t, v }: Props & { v: GameView }) {
  const m = v.menu;
  if (!m) return null;
  if (m.kind === "build") {
    const rowH = 48;
    const tab = BUILD_TABS.find((x) => x.id === v.tab) ?? BUILD_TABS[0]!;
    const options = m.options.filter((o) => tab.kinds.includes(o.kind));
    // Two columns when one would not fit between the bars.
    const room = window.innerHeight - TOP_BAR - BOTTOM_BAR;
    const head = 86;
    const cols = head + options.length * rowH > room ? 2 : 1;
    const width = cols === 2 ? MENU_W2 : MENU_W + TAB_EXTRA;
    const height = head + Math.ceil(Math.max(1, options.length) / cols) * rowH;
    const at = place(m, width, height);
    return (
      <div class={`menu cols-${cols}`} style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${width}px` }} data-testid="build-menu">
        <div class="menu-title">{t("build.title")}</div>
        <div class="tabs" role="tablist">
          {BUILD_TABS.map((x) => {
            const hinted = m.options.some((o) => o.hinted && x.kinds.includes(o.kind));
            return (
              <button key={x.id} role="tab" aria-selected={x.id === tab.id} class={`tab ${x.id === tab.id ? "on" : ""} ${hinted && x.id !== tab.id ? "hinted" : ""}`} onClick={() => game.setTab(x.id)} data-testid={`tab-${x.id}`}>
                {t(`tab.${x.id}`)}
              </button>
            );
          })}
        </div>
        <div class="menu-list">
          {options.map((o) => (
            <button
              key={o.kind}
              class={`build-option ${o.hinted ? "hinted" : ""} ${o.problem ? "blocked" : ""}`}
              disabled={o.problem !== null}
              onClick={() => game.build(o.kind)}
              data-testid={`build-${o.kind}`}
              title={t(`building.${o.kind}.desc`)}
            >
              <span class="bo-name">
                {t(`building.${o.kind}`)}
                {o.protects !== undefined && !o.problem ? <span class={`bo-protects ${o.protects > 0 ? "some" : ""}`}>{t("build.protects", { n: o.protects })}</span> : null}
              </span>
              {o.problem && o.problem !== "cost" ? <span class="bo-why">{t(`problem.${o.problem}`, { era: t(`era.${BUILDINGS[o.kind].era}`) })}</span> : <Cost kind={o.kind} />}
            </button>
          ))}
          {options.length === 0 ? <div class="menu-empty">{t("build.later")}</div> : null}
        </div>
      </div>
    );
  }
  const b = m.building;
  const def = BUILDINGS[b.kind];
  const height = m.upgrade !== undefined ? 250 : 190;
  const at = place(m, MENU_W, height);
  return (
    <div class="menu info" style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${MENU_W}px` }} data-testid="info-menu">
      <div class="menu-title">{t(`building.${b.kind}`)}</div>
      <div class="info-desc">{t(`building.${b.kind}.desc`)}</div>
      <div class={`info-status s-${m.status}`}>{t(`status.${m.status}`)}</div>
      {def.workers > 0 && b.built && b.ruin === 0 ? <div class="info-line">{t("info.workers", { n: m.workers, max: def.workers })}</div> : null}
      {b.kind === "house" && b.built ? <div class="info-line">{t(b.level > 1 ? "info.townhouse" : "info.residents", { n: m.residents, max: m.beds })}</div> : null}
      {m.upgrade !== undefined && m.upgrade !== "site" ? (
        <button class="primary" disabled={m.upgrade !== null} onClick={() => game.upgrade()} data-testid="upgrade-house" title={t("button.upgradeDesc")}>
          <span>{m.upgrade === "era" ? t("button.upgradeEra", { era: t("era.3") }) : t("button.upgrade")}</span>
          {m.upgrade === "era" ? null : (
            <span class="cost">
              <span>
                <Icon name="wood" size={14} />
                {BALANCE.houses.upgradeWood}
              </span>
              <span>
                <Icon name="stone" size={14} />
                {BALANCE.houses.upgradeStone}
              </span>
            </span>
          )}
        </button>
      ) : null}
      {b.kind !== "dock" ? (
        <button class="secondary" onClick={() => game.demolish()} data-testid="demolish">
          {t(b.ruin > 0 ? "button.clearRuin" : b.built ? "button.demolish" : "button.cancelSite")}
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Floating feedback

function Feedback({ t, v }: Props & { v: GameView }) {
  return (
    <>
      <div class="toasts" aria-live="polite">
        {v.toasts.map((x) => (
          <div key={x.id} class={`toast ${x.tone}`}>
            {t(x.key, { ...x.params, ...(typeof x.params.family === "string" && x.params.family ? { family: t(`family.${x.params.family}`) } : {}), ...(typeof x.params.name === "string" && x.params.name ? { name: t(`person.${x.params.name}`) } : {}), ...(typeof x.params.entry === "string" ? { entry: t(x.params.entry) } : {}) })}
          </div>
        ))}
      </div>
      <div class="pops" aria-hidden="true">
        {v.pops.map((p) => (
          <div key={p.id} class={`pop pop-${p.kind}`} style={{ left: `${p.x}px`, top: `${p.y}px` }}>
            {p.kind === "heart" || p.kind === "built" ? null : <Icon name={p.kind} size={14} />}
            {p.text}
          </div>
        ))}
      </div>
      <div class="badges" aria-hidden="true">
        {v.badges.map((b) => (
          <div key={b.tile} class={`badge b-${b.status}`} style={{ left: `${b.x}px`, top: `${b.y}px` }} title={t(`status.${b.status}`)}>
            {b.status === "burning" ? <Icon name="fire" size={14} /> : b.status === "blight" ? <Icon name="blight" size={14} /> : b.status === "ruin" ? "⚠" : b.status === "full" ? "▣" : "!"}
            <span class="badge-text">{t(`badge.${b.status}`)}</span>
          </div>
        ))}
      </div>
      {v.banner ? (
        <div class="banner" data-testid="banner">
          <div class="banner-title">{t("banner.era", { era: t(`era.${v.banner.era}`) })}</div>
          <div class="banner-sub">{t(`banner.era${v.banner.era}`)}</div>
        </div>
      ) : null}
      {v.hint && !v.menu ? (
        <div class="hint" data-testid="hint">
          {t("hint.build", { building: t(`building.${v.hint.building}`) })}
        </div>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// A villager's story

function VillagerCard({ game, t, v }: Props & { v: GameView }) {
  const p = v.villager;
  if (!p) return null;
  const name = `${t(`name.${p.name}`)} ${t(`family.${p.family}`)}`;
  const doing = p.phase === "leave" ? t("villager.leaving") : p.job ? t(`job.${p.job}`) : p.age < BALANCE.villagers.workAge ? t("villager.child") : t("villager.forager");
  return (
    <div class="villager-card" data-testid="villager-card">
      <div class="vc-head">
        <span class="vc-name">{name}</span>
        <span class="vc-age">{t("villager.age", { n: p.age })}</span>
      </div>
      <div class="vc-line">{doing}</div>
      {p.carry ? (
        <div class="vc-line">
          {t("villager.carrying")} <Icon name={p.carry} size={14} />
        </div>
      ) : null}
      <div class="vc-line dim">{p.home ? t("villager.housed") : t("villager.homeless")}</div>
      <div class="vc-line dim">{t("villager.kin", { n: p.kin, family: t(`family.${p.family}`), year: p.arrived ?? BALANCE.time.startYear })}</div>
      <div class="vc-buttons">
        <button class={p.following ? "primary" : "secondary"} onClick={() => game.toggleFollow()} data-testid="follow">
          {t(p.following ? "villager.stopFollow" : "villager.follow")}
        </button>
        <button class="secondary vc-close" onClick={() => game.closeVillager()} aria-label={t("button.close")}>
          ✕
        </button>
      </div>
    </div>
  );
}

type JournalTab = "timelines" | "achievements" | "chronicle";

/** Today's daily island and the islands a new timeline can start on. */
function IslandPicker({ game, t, v }: Props & { v: GameView }) {
  const d = v.today;
  const inRun = !v.end;
  const go = (choice: { island?: string; daily?: boolean }) => {
    if (inRun) {
      // Starting over banks this timeline first: the legacy screen shows, with the same choices.
      game.openChronicle(false);
      game.retire();
      return;
    }
    void game.newRun(choice);
  };
  return (
    <div class="picker" data-testid="picker">
      {inRun ? <p class="end-sub">{t("timelines.endFirst")}</p> : null}
      <div class="daily-card">
        <div class="pk-head">
          <Icon name="chrono" size={18} />
          <span class="pk-name">{t("daily.title")}</span>
          {v.meta.dailyStreak > 0 ? <span class="streak">{t("daily.streak", { n: v.meta.dailyStreak })}</span> : null}
        </div>
        <div class="pk-island">{t(`island.${d.island}`)}</div>
        <div class="twists">
          <span class="boon">+ {t(`daily.boon.${d.boon.id}`)}</span>
          <span class="bane">− {t(`daily.bane.${d.bane.id}`)}</span>
        </div>
        <div class="end-sub">{v.dailyDoneToday ? t("daily.done", { best: v.meta.dailyBest }) : t("daily.reward")}</div>
        <button class="primary" disabled={v.adBusy} onClick={() => go({ daily: true })} data-testid="daily-run">
          {t("daily.play")}
        </button>
      </div>
      <div class="island-grid">
        {v.islands.map((i) => (
          <div key={i.id} class={`island-card ${i.unlocked ? "" : "locked"} ${v.island === i.id ? "current" : ""}`}>
            <div class="pk-head">
              <span class="pk-name">{t(`island.${i.id}`)}</span>
              <span class={`tag tag-${i.id}`}>{t(`island.${i.id}.tag`)}</span>
            </div>
            <div class="pk-desc">{t(`island.${i.id}.desc`)}</div>
            {i.finished ? <div class="pk-done">✓ {t("island.finished")}</div> : null}
            {i.unlocked ? (
              <button class={v.island === i.id ? "primary" : "secondary"} disabled={v.adBusy} onClick={() => go({ island: i.id })} data-testid={`island-${i.id}`}>
                {t("timelines.play")}
              </button>
            ) : (
              <div class="pk-lock">🔒 {t(`island.${i.id}.unlock`)}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Achievements({ t, v }: { t: Translate; v: GameView }) {
  const got = new Set(v.meta.achievements);
  return (
    <div class="ach-grid">
      {ACHIEVEMENTS.map((a) => (
        <div key={a.id} class={`ach ${got.has(a.id) ? "got" : ""}`}>
          <div class="ach-name">
            {got.has(a.id) ? "★" : "☆"} {t(`achievement.${a.id}`)}
          </div>
          <div class="ach-desc">{t(`achievement.${a.id}.desc`)}</div>
          <div class="ach-reward">
            +{a.chrono} <Icon name="chrono" size={13} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The journal: new timelines (islands, the daily island), achievements and the Chronicle. */
function Journal({ game, t, v }: Props & { v: GameView }) {
  const [tab, setTab] = useState<JournalTab>(v.end ? "chronicle" : "timelines");
  const found = new Set(v.meta.chronicle);
  const tabs: { id: JournalTab; label: string }[] = [
    { id: "timelines", label: t("journal.timelines") },
    { id: "achievements", label: `${t("journal.achievements")} ${v.meta.achievements.length}/${ACHIEVEMENTS.length}` },
    { id: "chronicle", label: `${t("chronicle.title")} ${found.size}/${CHRONICLE.length}` },
  ];
  return (
    <div class="journal" data-testid="chronicle">
      <div class="journal-card">
        <div class="tabs" role="tablist">
          {tabs.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} class={`tab ${tab === x.id ? "on" : ""}`} onClick={() => setTab(x.id)} data-testid={`journal-${x.id}`}>
              {x.label}
            </button>
          ))}
        </div>
        <div class="journal-body">
          {tab === "timelines" ? <IslandPicker game={game} t={t} v={v} /> : null}
          {tab === "achievements" ? (
            <>
              <p class="end-sub">{t("achievements.help")}</p>
              <Achievements t={t} v={v} />
            </>
          ) : null}
          {tab === "chronicle" ? (
            <>
              <p class="end-sub">{t("chronicle.help")}</p>
              <div class="chronicle-grid">
                {CHRONICLE.map((id) => (
                  <div key={id} class={`entry ${found.has(id) ? "found" : ""}`}>
                    {found.has(id) ? t(`chronicle.${id}`) : "???"}
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
        <button class="primary" onClick={() => game.openChronicle(false)} data-testid="chronicle-close">
          {t("button.close")}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// End of a timeline: legacy and the Chrono workshop

function Shop({ game, t, v }: Props & { v: GameView }) {
  return (
    <div class="shop" data-testid="shop">
      <div class="shop-head">
        <span>{t("shop.title")}</span>
        <span class="chrono-total">
          <Icon name="chrono" size={18} />
          {v.meta.chrono}
        </span>
      </div>
      <div class="shop-grid">
        {UPGRADES.map((u) => {
          const level = v.meta.upgrades[u.id] ?? 0;
          const cost = u.costs[level];
          return (
            <div key={u.id} class="upgrade">
              <div class="up-name">{t(`upgrade.${u.id}`)}</div>
              <div class="up-desc">{t(`upgrade.${u.id}.desc`)}</div>
              <div class="up-levels">
                {u.costs.map((_, i) => (
                  <span key={i} class={`lvl ${i < level ? "on" : ""}`} />
                ))}
              </div>
              <button class="primary" disabled={cost === undefined || cost > v.meta.chrono} onClick={() => game.buy(u.id)} data-testid={`buy-${u.id}`}>
                {cost === undefined ? (
                  t("shop.max")
                ) : (
                  <>
                    <Icon name="chrono" size={14} /> {cost}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EndScreen({ game, t, v }: Props & { v: GameView }) {
  const e = v.end;
  if (!e) return null;
  const l = e.legacy;
  const L = BALANCE.legacy;
  return (
    <div class="end" data-testid="end">
      <div class="end-card">
        <h2>{e.reason === "finished" ? t("end.finished") : t("end.collapse", { year: e.year })}</h2>
        <p class="end-sub">{t(e.reason === "finished" ? "end.finishedSub" : "end.collapseSub")}</p>
        <ul class="legacy">
          <li>
            <span>{t("legacy.people", { n: l.people })}</span>
            <b>{l.people * L.perPerson}</b>
          </li>
          <li>
            <span>{t("legacy.families", { n: l.families })}</span>
            <b>{l.families * L.perFamily}</b>
          </li>
          <li>
            <span>{t("legacy.buildings", { n: l.buildings })}</span>
            <b>{l.buildings * L.perBuilding}</b>
          </li>
          <li>
            <span>{t("legacy.letters", { n: l.quests })}</span>
            <b>{l.quests * L.perQuest}</b>
          </li>
          {l.finished ? (
            <li>
              <span>{t("legacy.finished")}</span>
              <b>{L.finished}</b>
            </li>
          ) : null}
          {l.wonder ? (
            <li>
              <span>{t("legacy.wonder")}</span>
              <b>{L.wonder}</b>
            </li>
          ) : null}
          <li class="total">
            <span>{t("legacy.total")}</span>
            <b data-testid="legacy-score">{l.score}</b>
          </li>
        </ul>
        {e.best ? <div class="best">{t("end.best")}</div> : null}
        <div class="chrono-earned">
          <Icon name="chrono" size={22} />
          {t("end.chrono", { n: e.doubled ? l.chrono * 2 : l.chrono })}
          {e.dailyBonus > 0 ? <span class="bonus">{t("end.dailyBonus", { n: e.dailyBonus, streak: v.meta.dailyStreak })}</span> : null}
        </div>
        {!e.doubled && l.chrono > 0 ? (
          <button class="ad-btn" disabled={v.adBusy} onClick={() => void game.adForChrono()} data-testid="ad-double">
            <span class="ad-mark">▶</span> {t("ad.double", { n: l.chrono })}
          </button>
        ) : null}
        {e.achieved.length > 0 ? (
          <div class="achieved" data-testid="achieved">
            {e.achieved.map((id) => (
              <span key={id} class="ach-pill">
                ★ {t(`achievement.${id}`)}
              </span>
            ))}
          </div>
        ) : null}
        <button class="link" onClick={() => game.openChronicle(true)} data-testid="end-chronicle">
          <Icon name="book" size={16} /> {t("end.chronicle", { n: e.discovered.length, found: v.meta.chronicle.length, total: CHRONICLE.length })}
        </button>
        <Shop game={game} t={t} v={v} />
        <h3 class="end-next">{t("end.next")}</h3>
        <IslandPicker game={game} t={t} v={v} />
        <div class="end-cta">
          <button class="primary big" disabled={v.adBusy} onClick={() => void game.newRun()} data-testid="new-run">
            {t("end.newRun", { island: t(`island.${v.island}`) })}
          </button>
        </div>
      </div>
    </div>
  );
}

export function App({ game, t }: Props) {
  const v = useStore(game.view);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        game.togglePause();
      } else if (e.key >= "1" && e.key <= "3") game.setSpeed(Number(e.key));
      else if (e.key === "Escape") {
        game.closeMenu();
        game.closeVillager();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game]);
  return (
    <div class={`hud ${v.rewinding ? "rewinding" : ""}`}>
      {v.end ? (
        <EndScreen game={game} t={t} v={v} />
      ) : (
        <>
          <div class="left-col">
            <TopBar game={game} t={t} v={v} />
            {/* On small screens the letters step aside while a menu is open. */}
            {v.menu && window.innerWidth < NARROW ? null : <Letters game={game} t={t} v={v} />}
          </div>
          <Controls game={game} t={t} v={v} />
          <Timeline game={game} t={t} v={v} />
          <Feedback game={game} t={t} v={v} />
          <BuildMenu game={game} t={t} v={v} />
          <VillagerCard game={game} t={t} v={v} />
        </>
      )}
      {v.chronicleOpen ? <Journal game={game} t={t} v={v} /> : null}
    </div>
  );
}
