import type { Translate } from "@studio/platform";
import { useEffect, useRef } from "preact/hooks";
import type { SimSnapshot } from "../sim/simulation";
import { formatCountdown, formatDose, formatYear } from "./format";
import { gaugePosition } from "./gauge";

/** A blinking Geiger lamp: clicks per second = dose ÷ 100 (GDD Section 18). Visual only until audio (M5). */
function GeigerLamp({ rate }: { rate: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const el = ref.current;
      if (el) {
        el.classList.remove("geiger--on");
        void el.offsetWidth;
        el.classList.add("geiger--on");
      }
      // Random (Poisson) gaps, like a real counter.
      const gap = (-Math.log(1 - Math.random()) / Math.max(rateRef.current, 0.01)) * 1000;
      timer = window.setTimeout(tick, gap);
    };
    timer = window.setTimeout(tick, 300);
    return () => window.clearTimeout(timer);
  }, []);
  return <span ref={ref} class="geiger" aria-hidden="true" />;
}

function MiniGauge({ dose }: { dose: number }) {
  const p = gaugePosition(dose);
  const a = Math.PI * (1 - p);
  const x = 20 + 15 * Math.cos(a);
  const y = 20 - 15 * Math.sin(a);
  return (
    <svg class="mini-gauge" viewBox="0 0 40 24" aria-hidden="true">
      <path d="M 5 20 A 15 15 0 0 1 35 20" class="mini-gauge-track" />
      <line x1="20" y1="20" x2={x} y2={y} class="mini-gauge-needle" />
      <circle cx="20" cy="20" r="2.5" class="mini-gauge-hub" />
    </svg>
  );
}

export function TopBar({ snap, t, locale, dwellers }: { snap: SimSnapshot; t: Translate; locale: string; dwellers: number }) {
  return (
    <header class="top-bar">
      <div class="top-left">
        <span data-testid="year">{t("top.genYear", { gen: 1, year: formatYear(snap.year, locale) })}</span>
        <span class="top-dwellers">{t("top.dwellers", { count: dwellers })}</span>
      </div>
      <div class="top-dose" data-testid="dose-dial">
        <GeigerLamp rate={snap.geigerTicksPerSecond} />
        <MiniGauge dose={snap.dose} />
        <span class="top-dose-label">{t("dial.title")}</span>
        <strong class="top-dose-value" data-testid="dose-value">
          {formatDose(snap.dose, locale)}
        </strong>
        <span class="top-halving" data-testid="next-halving">
          {t("dial.nextHalving", { time: formatCountdown(snap.secondsToNextHalving) })}
        </span>
      </div>
    </header>
  );
}
