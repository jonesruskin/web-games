import { BALANCE } from "../content/balance";
import { giftPreview, type QuietSummary } from "../sim/quiet";
import type { Simulation } from "../sim/simulation";
import type { Resources } from "../sim/state";
import { Icon } from "./icons";
import type { Actions } from "./model";

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const RES_KEYS = ["food", "water", "scrap", "knowledge"] as const;

function awayText(ms: number, a: Actions): string {
  const cap = BALANCE.time.offlineCapHours * MINUTES_PER_HOUR * MS_PER_MINUTE;
  const mins = Math.round(Math.min(ms, cap) / MS_PER_MINUTE);
  const h = Math.floor(mins / MINUTES_PER_HOUR);
  return h > 0 ? a.t("time.hours", { h, m: mins % MINUTES_PER_HOUR }) : a.t("time.minutes", { m: mins });
}

function plural(a: Actions, key: string, n: number, extra: Record<string, string | number> = {}): string {
  return a.t(n === 1 ? `${key}.one` : key, { n, ...extra });
}

/** The welcome-back screen (GDD Section 7): what the Quiet Years brought, with "Double it". */
export function QuietYears({ q, doubled, a }: { q: QuietSummary; doubled: Resources | null; a: Actions }) {
  const t = a.t;
  const gains = RES_KEYS.filter((k) => Math.round(q.gained[k]) > 0);
  const lines: string[] = [];
  if (q.births > 0) lines.push(plural(a, "quiet.births", q.births, { names: q.babies.join(", ") }));
  if (q.comingsOfAge > 0) lines.push(plural(a, "quiet.grownUp", q.comingsOfAge));
  if (q.couples > 0) lines.push(plural(a, "quiet.couples", q.couples));
  if (q.trips > 0 && q.tripZone) lines.push(plural(a, "quiet.trips", q.trips, { zone: a.t(`zone.${q.tripZone}.name`) }));
  if (q.passings > 0) lines.push(plural(a, "quiet.passings", q.passings));
  return (
    <div class="sweep-backdrop" data-testid="quiet-years">
      <section class="result quiet">
        <p class="reveal-kicker">{t("quiet.title")}</p>
        <h2>{t("quiet.away", { time: awayText(q.awayMs, a), years: q.years.toFixed(1) })}</h2>
        {q.capped && <p class="muted">{t("quiet.capped")}</p>}
        <ul class="quiet-list">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
          <li class="quiet-dose">{t("quiet.dose", { from: Math.round(q.doseBefore), to: Math.round(q.doseAfter) })}</li>
        </ul>
        {gains.length > 0 && (
          <>
            <p class="muted">{t("quiet.collected")}</p>
            <p class="result-loot quiet-loot" data-testid="quiet-loot">
              {gains.map((k) => (
                <span key={k}>
                  <Icon name={k} /> +{Math.round(q.gained[k] + (doubled?.[k] ?? 0))}
                </span>
              ))}
            </p>
          </>
        )}
        <div class="quiet-actions">
          {gains.length > 0 &&
            (doubled ? (
              <span class="quiet-doubled">{t("quiet.doubled")}</span>
            ) : (
              <button type="button" class="btn btn--gold" data-testid="quiet-double" onClick={() => a.doubleQuiet()}>
                {t("quiet.double")}
              </button>
            ))}
          <button type="button" class="btn" data-testid="quiet-ok" onClick={() => a.closeQuiet()}>
            {t("quiet.ok")}
          </button>
        </div>
      </section>
    </div>
  );
}

/** The Radio card: once a day, Wren's broadcast and a free gift (GDD Section 13). */
export function GiftCard({ sim, day, a }: { sim: Simulation; day: string; a: Actions }) {
  const s = sim.state;
  if (s.tick < BALANCE.daily.notBeforeSeconds * BALANCE.time.simStepsPerSecond) return null;
  const g = giftPreview(s, day, sim.derived.produced.scrap);
  if (typeof g === "string") return null;
  const t = a.t;
  return (
    <div class="mission mission--done gift" data-testid="gift">
      <div class="mission-main">
        <span class="mission-text">
          <Icon name="radio" /> {t("gift.title")}
        </span>
        <span class="mission-reward">{g.streak > 1 ? t("gift.streak", { n: g.streak }) : t("gift.streakHint")}</span>
      </div>
      <button
        type="button"
        class="btn claim-btn"
        data-testid="gift-claim"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          a.claimGift(r.left + r.width / 2, r.top + r.height / 2);
        }}
      >
        {t("gift.claim", { n: g.scrap })}
      </button>
    </div>
  );
}
