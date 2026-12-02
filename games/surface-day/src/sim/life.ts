/**
 * Life in the shelter: illness, ageing, passing, pairing, births and building
 * timers (GDD Sections 6–8). Inheritance here is a placeholder until M3.
 */
import type { Rng } from "@studio/core";
import { BALANCE } from "../content/balance";
import { ACCESSORIES, type FaceLook } from "../content/faces";
import { FIRST_NAMES } from "../content/names";
import { OPENING_CHILD, OPENING_COUPLE } from "../content/opening";

import { TRAITS, type TraitId } from "../content/traits";
import type { Derived } from "./economy";
import {
  addWithinCap,
  ageOf,
  caps,
  dwellerById,
  family,
  hasTrait,
  isChild,
  isFertile,
  isReady,
  levelMultiplier,
  roomById,
  workersIn,
  yearOf,
} from "./queries";
import type { Dweller, SimEvent, SimState } from "./state";
import { minutesToTicks, TICKS_PER_YEAR, yearsToTicks } from "./units";

const M = BALANCE.morale;
const P = BALANCE.pairing;
const L = BALANCE.life;
const T = BALANCE.traits;

export function logEvent(s: SimState, e: SimEvent): void {
  s.events.push(e);
  if (s.events.length > BALANCE.economy.eventLogSize) s.events.shift();
}

export function rollPassingAge(rng: Rng, traits: readonly TraitId[]): number {
  let age = rng.range(L.passingAgeMin, L.passingAgeMax);
  if (traits.includes("longLived")) age += T.longLivedYears;
  if (traits.includes("frail")) age += T.frailYears;
  return age;
}

// ───────────── illness (GDD Section 7: "after 3 minutes at zero, the weakest falls ill") ─────────────

export function updateIllness(s: SimState, d: Derived, quiet = false): void {
  const zero = !quiet && (s.resources.food <= 0 || s.resources.water <= 0);
  if (zero) {
    s.zeroStoreTicks++;
    s.stats.shortageTicks++;
  } else s.zeroStoreTicks = 0;

  if (s.zeroStoreTicks >= minutesToTicks(BALANCE.shortage.illAfterMinutes)) {
    s.zeroStoreTicks = 0;
    let weakest: Dweller | undefined;
    for (const dw of s.dwellers) {
      if (dw.sickness > 0) continue;
      const m = d.morale.get(dw.id) ?? 0;
      const wm = weakest ? (d.morale.get(weakest.id) ?? 0) : Infinity;
      if (!weakest || m < wm || (m === wm && dw.birthYear < weakest.birthYear)) weakest = dw;
    }
    if (weakest) {
      weakest.sickness = minutesToTicks(BALANCE.clinic.healMinutes);
      s.stats.illnesses++;
      s.stats.firstIllnessTick ??= s.tick;
      logEvent(s, { tick: s.tick, type: "illness", dweller: weakest.id });
    }
  }

  // Healing: a staffed Clinic heals at full speed; otherwise illness passes slowly.
  let clinicRate = 0;
  for (const r of s.rooms) {
    if (r.type !== "clinic" || !isReady(r)) continue;
    const crew = workersIn(s, r.id).filter((w) => w.sickness <= 0 && !isChild(s, w));
    if (crew.length === 0) continue;
    const steady = crew.some((w) => hasTrait(w, "steadyHands")) ? T.steadyHandsHeal : 1;
    clinicRate = Math.max(clinicRate, levelMultiplier(r.level) * steady);
  }
  const rate = clinicRate > 0 ? clinicRate : 1 / BALANCE.clinic.noClinicSlowdown;
  for (const dw of s.dwellers) {
    if (dw.sickness <= 0) continue;
    dw.sickness -= rate;
    if (dw.sickness <= 0) {
      dw.sickness = 0;
      logEvent(s, { tick: s.tick, type: "recovered", dweller: dw.id });
    }
  }
}

// ───────────── ageing and passing (GDD Section 6) ─────────────

export function updateAges(s: SimState): void {
  const year = yearOf(s);
  const gone: Dweller[] = [];
  for (const d of s.dwellers) {
    const age = year - d.birthYear;
    if (!d.cameOfAge && age >= L.adultAge) {
      d.cameOfAge = true;
      s.stats.comingsOfAge++;
      s.stats.firstComingOfAgeTick ??= s.tick;
      logEvent(s, { tick: s.tick, type: "comingOfAge", dweller: d.id });
    }
    // Lifetime radiation shortens life: 1 year per 25 dose (GDD Section 10).
    if (age >= d.passingAge - d.lifetimeDose / BALANCE.expeditions.lifetimeDosePerYear) gone.push(d);
  }
  for (const d of gone) pass(s, d);
}

export function pass(s: SimState, d: Dweller, lostToStorm = false): void {
  const griefTicks = minutesToTicks(M.deathRecoveryMinutes);
  for (const f of family(s, d)) f.grief = griefTicks;
  const partner = dwellerById(s, d.partner);
  if (partner) partner.partner = null;
  s.bonds = s.bonds.filter((b) => b.a !== d.id && b.b !== d.id);
  s.pregnancies = s.pregnancies.filter((p) => p.a !== d.id && p.b !== d.id);
  s.dwellers = s.dwellers.filter((o) => o.id !== d.id);
  s.memorials.push({
    id: d.id,
    name: `${d.firstName} ${d.surname}`,
    birthYear: d.birthYear,
    deathYear: yearOf(s),
    traits: d.traits,
    lostToStorm,
  });
  if (lostToStorm) return;
  s.stats.passings++;
  logEvent(s, { tick: s.tick, type: "passing", dweller: d.id, age: ageOf(s, d) });
}

// ───────────── pairing (GDD Section 6) ─────────────

export function compatibility(a: Dweller, b: Dweller, morale: ReadonlyMap<number, number>): number {
  let c = P.baseCompatibility;
  if (a.hobby === b.hobby) c += P.sharedHobby;
  if (a.home !== null && a.home === b.home) c += P.sameQuarters;
  if ((morale.get(a.id) ?? 0) > M.pairingMoraleAbove && (morale.get(b.id) ?? 0) > M.pairingMoraleAbove) c += P.bothHappy;
  return c;
}

export function bondTicks(s: SimState, a: Dweller, b: Dweller): number {
  const matchmaker = [a, b].some((d) => d.job !== null && workersIn(s, d.job).some((w) => hasTrait(w, "matchmaker")));
  return Math.round(yearsToTicks(P.bondYears) / (matchmaker ? T.matchmakerBond : 1));
}

export function updateBonds(s: SimState, d: Derived): void {
  const done = s.bonds.filter((b) => --b.ticksLeft <= 0);
  if (done.length === 0) return;
  s.bonds = s.bonds.filter((b) => b.ticksLeft > 0);
  for (const bond of done) {
    const a = dwellerById(s, bond.a);
    const b = dwellerById(s, bond.b);
    if (!a || !b) continue;
    if (compatibility(a, b, d.morale) >= P.coupleFrom) {
      a.partner = b.id;
      b.partner = a.id;
      s.stats.couples++;
      logEvent(s, { tick: s.tick, type: "couple", a: a.id, b: b.id });
    } else logEvent(s, { tick: s.tick, type: "noSpark", a: a.id, b: b.id });
  }
}

// ───────────── births ─────────────

/** Couples who are ready may start expecting (checked once per recalc). */
export function updateConception(s: SimState, rng: Rng, recalcTicks: number): void {
  // The opening couple waits for their scripted pregnancy first (GDD Section 3).
  if (s.openingPregnancyTick !== null) return;
  const year = yearOf(s);
  const chance = P.conceptionPerYear * (recalcTicks / TICKS_PER_YEAR);
  for (const a of s.dwellers) {
    if (a.partner === null || a.partner < a.id) continue;
    const b = dwellerById(s, a.partner);
    if (!b || !isFertile(s, a) || !isFertile(s, b)) continue;
    if (s.pregnancies.some((p) => p.a === a.id || p.b === a.id)) continue;
    if (Math.max(a.children, b.children) >= P.softCapChildren) continue;
    const last = Math.max(a.lastChildYear ?? -Infinity, b.lastChildYear ?? -Infinity);
    if (year - last < P.yearsBetweenChildren) continue;
    if (!rng.chance(chance)) continue;
    s.pregnancies.push({ a: a.id, b: b.id, ticksLeft: yearsToTicks(P.pregnancyYears) });
    logEvent(s, { tick: s.tick, type: "expecting", a: a.id, b: b.id });
  }
}

/** The opening's scripted pregnancy (GDD Section 3). */
export function startOpeningPregnancy(s: SimState): void {
  s.openingPregnancyTick = null;
  const [a, b] = OPENING_COUPLE.map((id) => s.dwellers.find((d) => d.founderId === id));
  if (!a || !b || s.pregnancies.length > 0) return;
  s.pregnancies.push({ a: a.id, b: b.id, ticksLeft: yearsToTicks(P.pregnancyYears), scripted: true });
  logEvent(s, { tick: s.tick, type: "expecting", a: a.id, b: b.id });
}

export function updatePregnancies(s: SimState, rng: Rng): void {
  const due = s.pregnancies.filter((p) => --p.ticksLeft <= 0);
  if (due.length === 0) return;
  s.pregnancies = s.pregnancies.filter((p) => p.ticksLeft > 0);
  for (const p of due) {
    const a = dwellerById(s, p.a);
    const b = dwellerById(s, p.b);
    if (!a || !b) continue;
    if (p.scripted) {
      birth(s, rng, a, b, false, OPENING_CHILD);
      continue;
    }
    const twins = (hasTrait(a, "twinLine") || hasTrait(b, "twinLine")) && rng.chance(T.twinChance);
    const TWINS = 2;
    const born = twins ? TWINS : 1;
    for (let i = 0; i < born; i++) birth(s, rng, a, b, twins);
  }
}

/** Each face part from either guardian; accessories are their own (GDD Section 6, rule 6). */
export function inheritLook(rng: Rng, a: FaceLook, b: FaceLook): FaceLook {
  const from = () => rng.pick([a, b]);
  return {
    head: from().head,
    hair: from().hair,
    hairColor: from().hairColor,
    skin: from().skin,
    eyes: from().eyes,
    accessory: rng.chance(BALANCE.faces.accessoryChance) ? rng.pick(ACCESSORIES) : null,
  };
}

/** Placeholder inheritance until M3: one trait from each guardian, plus one more parental trait. */
export function placeholderTraits(rng: Rng, a: Dweller, b: Dweller): TraitId[] {
  const out: TraitId[] = [rng.pick(a.traits)];
  const fromB = b.traits.filter((t) => !out.includes(t));
  if (fromB.length) out.push(rng.pick(fromB));
  const rest = [...a.traits, ...b.traits].filter((t) => !out.includes(t));
  if (rest.length) out.push(rng.pick(rest));
  // A dweller can never hold two flaws (GDD Section 6).
  let flaws = 0;
  return out.filter((t) => TRAITS[t].type !== "flaw" || flaws++ === 0);
}

function birth(
  s: SimState,
  rng: Rng,
  a: Dweller,
  b: Dweller,
  twins: boolean,
  scripted?: { readonly traits: readonly TraitId[]; readonly suggestedName: string },
): void {
  const year = yearOf(s);
  const traits = scripted ? [...scripted.traits] : placeholderTraits(rng, a, b);
  const child: Dweller = {
    id: s.nextId++,
    firstName: scripted ? scripted.suggestedName : rng.pick(FIRST_NAMES),
    surname: rng.pick([a.surname, b.surname]),
    birthYear: year,
    traits,
    hobby: rng.int(0, P.hobbies - 1),
    generation: Math.max(a.generation, b.generation) + 1,
    guardians: [a.id, b.id],
    founderId: null,
    look: inheritLook(rng, a.look, b.look),
    passingAge: rollPassingAge(rng, traits),
    partner: null,
    job: null,
    home: null,
    moraleBase: M.start,
    despair: false,
    sickness: 0,
    grief: 0,
    children: 0,
    lastChildYear: null,
    cameOfAge: false,
    lifetimeDose: 0,
    away: false,
  };
  s.dwellers.push(child);
  for (const g of [a, b]) {
    g.children++;
    g.lastChildYear = year;
  }
  for (const f of family(s, child)) f.moraleBase = Math.min(M.max, f.moraleBase + M.birthInFamily);
  s.stats.births++;
  s.stats.firstBirthTick ??= s.tick;
  // The codex: a trait never seen in this shelter is a discovery, and pays by rarity.
  const newTraits = traits.filter((tr) => !s.traitsSeen.includes(tr));
  let codexScrap = 0;
  for (const tr of newTraits) {
    s.traitsSeen.push(tr);
    codexScrap += BALANCE.codex.discoveryScrap[TRAITS[tr].rarity];
  }
  if (codexScrap > 0) s.resources.scrap = addWithinCap(s.resources.scrap, codexScrap, caps(s).scrap);
  logEvent(s, { tick: s.tick, type: "birth", dweller: child.id, twins, ...(newTraits.length ? { newTraits, codexScrap } : {}) });
}

// ───────────── construction ─────────────

/** Returns true if a build or upgrade finished this tick. */
export function updateBuilds(s: SimState): boolean {
  let finished = false;
  for (const r of s.rooms) {
    if (r.buildTicks <= 0) continue;
    r.buildTicks--;
    if (r.buildTicks === 0) {
      finished = true;
      logEvent(s, { tick: s.tick, type: "built", room: r.id });
    }
  }
  return finished;
}

/** A job is only valid in a working room with a free slot; clear any that aren't. */
export function validateJobs(s: SimState): void {
  for (const d of s.dwellers) {
    if (d.job === null) continue;
    const r = roomById(s, d.job);
    if (!r || isChild(s, d)) d.job = null;
  }
}
