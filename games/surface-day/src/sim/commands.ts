/**
 * Everything a player (or bot) can do, as commands. Each is validated and either
 * applied or refused with a reason the UI can show.
 */
import { BALANCE } from "../content/balance";
import { claimGift, doubleQuietBonus, type Gift, type GiftError } from "./quiet";
import { ROOM_TYPES, type RoomType, UNIQUE_ROOMS } from "../content/rooms";
import type { Derived } from "./economy";
import { bondTicks, logEvent } from "./life";
import {
  bedsIn,
  buildCost,
  digCost,
  dwellerById,
  isChild,
  isReady,
  isUnlocked,
  related,
  roomAt,
  roomById,
  upgradeCost,
  workerSlots,
  workersIn,
} from "./queries";
import type { Rng } from "@studio/core";
import type { ZoneId } from "../content/zones";
import type { Resources, SimState, Tile } from "./state";
import { endSweep, type ExpeditionError, revealTile, startSweep } from "./expeditions";
import { rush, type RushError, type RushGain } from "./rush";
import { claimMission, type MissionError } from "./missions";
import { minutesToTicks, TICKS_PER_SECOND } from "./units";

export type Command =
  | { readonly type: "assign"; readonly dweller: number; readonly room: number | null }
  | { readonly type: "build"; readonly room: RoomType; readonly floor: number; readonly col: number }
  | { readonly type: "dig" }
  | { readonly type: "upgrade"; readonly room: number }
  | { readonly type: "festival" }
  | { readonly type: "introduce"; readonly a: number; readonly b: number }
  /** Move a dweller's bed to a Quarters room with space (couples bond in the same quarters). */
  | { readonly type: "moveHome"; readonly dweller: number; readonly room: number }
  /** Geiger Sweep (GDD Section 23): send a scout, uncover tiles, come home. */
  | { readonly type: "sweep"; readonly zone: ZoneId; readonly scout: number }
  | { readonly type: "reveal"; readonly tile: number }
  | { readonly type: "returnHome" }
  /** Claim a finished mission's reward (GDD Section 23). */
  | { readonly type: "claim"; readonly mission: string }
  /** Tap a production room for an instant burst (GDD Section 23). */
  | { readonly type: "rush"; readonly room: number }
  /** The daily broadcast gift; `day` is the device's local date, "YYYY-MM-DD". */
  | { readonly type: "gift"; readonly day: string }
  /** "Double it" after a rewarded ad on the welcome-back screen; "closeQuiet" drops the offer. */
  | { readonly type: "doubleQuiet" }
  | { readonly type: "closeQuiet" };

export type CommandError =
  | "noSuchDweller"
  | "noSuchRoom"
  | "tooYoung"
  | "roomNotReady"
  | "roomFull"
  | "noWorkersHere"
  | "locked"
  | "unique"
  | "cellTaken"
  | "cellOutOfBounds"
  | "notEnoughScrap"
  | "maxLevel"
  | "notEnoughFood"
  | "noCommons"
  | "onCooldown"
  | "sameDweller"
  | "alreadyPaired"
  | "related"
  | "notQuarters"
  | "noBeds"
  | ExpeditionError
  | RushError
  | MissionError
  | GiftError
  | "noBonus"
  | "unknownCommand";

export type CommandResult =
  | {
      readonly ok: true;
      readonly id?: number;
      readonly gain?: RushGain;
      readonly tile?: Tile;
      readonly dose?: number;
      readonly forced?: boolean;
      readonly gift?: Gift;
      readonly bonus?: Resources;
    }
  | { readonly ok: false; readonly reason: CommandError };

const fail = (reason: CommandError): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };

export function applyCommand(s: SimState, cmd: Command, derived: Derived, rng: Rng): CommandResult {
  switch (cmd.type) {
    case "assign": {
      const d = dwellerById(s, cmd.dweller);
      if (!d) return fail("noSuchDweller");
      if (cmd.room === null) {
        d.job = null;
        return OK;
      }
      const r = roomById(s, cmd.room);
      if (!r) return fail("noSuchRoom");
      if (isChild(s, d)) return fail("tooYoung");
      if (!isReady(r)) return fail("roomNotReady");
      const slots = workerSlots(r);
      // The Airlock's "slots" are expedition party places, not jobs.
      if (slots === 0 || r.type === "airlock") return fail("noWorkersHere");
      if (d.job === r.id) return OK;
      if (workersIn(s, r.id).length >= slots) return fail("roomFull");
      d.job = r.id;
      return OK;
    }
    case "build": {
      if (!ROOM_TYPES.includes(cmd.room)) return fail("unknownCommand");
      if (!isUnlocked(s, cmd.room)) return fail("locked");
      if (UNIQUE_ROOMS.has(cmd.room) && s.rooms.some((r) => r.type === cmd.room)) return fail("unique");
      if (cmd.floor < 0 || cmd.floor >= s.floors || cmd.col < 0 || cmd.col >= BALANCE.building.gridWidth) {
        return fail("cellOutOfBounds");
      }
      if (roomAt(s, cmd.floor, cmd.col)) return fail("cellTaken");
      const cost = buildCost(s, cmd.room);
      if (s.resources.scrap < cost) return fail("notEnoughScrap");
      s.resources.scrap -= cost;
      const id = s.nextId++;
      s.rooms.push({
        id,
        type: cmd.room,
        floor: cmd.floor,
        col: cmd.col,
        level: 1,
        buildTicks: BALANCE.building.buildSeconds * TICKS_PER_SECOND,
        charge: BALANCE.rush.maxCharges,
      });
      return { ok: true, id };
    }
    case "dig": {
      const cost = digCost(s);
      if (s.resources.scrap < cost) return fail("notEnoughScrap");
      s.resources.scrap -= cost;
      s.floors++;
      return OK;
    }
    case "upgrade": {
      const r = roomById(s, cmd.room);
      if (!r) return fail("noSuchRoom");
      if (!isReady(r)) return fail("roomNotReady");
      if (r.level >= BALANCE.building.maxLevel) return fail("maxLevel");
      const cost = upgradeCost(r);
      if (s.resources.scrap < cost) return fail("notEnoughScrap");
      s.resources.scrap -= cost;
      r.level++;
      r.buildTicks = BALANCE.building.buildSeconds * TICKS_PER_SECOND;
      return OK;
    }
    case "festival": {
      const host = s.rooms
        .filter((r) => r.type === "commons" && isReady(r))
        .map((r) => workersIn(s, r.id).filter((w) => w.sickness <= 0 && !isChild(s, w)))
        .find((crew) => crew.length > 0);
      if (!host) return fail("noCommons");
      if (s.tick < s.festivalReadyTick) return fail("onCooldown");
      const C = BALANCE.commons;
      if (s.resources.food < C.festivalFoodCost) return fail("notEnoughFood");
      s.resources.food -= C.festivalFoodCost;
      const boost =
        BALANCE.morale.festival * (host.some((w) => w.traits.includes("storyteller")) ? BALANCE.traits.storytellerFestival : 1);
      for (const d of s.dwellers) d.moraleBase = Math.min(BALANCE.morale.max, d.moraleBase + boost);
      s.festivalReadyTick = s.tick + minutesToTicks(C.festivalCooldownMinutes);
      s.stats.festivals++;
      logEvent(s, { tick: s.tick, type: "festival" });
      return OK;
    }
    case "introduce": {
      if (cmd.a === cmd.b) return fail("sameDweller");
      const a = dwellerById(s, cmd.a);
      const b = dwellerById(s, cmd.b);
      if (!a || !b) return fail("noSuchDweller");
      if (isChild(s, a) || isChild(s, b)) return fail("tooYoung");
      const busy = (id: number) => s.bonds.some((x) => x.a === id || x.b === id);
      if (a.partner !== null || b.partner !== null || busy(a.id) || busy(b.id)) return fail("alreadyPaired");
      if (related(a, b)) return fail("related");
      s.bonds.push({ a: a.id, b: b.id, ticksLeft: bondTicks(s, a, b) });
      return OK;
    }
    case "moveHome": {
      const d = dwellerById(s, cmd.dweller);
      if (!d) return fail("noSuchDweller");
      const r = roomById(s, cmd.room);
      if (!r) return fail("noSuchRoom");
      if (r.type !== "quarters") return fail("notQuarters");
      if (!isReady(r)) return fail("roomNotReady");
      if (d.home === r.id) return OK;
      if (s.dwellers.filter((o) => o.home === r.id).length >= bedsIn(r)) return fail("noBeds");
      d.home = r.id;
      return OK;
    }
    case "sweep": {
      const err = startSweep(s, rng, cmd.zone, cmd.scout);
      return err ? fail(err) : OK;
    }
    case "reveal": {
      const res = revealTile(s, rng, cmd.tile);
      return typeof res === "string" ? fail(res) : { ok: true, tile: res.tile, dose: res.dose, forced: res.forced };
    }
    case "returnHome": {
      const res = endSweep(s, rng);
      return res === "noRun" ? fail(res) : OK;
    }
    case "claim": {
      const res = claimMission(s, cmd.mission);
      return typeof res === "string" ? fail(res) : OK;
    }
    case "rush": {
      const r = roomById(s, cmd.room);
      if (!r) return fail("noSuchRoom");
      const res = rush(s, r, derived);
      return typeof res === "string" ? fail(res) : { ok: true, gain: res };
    }
    case "gift": {
      const res = claimGift(s, cmd.day, derived.produced.scrap);
      return typeof res === "string" ? fail(res) : { ok: true, gift: res };
    }
    case "doubleQuiet": {
      const res = doubleQuietBonus(s);
      return typeof res === "string" ? fail(res) : { ok: true, bonus: res };
    }
    case "closeQuiet":
      s.quietBonus = null;
      return OK;
    default:
      return fail("unknownCommand");
  }
}
