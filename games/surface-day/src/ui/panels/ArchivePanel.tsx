import { BALANCE } from "../../content/balance";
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
