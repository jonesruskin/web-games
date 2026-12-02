import { BALANCE } from "../content/balance";
import { TRAIT_IDS, TRAITS } from "../content/traits";
import type { Simulation } from "../sim/simulation";
import { Face } from "./Face";
import type { Actions } from "./model";

/** The birth reveal (GDD Sections 3 and 6): parents, the baby, and traits turning over one by one. */
export function BirthReveal({ sim, id, a }: { sim: Simulation; id: number; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const baby = s.dwellers.find((d) => d.id === id);
  if (!baby) return null;
  const [ga, gb] = (baby.guardians ?? []).map((g) => s.dwellers.find((d) => d.id === g));
  const born = s.events.find((e) => e.type === "birth" && e.dweller === id);
  const fresh = new Set(born?.type === "birth" ? (born.newTraits ?? []) : []);
  const gift = baby.traits.some((tr) => TRAITS[tr].rarity === "gift");
  const rare = baby.traits.some((tr) => TRAITS[tr].rarity === "rare");
  return (
    <div class="sweep-backdrop" data-testid="birth-reveal" onClick={() => a.closeReveal()}>
      <section class={gift ? "reveal reveal--gift" : rare ? "reveal reveal--rare" : "reveal"} onClick={(e) => e.stopPropagation()}>
        <p class="reveal-kicker">{gift ? t("reveal.gift") : rare ? t("reveal.rare") : t("reveal.title")}</p>
        <div class="reveal-family">
          {ga && <Face look={ga.look} size={52} />}
          <span class="reveal-baby">
            <Face look={baby.look} size={84} />
          </span>
          {gb && <Face look={gb.look} size={52} />}
        </div>
        <h2>{baby.firstName}</h2>
        {ga && gb && <p class="muted">{t("reveal.parents", { a: ga.firstName, b: gb.firstName })}</p>}
        <ul class="reveal-traits">
          {baby.traits.map((tr, i) => (
            <li key={tr} class={`rtrait rtrait--${TRAITS[tr].rarity}`} style={{ animationDelay: `${0.35 + i * 0.45}s` }}>
              {fresh.has(tr) && (
                <span class="rtrait-new" data-testid="trait-new">
                  {t("codex.new", { n: BALANCE.codex.discoveryScrap[TRAITS[tr].rarity] })}
                </span>
              )}
              <b>{t(`trait.${tr}`)}</b>
              <small>{t(`rarity.${TRAITS[tr].rarity}`)}</small>
            </li>
          ))}
        </ul>
        <p class="muted codex-count">{t("codex.count", { n: s.traitsSeen.length, total: TRAIT_IDS.length })}</p>
        <button type="button" class="btn" data-testid="reveal-ok" onClick={() => a.closeReveal()}>
          {t("reveal.continue", { name: baby.firstName })}
        </button>
      </section>
    </div>
  );
}
