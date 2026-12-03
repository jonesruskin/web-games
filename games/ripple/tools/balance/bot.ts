/**
 * Headless players for balancing (GDD Section 10). Each bot looks at the village and places the
 * building it most needs on the suggested spot, and some rewind when disaster strikes.
 */
import { BALANCE } from "../../src/content/balance";
import { BUILDINGS } from "../../src/content/buildings";
import { placeProblem, protects, suggestSite, upgradeProblem } from "../../src/sim/commands";
import { disasterYears } from "../../src/sim/island";
import type { Sim } from "../../src/sim/sim";
import { builtCount, people } from "../../src/sim/state";
import type { BuildingKind, Disaster, SimEvent } from "../../src/sim/types";
import { buildingAt, fireRisk, floodTiles, foresight, houseBeds, stormTiles } from "../../src/sim/world";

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
  const beds = s.buildings.filter((b) => b.kind === "house" && b.ruin === 0).reduce((n, b) => n + houseBeds(b), 0);
  const room = beds - folk;
  const want: BuildingKind[] = [];
  const pending = s.buildings.filter((b) => !b.built && b.ruin === 0).length;
  if (pending >= (style === "greedy" ? 3 : 2)) return want;
  if (room < 1) want.push("house");
  if (sites(sim, "woodcutter") < 1 + Math.floor(folk / 8)) want.push("woodcutter");
  if (sites(sim, "farm") < 1 + Math.floor(folk / 7)) want.push("farm");
  if (sites(sim, "fisher") < 1 + Math.floor(folk / 14)) want.push("fisher");
  if (sites(sim, "forester") < Math.ceil(sites(sim, "woodcutter") / 2)) want.push("forester");
  // Foresight: prepare for disasters the bot can see coming (greedy bots ignore them).
  const year = sim.year;
  const sight = foresight(s);
  const coming = (kind: Disaster) => disasterYears(sim.island, kind).some((y) => y >= year && y - year <= sight);
  const careful = style !== "greedy";
  if (careful && coming("flood") && floodTiles(sim.island, s).some((t) => buildingAt(s, t))) want.push("levee");
  if (careful && coming("storm") && stormTiles(sim.island, s).some((t) => buildingAt(s, t)?.kind !== undefined && buildingAt(s, t)?.kind !== "dock")) want.push("seawall");
  if (careful && coming("fire") && s.buildings.some((b) => fireRisk(sim.island, s, b))) want.push("well");
  if (s.era >= 2) {
    if (sites(sim, "quarry") < 1 + Math.floor(folk / 40)) want.push("quarry");
    if (sites(sim, "mill") < Math.floor(sites(sim, "farm") / 3)) want.push("mill");
    if (sites(sim, "bakery") < sites(sim, "mill")) want.push("bakery");
    if (sites(sim, "well") < Math.min(3, Math.floor(folk / 12))) want.push("well");
  }
  if (s.era >= 3) {
    if (sites(sim, "market") < 1) want.push("market");
    if (sites(sim, "school") < 1) want.push("school");
    if (sites(sim, "workshop") < 1) want.push("workshop");
    if (sites(sim, "harbour") < 1) want.push("harbour");
  }
  if (s.era >= 4) {
    if (sites(sim, "clocktower") < 1) want.push("clocktower");
    if (careful && sites(sim, "lighthouse") < 1) want.push("lighthouse");
    if (sites(sim, "wonder") < 1) want.push("wonder");
  }
  if (s.resources.wood >= BALANCE.economy.dockStorage * FULL_SHARE && sites(sim, "storehouse") < 1 + Math.floor(folk / 30)) want.push("storehouse");
  return want;
}


export function decide(sim: Sim, style: BotStyle): void {
  // Out of beds in the Town era: rebuild a cottage as a townhouse rather than spread out.
  const s = sim.state;
  const beds = s.buildings.filter((b) => b.kind === "house" && b.ruin === 0).reduce((n, b) => n + houseBeds(b), 0);
  if (beds - people(s) < 2) {
    const cottage = s.buildings.find((b) => b.kind === "house" && upgradeProblem(s, b.tile) === null);
    if (cottage && sim.upgrade(cottage.tile)) return;
  }
  // Keep firewood and food for the coming winter (what the HUD's winter chip shows).
  const folk = s.villagers.filter((v) => v.phase !== "leave");
  const homes = new Set(folk.map((v) => v.home).filter((h) => h >= 0)).size;
  const reserve = homes * BALANCE.economy.woodPerHouse * BALANCE.economy.harshWinterFactor;
  for (const kind of wishList(sim, style)) {
    if (kind !== "house" && kind !== "woodcutter" && s.resources.wood - (BUILDINGS[kind].cost.wood ?? 0) < reserve) continue;
    const tile = suggestSite(sim.island, sim.state, kind, style !== "greedy");
    if (tile < 0) continue;
    if (kind === "bakery" && !s.buildings.some((b) => b.kind === "mill" && b.ruin === 0 && sim.island.grid.distance(b.tile, tile) <= BALANCE.economy.bakeryMillRange)) continue;
    // A defence is only worth it where it protects something.
    if ((kind === "levee" || kind === "seawall" || kind === "lighthouse") && protects(sim.island, s, kind, tile) < 1) continue;
    if (kind === "well" && sites(sim, "well") >= Math.min(3, Math.floor(people(s) / 12)) && protects(sim.island, s, kind, tile) < 2) continue;
    if (placeProblem(sim.island, sim.state, kind, tile) === null) {
      sim.place(kind, tile);
      return;
    }
  }
}

/** A rewinder goes back when a disaster ruins buildings or a family leaves, if it can. Returns whether it did. */
export function reactToEvents(sim: Sim, style: BotStyle, events: readonly SimEvent[]): boolean {
  if (style !== "rewinder" || !sim.canRewind()) return false;
  const bad = events.some(
    (e) => ((e.kind === "flood" || e.kind === "storm" || e.kind === "fireOut") && e.losses > 0) || (e.kind === "leave" && e.reason === "hunger"),
  );
  return bad && sim.rewind(BALANCE.timeline.rewindYears[1] ?? 1);
}

export { builtCount };
