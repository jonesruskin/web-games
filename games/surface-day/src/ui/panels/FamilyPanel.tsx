import { BALANCE } from "../../content/balance";
import { ageOf, isChild, isElder, related } from "../../sim/queries";
import type { Simulation } from "../../sim/simulation";
import type { Dweller } from "../../sim/state";
import { Crest } from "../Crest";
import { Face } from "../Face";
import { Icon } from "../icons";
import type { Actions, UiState } from "../model";
import { Drawer } from "./Drawer";

/** Everyone in the shelter, and matchmaking (GDD Section 6: framed as matchmaking only). */
export function FamilyPanel({ sim, ui, a }: { sim: Simulation; ui: UiState; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const morale = sim.derived.morale;
  const couples = s.dwellers.filter((d) => d.partner !== null).length / 2;
  const chooser = s.dwellers.find((d) => d.id === ui.introduceFor);
  const happy = (d: Dweller) => (morale.get(d.id) ?? 0) > BALANCE.morale.pairingMoraleAbove;
  const name = (d: Dweller) => `${d.firstName} ${d.surname}`;
  const people = chooser
    ? s.dwellers.filter((d) => d.id !== chooser.id && !isChild(s, d) && d.partner === null && !s.bonds.some((b) => b.a === d.id || b.b === d.id))
    : s.dwellers;
  return (
    <Drawer
      a={a}
      title={chooser ? t("family.pick", { name: chooser.firstName }) : t("family.title")}
      subtitle={chooser ? undefined : t("family.subtitle", { count: s.dwellers.length, couples })}
      testid="panel-family"
    >
      <ul class="people">
        {people.map((d) => {
          const partner = s.dwellers.find((p) => p.id === d.partner);
          const bond = s.bonds.find((b) => b.a === d.id || b.b === d.id);
          const bondWith = bond ? s.dwellers.find((p) => p.id === (bond.a === d.id ? bond.b : bond.a)) : undefined;
          const fam = chooser ? related(chooser, d) : false;
          return (
            <li key={d.id} class="person">
              <button type="button" class="person-row" data-testid={`person-${d.id}`} onClick={() => (chooser ? undefined : a.selectDweller(d.id))} disabled={!!chooser}>
                <Face look={d.look} size={40} elder={isElder(s, d)} />
                <span class="person-main">
                  <span class="person-name">
                    <Crest surname={d.surname} size={16} /> {name(d)}
                  </span>
                  <span class="person-sub">
                    {t("dweller.age", { age: Math.floor(ageOf(s, d)) })} · {t("dweller.gen", { gen: d.generation })} · {t("dweller.morale", { value: Math.round(morale.get(d.id) ?? 0) })}
                  </span>
                  {partner && !chooser && (
                    <span class="person-sub person-love">
                      <Icon name="heart" size={13} /> {t("dweller.partner", { name: partner.firstName })}
                    </span>
                  )}
                  {bondWith && !chooser && <span class="person-sub">{t("dweller.bonding", { name: bondWith.firstName })}</span>}
                  {chooser && (
                    <span class="match-tags">
                      {fam ? (
                        <em class="tag tag--no">{t("family.related")}</em>
                      ) : (
                        <>
                          <em class={chooser.hobby === d.hobby ? "tag tag--yes" : "tag"}>{t("family.hobby")}</em>
                          <em class={chooser.home !== null && chooser.home === d.home ? "tag tag--yes" : "tag"}>{t("family.quarters")}</em>
                          <em class={happy(chooser) && happy(d) ? "tag tag--yes" : "tag"}>{t("family.happy")}</em>
                        </>
                      )}
                    </span>
                  )}
                </span>
              </button>
              {chooser && !fam && (
                <span class="person-actions">
                  <button type="button" class="btn btn--small" data-testid={`introduce-${d.id}`} onClick={() => a.introduce(chooser.id, d.id)}>
                    {t("family.introduce")}
                  </button>
                  {(chooser.home === null || chooser.home !== d.home) && (
                    <button type="button" class="btn btn--small btn--ghost" onClick={() => a.moveHomeTo(chooser.id, d.id)}>
                      {t("family.moveHome")}
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Drawer>
  );
}
