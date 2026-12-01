import type { Translate } from "@studio/platform";
import { BALANCE } from "../content/balance";
import type { SimSnapshot } from "../sim/simulation";
import { formatCountdown, formatDose, formatYear } from "./format";
import { gaugePosition } from "./gauge";

// SVG geometry, in viewBox units.
const CX = 100;
const CY = 100;
const R = 84;
const TICK = 9;

function point(p: number, r: number): [number, number] {
  const angle = Math.PI * (1 - p);
  return [CX + r * Math.cos(angle), CY - r * Math.sin(angle)];
}

function arc(from: number, to: number, r: number): string {
  const [x1, y1] = point(from, r);
  const [x2, y2] = point(to, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Green only enters the palette once the dose falls below the first threshold (GDD Section 18). */
const GREEN_FROM_DOSE = BALANCE.radiation.thresholds[0]?.dose ?? 0;

function Gauge({ dose, label }: { dose: number; label: string }) {
  const p = gaugePosition(dose);
  const healedClass = dose <= GREEN_FROM_DOSE ? "gauge-healed" : "gauge-healed gauge-healed--early";
  const [nx1, ny1] = point(p, R - 22);
  const [nx2, ny2] = point(p, R + 8);
  return (
    <svg class="gauge" viewBox="0 0 200 108" role="img" aria-label={label}>
      <path class="gauge-track" d={arc(0, 1, R)} />
      {p > 0 && <path class={healedClass} d={arc(0, p, R)} />}
      {BALANCE.radiation.thresholds.map((t) => {
        const tp = gaugePosition(t.dose);
        const [x1, y1] = point(tp, R - TICK);
        const [x2, y2] = point(tp, R + TICK);
        return <line key={t.id} class="gauge-tick" x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {/* Misregistered red "print layer" under the ink needle, like a riso print. */}
      <line class="gauge-needle-shadow" x1={nx1 + 1.5} y1={ny1 + 1} x2={nx2 + 1.5} y2={ny2 + 1} />
      <line class="gauge-needle" x1={nx1} y1={ny1} x2={nx2} y2={ny2} />
    </svg>
  );
}

export function DoseDial({ snap, t, locale }: { snap: SimSnapshot; t: Translate; locale: string }) {
  const dose = formatDose(snap.dose, locale);
  const threshold = snap.nextThreshold
    ? t(`threshold.${snap.nextThreshold.id}`, { dose: formatDose(snap.nextThreshold.dose, locale) })
    : t("threshold.none");
  return (
    <section class="dial-card" data-testid="dose-dial">
      <h1 class="dial-title">{t("dial.title")}</h1>
      <div class="dial-face">
        <Gauge dose={snap.dose} label={t("dial.gaugeLabel", { dose })} />
        <div class="dial-dose" data-testid="dose-value">
          {dose}
        </div>
      </div>
      <div class="dial-row">
        <span data-testid="next-halving">{t("dial.nextHalving", { time: formatCountdown(snap.secondsToNextHalving) })}</span>
        <span class="dial-sep" aria-hidden="true">
          ·
        </span>
        <span data-testid="year">{t("dial.year", { year: formatYear(snap.year, locale) })}</span>
      </div>
      <div class="dial-threshold" data-testid="next-threshold">
        {threshold}
      </div>
    </section>
  );
}
