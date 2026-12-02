/**
 * Runs many simulated players in parallel on worker threads. The same script is
 * both the main thread (which hands out work) and the workers (which play).
 */
import { hashSeed } from "@studio/core";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import type { PlayerResult } from "./player";

export interface Job {
  readonly index: number;
  readonly seed: number;
  readonly style: string;
}

/** One player's seed, derived from the run seed so every run is reproducible. */
export function seedFor(runSeed: string | number, index: number): number {
  return hashSeed(`${runSeed}:${index}`);
}

/** Players are split evenly across styles, in a fixed order. */
export function makeJobs(players: number, styles: readonly string[], runSeed: string | number): Job[] {
  if (styles.length === 0) throw new RangeError("need at least one style");
  return Array.from({ length: players }, (_, index) => ({
    index,
    seed: seedFor(runSeed, index),
    style: styles[index % styles.length] as string,
  }));
}

export interface RunOptions<O> {
  readonly jobs: readonly Job[];
  /** Absolute path or file URL of the script that calls `serveWorker` (usually the same script). */
  readonly workerScript: string | URL;
  readonly workers?: number;
  /** Passed to every worker unchanged (e.g. minutes to simulate). */
  readonly options: O;
  readonly onProgress?: (done: number, total: number) => void;
}

/** Run jobs across worker threads; results come back in job order. */
export async function runParallel<O>(o: RunOptions<O>): Promise<PlayerResult[]> {
  const count = Math.max(1, Math.min(o.workers ?? availableParallelism(), o.jobs.length));
  const results: PlayerResult[] = new Array<PlayerResult>(o.jobs.length);
  let next = 0;
  let done = 0;
  const chunk = Math.max(1, Math.min(50, Math.ceil(o.jobs.length / (count * 8))));

  await Promise.all(
    Array.from({ length: count }, () =>
      new Promise<void>((resolve, reject) => {
        const worker = new Worker(o.workerScript, { workerData: { options: o.options } });
        const send = () => {
          if (next >= o.jobs.length) {
            void worker.terminate().then(() => resolve());
            return;
          }
          const batch = o.jobs.slice(next, next + chunk);
          next += batch.length;
          worker.postMessage(batch);
        };
        worker.on("message", (msg: { results: { index: number; result: PlayerResult }[] }) => {
          for (const r of msg.results) results[r.index] = r.result;
          done += msg.results.length;
          o.onProgress?.(done, o.jobs.length);
          send();
        });
        worker.on("error", reject);
        send();
      }),
    ),
  );
  return results;
}

/** Call from the worker side: plays every job it is sent. Returns false on the main thread. */
export function serveWorker<O>(play: (job: Job, options: O) => PlayerResult): boolean {
  if (isMainThread || !parentPort) return false;
  const options = (workerData as { options: O }).options;
  const port = parentPort;
  port.on("message", (batch: Job[]) => {
    port.postMessage({ results: batch.map((job) => ({ index: job.index, result: play(job, options) })) });
  });
  return true;
}

/** Run jobs on this thread (tests, tiny runs). */
export function runSerial<O>(jobs: readonly Job[], options: O, play: (job: Job, options: O) => PlayerResult): PlayerResult[] {
  return jobs.map((j) => play(j, options));
}
