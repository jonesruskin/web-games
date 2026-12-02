import { createMigrator, hashSeed, Rng } from "@studio/core";
import { EYES, HAIR_COLORS, HAIRSTYLES, HEADS, SKIN_TONES, type FaceLook } from "../content/faces";
import { BALANCE } from "../content/balance";
import { FOUNDERS } from "../content/founders";
import { createInitialState, type SimSaveState } from "../sim/simulation";

/**
 * Surface Day save format.
 * Version history (add a migration in `migrations` for every bump):
 *   v1 (M0): the simulation's seed, tick and RNG state.
 *   v2 (M1): the full simulation state (resources, rooms, dwellers, couples, …).
 *   v3 (M2): every dweller has a face (inherited face parts).
 *   v4 (fun pass): rush charges, combo, missions, Geiger Sweeps (replacing timed expeditions).
 *   v5 (fun pass B): daily gift day and streak, the Quiet Years "Double it" offer, the trait codex.
 */
export type SurfaceDaySave = SimSaveState;

export const SAVE_KEY = "surface-day/save";

const isUint32 = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 0xffffffff;
const isRng = (r: unknown): boolean => Array.isArray(r) && r.length === 4 && r.every(isUint32);

interface SaveV1 {
  seed: number;
  tick: number;
  rng: [number, number, number, number];
}

export function isSaveV1(data: unknown): data is SaveV1 {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  return isUint32(d.seed) && Number.isInteger(d.tick) && (d.tick as number) >= 0 && isRng(d.rng);
}

export function isSurfaceDaySave(data: unknown): data is SurfaceDaySave {
  if (!isSaveV1(data)) return false;
  const d = data as unknown as Record<string, unknown>;
  const r = d.resources as Record<string, unknown> | undefined;
  return (
    typeof r === "object" &&
    r !== null &&
    ["food", "water", "scrap", "knowledge"].every((k) => typeof r[k] === "number" && Number.isFinite(r[k])) &&
    Number.isInteger(d.floors) &&
    Array.isArray(d.rooms) &&
    Array.isArray(d.dwellers) &&
    Array.isArray(d.bonds) &&
    Array.isArray(d.pregnancies) &&
    Array.isArray(d.memorials) &&
    Array.isArray(d.events) &&
    typeof d.stats === "object" &&
    d.stats !== null &&
    (d.dwellers as { look?: unknown }[]).every((dw) => typeof dw.look === "object" && dw.look !== null) &&
    Array.isArray(d.missionsClaimed) &&
    typeof d.combo === "object" &&
    (d.rooms as { charge?: unknown }[]).every((r) => typeof r.charge === "number") &&
    (d.lastGiftDay === null || typeof d.lastGiftDay === "string") &&
    Number.isInteger(d.giftStreak) &&
    Array.isArray(d.traitsSeen)
  );
}

/** A stable made-up face for dwellers saved before faces existed. */
function faceFor(seed: number, id: number, founderId: string | null): FaceLook {
  const founder = FOUNDERS.find((f) => f.id === founderId);
  if (founder) return { ...founder.look };
  const rng = new Rng(hashSeed(`face:${seed}:${id}`));
  return {
    head: rng.pick(HEADS),
    hair: rng.pick(HAIRSTYLES),
    hairColor: rng.int(0, HAIR_COLORS.length - 1),
    skin: rng.int(0, SKIN_TONES.length - 1),
    eyes: rng.pick(EYES),
    accessory: null,
  };
}

export const saveMigrator = createMigrator<SurfaceDaySave>({
  currentVersion: 5,
  migrations: {
    // v1 → v2: rebuild the starting shelter from the seed, keep time and the RNG position.
    2: (data) => {
      if (!isSaveV1(data)) throw new Error("Not a v1 save");
      const state = createInitialState(data.seed, data.tick);
      state.rng = [...data.rng];
      // The v1 save had no dwellers of its own, so drop the faces v3 adds and let step 3 restore them.
      return { ...state, dwellers: state.dwellers.map(({ look: _look, ...rest }) => rest) };
    },
    // v2 → v3: give every dweller a face.
    3: (data) => {
      const d = data as { seed: number; dwellers: { id: number; founderId: string | null; look?: FaceLook }[] };
      return { ...d, dwellers: d.dwellers.map((dw) => ({ ...dw, look: dw.look ?? faceFor(d.seed, dw.id, dw.founderId) })) };
    },
    // v3 → v4: rush charges, combo, missions and sweeps. A timed expedition in progress
    // simply comes home (its scout is freed); suits are now the airlock's recharge.
    4: (data) => {
      const d = data as Record<string, unknown> & {
        rooms: Record<string, unknown>[];
        dwellers: Record<string, unknown>[];
        stats: Record<string, unknown>;
      };
      const { expedition: _e, suits: _s, ...rest } = d;
      return {
        ...rest,
        rooms: d.rooms.map((r) => ({ ...r, charge: BALANCE.rush.maxCharges })),
        dwellers: d.dwellers.map((dw) => ({ ...dw, away: false })),
        stats: { tilesRevealed: 0, hotspotsHit: 0, bestHaul: 0, zoneSweeps: {}, rushes: 0, ...d.stats },
        combo: { count: 0, lastTick: -1_000_000 },
        missionsClaimed: [],
        sweep: null,
        airlockReadyTick: 0,
      };
    },
    // v4 → v5: the daily gift and the Quiet Years offer start fresh; the codex starts
    // with every trait in the shelter today.
    5: (data) => {
      const d = data as Record<string, unknown> & { dwellers: { traits: string[] }[] };
      return { ...d, lastGiftDay: null, giftStreak: 0, quietBonus: null, traitsSeen: [...new Set(d.dwellers.flatMap((dw) => dw.traits))] };
    },
  },
  validate: isSurfaceDaySave,
});
