import { BALANCE } from "../content/balance";
import { RINGS } from "../content/shelter";
import { cellRect, type SceneLayout } from "../render/layout";
import { digCost, isReady, workerSlots, workersIn } from "../sim/queries";
import type { Simulation, SimSnapshot } from "../sim/simulation";
import { formatDose } from "./format";
import { Icon } from "./icons";
import type { Actions, UiState } from "./model";

/** Labels pinned to the scrolling world: library, rings, rooms, build spaces, the dig strip. */
export function WorldLabels({ sim, snap, ui, a }: { sim: Simulation; snap: SimSnapshot; ui: UiState; a: Actions }) {
  const L: SceneLayout = ui.layout;
  const s = sim.state;
  const t = a.t;
  const lib = L.library;
  return (
    <div class="world-clip" style={{ top: `${L.topBarH}px`, bottom: `${L.bottomBarH}px` }}>
      <div class="world-labels" style={{ transform: `translateY(${-ui.scroll}px)` }}>
        <span class="place-label" style={{ left: `${lib.x + lib.w / 2}px`, top: `${lib.y - L.rem * 3.4}px` }}>
          {t("place.library")}
        </span>
        {RINGS.map((ring, i) => {
          const lm = L.landmarks[i];
          const th = BALANCE.radiation.thresholds.find((x) => x.id === ring.threshold);
          if (!lm || !th) return null;
          const open = snap.dose <= th.dose;
          return (
            <div key={ring.id} class={open ? "ring-label ring-label--open" : "ring-label"} data-testid={`ring-${ring.id}`} style={{ left: `${lm.labelX}px`, top: `${lm.labelY}px`, maxWidth: `${lm.labelMaxW}px` }}>
              <span class="ring-name">{t(`ring.${ring.id}.name`)}</span>
              <span class="ring-state">
                <Icon name={open ? "check" : "lock"} size={13} />
                {open ? t("ring.open") : t("ring.opensAt", { dose: formatDose(th.dose, a.locale) })}
              </span>
            </div>
          );
        })}
        {s.rooms.map((room) => {
          const r = cellRect(L, room.floor, room.col);
          const slots = workerSlots(room);
          const n = workersIn(s, room.id).length;
          const showCount = slots > 0 && isReady(room) && room.type !== "airlock";
          return [
            <span key={room.id} class="room-label" data-testid={`room-label-${room.type}`} style={{ left: `${r.x + L.rem * 0.3}px`, top: `${r.y + L.rem * 0.25}px`, maxWidth: `${r.w - L.rem * 0.6}px` }}>
              {t(`room.${room.type}`)}
              {room.level > 1 && <em class="pips">{"•".repeat(room.level)}</em>}
            </span>,
            showCount ? (
              <span key={`${room.id}-n`} class={n === 0 ? "room-count room-count--empty" : "room-count"} style={{ left: `${r.x + L.rem * 0.3}px`, top: `${r.y + L.rem * 1.75}px` }}>
                {`${n}/${slots}`}
              </span>
            ) : null,
          ];
        })}
        {ui.mode === "build" &&
          Array.from({ length: s.floors }, (_, f) =>
            Array.from({ length: L.cols }, (_, c) => {
              if (s.rooms.some((x) => x.floor === f && x.col === c)) return null;
              const r = cellRect(L, f, c);
              return (
                <span key={`${f}-${c}`} class="build-here" data-testid="build-here" style={{ left: `${r.x + r.w / 2}px`, top: `${r.y + r.h / 2}px` }}>
                  {t("build.here")}
                </span>
              );
            }),
          )}
        {ui.mode === "build" && (
          <span class="dig-label" data-testid="dig-row" style={{ left: `${L.digRow.x + L.digRow.w / 2}px`, top: `${L.digRow.y + L.digRow.h / 2}px` }}>
            {t("build.dig", { floor: s.floors + 1, cost: digCost(s) })}
          </span>
        )}
      </div>
    </div>
  );
}
