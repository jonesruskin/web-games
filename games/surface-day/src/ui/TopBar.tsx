import { useEffect, useRef } from "preact/hooks";
import type { Simulation, SimSnapshot } from "../sim/simulation";
import { formatCountdown, formatDose, formatYear } from "./format";
import { gaugePosition } from "./gauge";
import { Icon } from "./icons";
import type { Actions } from "./model";
import { useAnimated } from "./useAnimated";

/** A blinking Geiger lamp: clicks per second = dose ÷ 100 (GDD Section 18). Visual until audio (M5). */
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
      timer = window.setTimeout(tick, (-Math.log(1 - Math.random()) / Math.max(rateRef.current, 0.01)) * 1000);
    };
    timer = window.setTimeout(tick, 300);
    return () => window.clearTimeout(timer);
  }, []);
  return <span ref={ref} class="geiger" aria-hidden="true" />;
}

function MiniGauge({ dose }: { dose: number }) {
  const a = Math.PI * (1 - gaugePosition(dose));
  return (
    <svg class="mini-gauge" viewBox="0 0 40 24" aria-hidden="true">
      <path d="M 5 20 A 15 15 0 0 1 35 20" class="mini-gauge-track" />
      <line x1="20" y1="20" x2={20 + 15 * Math.cos(a)} y2={20 - 15 * Math.sin(a)} class="mini-gauge-needle" />
      <circle cx="20" cy="20" r="2.5" class="mini-gauge-hub" />
    </svg>
  );
}

function Stat({ icon, label, value, warn, testid }: { icon: string; label: string; value: number; warn: boolean; testid: string }) {
  const shown = useAnimated(value);
  return (
    <span class={warn ? "stat stat--warn" : "stat"} data-testid={testid} title={label} aria-label={`${label} ${Math.round(value)}`}>
      <Icon name={icon} size={16} />
      <b>{Math.round(shown)}</b>
    </span>
  );
}

/** One persistent top bar (GDD Section 18): food, water, power, morale, scrap, dose dial, Gen · Year. */
export function TopBar({ sim, snap, a }: { sim: Simulation; snap: SimSnapshot; a: Actions }) {
  const s = sim.state;
  const d = sim.derived;
  const morale = [...d.morale.values()];
  const avgMorale = morale.reduce((x, y) => x + y, 0) / Math.max(1, morale.length);
  const gen = Math.max(1, ...s.dwellers.filter((x) => x.cameOfAge).map((x) => x.generation));
  const net = (k: "food" | "water") => d.produced[k] - d.consumed[k];
  const t = a.t;
  return (
    <header class="top-bar">
      <span class="top-year" data-testid="year">
        {t("top.genYear", { gen, year: formatYear(snap.year, a.locale) })}
      </span>
      <div class="top-stats">
        <Stat icon="food" label={t("top.food")} value={s.resources.food} warn={s.resources.food <= 0 || net("food") < 0} testid="stat-food" />
        <Stat icon="water" label={t("top.water")} value={s.resources.water} warn={s.resources.water <= 0 || net("water") < 0} testid="stat-water" />
        <Stat icon="power" label={t("top.power")} value={d.powerSupply - d.powerDemand} warn={d.powerRatio < 1} testid="stat-power" />
        <Stat icon="morale" label={t("top.morale")} value={avgMorale} warn={avgMorale < 30} testid="stat-morale" />
        <Stat icon="scrap" label={t("top.scrap")} value={s.resources.scrap} warn={false} testid="stat-scrap" />
      </div>
      <div class="top-dose" data-testid="dose-dial">
        <GeigerLamp rate={snap.geigerTicksPerSecond} />
        <MiniGauge dose={snap.dose} />
        <strong class="top-dose-value" data-testid="dose-value">
          {formatDose(snap.dose, a.locale)}
        </strong>
        <span class="top-halving" data-testid="next-halving">
          {t("dial.nextHalving", { time: formatCountdown(snap.secondsToNextHalving) })}
        </span>
        <button type="button" class="icon-btn mute-btn" data-testid="mute" aria-label={a.muted ? t("unmute") : t("mute")} onClick={() => a.toggleMute()}>
          <Icon name={a.muted ? "muted" : "sound"} />
        </button>
      </div>
    </header>
  );
}
