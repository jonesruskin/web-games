import { FOUNDERS } from "../content/founders";
import { TRAITS } from "../content/traits";
import { ageOf, isChild, isElder, roomById } from "../sim/queries";
import type { Simulation } from "../sim/simulation";
import type { Dweller } from "../sim/state";
import { Crest } from "./Crest";
import { Face } from "./Face";
import { Icon } from "./icons";
import type { Actions } from "./model";

/** A dweller's card: who they are, how they feel, what they do (GDD Sections 6 and 9). */
export function DwellerCard({ sim, d, a }: { sim: Simulation; d: Dweller; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const morale = Math.round(sim.derived.morale.get(d.id) ?? 0);
  const child = isChild(s, d);
  const stage = child ? "child" : isElder(s, d) ? "elder" : "adult";
  const job = roomById(s, d.job);
  const founder = FOUNDERS.find((f) => f.id === d.founderId);
  const partner = s.dwellers.find((p) => p.id === d.partner);
  const bond = s.bonds.find((b) => b.a === d.id || b.b === d.id);
  const bondWith = bond ? s.dwellers.find((p) => p.id === (bond.a === d.id ? bond.b : bond.a)) : undefined;
  const status = d.away
    ? t("dweller.away")
    : d.sickness > 0
      ? t("dweller.sick")
      : child
        ? t("dweller.child")
        : d.despair
          ? t("dweller.despair")
          : job
            ? t("dweller.job", { room: t(`room.${job.type}`) })
            : t("dweller.idle");
  return (
    <section class="card dweller-card" data-testid="dweller-card">
      <div class="card-head">
        <Face look={d.look} size={52} elder={stage === "elder"} />
        <div class="dweller-title">
          <h2 class="dweller-name">
            <Crest surname={d.surname} size={18} /> {`${d.firstName} ${d.surname}`}
          </h2>
          <p class="muted">
            {t("dweller.nameAge", { name: t(`dweller.stage.${stage}`), age: Math.floor(ageOf(s, d)) })} · {t("dweller.gen", { gen: d.generation })}
          </p>
        </div>
        <button type="button" class="icon-btn" aria-label={t("dweller.close")} onClick={() => a.selectDweller(null)}>
          <Icon name="close" />
        </button>
      </div>
      {founder && <p class="dweller-role">{t(`role.${founder.role}`)}</p>}
      <ul class="traits">
        {d.traits.map((tr) => (
          <li key={tr} class={TRAITS[tr].type === "flaw" ? "trait trait--flaw" : TRAITS[tr].type === "gift" ? "trait trait--gift" : "trait"}>
            {t(`trait.${tr}`)}
          </li>
        ))}
      </ul>
      <div class="meter" aria-label={t("dweller.morale", { value: morale })}>
        <span class="meter-fill" style={{ width: `${morale}%` }} />
        <span class="meter-text">{t("dweller.morale", { value: morale })}</span>
      </div>
      <p>{status}</p>
      {partner && (
        <p class="person-love">
          <Icon name="heart" size={14} /> {t("dweller.partner", { name: partner.firstName })}
        </p>
      )}
      {bondWith && <p>{t("dweller.bonding", { name: bondWith.firstName })}</p>}
      {!child && !d.away && (
        <div class="card-actions">
          <button type="button" class="btn" data-testid="move-dweller" onClick={() => a.startAssign(d.id)}>
            {t("dweller.move")}
          </button>
          {d.job !== null && (
            <button type="button" class="btn btn--ghost" onClick={() => a.unassign(d.id)}>
              {t("dweller.rest")}
            </button>
          )}
          {d.partner === null && !bond && (
            <button type="button" class="btn btn--ghost" data-testid="introduce-start" onClick={() => a.startIntroduce(d.id)}>
              {t("dweller.introduce")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
