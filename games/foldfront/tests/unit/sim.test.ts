import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import { FORMS, FORM_IDS, childrenOf } from "../../src/content/forms";
import { BotDriver, botName } from "../../src/sim/bots";
import { World } from "../../src/sim/world";

function arena(seed: string, bots: number) {
  const w = new World(seed);
  const driver = new BotDriver(w);
  const names = new Set<string>();
  for (let i = 0; i < bots; i++) {
    const n = botName(w, names);
    names.add(n);
    w.addCraft(n, true);
  }
  return { w, driver };
}

function run(w: World, driver: BotDriver, seconds: number) {
  const steps = Math.round(seconds * BALANCE.sim.stepsPerSecond);
  for (let i = 0; i < steps; i++) {
    driver.update();
    w.step();
    w.drainEvents();
  }
}

describe("fold lattice", () => {
  it("every tier 4 form has two tier 3 parents and every form below tier 4 has children", () => {
    for (const id of FORM_IDS) {
      const f = FORMS[id];
      if (f.tier === 4) expect(f.parents).toHaveLength(2);
      else expect(childrenOf(id).length).toBeGreaterThan(0);
      for (const p of f.parents) expect(FORMS[p].tier).toBe(f.tier - 1);
    }
  });
});

describe("world", () => {
  it("is deterministic for a seed", () => {
    const a = arena("same", 12);
    const b = arena("same", 12);
    run(a.w, a.driver, 30);
    run(b.w, b.driver, 30);
    expect(a.w.crafts.map((c) => [c.x, c.y, c.wallet])).toEqual(b.w.crafts.map((c) => [c.x, c.y, c.wallet]));
  });

  it("teams are balanced", () => {
    const { w } = arena("teams", 24);
    for (const t of [0, 1, 2]) expect(w.crafts.filter((c) => c.team === t)).toHaveLength(8);
  });

  it("bots mine, bank, refold and fight within 4 minutes", () => {
    const { w, driver } = arena("progress", 24);
    let banked = 0;
    let unfolds = 0;
    const steps = 240 * BALANCE.sim.stepsPerSecond;
    for (let i = 0; i < steps; i++) {
      driver.update();
      w.step();
      for (const e of w.drainEvents()) {
        if (e.t === "bank") banked += e.value;
        if (e.t === "unfold") unfolds++;
      }
    }
    const tiers = w.crafts.map((c) => FORMS[c.form].tier);
    console.info("4 min:", { banked, unfolds, tiers: tiers.join(""), funds: w.forts.map((f) => f.fund) });
    expect(banked).toBeGreaterThan(500);
    expect(unfolds).toBeGreaterThan(0);
    expect(Math.max(...tiers)).toBeGreaterThanOrEqual(3);
  });

  it("a full bot match ends with a winner and starts the next match", () => {
    const { w, driver } = arena("full", 24);
    let ended = -1;
    let ends = 0;
    const steps = (BALANCE.match.durationSeconds + BALANCE.match.intermissionSeconds + 5) * BALANCE.sim.stepsPerSecond;
    for (let i = 0; i < steps && ends === 0; i++) {
      driver.update();
      w.step();
      for (const e of w.drainEvents()) {
        if (e.t === "matchEnd") {
          ended = w.time;
          ends++;
        }
        if (e.t === "fortDown") console.info(`fort ${e.team} down at ${w.time.toFixed(0)}s by ${e.by}`);
      }
    }
    console.info("match ended at", ended.toFixed(0), "s; forts", w.forts.map((f) => `${f.alive ? "up" : "down"} ${Math.round(f.hp)}/${f.maxHp} L${f.level}`));
    expect(ends).toBe(1);
    run(w, driver, BALANCE.match.intermissionSeconds + 1);
    expect(w.phase).toBe("play");
    expect(w.matchNumber).toBe(2);
    expect(w.forts.every((f) => f.alive)).toBe(true);
  });

  it("refolding needs the folds and a valid child", () => {
    const w = new World("refold");
    const c = w.addCraft("me", false);
    expect(w.command(c.id, { type: "refold", form: "swallow" })).toBe(false);
    c.wallet = 1000;
    expect(w.command(c.id, { type: "refold", form: "swift" })).toBe(false);
    expect(w.command(c.id, { type: "refold", form: "swallow" })).toBe(true);
    expect(c.wallet).toBe(1000 - BALANCE.refold.costs[1]);
  });

  it("an enemy dart snips a chain and the links scatter", () => {
    const w = new World("snip");
    const a = w.addCraft("a", false);
    const b = w.addCraft("b", false);
    expect(a.team).not.toBe(b.team);
    a.x = 0; a.y = 0; a.vx = 0; a.vy = 0;
    for (let i = 0; i < 8; i++) a.links.push({ x: -30 - i * 15, y: 0, gold: false });
    b.x = -95; b.y = -200; b.aim = Math.PI / 2;
    b.input = { mx: 0, my: 0, aim: Math.PI / 2, fire: true, ability: false, seq: 1 };
    const before = w.scraps.length;
    let snipped = false;
    for (let i = 0; i < 30 && !snipped; i++) {
      w.crumples = [];
      w.step();
      snipped = w.drainEvents().some((e) => e.t === "snip");
    }
    expect(snipped).toBe(true);
    expect(a.links.length).toBeLessThan(8);
    expect(w.scraps.length).toBeGreaterThan(before);
  });
});
