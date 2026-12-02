import type { Simulation, SimSnapshot } from "../sim/simulation";
import { BottomBar } from "./BottomBar";
import { DwellerCard } from "./DwellerCard";
import { useStore } from "./hooks";
import { Intro } from "./Intro";
import type { Actions, UiState } from "./model";
import { Moments } from "./Moments";
import { ArchivePanel } from "./panels/ArchivePanel";
import { BuildPanel } from "./panels/BuildPanel";
import { FamilyPanel } from "./panels/FamilyPanel";
import { SurfacePanel } from "./panels/SurfacePanel";
import { RoomCard } from "./RoomCard";
import type { Store } from "./store";
import { TopBar } from "./TopBar";
import { WorldLabels } from "./WorldLabels";

export interface AppProps {
  readonly sim: Simulation;
  readonly snapshots: Store<SimSnapshot>;
  readonly ui: Store<UiState>;
  readonly actions: Actions;
}

export function App({ sim, snapshots, ui: uiStore, actions: a }: AppProps) {
  const snap = useStore(snapshots);
  const ui = useStore(uiStore);
  const s = sim.state;
  const playing = ui.introStep < 0;
  const dweller = s.dwellers.find((d) => d.id === ui.selectedDweller);
  const room = s.rooms.find((r) => r.id === ui.selectedRoom);
  const hintText = ui.hint === "tapMira" ? a.t("hint.tapDweller") : ui.hint === "drag" ? a.t("hint.drag") : ui.hint === "build" ? a.t("hint.build") : null;
  const banner =
    ui.mode === "build" && ui.buildType
      ? a.t("build.placing", { room: a.t(`room.${ui.buildType}`) })
      : ui.mode === "assign" && dweller
        ? a.t("dweller.moveHint", { name: dweller.firstName })
        : null;
  return (
    <div class="hud">
      <div class={playing ? "play-layer" : "play-layer play-layer--hidden"} aria-hidden={!playing}>
        <WorldLabels sim={sim} snap={snap} ui={ui} a={a} />
        <TopBar sim={sim} snap={snap} a={a} />
        {hintText && !banner && (
          <p class="hint" data-testid="hint" style={{ top: `${ui.layout.topBarH + 8}px` }}>
            {hintText}
          </p>
        )}
        <Moments sim={sim} moments={ui.moments} a={a} />
        {ui.panel === "build" && <BuildPanel sim={sim} a={a} />}
        {ui.panel === "family" && <FamilyPanel sim={sim} ui={ui} a={a} />}
        {ui.panel === "surface" && <SurfacePanel sim={sim} snap={snap} ui={ui} a={a} />}
        {ui.panel === "archive" && <ArchivePanel sim={sim} a={a} />}
        {!ui.panel && (dweller || room) && <div class="card-dock">{dweller ? <DwellerCard sim={sim} d={dweller} a={a} /> : room ? <RoomCard sim={sim} room={room} a={a} /> : null}</div>}
        {ui.toast && (
          <p key={ui.toast.id} class="toast" data-testid="toast" role="status">
            {ui.toast.text}
          </p>
        )}
        <BottomBar a={a} open={ui.panel} snap={snap} population={s.dwellers.length} banner={banner} />
      </div>
      {!playing && <Intro step={ui.introStep} t={a.t} onTap={a.introTap} />}
    </div>
  );
}
