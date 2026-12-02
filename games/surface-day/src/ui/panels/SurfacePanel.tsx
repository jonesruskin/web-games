import { BALANCE } from "../../content/balance";
import { RINGS } from "../../content/shelter";
import { isRingOpen, partySize, tripDose, tripMinutes } from "../../sim/expeditions";
import { isChild, isElder } from "../../sim/queries";
import type { Simulation, SimSnapshot } from "../../sim/simulation";
import type { Dweller } from "../../sim/state";
import { Face } from "../Face";
import { formatCountdown, formatDose } from "../format";
import type { Actions, UiState } from "../model";
import { Drawer } from "./Drawer";

/** The rings and expeditions (GDD Section 10). The dose is always shown honestly (Section 20). */
export function SurfacePanel({ sim, snap, ui, a }: { sim: Simulation; snap: SimSnapshot; ui: UiState; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const X = BALANCE.expeditions;
  const slots = Math.min(partySize(s), s.suits);
  const available = s.dwellers.filter((d) => !isChild(s, d) && !d.away && d.sickness <= 0);
  const doseClass = (dose: number) => (dose >= X.severeFrom ? "severe" : dose >= X.sickFrom ? "sick" : "fine");
  const last = [...s.events].reverse().find((e) => e.type === "expeditionReturned");
  const away = s.expedition;
  return (
    <Drawer a={a} title={t("surface.title")} subtitle={t("surface.subtitle")} testid="panel-surface">
      {away && (
        <p class="notice" data-testid="expedition-away">
          {t("surface.away", { ring: t(`ring.${away.ring}.name`), time: formatCountdown(away.ticksLeft / BALANCE.time.simStepsPerSecond) })}
        </p>
      )}
      {last && last.type === "expeditionReturned" && <p class="muted">{t("surface.last", { scrap: last.result.scrap })}</p>}
      {RINGS.map((ring) => {
        const th = BALANCE.radiation.thresholds.find((x) => x.id === ring.threshold);
        const open = isRingOpen(s, ring.id);
        const party = ui.party.map((id) => s.dwellers.find((d) => d.id === id)).filter((d): d is Dweller => !!d);
        return (
          <section key={ring.id} class={open ? "ring-card ring-card--open" : "ring-card"} data-testid={`surface-${ring.id}`}>
            <h3>{t(`ring.${ring.id}.name`)}</h3>
            <p class="muted">
              {open ? t("surface.open") : t("surface.locked", { dose: formatDose(th?.dose ?? 0, a.locale) })} ·{" "}
              {t("surface.trip", { minutes: tripMinutes(ring.id, party), hotspot: X.rings[ring.id].hotspot })}
            </p>
            {open && !away && (
              <>
                <p class="muted">{t(slots === 1 ? "surface.pick.one" : "surface.pick.other", { n: slots })}</p>
                <ul class="scouts">
                  {available.map((d) => {
                    const dose = tripDose(snap.dose, ring.id, d);
                    const on = ui.party.includes(d.id);
                    const cls = doseClass(dose);
                    return (
                      <li key={d.id}>
                        <button type="button" class={on ? "scout scout--on" : "scout"} aria-pressed={on} data-testid={`scout-${ring.id}-${d.id}`} onClick={() => a.toggleScout(d.id)}>
                          <Face look={d.look} size={32} elder={isElder(s, d)} />
                          <span class="scout-name">{d.firstName}</span>
                          <span class={`dose dose--${cls}`}>
                            {t("surface.dose", { dose: Math.round(dose) })} · {t(`surface.dose.${cls}`)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" class="btn" data-testid={`send-${ring.id}`} disabled={ui.party.length === 0 || ui.party.length > slots} onClick={() => a.sendExpedition(ring.id)}>
                  {slots === 0 ? t("surface.noSuits") : t("surface.send", { ring: t(`ring.${ring.id}.name`) })}
                </button>
              </>
            )}
          </section>
        );
      })}
    </Drawer>
  );
}
