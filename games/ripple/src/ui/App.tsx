import type { Translate } from "@studio/platform";
import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { BALANCE } from "../content/balance";
import { BUILDINGS } from "../content/buildings";
import { UPGRADES } from "../content/upgrades";
import type { QuestDef } from "../sim/quests";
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

type IconName = Resource | "home" | "people" | "happy" | "idle" | "rewind" | "sound" | "muted" | "winter" | "flood" | "chrono";

/** Small hand-drawn icons (inline SVG, so they stay crisp at any size). */
export function Icon({ name, size = 18 }: { name: IconName; size?: number }): JSX.Element {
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
    case "chrono":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" fill="#173247" stroke="#9fe8ff" stroke-width="2" />
          <path d="M12 6v6l4 3" stroke="#9fe8ff" stroke-width="2" fill="none" stroke-linecap="round" />
        </svg>
      );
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
      <button class="icon-btn" aria-label={t(v.muted ? "button.unmute" : "button.mute")} onClick={() => game.toggleMute()}>
        <Icon name={v.muted ? "muted" : "sound"} size={20} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Letters from the future

function questText(t: Translate, q: QuestDef): string {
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
    case "floodSafe":
      return t("quest.floodSafe", { year: g.year });
    case "family":
      return t("quest.family", { family: t(`family.${g.family}`), year: g.year });
  }
}

function progressText(t: Translate, l: Letter): string {
  const g = l.def.goal;
  if (g.kind === "floodSafe") return l.progress.failed ? t("letter.failed") : t("letter.waiting");
  if (g.kind === "family") return l.progress.done ? "✓" : t("letter.until", { year: g.year });
  if (g.kind === "era") return "";
  return `${Math.min(l.progress.value, l.progress.target)}/${l.progress.target}`;
}

function Letters({ t, v }: Props & { v: GameView }) {
  const [open, setOpen] = useState(true);
  return (
    <aside class={`letters ${open ? "" : "closed"}`} data-testid="letters">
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
              <div class="letter-ask">{questText(t, l.def)}</div>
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
          {v.faded.slice(0, 2).map((q) => (
            <div key={q.id} class="faded-line">
              {t("letter.faded", { name: t(`person.${q.from.name}`), family: t(`family.${q.from.family}`) })}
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
            const label = m.kind === "flood" ? t("mark.flood", { year: m.year }) : t("mark.winter", { year: m.year });
            return (
              <span key={`${m.kind}${m.year}`} class={cls} style={{ left: pos(m.year) }} title={m.known || past ? label : t("mark.unknown")}>
                {m.known || past ? <Icon name={m.kind === "flood" ? "flood" : "winter"} size={14} /> : "?"}
              </span>
            );
          })}
          <div class="now" style={{ left: pos(now) }} />
        </div>
        <div class="ends">
          <span>{startYear}</span>
          <span class="sight-label">{t("timeline.foresight", { years: v.foresight })}</span>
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
      {v.rewindOpen ? (
        <div class="rewind-pop" data-testid="rewind-pop">
          <div class="rewind-title">{t("rewind.title")}</div>
          <div class="rewind-help">{t("rewind.help")}</div>
          <div class="rewind-options">
            {v.rewindTargets.map((r) => (
              <button key={r.years} class="primary" disabled={r.year >= v.year} onClick={() => game.rewind(r.years)} data-testid={`rewind-${r.years}`}>
                {t("rewind.option", { years: r.years, year: r.year })}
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
    // Two columns when one would not fit between the bars.
    const room = window.innerHeight - TOP_BAR - BOTTOM_BAR;
    const cols = 40 + m.options.length * rowH > room ? 2 : 1;
    const width = cols === 2 ? MENU_W2 : MENU_W;
    const height = 40 + Math.ceil(m.options.length / cols) * rowH;
    const at = place(m, width, height);
    return (
      <div class={`menu cols-${cols}`} style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${width}px` }} data-testid="build-menu">
        <div class="menu-title">{t("build.title")}</div>
        <div class="menu-list">
          {m.options.map((o) => (
            <button
              key={o.kind}
              class={`build-option ${o.hinted ? "hinted" : ""} ${o.problem ? "blocked" : ""}`}
              disabled={o.problem !== null}
              onClick={() => game.build(o.kind)}
              data-testid={`build-${o.kind}`}
              title={t(`building.${o.kind}.desc`)}
            >
              <span class="bo-name">{t(`building.${o.kind}`)}</span>
              {o.problem && o.problem !== "cost" ? <span class="bo-why">{t(`problem.${o.problem}`, { era: t(`era.${BUILDINGS[o.kind].era}`) })}</span> : <Cost kind={o.kind} />}
            </button>
          ))}
        </div>
      </div>
    );
  }
  const b = m.building;
  const def = BUILDINGS[b.kind];
  const height = 190;
  const at = place(m, MENU_W, height);
  return (
    <div class="menu info" style={{ left: `${at.left}px`, top: `${at.top}px`, width: `${MENU_W}px` }} data-testid="info-menu">
      <div class="menu-title">{t(`building.${b.kind}`)}</div>
      <div class="info-desc">{t(`building.${b.kind}.desc`)}</div>
      <div class={`info-status s-${m.status}`}>{t(`status.${m.status}`)}</div>
      {def.workers > 0 && b.built && b.ruin === 0 ? <div class="info-line">{t("info.workers", { n: m.workers, max: def.workers })}</div> : null}
      {b.kind === "house" && b.built ? <div class="info-line">{t("info.residents", { n: m.residents, max: def.residents })}</div> : null}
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
            {t(x.key, { ...x.params, ...(typeof x.params.family === "string" && x.params.family ? { family: t(`family.${x.params.family}`) } : {}), ...(typeof x.params.name === "string" && x.params.name ? { name: t(`person.${x.params.name}`) } : {}) })}
          </div>
        ))}
      </div>
      <div class="pops" aria-hidden="true">
        {v.pops.map((p) => (
          <div key={p.id} class={`pop pop-${p.kind}`} style={{ left: `${p.x}px`, top: `${p.y}px` }}>
            {p.kind === "wood" || p.kind === "food" || p.kind === "stone" ? <Icon name={p.kind} size={14} /> : null}
            {p.text}
          </div>
        ))}
      </div>
      <div class="badges" aria-hidden="true">
        {v.badges.map((b) => (
          <div key={b.tile} class={`badge b-${b.status}`} style={{ left: `${b.x}px`, top: `${b.y}px` }} title={t(`status.${b.status}`)}>
            {b.status === "ruin" ? "⚠" : b.status === "full" ? "▣" : "!"}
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
          <li class="total">
            <span>{t("legacy.total")}</span>
            <b data-testid="legacy-score">{l.score}</b>
          </li>
        </ul>
        {e.best ? <div class="best">{t("end.best")}</div> : null}
        <div class="chrono-earned">
          <Icon name="chrono" size={22} />
          {t("end.chrono", { n: l.chrono })}
        </div>
        <Shop game={game} t={t} v={v} />
        <button class="primary big" onClick={() => game.newRun()} data-testid="new-run">
          {t("end.newRun")}
        </button>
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
      else if (e.key === "Escape") game.closeMenu();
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
        </>
      )}
    </div>
  );
}
