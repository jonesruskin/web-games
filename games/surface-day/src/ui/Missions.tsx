import { activeMissions, isMissionDone, missionProgress } from "../sim/missions";
import type { Simulation } from "../sim/simulation";
import type { Actions } from "./model";
import { GiftCard } from "./Welcome";

/** Goals (GDD Section 23): two short missions with progress and a Claim button. */
export function Missions({ sim, a, today }: { sim: Simulation; a: Actions; today: string }) {
  const s = sim.state;
  const t = a.t;
  const list = activeMissions(s);
  const describe = (kind: string, n: number) => {
    const [k, arg] = kind.split(":");
    if (k === "rooms") return t(n === 1 ? "mission.rooms.one" : "mission.rooms", { room: t(`room.${arg}`), n });
    if (k === "zone") return t("mission.zone", { zone: t(`zone.${arg}.name`) });
    const one = `mission.${k}.one`;
    return t(n === 1 ? one : `mission.${k}`, { n });
  };
  return (
    <section class="missions" data-testid="missions" aria-label={t("mission.title")}>
      <GiftCard sim={sim} day={today} a={a} />
      {list.map((m) => {
        const p = Math.min(m.target, missionProgress(s, m));
        const done = isMissionDone(s, m);
        const reward = Object.entries(m.reward)
          .map(([res, n]) => t("mission.reward", { amount: n, resource: t(`res.${res}`) }))
          .join(" ");
        return (
          <div key={m.id} class={done ? "mission mission--done" : "mission"} data-testid={`mission-${m.id}`}>
            <div class="mission-main">
              <span class="mission-text">{describe(m.kind, m.target)}</span>
              <span class="mission-bar">
                <span class="mission-fill" style={{ width: `${(p / m.target) * 100}%` }} />
              </span>
              <span class="mission-reward">{reward}</span>
            </div>
            {done && (
              <button
                type="button"
                class="btn claim-btn"
                data-testid={`claim-${m.id}`}
                onClick={(e) => {
                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  a.claim(m.id, r.left + r.width / 2, r.top + r.height / 2);
                }}
              >
                {t("mission.claim")}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
