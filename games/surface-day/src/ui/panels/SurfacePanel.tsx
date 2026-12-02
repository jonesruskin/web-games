import { BALANCE } from "../../content/balance";
import { ZONES } from "../../content/zones";
import { isZoneOpen, tileDose } from "../../sim/expeditions";
import { isChild, isElder } from "../../sim/queries";
import type { Simulation, SimSnapshot } from "../../sim/simulation";
import { Face } from "../Face";
import { formatCountdown, formatDose } from "../format";
import { Icon } from "../icons";
import type { Actions, UiState } from "../model";
import { Drawer } from "./Drawer";

/** Pick a zone and a scout for a Geiger Sweep (GDD Sections 10 and 23). Doses are shown honestly. */
export function SurfacePanel({ sim, snap, ui, a }: { sim: Simulation; snap: SimSnapshot; ui: UiState; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const X = BALANCE.expeditions;
  const scouts = s.dwellers.filter((d) => !isChild(s, d) && !d.away && d.sickness <= 0);
  const scout = scouts.find((d) => d.id === ui.scout) ?? scouts[0];
  const wait = Math.max(0, s.airlockReadyTick - s.tick) / BALANCE.time.simStepsPerSecond;
  return (
    <Drawer a={a} title={t("surface.title")} subtitle={t("surface.subtitle")} testid="panel-surface">
      <p class={wait > 0 ? "notice" : "notice notice--go"} data-testid="airlock-status">
        {wait > 0 ? t("surface.recharging", { time: formatCountdown(wait) }) : t("surface.ready")}
      </p>
      <h3 class="sub">{t("surface.pickScout")}</h3>
      <ul class="scout-strip">
        {scouts.map((d) => (
          <li key={d.id}>
            <button type="button" class={d.id === scout?.id ? "scout-pick scout-pick--on" : "scout-pick"} aria-pressed={d.id === scout?.id} data-testid={`scout-${d.id}`} onClick={() => a.pickScout(d.id)}>
              <Face look={d.look} size={36} elder={isElder(s, d)} />
              <span>{d.firstName}</span>
            </button>
          </li>
        ))}
      </ul>
      {ZONES.map((z) => {
        const open = isZoneOpen(s, z.id);
        const th = BALANCE.radiation.thresholds.find((x) => x.id === z.threshold);
        const step = scout ? tileDose(snap.dose, z.id, scout) : 0;
        const zone = X.zones[z.id];
        return (
          <section key={z.id} class={open ? "zone-card zone-card--open" : "zone-card"} data-testid={`zone-${z.id}`}>
            <div class="zone-head">
              <h3>{t(`zone.${z.id}.name`)}</h3>
              {!open && (
                <span class="zone-lock">
                  <Icon name="lock" size={14} /> {t("surface.locked", { dose: formatDose(th?.dose ?? 0, a.locale) })}
                </span>
              )}
            </div>
            <p class="muted">{t(`zone.${z.id}.blurb`)}</p>
            {open && (
              <div class="zone-go">
                <span class={step * 10 > X.sickFrom ? "dose dose--sick" : "dose dose--fine"}>{t("surface.perStep", { dose: Math.max(0.1, Math.round(step * 10) / 10) })}</span>
                <button type="button" class="btn" data-testid={`go-${z.id}`} disabled={!scout || wait > 0 || !!s.sweep} onClick={() => a.startSweep(z.id)}>
                  {t("surface.go", { zone: t(`zone.${z.id}.name`) })}
                </button>
              </div>
            )}
            <p class="muted">{t("surface.hotspots", { n: zone.hotspots })}</p>
          </section>
        );
      })}
    </Drawer>
  );
}
