/**
 * Headless players for balancing (GDD Section 10). Each bot looks at the village and places the
 * building it most needs on the suggested spot, and some rewind when disaster strikes.
 */
import { BALANCE } from "../../src/content/balance";
import { BUILDINGS } from "../../src/content/buildings";
import { placeProblem, suggestSite } from "../../src/sim/commands";
import type { Sim } from "../../src/sim/sim";
import { builtCount, people } from "../../src/sim/state";
import type { BuildingKind, SimEvent } from "../../src/sim/types";
import { floodTiles, buildingAt } from "../../src/sim/world";

/** Build a storehouse once the dock is this full. */
const FULL_SHARE = 0.8;

export type BotStyle = "steady" | "greedy" | "rewinder";
export const BOT_STYLES: readonly BotStyle[] = ["steady", "greedy", "rewinder"];

function sites(sim: Sim, kind: BuildingKind): number {
  return sim.state.buildings.filter((b) => b.kind === kind && b.ruin === 0).length;
}

/** What the village needs next, most urgent first. */
export function wishList(sim: Sim, style: BotStyle): BuildingKind[] {
  const s = sim.state;
  const folk = people(s);
  const houses = sites(sim, "house");
  const room = houses * BUILDINGS.house.residents - folk;
  const want: BuildingKind[] = [];
  const pending = s.buildings.filter((b) => !b.built && b.ruin === 0).length;
  if (pending >= (style === "greedy" ? 3 : 2)) return want;
  if (room < 1) want.push("house");
  if (sites(sim, "woodcutter") < 1 + Math.floor(folk / 8)) want.push("woodcutter");
  if (sites(sim, "farm") < 1 + Math.floor(folk / 7)) want.push("farm");
  if (sites(sim, "fisher") < 1 + Math.floor(folk / 14)) want.push("fisher");
  if (sites(sim, "forester") < Math.ceil(sites(sim, "woodcutter") / 2)) want.push("forester");
  // Foresight: protect the flood plain before a flood the bot can see coming.
  const year = sim.year;
  const flood = sim.island.def.floodYears.find((y) => y >= year && y - year <= s.mods.foresight);
  if (style !== "greedy" && flood !== undefined && floodTiles(sim.island, s).some((t) => buildingAt(s, t))) want.push("levee");
  if (s.era >= 2) {
    if (sites(sim, "quarry") < 1) want.push("quarry");
    if (sites(sim, "mill") < Math.floor(sites(sim, "farm") / 3)) want.push("mill");
    if (sites(sim, "well") < Math.min(3, Math.floor(folk / 12))) want.push("well");
  }
  if (s.resources.wood >= BALANCE.economy.dockStorage * FULL_SHARE && sites(sim, "storehouse") < 1 + Math.floor(folk / 30)) want.push("storehouse");
  return want;
}


export function decide(sim: Sim, style: BotStyle): void {
  for (const kind of wishList(sim, style)) {
    const tile = suggestSite(sim.island, sim.state, kind, style !== "greedy");
    if (tile < 0) continue;
    if (placeProblem(sim.island, sim.state, kind, tile) === null) {
      sim.place(kind, tile);
      return;
    }
  }
}

/** A rewinder goes back when a flood ruins buildings or a family leaves, if it can. */
export function reactToEvents(sim: Sim, style: BotStyle, events: readonly SimEvent[]): void {
  if (style !== "rewinder" || !sim.canRewind()) return;
  const bad = events.some((e) => (e.kind === "flood" && e.losses > 0) || (e.kind === "leave" && e.reason === "hunger"));
  if (bad) sim.rewind(BALANCE.timeline.rewindYears[1] ?? 1);
}

export { builtCount };
