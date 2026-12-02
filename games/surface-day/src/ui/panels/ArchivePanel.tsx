import { BALANCE } from "../../content/balance";
import { TRAIT_IDS, TRAITS } from "../../content/traits";
import type { Simulation } from "../../sim/simulation";
import type { Actions } from "../model";
import { Drawer } from "./Drawer";

const TIERS = BALANCE.research.tierCosts;

/** Knowledge banked; the research tree arrives in M4 (GDD Section 12). */
export function ArchivePanel({ sim, a }: { sim: Simulation; a: Actions }) {
  const t = a.t;
  const k = Math.floor(sim.state.resources.knowledge);
  return (
    <Drawer a={a} title={t("archive.title")} subtitle={t("archive.knowledge", { value: k })} testid="panel-archive">
      <section class="codex" data-testid="codex">
        <h3>{t("codex.title", { n: sim.state.traitsSeen.length, total: TRAIT_IDS.length })}</h3>
        <p class="muted">{t("codex.help")}</p>
        <ul class="codex-grid">
          {TRAIT_IDS.map((tr) => {
            const seen = sim.state.traitsSeen.includes(tr);
            const rarity = TRAITS[tr].rarity;
            return (
              <li key={tr} class={seen ? `codex-cell rtrait--${rarity}` : "codex-cell codex-cell--hidden"}>
                <b>{seen ? t(`trait.${tr}`) : "?"}</b>
                <small>{t(`rarity.${rarity}`)}</small>
              </li>
            );
          })}
        </ul>
      </section>
      <p class="notice">{t("archive.soon")}</p>
      <div class="tree">
        {(["shelter", "people", "surface"] as const).map((b) => (
          <section key={b} class="branch">
            <h3>{t(`archive.branch.${b}`)}</h3>
            <ol>
              {TIERS.map((cost) => (
                <li key={cost} class="node">
                  {cost}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Drawer>
  );
}
