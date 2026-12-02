import type { Translate } from "@studio/platform";
import { BALANCE } from "../content/balance";
import { RINGS, START_LAYOUT } from "../content/shelter";
import type { SceneLayout } from "../render/layout";
import type { SimSnapshot } from "../sim/simulation";
import { formatDose } from "./format";

/** HTML labels pinned to the scene: the library, the three rings and every room. */
export function SceneLabels({ layout: L, snap, t, locale }: { layout: SceneLayout; snap: SimSnapshot; t: Translate; locale: string }) {
  const lib = L.library;
  return (
    <div class="scene-labels">
      <span class="place-label" style={{ left: `${lib.x + lib.w / 2}px`, top: `${lib.y - L.rem * 3.6}px` }}>
        {t("place.library")}
      </span>
      {RINGS.map((ring, i) => {
        const lm = L.landmarks[i];
        const th = BALANCE.radiation.thresholds.find((x) => x.id === ring.threshold);
        if (!lm || !th) return null;
        const open = snap.dose <= th.dose;
        return (
          <div
            key={ring.id}
            class={open ? "ring-label ring-label--open" : "ring-label"}
            data-testid={`ring-${ring.id}`}
            style={{ left: `${lm.labelX}px`, top: `${lm.labelY}px`, maxWidth: `${lm.labelMaxW}px` }}
          >
            <span class="ring-name">{t(`ring.${ring.id}.name`)}</span>
            <span class="ring-state">
              <svg class="lock" viewBox="0 0 12 14" aria-hidden="true">
                {open ? <path d="M3 6V4a3 3 0 0 1 6 0" /> : <path d="M3 6V4a3 3 0 0 1 6 0v2" />}
                <rect x="1.5" y="6" width="9" height="7" rx="1.5" />
              </svg>
              {open ? t("ring.open") : t("ring.opensAt", { dose: formatDose(th.dose, locale) })}
            </span>
          </div>
        );
      })}
      {START_LAYOUT.map((row, f) =>
        row.map((id, c) => {
          const r = L.rooms[f]?.[c];
          if (!r) return null;
          return (
            <span key={`${f}-${c}`} class={id ? "room-label" : "room-label room-label--empty"} style={{ left: `${r.x + L.rem * 0.3}px`, top: `${r.y + L.rem * 0.25}px` }}>
              {t(id ? `room.${id}` : "room.empty")}
            </span>
          );
        }),
      )}
    </div>
  );
}
