import { BALANCE } from "../content/balance";
import { bedsIn, isChild, isElder, isReady, levelMultiplier, upgradeCost, workerSlots, workersIn } from "../sim/queries";
import type { Simulation } from "../sim/simulation";
import type { Room } from "../sim/state";
import { Face } from "./Face";
import { formatCountdown } from "./format";
import { Icon } from "./icons";
import type { Actions } from "./model";

const fmt = (v: number) => (Math.round(v * 10) / 10).toString();

/** Tap a room: what it makes, who works there, upgrades and festivals (GDD Sections 7–9). */
export function RoomCard({ sim, room, a }: { sim: Simulation; room: Room; a: Actions }) {
  const s = sim.state;
  const t = a.t;
  const spec = BALANCE.rooms[room.type] as { output?: { resource: string } };
  const crew = workersIn(s, room.id);
  const slots = workerSlots(room);
  const out = sim.derived.roomOutput.get(room.id) ?? 0;
  const total = BALANCE.building.buildSeconds * BALANCE.time.simStepsPerSecond;
  const residents = s.dwellers.filter((d) => d.home === room.id);
  const cooldown = Math.max(0, s.festivalReadyTick - s.tick) / BALANCE.time.simStepsPerSecond;
  const cost = upgradeCost(room);
  const m = levelMultiplier(room.level);
  return (
    <section class="card room-card" data-testid="room-card">
      <div class="card-head">
        <h2>
          {t(`room.${room.type}`)} <small>{t("room.level", { level: room.level })}</small>
        </h2>
        <button type="button" class="icon-btn" aria-label={t("panel.close")} onClick={() => a.selectRoom(null)}>
          <Icon name="close" />
        </button>
      </div>
      <p class="muted">{t(`roomInfo.${room.type}`)}</p>
      {!isReady(room) && <p class="notice">{t("room.building", { pct: Math.round((1 - room.buildTicks / total) * 100) })}</p>}
      {isReady(room) && spec.output && <p class="big">{t("room.output", { value: fmt(out), resource: t(`res.${spec.output.resource}`) })}</p>}
      {room.type === "storage" && isReady(room) && (
        <p>{t("room.capacity", { food: Math.round(BALANCE.economy.capsPerStorage.food * m), water: Math.round(BALANCE.economy.capsPerStorage.water * m), scrap: Math.round(BALANCE.economy.capsPerStorage.scrap * m) })}</p>
      )}
      {room.type === "quarters" && <p>{t("room.beds", { n: residents.length, max: bedsIn(room) })}</p>}
      {slots > 0 && (
        <>
          <p>{t("room.workers", { n: crew.length, max: slots })}</p>
          {crew.length === 0 ? (
            <p class="muted">{t("room.noWorkers")}</p>
          ) : (
            <ul class="crew">
              {crew.map((d) => (
                <li key={d.id}>
                  <button type="button" class="crew-btn" onClick={() => a.selectDweller(d.id)} aria-label={d.firstName}>
                    <Face look={d.look} size={36} elder={isElder(s, d)} />
                    <span>{d.firstName}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div class="card-actions">
        {room.type === "commons" && isReady(room) && (
          <button type="button" class="btn" data-testid="festival" disabled={cooldown > 0 || s.resources.food < BALANCE.commons.festivalFoodCost || crew.filter((d) => !isChild(s, d)).length === 0} onClick={() => a.festival()}>
            {cooldown > 0 ? t("room.festivalCooldown", { time: formatCountdown(cooldown) }) : t("room.festival", { cost: BALANCE.commons.festivalFoodCost })}
          </button>
        )}
        {isReady(room) && (
          <button type="button" class="btn btn--ghost" data-testid="upgrade" disabled={room.level >= BALANCE.building.maxLevel || s.resources.scrap < cost} onClick={() => a.upgrade(room.id)}>
            {room.level >= BALANCE.building.maxLevel ? t("room.maxLevel") : t("room.upgrade", { cost })}
          </button>
        )}
      </div>
    </section>
  );
}
