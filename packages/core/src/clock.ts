/**
 * Fixed-step clock.
 *
 * Turns variable frame times (60, 144, 165 Hz, or irregular) into a whole number of
 * fixed simulation steps, so the simulation behaves the same at every refresh rate.
 * The renderer can use `alpha` to interpolate between the last two steps.
 */
export interface FixedStepClockOptions {
  /** Simulation steps per second (e.g. 10). */
  readonly stepsPerSecond: number;
  /**
   * Longest frame time, in seconds, that is turned into steps. Longer frames
   * (a frozen or hidden tab) are clamped, so the simulation never bursts through
   * hundreds of catch-up steps in one frame.
   */
  readonly maxFrameSeconds: number;
}

export class FixedStepClock {
  readonly stepSeconds: number;
  private readonly maxFrameSeconds: number;
  private accumulator = 0;
  private stepCount = 0;
  private paused = false;

  constructor(options: FixedStepClockOptions) {
    if (!(options.stepsPerSecond > 0)) throw new RangeError("stepsPerSecond must be > 0");
    if (!(options.maxFrameSeconds > 0)) throw new RangeError("maxFrameSeconds must be > 0");
    this.stepSeconds = 1 / options.stepsPerSecond;
    this.maxFrameSeconds = options.maxFrameSeconds;
  }

  /** Total fixed steps run since construction (or the last `reset`). */
  get steps(): number {
    return this.stepCount;
  }

  /** How far (0..1) real time has moved past the last step, for render interpolation. */
  get alpha(): number {
    return this.accumulator / this.stepSeconds;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** While paused, `advance` runs no steps and discards elapsed time. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.accumulator = 0;
  }

  /**
   * Feed one frame's elapsed real time. Calls `step` once per whole fixed step
   * and returns how many steps ran.
   */
  advance(frameSeconds: number, step: () => void): number {
    if (this.paused || !(frameSeconds > 0)) return 0;
    this.accumulator += Math.min(frameSeconds, this.maxFrameSeconds);
    let ran = 0;
    // Small epsilon so 0.1 accumulated from float frame times still counts as one step.
    const epsilon = this.stepSeconds * 1e-9;
    while (this.accumulator + epsilon >= this.stepSeconds) {
      this.accumulator -= this.stepSeconds;
      if (this.accumulator < 0) this.accumulator = 0;
      this.stepCount++;
      ran++;
      step();
    }
    return ran;
  }

  reset(): void {
    this.accumulator = 0;
    this.stepCount = 0;
  }
}
