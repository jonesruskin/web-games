/**
 * Expeditions, core only (GDD Section 10): a timed trip to an open ring that
 * trades radiation dose for scrap. Event cards, story cards and Wanderers are M3.
 */
import type { Rng } from "@studio/core";
import { BALANCE } from "../content/balance";
import { RINGS } from "../content/shelter";
import { logEvent, pass } from "./life";
import { dwellerById, hasTrait, isChild, isReady, workerSlots, yearOf } from "./queries";
import { surfaceDose } from "./radiation";
import type { Dweller, ExpeditionResult, RingId, SimState } from "./state";
import { minutesToTicks } from "./units";

const X = BALANCE.expeditions;

export type ExpeditionError = "ringClosed" | "noAirlock" | "partyTooBig" | "emptyParty" | "notEnoughSuits" | "memberUnavailable" | "expeditionUnderway";

export function isRingOpen(s: SimState, ring: RingId): boolean {
  const thresholdId = RINGS.find((r) => r.id === ring)?.threshold;
  const t = BALANCE.radiation.thresholds.find((x) => x.id === thresholdId);
  return !!t && surfaceDose(yearOf(s)) <= t.dose;
}

export function partySize(s: SimState): number {
  const airlock = s.rooms.find((r) => r.type === "airlock" && isReady(r));
  return airlock ? workerSlots(airlock) : 0;
}

/** The dose one member would take on this trip (GDD formula). */
export function tripDose(doseNow: number, ring: RingId, d: Dweller): number {
  const r = X.rings[ring];
  let traits = 1;
  if (hasTrait(d, "radHardy")) traits *= X.radHardy;
  if (hasTrait(d, "clumsy")) traits *= X.clumsy;
  if (hasTrait(d, "geigerSense")) traits *= X.geigerSense;
  return doseNow * tripMinutes(ring, [d]) * r.hotspot * X.suitMk1 * traits * X.doseFactor;
}

export function tripMinutes(ring: RingId, party: readonly Dweller[]): number {
  const base = X.rings[ring].tripMinutes;
  return party.some((d) => hasTrait(d, "pathfinder")) ? base * X.pathfinderSpeed : base;
}

export function startExpedition(s: SimState, ring: RingId, memberIds: readonly number[]): ExpeditionError | null {
  if (s.expedition) return "expeditionUnderway";
  if (!isRingOpen(s, ring)) return "ringClosed";
  const slots = partySize(s);
  if (slots === 0) return "noAirlock";
  if (memberIds.length === 0) return "emptyParty";
  if (memberIds.length > slots) return "partyTooBig";
  if (memberIds.length > s.suits) return "notEnoughSuits";
  const members: Dweller[] = [];
  for (const id of new Set(memberIds)) {
    const d = dwellerById(s, id);
    if (!d || d.away || d.sickness > 0 || isChild(s, d)) return "memberUnavailable";
    members.push(d);
  }
  for (const d of members) d.away = true;
  s.expedition = {
    ring,
    members: members.map((d) => d.id),
    doseAtDeparture: surfaceDose(yearOf(s)),
    ticksLeft: minutesToTicks(tripMinutes(ring, members)),
  };
  s.firstExpedition = true;
  s.stats.firstExpeditionTick ??= s.tick;
  return null;
}

export function updateExpedition(s: SimState, rng: Rng): void {
  const e = s.expedition;
  if (!e || --e.ticksLeft > 0) return;
  s.expedition = null;
  const members = e.members.map((id) => dwellerById(s, id)).filter((d): d is Dweller => !!d);
  const r = X.rings[e.ring];
  let scrap = rng.int(r.scrapMin, r.scrapMax);
  if (members.some((d) => hasTrait(d, "scavenger"))) scrap = Math.round(scrap * X.scavengerScrap);
  const doses: ExpeditionResult["doses"][number][] = [];
  for (const d of members) {
    d.away = false;
    const dose = tripDose(e.doseAtDeparture, e.ring, d);
    d.lifetimeDose += dose;
    let outcome: "fine" | "sick" | "severe" | "lost" = "fine";
    if (dose >= X.severeFrom) {
      outcome = rng.chance(X.severeLostChance) ? "lost" : "severe";
    } else if (dose >= X.sickFrom) outcome = "sick";
    if (outcome === "sick") d.sickness = Math.max(d.sickness, minutesToTicks(X.sickMinutes));
    if (outcome === "severe") d.sickness = Math.max(d.sickness, minutesToTicks(X.severeSickMinutes));
    doses.push({ dweller: d.id, dose, outcome });
  }
  s.resources.scrap += scrap;
  s.stats.expeditions++;
  s.stats.scrapFromExpeditions += scrap;
  const result: ExpeditionResult = { tick: s.tick, ring: e.ring, scrap, doses };
  logEvent(s, { tick: s.tick, type: "expeditionReturned", result });
  for (const x of doses) {
    if (x.outcome !== "lost") continue;
    const d = dwellerById(s, x.dweller);
    if (d) {
      s.stats.lostToStorm++;
      logEvent(s, { tick: s.tick, type: "lostToStorm", dweller: d.id });
      pass(s, d, true);
    }
  }
}
