/**
 * Ripple balancing harness: `pnpm --filter ripple balance [--players N] [--seed S] [--island ID]`.
 * Plays whole runs of the real simulation with three bot styles and prints pacing against the
 * GDD targets, plus an HTML report in tools/balance/out/.
 */
import { makeJobs, renderHtml, renderText, runSerial, summarize } from "@studio/balance-kit";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOT_STYLES, type BotStyle } from "./bot";
import { METRICS, MILESTONES, playOne, ticksToMinutes } from "./play";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

const players = Number(arg("players", "60"));
const seed = arg("seed", "ripple-r1");
const started = Date.now();
const islandId = arg("island", "thimble");
const results = runSerial(makeJobs(players, BOT_STYLES, seed), {}, (job) => playOne(job.seed, job.style as BotStyle, islandId));
const report = summarize(results, {
  title: `Ripple pacing: ${islandId}`,
  unit: "min at 1×",
  ticksToUnit: ticksToMinutes,
  milestones: MILESTONES,
  metrics: METRICS,
  settings: { players, seed },
  sampleUnit: "years",
  sampleStep: 10,
});
console.info(renderText(report));
const out = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "report.html"), renderHtml(report));
console.info(`\n${players} runs in ${((Date.now() - started) / 1000).toFixed(1)} s. Report: tools/balance/out/report.html`);
