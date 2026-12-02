import { BALANCE } from "../../content/balance";
import { ROOM_TYPES, ROOM_UNLOCKS, type RoomType, UNIQUE_ROOMS } from "../../content/rooms";
import { buildCost, isUnlocked } from "../../sim/queries";
import type { Simulation } from "../../sim/simulation";
import type { Actions } from "../model";
import { Drawer } from "./Drawer";

export function BuildPanel({ sim, a }: { sim: Simulation; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const types = ROOM_TYPES.filter((r) => !UNIQUE_ROOMS.has(r));
  const lockText = (type: RoomType) => {
    const rule = ROOM_UNLOCKS[type];
    if (rule.kind === "minutes") return t("build.locked.minutes", { minutes: (BALANCE.building.unlockMinutes as Partial<Record<RoomType, number>>)[type] ?? 0 });
    return t(`build.locked.${rule.kind}`);
  };
  return (
    <Drawer a={a} title={t("build.title")} subtitle={t("build.subtitle")} testid="panel-build">
      <ul class="build-list">
        {types.map((type) => {
          const unlocked = isUnlocked(s, type);
          const cost = buildCost(s, type);
          const affordable = s.resources.scrap >= cost;
          return (
            <li key={type}>
              <button type="button" class="build-item" data-testid={`build-${type}`} disabled={!unlocked || !affordable} onClick={() => a.startBuild(type)}>
                <span class="build-name">{t(`room.${type}`)}</span>
                <span class={affordable ? "build-cost" : "build-cost build-cost--short"}>{t("build.cost", { cost })}</span>
                <span class="build-info">{unlocked ? t(`roomInfo.${type}`) : lockText(type)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Drawer>
  );
}
