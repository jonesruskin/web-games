/** One simulated Surface Day player, and the GDD Section 4 milestones it is measured on. */
import { type MilestoneSpec, playPlayer, type PlayerResult, type Probe } from "@studio/balance-kit";
import { isChild } from "../../src/sim/queries";
import { surfaceDose } from "../../src/sim/radiation";
import { Simulation } from "../../src/sim/simulation";
import { yearAtTick } from "../../src/sim/time";
import { TICKS_PER_MINUTE, TICKS_PER_SECOND } from "../../src/sim/units";
import { makeBot, type Style } from "./bots";

export interface PlayOptions {
  readonly minutes: number;
}

const year = (sim: Simulation) => yearAtTick(sim.tick);
const dose = (sim: Simulation) => surfaceDose(year(sim));

export const PROBES: readonly Probe<Simulation>[] = [
  { id: "firstHalving", reached: (sim) => year(sim) >= 1 },
  { id: "firstBirth", reached: (sim) => sim.state.stats.firstBirthTick !== null },
  { id: "ring1", reached: (sim) => dose(sim) <= 200 },
  { id: "firstExpedition", reached: (sim) => sim.state.stats.firstExpeditionTick !== null },
  { id: "firstComingOfAge", reached: (sim) => sim.state.stats.firstComingOfAgeTick !== null },
  { id: "population10", reached: (sim) => sim.state.dwellers.length >= 10 },
  { id: "ring2", reached: (sim) => dose(sim) <= 40 },
  { id: "handover1", reached: (sim) => year(sim) >= 25 },
];

/** GDD Section 4 targets, in minutes of active play. */
export const MILESTONES: readonly MilestoneSpec[] = [
  { id: "firstHalving", label: "First halving", target: 40 / 60, targetText: "40 s" },
  { id: "firstBirth", label: "First birth reveal", target: 1.5, targetText: "1.5 min*" },
  { id: "ring1", label: "Ring 1 opens", target: 5, targetText: "~5 min" },
  { id: "firstExpedition", label: "First expedition sets out", target: 5, targetText: "~5 min" },
  { id: "firstComingOfAge", label: "First child of the shelter comes of age", target: 26, targetText: "~26 min" },
  { id: "population10", label: "Shelter reaches 10 people", targetText: "(no target)" },
  { id: "ring2", label: "Ring 2 opens", target: 37, targetText: "~37 min" },
  { id: "handover1", label: "Handover 1 (year 25)", target: 37, targetText: "~37 min" },
];

export const METRICS = [
  { id: "population", label: "Population at the end" },
  { id: "births", label: "Births" },
  { id: "passings", label: "Passed in old age" },
  { id: "lostToStorm", label: "Lost to the storm" },
  { id: "illnesses", label: "Illnesses from shortages" },
  { id: "shortageMinutes", label: "Minutes with food or water at zero" },
  { id: "averageMorale", label: "Average morale at the end" },
  { id: "rooms", label: "Rooms at the end" },
  { id: "floors", label: "Floors at the end" },
  { id: "expeditions", label: "Expeditions" },
  { id: "scrapFromExpeditions", label: "Scrap from expeditions" },
  { id: "knowledge", label: "Knowledge banked" },
] as const;

export function playOne(seed: number, style: Style, o: PlayOptions): PlayerResult {
  const sim = Simulation.create(seed);
  return playPlayer(
    {
      sim,
      bot: makeBot(style, seed),
      decideEvery: 5 * TICKS_PER_SECOND,
      probeEvery: TICKS_PER_SECOND,
      maxTicks: Math.round(o.minutes * TICKS_PER_MINUTE),
      probes: PROBES,
      sampleEvery: TICKS_PER_MINUTE,
      sample: (sm) => {
        const morale = [...sm.derived.morale.values()];
        return {
          population: sm.state.dwellers.length,
          children: sm.state.dwellers.filter((d) => isChild(sm.state, d)).length,
          food: sm.state.resources.food,
          water: sm.state.resources.water,
          scrap: sm.state.resources.scrap,
          morale: morale.reduce((a, b) => a + b, 0) / Math.max(1, morale.length),
        };
      },
      metrics: (sm) => {
        const s = sm.state;
        const morale = [...sm.derived.morale.values()];
        return {
          population: s.dwellers.length,
          births: s.stats.births,
          passings: s.stats.passings,
          lostToStorm: s.stats.lostToStorm,
          illnesses: s.stats.illnesses,
          shortageMinutes: s.stats.shortageTicks / TICKS_PER_MINUTE,
          averageMorale: morale.reduce((a, b) => a + b, 0) / Math.max(1, morale.length),
          rooms: s.rooms.length,
          floors: s.floors,
          expeditions: s.stats.expeditions,
          scrapFromExpeditions: s.stats.scrapFromExpeditions,
          knowledge: s.resources.knowledge,
        };
      },
    },
    seed,
    style,
  );
}
