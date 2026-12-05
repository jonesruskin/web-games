/**
 * Headless pacing report: plays full bot matches and prints, per minute, the tier spread, Fort state
 * and economy. Compare with the pacing in GDD Section 3.
 *   pnpm --filter foldfront sim [--matches N] [--seed S]
 */
import { BALANCE } from "../src/content/balance";
import { FORMS } from "../src/content/forms";
import { BotDriver, botName } from "../src/sim/bots";
import { World } from "../src/sim/world";

const args = process.argv.slice(2);
const arg = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const matches = Number(arg("matches", "3"));
const seed = arg("seed", "report");
const SPS = BALANCE.sim.stepsPerSecond;

const results: { length: number; winner: number; falls: number[] }[] = [];
for (let m = 0; m < matches; m++) {
  const w = new World(`${seed}-${m}`);
  const driver = new BotDriver(w);
  const names = new Set<string>();
  for (let i = 0; i < BALANCE.room.targetCrews; i++) {
    const n = botName(w, names);
    names.add(n);
    w.addCraft(n, true);
  }
  const falls: number[] = [];
  let banked = 0;
  let unfolds = 0;
  let snips = 0;
  let end = -1;
  console.info(`\n=== match ${m + 1} ===`);
  for (let step = 0; end < 0; step++) {
    driver.update();
    w.step();
    for (const e of w.drainEvents()) {
      if (e.t === "bank") banked += e.value;
      else if (e.t === "unfold") unfolds++;
      else if (e.t === "snip") snips++;
      else if (e.t === "fortDown") falls.push(Math.round(w.time));
      else if (e.t === "matchEnd") end = w.time;
    }
    if (step % (SPS * 60) === 0 && step > 0) {
      const tiers = [0, 0, 0, 0];
      for (const c of w.crafts) tiers[FORMS[c.form].tier - 1] = (tiers[FORMS[c.form].tier - 1] ?? 0) + 1;
      const forts = w.forts.map((f) => (f.alive ? `${Math.round((100 * f.hp) / f.maxHp)}%L${f.level}` : "down")).join(" ");
      console.info(
        `${String(Math.round(w.time / 60)).padStart(2)} min  tiers ${tiers.join("/")}  forts ${forts}  banked ${banked}  unfolds ${unfolds}  snips ${snips}`,
      );
    }
  }
  console.info(`ended at ${Math.round(end)} s, winner ${w.winner}, fort falls at ${falls.join(", ") || "none"}`);
  results.push({ length: end, winner: w.winner, falls });
}
const avg = results.reduce((a, r) => a + r.length, 0) / results.length;
console.info(`\naverage match length ${Math.round(avg)} s; target 600-900 s; matches decided by Fort falls: ${results.filter((r) => r.length < BALANCE.match.durationSeconds).length}/${results.length}`);
