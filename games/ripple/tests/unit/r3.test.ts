import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "../../src/content/achievements";
import { BALANCE } from "../../src/content/balance";
import { BANES, BOONS, DAILY, dailyPlan, dayKey, previousDay, withTwists } from "../../src/content/daily";
import { ISLAND_ORDER, ISLANDS } from "../../src/content/islands";
import { BASE_MODS } from "../../src/content/upgrades";
import { emptySave, isRippleSave, type RippleSave } from "../../src/platform/save-schema";
import { parseIsland } from "../../src/sim/island";
import { Sim } from "../../src/sim/sim";
import { Game, type GameHooks } from "../../src/ui/game";
import { decide } from "../../tools/balance/bot";

/** A day whose daily island is Thimble Isle, found by search so the test never depends on today. */
function thimbleDay(): Date {
  for (let i = 0; i < 400; i++) {
    const d = new Date(2027, 0, 1 + i);
    if (dailyPlan(dayKey(d)).island === "thimble") return d;
  }
  throw new Error("no Thimble day");
}

function makeGame(save: RippleSave = emptySave(), opts: { now?: Date; adOk?: boolean } = {}) {
  const saved: RippleSave[] = [];
  let reloads = 0;
  const hooks: GameHooks = {
    tilePoint: () => null,
    play: () => undefined,
    save: (d) => void saved.push(structuredClone(d)),
    celebrate: () => undefined,
    setMuted: () => undefined,
    playing: () => undefined,
    rewarded: () => Promise.resolve(opts.adOk ?? true),
    midgame: () => Promise.resolve(),
    reload: () => void reloads++,
    now: () => opts.now ?? new Date(2027, 5, 1),
  };
  const game = new Game(save, hooks);
  return { game, saved, reloads: () => reloads };
}

/** Let the steady bot play the game's run to its end. */
function playOut(game: Game): void {
  while (!game.view.value.end) {
    decide(game.sim, "steady");
    game.skipTicks(BALANCE.time.ticksPerSecond);
  }
}

describe("R3 islands", () => {
  it("every island parses, has room for the letters, and a guided village can live there", () => {
    for (const id of ISLAND_ORDER) {
      const island = parseIsland(ISLANDS[id]!);
      const sim = new Sim(island, BASE_MODS, 4);
      while (!sim.state.ended) {
        if (sim.tick % 10 === 0) decide(sim, "steady");
        sim.step();
        sim.drain();
      }
      expect(sim.state.peakPeople, id).toBeGreaterThan(BALANCE.eras[2].people);
    }
  }, 60_000);

  it("Fernholm opens after the first timeline, Cinder Key after the City era", () => {
    const { game } = makeGame();
    expect(game.islandUnlocked("thimble")).toBe(true);
    expect(game.islandUnlocked("fernholm")).toBe(false);
    expect(game.islandUnlocked("cinder")).toBe(false);
    game.meta.runs = 1;
    expect(game.islandUnlocked("fernholm")).toBe(true);
    game.meta.bestEra = BALANCE.eras.length - 1;
    expect(game.islandUnlocked("cinder")).toBe(true);
  });

  it("a locked island can't be chosen; switching islands saves the new run and reloads the scene", async () => {
    const { game, saved, reloads } = makeGame();
    game.retire();
    await game.newRun({ island: "cinder" });
    expect(game.island.def.id).toBe("thimble");
    game.retire();
    await game.newRun({ island: "fernholm" });
    expect(game.island.def.id).toBe("fernholm");
    expect(reloads()).toBe(1);
    expect(saved.at(-1)?.run?.island).toBe("fernholm");
  });
});

describe("R3 a forgiving start", () => {
  it("the founding family alone never sails away, however hungry: one slow start can't end the game", () => {
    const sim = new Sim(parseIsland(ISLANDS.thimble!), BASE_MODS, 3);
    for (let y = 0; y < 6; y++) {
      while (sim.tick % BALANCE.time.ticksPerYear !== BALANCE.time.winterTick - 1) sim.step();
      sim.state.resources.food = 0;
      sim.state.resources.wood = 0;
      sim.state.happiness = 0;
      sim.step();
    }
    expect(Object.keys(sim.state.departures)).toEqual([]);
    expect(sim.state.ended).toBeNull();
  });
});

describe("R3 daily island", () => {
  it("is the same for everyone on a day, and changes from day to day", () => {
    expect(dailyPlan("2027-03-04")).toEqual(dailyPlan("2027-03-04"));
    const week = Array.from({ length: 14 }, (_, i) => dailyPlan(dayKey(new Date(2027, 2, 1 + i))));
    expect(new Set(week.map((p) => p.seed)).size).toBe(week.length);
    expect(new Set(week.map((p) => p.island)).size).toBeGreaterThan(1);
    for (const p of week) {
      expect(ISLAND_ORDER).toContain(p.island);
      expect(BOONS).toContain(p.boon);
      expect(BANES).toContain(p.bane);
    }
  });

  it("knows yesterday across months and years", () => {
    expect(previousDay("2027-03-01")).toBe("2027-02-28");
    expect(previousDay("2028-01-01")).toBe("2027-12-31");
  });

  it("adds the boon and bane to the player's upgrades", () => {
    const plan = { ...dailyPlan("2027-03-04"), boon: BOONS.find((b) => b.id === "bumper")!, bane: BANES.find((b) => b.id === "bitter")! };
    const m = withTwists(BASE_MODS, plan);
    expect(m.farm).toBeCloseTo(BASE_MODS.farm + 0.3);
    expect(m.hardy).toBeCloseTo(BASE_MODS.hardy - 0.2);
  });

  it("finishing the daily island grows the streak, pays the bonus and earns achievements", async () => {
    const day = thimbleDay();
    const save = emptySave();
    save.meta.dailyLast = previousDay(dayKey(day));
    save.meta.dailyStreak = 2;
    const { game } = makeGame(save, { now: day });
    game.retire();
    await game.newRun({ daily: true });
    expect(game.view.value.daily?.day).toBe(dayKey(day));
    playOut(game);
    const end = game.view.value.end!;
    expect(end.reason).toBe("finished");
    expect(game.meta.dailyStreak).toBe(3);
    expect(game.meta.dailyLast).toBe(dayKey(day));
    expect(end.dailyBonus).toBe(3 * DAILY.bonusPerStreakDay);
    expect(end.achieved).toEqual(expect.arrayContaining(["finish", "daily", "streak3"]));
    expect(game.view.value.dailyDoneToday).toBe(true);
  }, 60_000);
});

describe("R3 achievements", () => {
  it("each pays once, and every id is unique", () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const { game } = makeGame();
    playOut(game);
    const first = game.meta.achievements.length;
    const chrono = game.meta.chrono;
    expect(first).toBeGreaterThan(0);
    void game.newRun();
    playOut(game);
    expect(game.meta.achievements.filter((a) => a === "finish").length).toBe(1);
    expect(game.meta.chrono).toBeGreaterThanOrEqual(chrono);
  }, 60_000);
});

describe("R3 rewarded ads", () => {
  it("an ad gives one extra rewind per run, only when none are left", async () => {
    const { game } = makeGame();
    game.sim.charges = 1;
    await game.adForCharge();
    expect(game.sim.charges).toBe(1);
    game.sim.charges = 0;
    await game.adForCharge();
    expect(game.sim.charges).toBe(1);
    game.sim.charges = 0;
    await game.adForCharge();
    expect(game.sim.charges).toBe(0);
  });

  it("no reward when the ad doesn't finish", async () => {
    const { game } = makeGame(emptySave(), { adOk: false });
    game.sim.charges = 0;
    await game.adForCharge();
    expect(game.sim.charges).toBe(0);
  });

  it("the end-screen ad doubles the run's Chrono once", async () => {
    const { game } = makeGame();
    game.skip(3);
    game.retire();
    const earned = game.view.value.end!.legacy.chrono;
    const before = game.meta.chrono;
    await game.adForChrono();
    await game.adForChrono();
    expect(game.meta.chrono).toBe(before + earned);
    expect(game.view.value.end?.doubled).toBe(true);
  });

  it("a run's rewinds, ad charge and day survive a save", async () => {
    const day = thimbleDay();
    const { game } = makeGame(emptySave(), { now: day });
    game.retire();
    await game.newRun({ daily: true });
    game.sim.charges = 0;
    await game.adForCharge();
    const data = structuredClone(game.saveData());
    expect(isRippleSave(data)).toBe(true);
    expect(data.run?.adCharge).toBe(true);
    expect(data.run?.day).toBe(dayKey(day));
    const again = makeGame(data, { now: day }).game;
    expect(again.view.value.daily?.day).toBe(dayKey(day));
    expect(again.view.value.adCharge).toBe(false);
  });
});
