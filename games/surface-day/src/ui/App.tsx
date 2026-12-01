import type { Translate } from "@studio/platform";
import { useEffect, useState } from "preact/hooks";
import type { SimSnapshot } from "../sim/simulation";
import { DoseDial } from "./DoseDial";
import type { Store } from "./store";

export interface AppProps {
  readonly snapshots: Store<SimSnapshot>;
  readonly t: Translate;
  readonly locale: string;
}

/** M0 placeholder HUD: the live dose dial over the shelter backdrop. */
export function App({ snapshots, t, locale }: AppProps) {
  const [snap, setSnap] = useState(snapshots.value);
  useEffect(() => snapshots.subscribe(setSnap), [snapshots]);
  return (
    <div class="hud">
      <div class="hud-right">
        <DoseDial snap={snap} t={t} locale={locale} />
        <p class="tagline">{t("intro.tagline")}</p>
      </div>
      <p class="build-label">{t("build.label")}</p>
    </div>
  );
}
