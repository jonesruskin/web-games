import { FixedStepClock } from "@studio/core";
import { BALANCE } from "../content/balance";

/**
 * The fast-forward time-lapse (GDD Section 5). Runs on a fixed step, so it takes the same
 * time and shows the same years at 60, 144 and 165 Hz.
 */
export class Reveal {
  private readonly clock = new FixedStepClock({
    stepsPerSecond: BALANCE.reveal.stepsPerSecond,
    maxFrameSeconds: BALANCE.reveal.maxFrameSeconds,
  });
  private readonly totalSteps: number;

  constructor(
    readonly from: number,
    readonly to: number,
  ) {
    const { startYear, endYear } = BALANCE.time;
    const share = Math.max(0, to - from) / (endYear - startYear);
    const seconds = Math.max(BALANCE.reveal.minSeconds, BALANCE.reveal.seconds * share);
    this.totalSteps = Math.max(1, Math.round(seconds * BALANCE.reveal.stepsPerSecond));
  }

  /** Feed real frame time. */
  advance(frameSeconds: number): void {
    if (this.done) return;
    this.clock.advance(frameSeconds, () => undefined);
  }

  /** 0..1 through the reveal. */
  get progress(): number {
    return Math.min(1, this.clock.steps / this.totalSteps);
  }

  /** The displayed year: eases in and out so the start and the end linger. */
  get year(): number {
    const p = this.progress;
    const eased = p * p * (3 - 2 * p);
    return this.from + (this.to - this.from) * eased;
  }

  get done(): boolean {
    return this.clock.steps >= this.totalSteps;
  }
}
