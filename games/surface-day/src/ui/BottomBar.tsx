import type { SimSnapshot } from "../sim/simulation";
import { formatCountdown } from "./format";
import { Icon } from "./icons";
import type { Actions, PanelId } from "./model";

const BUTTONS: readonly PanelId[] = ["build", "family", "surface", "archive"];

/** The bottom bar (GDD Section 18): Build, Family, Surface, Archive, plus the next goal. */
export function BottomBar({ a, open, snap, population, banner, suitsReady }: { a: Actions; open: PanelId | null; snap: SimSnapshot; population: number; banner: string | null; suitsReady: boolean }) {
  const next = snap.nextThreshold;
  const goal = a.t(`goal.short.${next ? next.id : "none"}`);
  return (
    <nav class="bottom-bar">
      {banner ? (
        <div class="banner" data-testid="mode-banner">
          <span>{banner}</span>
          <button type="button" class="btn btn--small btn--ghost" onClick={() => a.cancelMode()}>
            {a.t("build.cancel")}
          </button>
        </div>
      ) : (
        <p class="goal-pill" data-testid="goal-pill">
          <span class="goal-dot" aria-hidden="true" />
          <span data-testid="next-threshold">
            {snap.secondsToNextThreshold !== null ? a.t("goal.pill", { goal, time: formatCountdown(snap.secondsToNextThreshold) }) : a.t("goal.pillNoTime", { goal })}
          </span>
        </p>
      )}
      <div class="bar-buttons">
        {BUTTONS.map((id) => (
          <button
            key={id}
            type="button"
            class={open === id ? "bar-btn bar-btn--on" : "bar-btn"}
            data-testid={`bar-${id}`}
            aria-pressed={open === id}
            onClick={() => a.openPanel(open === id ? null : id)}
          >
            <Icon name={id} size={20} />
            <span>{a.t(`bar.${id}`)}</span>
            {id === "family" && <em class="badge">{population}</em>}
            {id === "surface" && suitsReady && <em class="badge badge--go" data-testid="suits-ready" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </nav>
  );
}
