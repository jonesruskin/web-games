import { isElder } from "../sim/queries";
import type { Simulation } from "../sim/simulation";
import { Face } from "./Face";
import type { Actions, Moment } from "./model";

/** Moment cards: small, never blocking, tap to dismiss (GDD Section 16: "never as a pop-up"). */
export function Moments({ sim, moments, a }: { sim: Simulation; moments: readonly Moment[]; a: Actions }) {
  const s = sim.state;
  return (
    <div class="moments" aria-live="polite">
      {moments.slice(-3).map((m) => (
        <button key={m.id} type="button" class={`moment moment--${m.kind}`} data-testid={`moment-${m.kind}`} onClick={() => a.dismissMoment(m.id)}>
          {m.faces && m.faces.length > 0 && (
            <span class="moment-faces">
              {m.faces.map((id) => {
                const d = s.dwellers.find((x) => x.id === id);
                return d ? <Face key={id} look={d.look} size={m.kind === "birth" ? 40 : 32} elder={isElder(s, d)} /> : null;
              })}
            </span>
          )}
          <span class="moment-text">
            <b>{m.text}</b>
            {m.sub && <span>{m.sub}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
