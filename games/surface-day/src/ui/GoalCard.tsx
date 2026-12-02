import type { Translate } from "@studio/platform";
import { BALANCE } from "../content/balance";
import type { SimSnapshot } from "../sim/simulation";
import { formatCountdown, formatDose } from "./format";
import { gaugePosition } from "./gauge";

/** What the player is waiting for, and why (GDD Sections 5 and 10). */
export function GoalCard({ snap, t, locale }: { snap: SimSnapshot; t: Translate; locale: string }) {
  const next = snap.nextThreshold;
  if (!next) {
    return (
      <section class="card goal-card" data-testid="goal-card">
        <h2 class="card-kicker">{t("goal.title")}</h2>
        <p class="goal-main" data-testid="next-threshold">{t("goal.none")}</p>
      </section>
    );
  }
  // Progress along the dial from the previous threshold (or the start) to the next one.
  const thresholds = BALANCE.radiation.thresholds;
  const idx = thresholds.findIndex((x) => x.id === next.id);
  const prevDose = idx > 0 ? (thresholds[idx - 1]?.dose ?? 1000) : 1000;
  const from = gaugePosition(prevDose);
  const to = gaugePosition(next.dose);
  const pct = Math.round(Math.min(1, Math.max(0, (gaugePosition(snap.dose) - from) / (to - from))) * 100);
  return (
    <section class="card goal-card" data-testid="goal-card">
      <h2 class="card-kicker">{t("goal.title")}</h2>
      <p class="goal-main" data-testid="next-threshold">{t(`goal.${next.id}`)}</p>
      <p class="goal-when">{t("goal.when", { dose: formatDose(next.dose, locale) })}</p>
      <div class="goal-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div class="goal-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      {snap.secondsToNextThreshold !== null && (
        <p class="goal-eta" data-testid="goal-eta">{t("goal.eta", { time: formatCountdown(snap.secondsToNextThreshold) })}</p>
      )}
      <p class="goal-why">{t("goal.why")}</p>
    </section>
  );
}
