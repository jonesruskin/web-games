/**
 * Surface Day balancing harness: `pnpm --filter surface-day balance [--players N]
 * [--minutes M] [--workers W] [--seed S]`. Plays the real simulation headless with
 * three bot styles and compares pacing with GDD Section 4.
 */
import { makeJobs, renderHtml, renderText, runParallel, serveWorker, summarize } from "@studio/balance-kit";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TICKS_PER_MINUTE } from "../../src/sim/units";
import { STYLES, type Style } from "./bots";
import { METRICS, MILESTONES, playOne, type PlayOptions } from "./play";

const isWorker = serveWorker<PlayOptions>((job, o) => playOne(job.seed, job.style as Style, o));

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

async function main(): Promise<void> {
  const players = Number(arg("players", "10000"));
  const minutes = Number(arg("minutes", "90"));
  const seed = arg("seed", "surface-day-m1");
  const workers = arg("workers", "") ? Number(arg("workers", "")) : undefined;
  const here = dirname(fileURLToPath(import.meta.url));
  const out = join(here, "..", "out");

  const started = Date.now();
  let lastPct = -1;
  const results = await runParallel<PlayOptions>({
    jobs: makeJobs(players, STYLES, seed),
    workerScript: new URL(import.meta.url),
    workers,
    options: { minutes },
    onProgress: (done, total) => {
      const pct = Math.floor((done / total) * 10) * 10;
      if (pct !== lastPct) {
        lastPct = pct;
        process.stdout.write(`  ${pct}% (${done}/${total})\n`);
      }
    },
  });
  const report = summarize(results, {
    title: "Surface Day pacing — M1 harness",
    unit: "minutes of active play",
    ticksToUnit: (t) => t / TICKS_PER_MINUTE,
    milestones: MILESTONES,
    metrics: METRICS,
    settings: { minutes, seed, "run time s": Math.round((Date.now() - started) / 1000) },
    sampleUnit: "min",
    sampleStep: 1,
  });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2));
  writeFileSync(join(out, "report.html"), renderHtml(report));
  const text = renderText(report);
  writeFileSync(join(out, "report.txt"), text + "\n");
  console.info("\n" + text + `\n\nWrote ${join(out, "report.html")}`);
}

if (!isWorker) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
