import { BALANCE } from "../content/balance";
import { canReveal } from "../sim/expeditions";
import { isElder } from "../sim/queries";
import type { Simulation } from "../sim/simulation";
import type { ExpeditionResult, SweepRun, Tile } from "../sim/state";
import { Face } from "./Face";
import { Icon } from "./icons";
import type { Actions } from "./model";

const X = BALANCE.expeditions;
const LOOT_ICON: Record<string, string> = { scrap: "scrap", food: "food", water: "water", knowledge: "archive", cache: "crate" };

function TileView({ tile, i, run, a }: { tile: Tile; i: number; run: SweepRun; a: Actions }) {
  const t = a.t;
  if (!tile.revealed) {
    const reachable = canReveal(run, i);
    return (
      <button type="button" class={reachable ? "tile tile--fog tile--reach" : "tile tile--fog"} data-testid={`tile-${i}`} disabled={!reachable} aria-label={reachable ? "?" : ""} onClick={() => a.reveal(i)}>
        <span class="fog-dots" aria-hidden="true" />
      </button>
    );
  }
  if (tile.kind === "hotspot") {
    return (
      <div class="tile tile--hot" data-testid={`tile-${i}`} role="img" aria-label={t("sweep.hotspot")}>
        <svg viewBox="0 0 24 24" width="60%" height="60%" aria-hidden="true">
          <circle cx="12" cy="12" r="2.4" fill="currentColor" />
          {[0, 120, 240].map((r) => (
            <path key={r} d="M12 12 L8 5 A8 8 0 0 1 16 5 Z" fill="currentColor" transform={`rotate(${r} 12 12)`} />
          ))}
        </svg>
      </div>
    );
  }
  const heat = Math.min(4, tile.near);
  return (
    <div class={`tile tile--open heat-${heat}`} data-testid={`tile-${i}`}>
      {tile.loot !== "nothing" && tile.amount > 0 ? (
        <span class={tile.loot === "cache" ? "loot loot--cache" : "loot"}>
          <Icon name={LOOT_ICON[tile.loot] ?? "scrap"} size={16} />
          <b>{tile.amount}</b>
        </span>
      ) : null}
      {tile.near > 0 && <span class="near" aria-label={`${tile.near}`}>{tile.near}</span>}
    </div>
  );
}

/** The Geiger Sweep board (GDD Section 23). */
export function SweepView({ sim, a }: { sim: Simulation; a: Actions }) {
  const s = sim.state;
  const run = s.sweep;
  if (!run) return null;
  const t = a.t;
  const scout = s.dwellers.find((d) => d.id === run.scout);
  const name = scout?.firstName ?? "";
  const pct = Math.min(100, run.dose);
  const loot = (Object.entries(run.loot) as [string, number][]).filter(([, n]) => n > 0);
  return (
    <div class="sweep-backdrop" data-testid="sweep">
      <section class="sweep">
        <header class="sweep-head">
          {scout && <Face look={scout.look} size={40} elder={isElder(s, scout)} />}
          <div class="sweep-title">
            <h2>{t("sweep.title", { zone: t(`zone.${run.zone}.name`), name })}</h2>
            <div class={run.dose >= X.sickFrom ? "dose-meter dose-meter--sick" : "dose-meter"} aria-label={t("sweep.dose", { dose: Math.round(run.dose) })}>
              <span class="dose-fill" style={{ width: `${pct}%` }} />
              <span class="dose-mark" style={{ left: `${X.sickFrom}%` }} />
              <span class="dose-text" data-testid="sweep-dose">
                {t("sweep.dose", { dose: Math.round(run.dose) })}
              </span>
            </div>
          </div>
        </header>
        <p class="sweep-note">{run.dose >= X.sickFrom ? t("sweep.danger", { name }) : t("sweep.hint")}</p>
        <div class="grid" style={{ gridTemplateColumns: `repeat(${X.cols}, minmax(0, 1fr))` }}>
          {run.tiles.map((tile, i) => (
            <TileView key={i} tile={tile} i={i} run={run} a={a} />
          ))}
        </div>
        <footer class="sweep-foot">
          <span class="haul" data-testid="sweep-haul">
            {loot.length === 0
              ? t("sweep.nothing")
              : loot.map(([k, n]) => (
                  <span key={k} class="haul-item">
                    <Icon name={LOOT_ICON[k] ?? "scrap"} size={15} />
                    {Math.round(n)}
                  </span>
                ))}
          </span>
          <button type="button" class="btn" data-testid="sweep-home" onClick={() => a.goHome()}>
            {t("sweep.home")}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** The card shown when a scout comes home. */
export function SweepResult({ sim, result, a }: { sim: Simulation; result: ExpeditionResult; a: Actions }) {
  const t = a.t;
  const s = sim.state;
  const scout = s.dwellers.find((d) => d.id === result.scout);
  const memorial = s.memorials.find((m) => m.id === result.scout);
  const name = scout?.firstName ?? memorial?.name.split(" ")[0] ?? "";
  const loot = (Object.entries(result.loot) as [string, number][]).filter(([, n]) => n > 0);
  return (
    <div class="sweep-backdrop" data-testid="sweep-result" onClick={() => a.closeSweepResult()}>
      <section class={`result result--${result.outcome}`} onClick={(e) => e.stopPropagation()}>
        {scout && <Face look={scout.look} size={56} elder={isElder(s, scout)} />}
        <h2>{t(`sweep.result.${result.outcome}`, { name })}</h2>
        <p class="muted">{t("sweep.result.dose", { dose: Math.round(result.dose) })}</p>
        {loot.length > 0 && (
          <p class="result-loot">
            {loot.map(([k, n]) => (
              <span key={k} class="haul-item haul-item--big">
                <Icon name={LOOT_ICON[k] ?? "scrap"} size={20} />+{Math.round(n)}
              </span>
            ))}
          </p>
        )}
        <button type="button" class="btn" data-testid="sweep-result-ok" onClick={() => a.closeSweepResult()}>
          {t("sweep.result.ok")}
        </button>
      </section>
    </div>
  );
}
