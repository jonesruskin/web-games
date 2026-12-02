/**
 * @studio/balance-kit — headless balancing harnesses for any game whose simulation
 * can be stepped without a browser. Contains no game names, rules or numbers.
 */
export { playPlayer, type Bot, type HeadlessSim, type PlayerResult, type PlayerSpec, type Probe } from "./player";
export { makeJobs, runParallel, runSerial, seedFor, serveWorker, type Job, type RunOptions } from "./runner";
export {
  percentiles,
  renderHtml,
  renderText,
  summarize,
  type MilestoneSpec,
  type Percentiles,
  type Report,
  type SummarizeOptions,
} from "./report";
