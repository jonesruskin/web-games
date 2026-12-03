import type { Translate } from "@studio/platform";
import { useEffect, useState } from "preact/hooks";
import { BALANCE } from "../content/balance";
import type { Goal } from "../sim/goals";
import { goalProgress } from "../sim/goals";
import { snapshotAt } from "../sim/history";
import type { LedgerEntry } from "../sim/ledger";
import type { Game, GameView } from "./game";
import { LETTER_COUNT } from "./game";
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

const family = (t: Translate, f: string) => t(`family.${f}`);

/** Nudge menu geometry (CSS pixels): one button row, padding, and the gap kept around the tile. */
const MENU_ROW = 50;
const MENU_PAD = 16;
const TILE_CLEARANCE = 30;
const EDGE = 8;

function wishText(t: Translate, g: Goal): string {
  switch (g.kind) {
    case "forest":
      return t("wish.forest", { need: g.min });
    case "building":
      return t(`wish.building.${g.building}`, { need: g.min });
    case "family":
      return t("wish.family", { family: family(t, g.family) });
    case "households":
      return t("wish.households", { need: g.min });
  }
}

function CommissionCard({ game, t, v }: Props & { v: GameView }) {
  const { def } = v;
  const { endYear } = BALANCE.time;
  const now = snapshotAt(v.shown, v.year);
  const revealing = v.mode.kind === "reveal";
  const exists = v.result.commissionerExists;
  const here = now.families.includes(def.from.family);
  const name = t(`person.${def.from.name}`);
  const fam = family(t, def.from.family);
  const best = v.best[def.id];
  return (
    <section class="card" data-testid="commission-card">
      <div class="card-top">
        <button class="nav" aria-label={t("button.prevLetter")} disabled={v.index === 0} onClick={() => game.goToLetter(v.index - 1)}>
          ‹
        </button>
        <span class="letter-count">
          {t("card.letterCount", { n: v.index + 1, total: LETTER_COUNT })}
          {best ? ` ${"★".repeat(best.stars)}` : ""}
        </span>
        <button class="nav" aria-label={t("button.nextLetterShort")} disabled={v.index >= LETTER_COUNT - 1} onClick={() => game.goToLetter(v.index + 1)}>
          ›
        </button>
      </div>
      <div class="from">
        <div class={`portrait ${revealing ? "ghost" : exists ? "real" : "ghost"}`} aria-hidden="true">
          {name.charAt(0)}
        </div>
        <div class="from-text">
          <div class="from-name">{t("card.from", { name, family: fam, year: endYear })}</div>
          <div class={`exists ${revealing ? "maybe" : exists ? "yes" : "no"}`} data-testid="exists">
            {revealing ? t("card.rewriting") : exists ? t("card.exists", { year: endYear }) : t("card.neverBorn")}
          </div>
        </div>
      </div>
      <p class="letter">{t(`letter.${def.id}`)}</p>
      <ul class="wishes">
        <li class={here ? "met" : ""} data-testid="wish-family">
          <span class="tick">{here ? "✓" : "○"}</span>
          {here ? t("card.familyHere", { family: fam }) : t("card.familyAway", { family: fam })}
        </li>
        {def.wishes.map((g, k) => {
          const p = goalProgress(g, now);
          return (
            <li key={k} class={p.met ? "met" : ""}>
              <span class="tick">{p.met ? "✓" : "○"}</span>
              {wishText(t, g)}
              {g.kind !== "family" ? <span class="progress">{t("wish.progress", { have: p.have, need: p.need })}</span> : null}
            </li>
          );
        })}
      </ul>
      {v.triedOnce ? <p class="hint-line">{t(`hint.${def.id}`)}</p> : null}
    </section>
  );
}

function TimeDial({ game, t, v }: Props & { v: GameView }) {
  const { startYear, endYear } = BALANCE.time;
  const span = endYear - startYear;
  const pct = (year: number) => `${((year - startYear) / span) * 100}%`;
  const revealing = v.mode.kind === "reveal";
  const left = v.def.charges - v.nudges.length;
  const pending = v.nudges.length > v.revealed;
  return (
    <section class="dial" data-testid="dial">
      <div class="year" data-testid="year">
        {Math.floor(v.year)}
      </div>
      <div class="track-wrap">
        <div class="marks" aria-hidden="true">
          {v.island.def.floodYears.map((y) => (
            <span key={`f${y}`} class="flood" style={{ left: pct(y) }} title={t("dial.flood")} />
          ))}
          {v.nudges.map((n, k) => (
            <span key={`n${k}`} class={`pin ${k < v.revealed ? "done" : "pending"}`} style={{ left: pct(n.year) }} />
          ))}
        </div>
        <input
          type="range"
          class="track"
          data-testid="dial-input"
          min={startYear}
          max={endYear}
          step={1}
          value={Math.floor(v.year)}
          disabled={revealing}
          aria-label={t("dial.ariaLabel", { year: Math.floor(v.year) })}
          onInput={(e) => game.setYear(Number((e.target as HTMLInputElement).value))}
        />
        <div class="ends" aria-hidden="true">
          <span>{startYear}</span>
          <span>{endYear}</span>
        </div>
      </div>
      <div class="charges" data-testid="charges" aria-label={t("charges.left", { left, total: v.def.charges })}>
        {Array.from({ length: v.def.charges }, (_, k) => (
          <span key={k} class={`charge ${k < left ? "full" : "used"}`} />
        ))}
      </div>
      <button
        class={`ff ${pending ? "ready" : ""}`}
        data-testid="fast-forward"
        disabled={revealing || (!pending && v.year >= endYear)}
        onClick={() => game.fastForward()}
      >
        {pending ? t("button.fastForward") : t("button.watch")}
      </button>
    </section>
  );
}

function NudgeMenu({ game, t, v }: Props & { v: GameView }) {
  const mode = v.mode;
  if (mode.kind !== "menu") return null;
  // Open beside the tapped tile, never on top of it: below it in the top half, above it otherwise.
  const W = 210;
  const buttons = (mode.plant ? 1 : 0) + (mode.move ? 1 : 0) + 1;
  const h = buttons * MENU_ROW + MENU_PAD;
  const below = mode.y < window.innerHeight / 2;
  const x = Math.max(EDGE, Math.min(window.innerWidth - W - EDGE, mode.x - W / 2));
  const y = Math.max(EDGE, Math.min(window.innerHeight - h - EDGE, below ? mode.y + TILE_CLEARANCE : mode.y - h - TILE_CLEARANCE));
  return (
    <div class="menu" data-testid="nudge-menu" style={{ left: `${x}px`, top: `${y}px`, width: `${W}px` }}>
      {mode.plant ? (
        <button data-testid="nudge-plant" onClick={() => game.plant()}>
          {t("nudge.plant")}
        </button>
      ) : null}
      {mode.move ? (
        <button data-testid="nudge-move" onClick={() => game.startMove()}>
          {t("nudge.move")}
        </button>
      ) : null}
      {!mode.plant && !mode.move ? <p class="menu-none">{t("nudge.none")}</p> : null}
      <button class="secondary" onClick={() => game.closeMenu()}>
        {t("button.cancel")}
      </button>
    </div>
  );
}

function ledgerLine(t: Translate, e: LedgerEntry): string {
  return t(`ledger.${e.change}.${e.kind}`, { family: e.family ? family(t, e.family) : "" });
}

function ResultPanel({ game, t, v }: Props & { v: GameView }) {
  const mode = v.mode;
  if (mode.kind !== "result") return null;
  const { def } = v;
  const name = t(`person.${def.from.name}`);
  const fam = family(t, def.from.family);
  const complete = mode.result.complete;
  const last = v.index >= LETTER_COUNT - 1;
  return (
    <section class={`result ${complete ? "win" : "lose"}`} data-testid="result" role="dialog">
      <h2 data-testid="result-title">{complete ? t("result.complete", { name, family: fam }) : t("result.incomplete", { name })}</h2>
      {complete ? (
        <div class="stars" aria-hidden="true">
          {"★".repeat(mode.stars)}
          <span class="dim">{"★".repeat(Math.max(0, 2 - mode.stars))}</span>
        </div>
      ) : null}
      {complete ? (
        <p class="par">
          {mode.stars >= 2 ? t("result.starsPar", { used: v.nudges.length, par: def.par }) : t("result.starsOver", { par: def.par })}
        </p>
      ) : null}
      {mode.ledger.length > 0 ? (
        <>
          <p class="because">{t("result.because")}</p>
          <ol class="ledger" data-testid="ledger">
            {mode.ledger.map((e, k) => (
              <li key={k} class={e.change}>
                <span class="ly">{e.year}</span>
                <span class="lt">{ledgerLine(t, e)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p class="because">{t("result.nothingChanged")}</p>
      )}
      <div class="actions">
        {complete && !last ? (
          <button class="primary" data-testid="next-letter" onClick={() => game.goToLetter(v.index + 1)}>
            {t("button.nextLetter")}
          </button>
        ) : null}
        {complete && last ? <p class="all-done">{t("result.allDone")}</p> : null}
        {!complete ? (
          <button class="primary" data-testid="undo" onClick={() => game.undo()}>
            {t("button.undo")}
          </button>
        ) : null}
        <button onClick={() => game.startOver()}>{t("button.startOver")}</button>
        <button onClick={() => game.dismissResult()}>{t("button.keepTrying")}</button>
      </div>
    </section>
  );
}

function Hint({ t, v, game }: Props & { v: GameView }) {
  let key: string | null = null;
  if (v.mode.kind === "target") key = "hint.chooseTarget";
  else if (v.mode.kind === "explore" && v.nudges.length === 0) key = v.year === BALANCE.time.startYear ? "hint.start" : "hint.tapTile";
  if (!key || game.busy) return null;
  return (
    <div class="hint" data-testid="hint">
      {t(key)}
    </div>
  );
}

export function App({ game, t }: Props) {
  const v = useStore(game.view);
  const showCard = v.mode.kind !== "result";
  return (
    <div class={`hud mode-${v.mode.kind}`}>
      {showCard ? <CommissionCard game={game} t={t} v={v} /> : null}
      <Hint game={game} t={t} v={v} />
      <NudgeMenu game={game} t={t} v={v} />
      <ResultPanel game={game} t={t} v={v} />
      {v.mode.kind === "reveal" ? <button class="skip-layer" aria-label={t("button.fastForward")} onClick={() => game.skipReveal()} /> : null}
      <TimeDial game={game} t={t} v={v} />
    </div>
  );
}
