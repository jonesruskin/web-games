import { BALANCE } from "../content/balance";
import { BUILDINGS } from "../content/buildings";
import { searchPath, treeGround, type Island } from "./island";
import {
  addBuilding,
  newVillager,
  people,
  slotIndex,
  yearOf,
  type Random,
  type SimState,
} from "./state";
import { TreeState, type Building, type BuildingKind, type Resource, type Villager } from "./types";

const TPY = BALANCE.time.ticksPerYear;
const SLOTS = BALANCE.trees.slots;
/** Villager goal markers for builders: fetch a load from a store, or work on the site. */
const GOAL_FETCH = -2;
const GOAL_WORK = -3;
/** Waiting steps before an idle worker looks for work again. */
const RETRY_TICKS = BALANCE.villagers.haulTicks * BALANCE.villagers.haulTicks;

// ---------------------------------------------------------------------------------------------
// Lookups

export function buildingById(state: SimState, id: number): Building | undefined {
  return state.buildings.find((b) => b.id === id);
}

export function buildingAt(state: SimState, tile: number): Building | undefined {
  const id = state.tileBuilding[tile] ?? -1;
  return id < 0 ? undefined : buildingById(state, id);
}

function active(b: Building): boolean {
  return b.built && b.ruin === 0;
}

function isStore(b: Building | undefined): boolean {
  return !!b && active(b) && (b.kind === "dock" || b.kind === "storehouse");
}

export function storage(state: SimState): number {
  const stores = state.buildings.filter((b) => active(b) && b.kind === "storehouse").length;
  return BALANCE.economy.dockStorage + stores * BALANCE.economy.storehouseStorage + state.mods.storage;
}

export function countActive(state: SimState, kind: BuildingKind): number {
  return state.buildings.filter((b) => b.kind === kind && active(b)).length;
}

/** How fast every job goes: tools in store and a school both help. */
export function workSpeed(state: SimState): number {
  const E = BALANCE.economy;
  return (state.resources.tools > 0 ? E.toolSpeed : 1) * (countActive(state, "school") > 0 ? E.schoolSpeed : 1);
}

/** Steps a job takes at the village's current work speed. */
function jobTicks(state: SimState, base: number): number {
  return Math.max(1, Math.round(base / workSpeed(state)));
}

/** Years of disasters the timeline shows: upgrades plus a finished clock tower. */
export function foresight(state: SimState): number {
  return state.mods.foresight + (countActive(state, "clocktower") > 0 ? BALANCE.clocktower.foresight : 0);
}

/** Defences and the dock: disasters never ruin these. */
const SHIELDS: ReadonlySet<BuildingKind> = new Set<BuildingKind>(["dock", "levee", "seawall", "lighthouse"]);

/** A well nearby keeps fire away. */
export function wellCovered(island: Island, state: SimState, tile: number): boolean {
  const reach = BALANCE.fires.wellReach + state.mods.wellReach;
  return state.buildings.some((w) => w.kind === "well" && active(w) && island.grid.distance(w.tile, tile) <= reach);
}

/** Coast sheltered from storms by a sea wall or the lighthouse. */
export function sheltered(island: Island, state: SimState, tile: number): boolean {
  const S = BALANCE.storms;
  return state.buildings.some(
    (b) => active(b) && ((b.kind === "seawall" && island.grid.distance(b.tile, tile) <= S.seawallReach) || (b.kind === "lighthouse" && island.grid.distance(b.tile, tile) <= S.lighthouseReach)),
  );
}

/** Coastal tiles a storm would strike now. */
export function stormTiles(island: Island, state: SimState): number[] {
  const out: number[] = [];
  for (let i = 0; i < island.grid.size; i++) if (island.shore[i] === 1 && i !== island.dock && !sheltered(island, state, i)) out.push(i);
  return out;
}

/** Buildings a fire could start in or spread to: everything but defences and the dock, away from wells. */
export function fireRisk(island: Island, state: SimState, b: Building): boolean {
  return active(b) && b.fire === 0 && !SHIELDS.has(b.kind) && !wellCovered(island, state, b.tile);
}

/** Farms blight would strike now: those with another farm next door. */
export function blightRisk(island: Island, state: SimState, b: Building): boolean {
  return (
    b.kind === "farm" &&
    active(b) &&
    state.buildings.some((o) => o !== b && o.kind === "farm" && active(o) && island.grid.distance(o.tile, b.tile) <= 1)
  );
}

function matureTree(state: SimState, k: number): boolean {
  return state.treeState[k] === TreeState.Alive && (state.treeAge[k] ?? 0) >= BALANCE.trees.matureYears * TPY;
}

function freeTreeSlot(island: Island, state: SimState, tile: number): number {
  if (!treeGround(island, tile) || (state.tileBuilding[tile] ?? -1) >= 0) return -1;
  for (let s = 0; s < SLOTS; s++) {
    const k = slotIndex(tile, s);
    if (state.treeState[k] === TreeState.None && state.treeClaim[k] === -1) return s;
  }
  return -1;
}

function fellableSlot(state: SimState, tile: number): number {
  for (let s = 0; s < SLOTS; s++) {
    const k = slotIndex(tile, s);
    if (matureTree(state, k) && state.treeClaim[k] === -1) return s;
  }
  return -1;
}

export function houseBeds(b: Building): number {
  return b.level > 1 ? BALANCE.houses.townhouseResidents : BUILDINGS.house.residents;
}

export function houseRoom(state: SimState, b: Building): number {
  if (b.kind !== "house" || !active(b)) return 0;
  const living = state.villagers.filter((v) => v.home === b.id && v.phase !== "leave").length;
  return houseBeds(b) - living;
}

function workingMillNear(island: Island, state: SimState, tile: number, range: number = BALANCE.economy.millRange): boolean {
  return state.buildings.some(
    (b) =>
      b.kind === "mill" &&
      active(b) &&
      island.grid.distance(b.tile, tile) <= range &&
      state.villagers.some((v) => v.job === b.id && v.phase === "act"),
  );
}

// ---------------------------------------------------------------------------------------------
// Changing buildings and people

function release(state: SimState, v: Villager): void {
  if (v.goalSlot >= 0 && v.goalTile >= 0) {
    const k = slotIndex(v.goalTile, v.goalSlot);
    if (state.treeClaim[k] === v.id) state.treeClaim[k] = -1;
  }
  const job = buildingById(state, v.job);
  if (job) job.workers = job.workers.filter((id) => id !== v.id);
  v.job = -1;
  v.phase = "idle";
  v.goalTile = -1;
  v.goalSlot = -1;
  v.carry = null;
  v.carryAmount = 0;
  v.timer = 0;
}

function walkTo(v: Villager, path: number[] | null): boolean {
  if (!path) return false;
  v.path = path;
  v.next = path[0] ?? v.at;
  v.t = 0;
  return true;
}

/** Turn a building into a ruin: workers stop, residents lose their home. */
export function ruin(state: SimState, b: Building): void {
  b.ruin = BALANCE.floods.ruinYears;
  b.growth = 0;
  b.fire = 0;
  b.blight = false;
  for (const v of state.villagers) {
    if (v.job === b.id) release(state, v);
    if (v.home === b.id) v.home = -1;
  }
  b.workers = [];
}

export function removeBuilding(state: SimState, b: Building): void {
  for (const v of state.villagers) {
    if (v.job === b.id) release(state, v);
    if (v.home === b.id) v.home = -1;
  }
  state.buildings = state.buildings.filter((x) => x.id !== b.id);
  if (state.tileBuilding[b.tile] === b.id) state.tileBuilding[b.tile] = -1;
}

/** Fell every tree on a tile (a site being cleared). Returns the wood it gives. */
export function clearTrees(state: SimState, tile: number): number {
  let wood = 0;
  for (let s = 0; s < SLOTS; s++) {
    const k = slotIndex(tile, s);
    if (state.treeState[k] === TreeState.Alive) {
      if (matureTree(state, k)) wood += BALANCE.trees.logWood;
      state.treeState[k] = TreeState.Falling;
      state.treeTimer[k] = BALANCE.trees.fallTicks;
    }
    state.treeClaim[k] = -1;
  }
  return wood;
}

function complete(state: SimState, b: Building): void {
  b.built = true;
  b.hauls = 0;
  b.work = 0;
  for (const v of state.villagers) if (v.job === b.id) release(state, v);
  b.workers = [];
  for (let s = 0; s < SLOTS; s++) {
    const k = slotIndex(b.tile, s);
    state.treeState[k] = TreeState.None;
    state.treeTimer[k] = 0;
  }
  state.events.push({ kind: "built", tile: b.tile, building: b.kind });
  if (b.kind === "house") housePeople(state);
}

function store(state: SimState, resource: Resource, amount: number): number {
  const cap = storage(state);
  const added = Math.max(0, Math.min(amount, cap - state.resources[resource]));
  state.resources[resource] += added;
  return added;
}

/** Homeless people move into houses with room, families together where possible. */
function housePeople(state: SimState): void {
  for (const v of state.villagers) {
    if (v.home >= 0 || v.phase === "leave") continue;
    const houses = state.buildings.filter((b) => houseRoom(state, b) > 0);
    const kin = houses.find((h) => state.villagers.some((o) => o.home === h.id && o.family === v.family));
    const empty = houses.find((h) => !state.villagers.some((o) => o.home === h.id));
    const pick = kin ?? empty ?? houses[0];
    if (pick) v.home = pick.id;
  }
}

function sendAway(island: Island, state: SimState, v: Villager): void {
  release(state, v);
  v.home = -1;
  v.phase = "leave";
  walkTo(v, searchPath(island, v.at, (t) => t === island.dock) ?? []);
}

// ---------------------------------------------------------------------------------------------
// One step

export function step(island: Island, state: SimState, rng: Random): void {
  if (state.ended) return;
  state.tick++;
  const inYear = state.tick % TPY;
  if (inYear === 0) newYear(island, state, rng);
  growTrees(state);
  stepFlood(island, state, inYear);
  stepStorm(island, state, rng, inYear);
  stepFire(island, state, rng, inYear);
  stepBlight(island, state, inYear);
  assignJobs(island, state);
  for (const v of [...state.villagers]) stepVillager(island, state, v);
  if (inYear === BALANCE.time.winterTick) winter(island, state);
  checkEnd(state);
}

function growTrees(state: SimState): void {
  const n = state.treeState.length;
  const growth = state.mods.growth;
  for (let k = 0; k < n; k++) {
    const s = state.treeState[k];
    if (s === TreeState.Alive) state.treeAge[k] = (state.treeAge[k] ?? 0) + growth;
    else if (s === TreeState.Falling || s === TreeState.Stump) {
      const t = (state.treeTimer[k] ?? 0) - 1;
      state.treeTimer[k] = t;
      if (t > 0) continue;
      if (s === TreeState.Falling) {
        state.treeState[k] = TreeState.Stump;
        state.treeTimer[k] = BALANCE.trees.stumpYears * TPY;
        state.treeAge[k] = 0;
      } else state.treeState[k] = TreeState.None;
    }
  }
}

function newYear(island: Island, state: SimState, rng: Random): void {
  const { grid } = island;
  const year = yearOf(state);
  // Grown trees drop seeds on free places nearby: forests creep slowly outward.
  for (let tile = 0; tile < grid.size; tile++) {
    for (let s = 0; s < SLOTS; s++) {
      const k = slotIndex(tile, s);
      if (!matureTree(state, k) || rng.next() >= BALANCE.trees.seedChance * state.mods.growth) continue;
      const near = [tile, ...(grid.neighbors[tile] ?? [])];
      const target = near[Math.floor(rng.next() * near.length)] ?? tile;
      const slot = freeTreeSlot(island, state, target);
      if (slot < 0) continue;
      const t = slotIndex(target, slot);
      state.treeState[t] = TreeState.Alive;
      state.treeAge[t] = 0;
    }
  }
  // Blight passes with the old year.
  for (const b of state.buildings) b.blight = false;
  // Ruins crumble away.
  for (const b of [...state.buildings]) {
    if (b.ruin <= 0) continue;
    b.ruin--;
    if (b.ruin === 0) removeBuilding(state, b);
  }
  // Paths grass over where nobody walks.
  for (let i = 0; i < state.wear.length; i++) state.wear[i] = (state.wear[i] ?? 0) * (1 - BALANCE.timeline.pathFade);
  // Elders retire to the mainland.
  for (const v of state.villagers) {
    if (v.phase !== "leave" && v.age >= BALANCE.villagers.retireAge) {
      sendAway(island, state, v);
      state.events.push({ kind: "retire", family: v.family });
    }
  }
  const total = people(state);
  // Babies, when food is plentiful and the house has room.
  if (state.resources.food >= total * BALANCE.people.plentyFoodPerPerson) {
    for (const b of state.buildings) {
      if (houseRoom(state, b) <= 0 || total >= BALANCE.villagers.max) continue;
      const parent = state.villagers.find((v) => v.home === b.id && v.age >= BALANCE.villagers.workAge && v.phase !== "leave");
      if (!parent || rng.next() >= BALANCE.people.birthChance) continue;
      newVillager(state, parent.family, 0, b.tile, b.id);
      state.events.push({ kind: "born", family: parent.family });
    }
  }
  // Newcomers, when there are homes to spare and the village looks happy.
  const room = state.buildings.reduce((sum, b) => sum + Math.max(0, houseRoom(state, b)), 0);
  const fam = island.def.families[state.nextFamily % island.def.families.length];
  if (
    fam &&
    room >= BALANCE.people.arrivalAdults &&
    state.happiness >= BALANCE.people.arrivalHappiness &&
    people(state) + BALANCE.people.arrivalAdults <= BALANCE.villagers.max &&
    rng.next() < BALANCE.people.arrivalChance + state.mods.arrival + (countActive(state, "harbour") > 0 ? BALANCE.economy.harbourArrival : 0)
  ) {
    state.nextFamily++;
    state.arrivals[fam] = year;
    for (let a = 0; a < BALANCE.people.arrivalAdults; a++) {
      newVillager(state, fam, BALANCE.villagers.adultAgeMin + rng.next() * BALANCE.villagers.adultAgeSpread, island.dock, -1);
    }
    state.events.push({ kind: "arrive", family: fam });
  }
  housePeople(state);
  // A flood or a storm is coming this year.
  if (island.floodYears.has(year)) state.flood = { year, timer: 0, tiles: [], struck: false };
  if (island.stormYears.has(year)) state.storm = { year, timer: 0, struck: false };
  // A new era.
  const next = eraNeeds(state.era + 1);
  if (next && eraProgress(state, state.era + 1).every((p) => p.have >= p.need)) {
    state.era++;
    state.events.push({ kind: "era", era: state.era });
  }
}

type EraNeed = (typeof BALANCE.eras)[number];

function eraNeeds(era: number): EraNeed | undefined {
  return BALANCE.eras[era];
}

/** What the next era needs and what the village has: people, houses, and each named building. */
export interface EraRequirement {
  readonly what: "people" | "houses" | BuildingKind;
  readonly have: number;
  readonly need: number;
}

export function eraProgress(state: SimState, era: number): EraRequirement[] {
  const n = eraNeeds(era);
  if (!n) return [];
  const out: EraRequirement[] = [];
  if (n.people > 0) out.push({ what: "people", have: people(state), need: n.people });
  if (n.houses > 0) out.push({ what: "houses", have: countActive(state, "house"), need: n.houses });
  for (const k of n.buildings as readonly BuildingKind[]) out.push({ what: k, have: Math.min(1, countActive(state, k)), need: 1 });
  return out;
}

/** Tiles a flood reaches: the flood plain, except where a levee holds the river back. */
export function floodTiles(island: Island, state: SimState): number[] {
  const levees = state.buildings.filter((b) => b.kind === "levee" && active(b));
  const out: number[] = [];
  for (let i = 0; i < island.grid.size; i++) {
    if (!island.floodPlain[i]) continue;
    if (levees.some((l) => island.grid.distance(l.tile, i) <= BALANCE.floods.leveeReach)) continue;
    out.push(i);
  }
  return out;
}

function stepFlood(island: Island, state: SimState, inYear: number): void {
  const f = state.flood;
  if (!f) return;
  f.timer++;
  if (!f.struck && inYear >= BALANCE.floods.peakTick) {
    f.struck = true;
    const tiles = floodTiles(island, state);
    f.tiles.push(...tiles);
    let losses = 0;
    for (const tile of tiles) {
      const b = buildingAt(state, tile);
      if (b && !SHIELDS.has(b.kind) && b.ruin === 0) {
        ruin(state, b);
        losses++;
        state.events.push({ kind: "ruined", tile, building: b.kind });
      }
      for (let s = 0; s < SLOTS; s++) {
        const k = slotIndex(tile, s);
        if (state.treeState[k] === TreeState.Alive && (state.treeAge[k] ?? 0) < BALANCE.floods.saplingYears * TPY) state.treeState[k] = TreeState.None;
      }
    }
    state.losses[`flood:${f.year}`] = losses;
    state.events.push({ kind: "flood", year: f.year, losses });
  }
  if (f.timer >= BALANCE.floods.durationTicks) state.flood = null;
}

function stepStorm(island: Island, state: SimState, rng: Random, inYear: number): void {
  const st = state.storm;
  if (!st) return;
  st.timer++;
  if (!st.struck && inYear >= BALANCE.storms.peakTick) {
    st.struck = true;
    let losses = 0;
    for (const tile of stormTiles(island, state)) {
      const b = buildingAt(state, tile);
      if (b && !SHIELDS.has(b.kind) && b.ruin === 0 && rng.next() < BALANCE.storms.ruinChance) {
        ruin(state, b);
        losses++;
        state.events.push({ kind: "ruined", tile, building: b.kind });
      }
      for (let s = 0; s < SLOTS; s++) {
        const k = slotIndex(tile, s);
        if (matureTree(state, k) && state.treeClaim[k] === -1 && rng.next() < BALANCE.storms.treeTopple) {
          state.treeState[k] = TreeState.Falling;
          state.treeTimer[k] = BALANCE.trees.fallTicks;
        }
      }
    }
    state.losses[`storm:${st.year}`] = losses;
    state.events.push({ kind: "storm", year: st.year, losses });
  }
  if (st.timer >= BALANCE.storms.durationTicks) state.storm = null;
}

function ignite(state: SimState, b: Building): void {
  b.fire = BALANCE.fires.burnTicks;
  for (const v of state.villagers) if (v.job === b.id) release(state, v);
  b.workers = [];
}

function stepFire(island: Island, state: SimState, rng: Random, inYear: number): void {
  const F = BALANCE.fires;
  const year = yearOf(state);
  if (inYear === F.startTick && island.fireYears.has(year)) {
    const risk = state.buildings.filter((b) => fireRisk(island, state, b));
    state.losses[`fire:${year}`] = 0;
    const first = risk[Math.floor(rng.next() * risk.length)];
    if (first) {
      ignite(state, first);
      state.fireYear = year;
      state.events.push({ kind: "fire", year, tile: first.tile });
    } else state.events.push({ kind: "fireStopped", year });
  }
  if (!state.fireYear) return;
  const burning = state.buildings.filter((b) => b.fire > 0);
  for (const b of burning) {
    b.fire--;
    if (b.fire % F.spreadTicks === 0) {
      for (const o of state.buildings) {
        if (o.fire > 0 || island.grid.distance(o.tile, b.tile) !== 1 || !fireRisk(island, state, o)) continue;
        if (rng.next() < F.spreadChance) ignite(state, o);
      }
    }
    if (b.fire === 0) {
      ruin(state, b);
      const key = `fire:${state.fireYear}`;
      state.losses[key] = (state.losses[key] ?? 0) + 1;
      state.events.push({ kind: "ruined", tile: b.tile, building: b.kind });
    }
  }
  if (!state.buildings.some((b) => b.fire > 0)) {
    state.events.push({ kind: "fireOut", year: state.fireYear, losses: state.losses[`fire:${state.fireYear}`] ?? 0 });
    state.fireYear = 0;
  }
}

function stepBlight(island: Island, state: SimState, inYear: number): void {
  const year = yearOf(state);
  if (inYear !== BALANCE.blights.tick || !island.blightYears.has(year)) return;
  const hit = state.buildings.filter((b) => blightRisk(island, state, b));
  for (const b of hit) {
    b.blight = true;
    b.growth = 0;
  }
  state.losses[`blight:${year}`] = hit.length;
  state.events.push({ kind: "blight", year, losses: hit.length });
}

function winter(island: Island, state: SimState): void {
  const year = yearOf(state);
  const harsh = island.harshWinters.has(year);
  const factor = (harsh ? BALANCE.economy.harshWinterFactor : 1) * (1 - state.mods.hardy);
  const folk = state.villagers.filter((v) => v.phase !== "leave");
  const homes = new Set(folk.map((v) => v.home).filter((h) => h >= 0));
  const needFood = folk.length * BALANCE.economy.foodPerPerson * factor;
  const needWood = homes.size * BALANCE.economy.woodPerHouse * factor;
  const food = Math.min(needFood, state.resources.food);
  const wood = Math.min(needWood, state.resources.wood);
  state.resources.food -= food;
  state.resources.wood -= wood;
  const shortFood = needFood - food;
  const shortWood = needWood - wood;
  const homeless = folk.filter((v) => v.home < 0).length;
  const P = BALANCE.people;
  const wells = Math.min(P.maxWells, countActive(state, "well"));
  const E = BALANCE.economy;
  const bakeries = Math.min(E.maxBakeries, state.buildings.filter((b) => b.kind === "bakery" && active(b) && b.workers.length > 0).length);
  // Tools wear out with use.
  const workers = folk.filter((v) => v.job >= 0).length;
  state.resources.tools = Math.max(0, state.resources.tools - Math.floor(workers / E.workersPerToolWear));
  if (shortFood <= 0 && shortWood <= 0 && homeless === 0) {
    state.happiness += P.contentGain + wells * P.wellGain + bakeries * E.bakeryHappiness;
  } else {
    const cold = shortFood / Math.max(1, BALANCE.economy.foodPerPerson * factor) + shortWood / Math.max(1, BALANCE.economy.woodPerHouse * factor);
    state.happiness -= cold * P.hungerPenalty + homeless * P.homelessPenalty;
  }
  state.happiness = Math.max(0, Math.min(P.happinessMax, state.happiness));
  state.events.push({ kind: "winter", food, wood, shortFood, shortWood, harsh });
  // After a hungry winter in an unhappy village, the smallest family gives up and sails away.
  if ((shortFood > 0 || shortWood > 0) && state.happiness < P.leaveHappiness) {
    const counts = new Map<string, number>();
    for (const v of folk) counts.set(v.family, (counts.get(v.family) ?? 0) + 1);
    const families = [...counts.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    // The last family never gives up: they hold on, hungry, so the island is never emptied by one
    // early mistake (a beginner's slow start must not end the game in two minutes).
    const leaving = families.length > 1 ? families[0]?.[0] : undefined;
    if (leaving) {
      for (const v of folk) if (v.family === leaving) sendAway(island, state, v);
      const key = String(year);
      state.departures[key] = [...(state.departures[key] ?? []), leaving];
      state.events.push({ kind: "leave", family: leaving, reason: "hunger" });
      // Fewer mouths: those who stay take heart, so one bad winter does not empty the island.
      state.happiness = Math.max(state.happiness, P.leaveHappiness);
    }
  }
}

function checkEnd(state: SimState): void {
  const n = people(state);
  state.peakPeople = Math.max(state.peakPeople, n);
  if (state.tick >= (BALANCE.time.endYear - BALANCE.time.startYear) * TPY) {
    state.ended = "finished";
    state.events.push({ kind: "end", reason: "finished" });
  } else if (n === 0 && state.villagers.length === 0) {
    state.ended = "collapse";
    state.events.push({ kind: "end", reason: "collapse" });
  }
}

// ---------------------------------------------------------------------------------------------
// Jobs

function assignJobs(island: Island, state: SimState): void {
  const { grid } = island;
  for (const v of state.villagers) {
    if (v.job >= 0 || v.carry || v.phase === "leave" || v.age < BALANCE.villagers.workAge) continue;
    let best: Building | undefined;
    let bestScore = Infinity;
    for (const b of state.buildings) {
      if (b.ruin > 0 || b.fire > 0) continue;
      const def = BUILDINGS[b.kind];
      const open = b.built ? def.workers - b.workers.length : BALANCE.villagers.buildersPerSite - b.workers.length;
      if (open <= 0) continue;
      // Building sites come first: everyone pitches in.
      const score = grid.distance(v.at, b.tile) + (b.built ? grid.size : 0);
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    if (!best) continue;
    best.workers.push(v.id);
    v.job = best.id;
    v.phase = "seek";
  }
  // A building site nobody works on borrows the nearest worker from a finished building, so a
  // village never stalls with everyone busy elsewhere (only when nobody at all is building).
  const sites = state.buildings.filter((b) => !b.built && b.ruin === 0 && b.fire === 0);
  const site = sites[0];
  if (!site || sites.some((b) => b.workers.length > 0)) return;
  let borrow: Villager | undefined;
  let bestDist = Infinity;
  for (const v of state.villagers) {
    if (v.job < 0 || v.carry || v.phase === "leave") continue;
    const job = buildingById(state, v.job);
    if (!job?.built || job.kind === "dock") continue;
    const d = grid.distance(v.at, site.tile);
    if (d < bestDist) {
      bestDist = d;
      borrow = v;
    }
  }
  if (!borrow) return;
  release(state, borrow);
  site.workers.push(borrow.id);
  borrow.job = site.id;
  borrow.phase = "seek";
}

function stepVillager(island: Island, state: SimState, v: Villager): void {
  v.age += 1 / TPY;
  if (v.path.length > 0) {
    v.t += BALANCE.villagers.walkPerTick * state.mods.walk;
    while (v.t >= 1 && v.path.length > 0) {
      v.t -= 1;
      v.at = v.path.shift() ?? v.at;
      state.wear[v.at] = Math.min(BALANCE.timeline.maxWear, (state.wear[v.at] ?? 0) + BALANCE.timeline.stepWear);
      v.next = v.path[0] ?? v.at;
    }
    if (v.path.length > 0) return;
    v.t = 0;
  }
  if (v.phase === "leave") {
    if (v.at === island.dock) state.villagers = state.villagers.filter((o) => o.id !== v.id);
    return;
  }
  const job = buildingById(state, v.job);
  if (!job) {
    if (v.job >= 0) release(state, v);
    if (v.age >= BALANCE.villagers.workAge) forage(island, state, v);
    else goHome(island, state, v);
    return;
  }
  if (!job.built) builder(island, state, v, job);
  else work(island, state, v, job);
}

function goHome(island: Island, state: SimState, v: Villager): void {
  const home = buildingById(state, v.home);
  const target = home ? home.tile : island.dock;
  if (v.at !== target) walkTo(v, searchPath(island, v.at, (t) => t === target));
}

export type BuildingStatus = "ok" | "building" | "ruin" | "burning" | "blight" | "noTrees" | "noRoom" | "noWorkers" | "full" | "noMill" | "noInput" | "noSale";

/** Why a building is not producing, for the badge over it. */
export function buildingStatus(island: Island, state: SimState, b: Building): BuildingStatus {
  if (b.ruin > 0) return "ruin";
  if (b.fire > 0) return "burning";
  if (!b.built) return "building";
  if (b.blight) return "blight";
  const def = BUILDINGS[b.kind];
  if (def.workers > 0 && b.workers.length === 0) return "noWorkers";
  const { grid } = island;
  const range = BALANCE.economy.workRange;
  const inReach = (test: (t: number) => boolean) => {
    for (let t = 0; t < grid.size; t++) if (grid.distance(b.tile, t) <= range && test(t)) return true;
    return false;
  };
  if (b.kind === "woodcutter" && !inReach((t) => fellableSlot(state, t) >= 0 || state.treeClaim.slice(t * SLOTS, (t + 1) * SLOTS).some((c) => c >= 0))) return "noTrees";
  if (b.kind === "forester" && !inReach((t) => t !== b.tile && freeTreeSlot(island, state, t) >= 0)) return "noRoom";
  if ((b.kind === "farm" || b.kind === "fisher") && state.resources.food >= storage(state)) return "full";
  if (b.kind === "woodcutter" && state.resources.wood >= storage(state)) return "full";
  if (b.kind === "quarry" && state.resources.stone >= storage(state)) return "full";
  const E = BALANCE.economy;
  if (b.kind === "bakery" && !workingMillNear(island, state, b.tile, E.bakeryMillRange)) return "noMill";
  if (b.kind === "bakery" && state.resources.food < E.bakeIn) return "noInput";
  if (b.kind === "workshop" && state.resources.tools >= Math.min(E.toolCap, storage(state))) return "full";
  if (b.kind === "workshop" && (state.resources.wood - E.toolWood < winterReserve(state, "wood") || state.resources.stone < E.toolStone)) return "noInput";
  if (b.kind === "market" && !saleable(state)) return "noSale";
  return "ok";
}

/** Jobless adults pick berries under trees near home and bring them to the store: a thin safety net. */
function forage(island: Island, state: SimState, v: Villager): void {
  const V = BALANCE.villagers;
  const { grid } = island;
  switch (v.phase) {
    case "deliver":
      if (v.carry) {
        const added = store(state, v.carry, v.carryAmount);
        if (added > 0) state.events.push({ kind: "gain", tile: v.at, resource: v.carry, amount: added });
      }
      v.carry = null;
      v.carryAmount = 0;
      v.phase = "idle";
      return;
    case "go":
      v.phase = "act";
      v.timer = jobTicks(state, V.forageTicks);
      return;
    case "act":
      if (--v.timer > 0) return;
      deliverPhase(island, state, v, state.resources.wood < state.resources.food ? "wood" : "food", V.forageFood);
      return;
    default: {
      const home = buildingById(state, v.home);
      const base = home ? home.tile : island.dock;
      const berries = (t: number) => {
        if (grid.distance(base, t) > V.forageRange) return false;
        for (let s = 0; s < SLOTS; s++) if (matureTree(state, slotIndex(t, s))) return true;
        return false;
      };
      const path = searchPath(island, v.at, berries, V.forageRange + V.forageRange);
      if (!path) return goHome(island, state, v);
      v.phase = "go";
      walkTo(v, path);
    }
  }
}

function nearestStorePath(island: Island, state: SimState, from: number): number[] | null {
  return searchPath(island, from, (t) => isStore(buildingAt(state, t)));
}

function builder(island: Island, state: SimState, v: Villager, site: Building): void {
  switch (v.phase) {
    case "seek":
      if (v.carry) {
        v.phase = "deliver";
        walkTo(v, searchPath(island, v.at, (t) => t === site.tile));
      } else if (site.hauls > 0) {
        v.phase = "go";
        v.goalSlot = GOAL_FETCH;
        if (!walkTo(v, nearestStorePath(island, state, v.at))) release(state, v);
      } else {
        v.phase = "go";
        v.goalSlot = GOAL_WORK;
        walkTo(v, searchPath(island, v.at, (t) => t === site.tile));
      }
      return;
    case "go":
      v.phase = "act";
      v.timer = v.goalSlot === GOAL_FETCH ? BALANCE.villagers.haulTicks : 0;
      return;
    case "act":
      if (v.goalSlot === GOAL_FETCH) {
        if (--v.timer > 0) return;
        v.carry = "wood";
        v.carryAmount = 0;
        v.phase = "seek";
        return;
      }
      site.work -= workSpeed(state) * state.mods.build;
      if (site.work <= 0) complete(state, site);
      return;
    case "deliver":
      site.hauls = Math.max(0, site.hauls - 1);
      v.carry = null;
      v.phase = "seek";
      return;
    default:
      v.phase = "seek";
  }
}

/** The fullest raw resource, if the market may sell some of it. */
/**
 * What the village keeps back for a harsh winter: workshops, bakeries and markets never use it,
 * so a busy economy can't burn the firewood or eat the bread people need to get through.
 */
export function winterReserve(state: SimState, resource: "wood" | "food"): number {
  const E = BALANCE.economy;
  const folk = state.villagers.filter((v) => v.phase !== "leave");
  if (resource === "food") return folk.length * E.foodPerPerson * E.harshWinterFactor;
  return new Set(folk.map((v) => v.home).filter((h) => h >= 0)).size * E.woodPerHouse * E.harshWinterFactor;
}

function saleable(state: SimState): Resource | null {
  const E = BALANCE.economy;
  const cap = storage(state);
  let best: Resource | null = null;
  for (const r of ["wood", "food", "stone"] as const) {
    const n = state.resources[r];
    const keep = r === "stone" ? 0 : winterReserve(state, r);
    if (n - E.sellAmount >= keep && n >= cap * E.sellShare && (!best || n > state.resources[best])) best = r;
  }
  return best;
}

/**
 * Workshops turn one thing into another at the building: the worker walks there, takes the
 * inputs from the store (they are counted at once), works, and carries the product to the store.
 */
function craft(island: Island, state: SimState, v: Villager, b: Building): void {
  const E = BALANCE.economy;
  const r = state.resources;
  if (v.phase === "seek") {
    v.phase = "go";
    walkTo(v, searchPath(island, v.at, (t) => t === b.tile));
    return;
  }
  if (v.phase === "go") {
    let ticks = 0;
    if (b.kind === "bakery" && workingMillNear(island, state, b.tile, E.bakeryMillRange) && r.food >= E.bakeIn) {
      r.food -= E.bakeIn;
      ticks = E.bakeTicks;
    } else if (b.kind === "workshop" && r.wood - E.toolWood >= winterReserve(state, "wood") && r.stone >= E.toolStone && r.tools < Math.min(E.toolCap, storage(state))) {
      r.wood -= E.toolWood;
      r.stone -= E.toolStone;
      ticks = E.toolTicks;
    } else if (b.kind === "market") {
      const sell = saleable(state);
      if (sell) {
        r[sell] -= E.sellAmount;
        ticks = E.marketTicks;
      }
    }
    if (ticks === 0) return wait(v);
    v.phase = "act";
    v.timer = jobTicks(state, ticks);
    return;
  }
  if (v.phase === "act" && --v.timer <= 0) {
    if (b.kind === "bakery") deliverPhase(island, state, v, "food", E.bakeOut);
    else if (b.kind === "workshop") deliverPhase(island, state, v, "tools", E.toolsOut);
    else deliverPhase(island, state, v, "gold", Math.round(E.goldPerSale * state.mods.trade));
  }
}

function deliverPhase(island: Island, state: SimState, v: Villager, resource: Resource, amount: number): void {
  v.carry = resource;
  v.carryAmount = amount;
  v.phase = "deliver";
  walkTo(v, nearestStorePath(island, state, v.at));
}

function wait(v: Villager): void {
  v.phase = "idle";
  v.timer = RETRY_TICKS;
}

function work(island: Island, state: SimState, v: Villager, b: Building): void {
  const { grid } = island;
  const range = BALANCE.economy.workRange;
  const V = BALANCE.villagers;
  if (v.phase === "deliver") {
    if (v.carry) {
      const added = store(state, v.carry, v.carryAmount);
      if (added > 0) state.events.push({ kind: "gain", tile: v.at, resource: v.carry, amount: added });
    }
    v.carry = null;
    v.carryAmount = 0;
    v.phase = "seek";
    return;
  }
  if (v.phase === "idle") {
    if (v.at !== b.tile && v.path.length === 0 && v.timer === RETRY_TICKS) walkTo(v, searchPath(island, v.at, (t) => t === b.tile));
    if (--v.timer > 0) return;
    v.phase = "seek";
  }
  switch (b.kind) {
    case "woodcutter": {
      if (v.phase === "seek") {
        const path = searchPath(island, v.at, (t) => grid.distance(b.tile, t) <= range && fellableSlot(state, t) >= 0);
        const tile = path ? (path[path.length - 1] ?? v.at) : -1;
        const slot = tile >= 0 ? fellableSlot(state, tile) : -1;
        if (!path || slot < 0) return wait(v);
        state.treeClaim[slotIndex(tile, slot)] = v.id;
        v.goalTile = tile;
        v.goalSlot = slot;
        v.phase = "go";
        walkTo(v, path);
      } else if (v.phase === "go") {
        v.phase = "act";
        v.timer = jobTicks(state, V.chopTicks);
      } else if (v.phase === "act" && --v.timer <= 0) {
        const k = slotIndex(v.goalTile, v.goalSlot);
        state.treeClaim[k] = -1;
        if (state.treeState[k] === TreeState.Alive) {
          state.treeState[k] = TreeState.Falling;
          state.treeTimer[k] = BALANCE.trees.fallTicks;
          state.events.push({ kind: "chop", tile: v.goalTile });
          v.goalSlot = -1;
          deliverPhase(island, state, v, "wood", BALANCE.trees.logWood);
        } else {
          v.goalSlot = -1;
          v.phase = "seek";
        }
      }
      return;
    }
    case "forester": {
      if (v.phase === "seek") {
        const path = searchPath(island, v.at, (t) => grid.distance(b.tile, t) <= range && t !== b.tile && freeTreeSlot(island, state, t) >= 0);
        const tile = path ? (path[path.length - 1] ?? v.at) : -1;
        const slot = tile >= 0 ? freeTreeSlot(island, state, tile) : -1;
        if (!path || slot < 0) return wait(v);
        state.treeClaim[slotIndex(tile, slot)] = v.id;
        v.goalTile = tile;
        v.goalSlot = slot;
        v.phase = "go";
        walkTo(v, path);
      } else if (v.phase === "go") {
        v.phase = "act";
        v.timer = jobTicks(state, V.plantTicks);
      } else if (v.phase === "act" && --v.timer <= 0) {
        const k = slotIndex(v.goalTile, v.goalSlot);
        state.treeClaim[k] = -1;
        if (state.treeState[k] === TreeState.None && (state.tileBuilding[v.goalTile] ?? -1) < 0) {
          state.treeState[k] = TreeState.Alive;
          state.treeAge[k] = 0;
          state.events.push({ kind: "plant", tile: v.goalTile });
        }
        v.goalSlot = -1;
        wait(v);
        v.timer = V.plantTicks;
      }
      return;
    }
    case "farm": {
      if (v.phase === "seek") {
        v.phase = "go";
        walkTo(v, searchPath(island, v.at, (t) => t === b.tile));
      } else if (v.phase === "go") v.phase = "act";
      else if (v.phase === "act") {
        if (b.blight) return;
        b.growth += (state.mods.farm * workSpeed(state)) / BALANCE.economy.farmTicksPerHarvest;
        if (b.growth >= 1) {
          b.growth -= 1;
          const mill = workingMillNear(island, state, b.tile) ? BALANCE.economy.millBonus : 0;
          const silt = island.floodPlain[b.tile] ? BALANCE.economy.siltBonus : 0;
          const bonus = 1 + mill + silt;
          deliverPhase(island, state, v, "food", Math.round(BALANCE.economy.farmHarvestFood * bonus));
        }
      }
      return;
    }
    case "fisher":
    case "harbour":
    case "quarry": {
      const fisher = b.kind !== "quarry";
      if (v.phase === "seek") {
        v.phase = "go";
        walkTo(v, searchPath(island, v.at, (t) => t === b.tile));
      } else if (v.phase === "go") {
        v.phase = "act";
        v.timer = jobTicks(state, fisher ? V.fishTicks : V.quarryTicks);
      } else if (v.phase === "act" && --v.timer <= 0) {
        if (b.kind === "harbour") deliverPhase(island, state, v, "food", BALANCE.economy.harbourFood);
        else if (fisher) deliverPhase(island, state, v, "food", BALANCE.economy.fishFood);
        else deliverPhase(island, state, v, "stone", BALANCE.economy.stoneLoad);
      }
      return;
    }
    case "bakery":
    case "workshop":
    case "market":
      craft(island, state, v, b);
      return;
    case "mill": {
      if (v.phase === "seek") {
        v.phase = "go";
        walkTo(v, searchPath(island, v.at, (t) => t === b.tile));
      } else if (v.phase === "go") v.phase = "act";
      return;
    }
    default:
      release(state, v);
  }
}

export { addBuilding };
