/**
 * One headless player for the balancing harness and its CI test: a bot plays a whole run of the
 * real simulation; probes record when pacing milestones first happen (GDD Section 10).
 */
import { playPlayer, type HeadlessSim, type PlayerResult } from "@studio/balance-kit";
import { BALANCE } from "../../src/content/balance";
import { ISLANDS, THIMBLE } from "../../src/content/islands";
import { BASE_MODS } from "../../src/content/upgrades";
import { parseIsland } from "../../src/sim/island";
import { legacy } from "../../src/sim/legacy";
import { Sim } from "../../src/sim/sim";
import { builtCount, people } from "../../src/sim/state";
import { decide, reactToEvents, type BotStyle } from "./bot";

const TPY = BALANCE.time.ticksPerYear;
/** The bot looks at the village once a second of game time. */
const DECIDE_EVERY = BALANCE.time.ticksPerSecond;
const SAMPLE_YEARS = 10;
const REWIND_ALLOWANCE_YEARS = 100;

/** Wraps a Sim so every step also lets the bot react to what happened (rewinds). */
class Played implements HeadlessSim {
  rewinds = 0;
  constructor(
    readonly sim: Sim,
    private readonly style: BotStyle,
  ) {}
  get tick(): number {
    return this.sim.tick;
  }
  step(): void {
    this.sim.step();
    if (reactToEvents(this.sim, this.style, this.sim.drain())) this.rewinds++;
  }
}

export const MILESTONES = [
  { id: "house", label: "First house built", target: 0.5, targetText: "< 1 min" },
  { id: "village", label: "Village era", target: 3, targetText: "~3 min" },
  { id: "people20", label: "20 villagers", target: 6, targetText: "~6 min" },
  { id: "town", label: "Town era", target: 6, targetText: "~6 min" },
  { id: "city", label: "City era", target: 9, targetText: "~9 min" },
  { id: "wonder", label: "Great Orrery built", target: 12, targetText: "~12 min" },
  { id: "y2100", label: "Reached 2100", target: 13.4, targetText: "13.4 min" },
] as const;

export const METRICS = [
  { id: "legacy", label: "Legacy score" },
  { id: "chrono", label: "Chrono earned" },
  { id: "people", label: "Villagers at the end" },
  { id: "floodLosses", label: "Buildings lost to floods" },
  { id: "stormLosses", label: "Buildings lost to storms" },
  { id: "fireLosses", label: "Buildings lost to fires" },
  { id: "blightLosses", label: "Harvests lost to blight" },
  { id: "rewinds", label: "Rewinds used" },
  { id: "departures", label: "Families that left" },
  { id: "finished", label: "Finished the run (1/0)" },
] as const;

function lost(losses: Readonly<Record<string, number>>, kind: string): number {
  let n = 0;
  for (const [key, v] of Object.entries(losses)) if (key.startsWith(`${kind}:`)) n += v;
  return n;
}

export function playOne(seed: number, style: BotStyle, islandId = THIMBLE.id): PlayerResult {
  const island = parseIsland(ISLANDS[islandId] ?? THIMBLE);
  const played = new Played(new Sim(island, BASE_MODS, seed), style);
  // Room for rewinds: each one replays years.
  const maxTicks = (BALANCE.time.endYear - BALANCE.time.startYear + REWIND_ALLOWANCE_YEARS) * TPY + 1;
  return playPlayer<Played>(
    {
      sim: played,
      bot: { decide: (p) => decide(p.sim, style) },
      decideEvery: DECIDE_EVERY,
      maxTicks,
      probeEvery: DECIDE_EVERY,
      probes: [
        { id: "house", reached: (p) => builtCount(p.sim.state, "house") > 0 },
        { id: "village", reached: (p) => p.sim.state.era >= 2 },
        { id: "people20", reached: (p) => people(p.sim.state) >= 20 },
        { id: "town", reached: (p) => p.sim.state.era >= 3 },
        { id: "city", reached: (p) => p.sim.state.era >= 4 },
        { id: "wonder", reached: (p) => builtCount(p.sim.state, "wonder") > 0 },
        { id: "y2100", reached: (p) => p.sim.state.ended === "finished" },
      ],
      metrics: (p) => {
        const s = p.sim.state;
        const l = legacy(s);
        return {
          legacy: l.score,
          chrono: l.chrono,
          people: people(s),
          floodLosses: lost(s.losses, "flood"),
          stormLosses: lost(s.losses, "storm"),
          fireLosses: lost(s.losses, "fire"),
          blightLosses: lost(s.losses, "blight"),
          rewinds: p.rewinds,
          departures: Object.values(s.departures).reduce((a, b) => a + b.length, 0),
          finished: s.ended === "finished" ? 1 : 0,
        };
      },
      sample: (p) => ({ people: people(p.sim.state), wood: p.sim.state.resources.wood, food: p.sim.state.resources.food }),
      sampleEvery: SAMPLE_YEARS * TPY,
    },
    seed,
    style,
  );
}

/** Ticks to real minutes at 1× speed. */
export function ticksToMinutes(ticks: number): number {
  return ticks / BALANCE.time.ticksPerSecond / 60;
}
