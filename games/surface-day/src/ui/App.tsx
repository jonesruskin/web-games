import type { Translate } from "@studio/platform";
import { FOUNDERS } from "../content/founders";
import { START_LAYOUT } from "../content/shelter";
import type { SceneLayout } from "../render/layout";
import type { SimSnapshot } from "../sim/simulation";
import { DwellerCard } from "./DwellerCard";
import { GoalCard } from "./GoalCard";
import { useLayout, useStore } from "./hooks";
import { Intro } from "./Intro";
import { SceneLabels } from "./SceneLabels";
import type { Store } from "./store";
import { TopBar } from "./TopBar";

function roomOf(L: SceneLayout, founderId: string | null) {
  const room = FOUNDERS.find((f) => f.id === founderId)?.room;
  for (let f = 0; f < START_LAYOUT.length; f++) {
    const c = START_LAYOUT[f]?.indexOf(room ?? null) ?? -1;
    if (room && c >= 0) return L.rooms[f]?.[c];
  }
  return undefined;
}

export interface UiState {
  /** Index of the intro line on screen, or -1 once play has begun. */
  readonly introStep: number;
  readonly selected: string | null;
  /** The founder the opening hint points at, if any. */
  readonly hint: string | null;
}

export interface AppProps {
  readonly snapshots: Store<SimSnapshot>;
  readonly ui: Store<UiState>;
  readonly t: Translate;
  readonly locale: string;
  readonly onIntroTap: () => void;
  readonly onCloseCard: () => void;
}

export function App({ snapshots, ui, t, locale, onIntroTap, onCloseCard }: AppProps) {
  const snap = useStore(snapshots);
  const state = useStore(ui);
  const L = useLayout();
  const playing = state.introStep < 0;
  const founder = FOUNDERS.find((f) => f.id === state.selected);
  const side = L.sidePanel;
  const hintRoom = roomOf(L, state.hint);
  return (
    <div class="hud">
      <div class={playing ? "play-layer" : "play-layer play-layer--hidden"} aria-hidden={!playing}>
        <TopBar snap={snap} t={t} locale={locale} dwellers={FOUNDERS.length} />
        <SceneLabels layout={L} snap={snap} t={t} locale={locale} />
        <div class="side-panel" style={{ left: `${side.x}px`, top: `${side.y}px`, width: `${side.w}px`, height: `${side.h}px` }}>
          {founder ? <DwellerCard founder={founder} t={t} onClose={onCloseCard} /> : <GoalCard snap={snap} t={t} locale={locale} />}
          <p class="build-label">{t("build.label")}</p>
        </div>
        {hintRoom && !founder && (
          <p class="hint" data-testid="hint" style={{ left: `${hintRoom.x + hintRoom.w / 2}px`, top: `${hintRoom.y - L.wall}px` }}>
            {t("hint.tapDweller")}
          </p>
        )}
      </div>
      {!playing && <Intro step={state.introStep} t={t} onTap={onIntroTap} />}
    </div>
  );
}
