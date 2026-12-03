import { BALANCE } from "../content/balance";
import { familiesPresent, people, type SimState } from "./state";

export interface Legacy {
  readonly people: number;
  readonly buildings: number;
  readonly families: number;
  readonly quests: number;
  readonly finished: boolean;
  readonly score: number;
  /** Chrono energy sent back to the past: from the score, plus what letters earned. */
  readonly chrono: number;
}

/** The legacy of a run (GDD Section 6): what the future thinks of the village you built. */
export function legacy(state: SimState): Legacy {
  const L = BALANCE.legacy;
  const folk = people(state);
  const buildings = state.buildings.filter((b) => b.built && b.ruin === 0 && b.kind !== "dock").length;
  const families = familiesPresent(state).length;
  const quests = state.questsDone.length;
  const finished = state.ended === "finished";
  const score = folk * L.perPerson + buildings * L.perBuilding + families * L.perFamily + quests * L.perQuest + (finished ? L.finished : 0);
  return { people: folk, buildings, families, quests, finished, score, chrono: Math.floor(score / L.pointsPerChrono) + state.questChrono };
}
