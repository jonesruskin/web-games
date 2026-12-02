import type { Translate } from "@studio/platform";
import type { Founder } from "../content/founders";

/** A founder's card: who they were before, and the three traits they'll pass on (GDD Section 6). */
export function DwellerCard({ founder, t, onClose }: { founder: Founder; t: Translate; onClose: () => void }) {
  return (
    <section class="card dweller-card" data-testid="dweller-card">
      <div class="dweller-head">
        <h2 class="dweller-name">{t("dweller.nameAge", { name: `${founder.firstName} ${founder.surname}`, age: founder.age })}</h2>
        <button type="button" class="close-btn" aria-label={t("dweller.close")} onClick={onClose}>
          ×
        </button>
      </div>
      <p class="dweller-role">{t(`role.${founder.role}`)}</p>
      <ul class="traits">
        {founder.traits.map((tr) => (
          <li key={tr} class={tr === "glum" || tr === "frail" ? "trait trait--flaw" : "trait"}>
            {t(`trait.${tr}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}
