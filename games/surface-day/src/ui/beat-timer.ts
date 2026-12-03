/**
 * A countdown for scripted beats (story captions, hints) that runs on rendered
 * time: the game loop feeds it each frame's clamped dt. A slow first frame, a
 * stalled frame or a hidden tab therefore never makes a beat expire unseen, and
 * it lasts the same at 60, 144 and 165 Hz.
 */
export class BeatTimer {
  private left = 0;
  private running = false;

  get active(): boolean {
    return this.running;
  }

  start(seconds: number): void {
    this.left = seconds;
    this.running = true;
  }

  stop(): void {
    this.running = false;
  }

  /** Count down by dt seconds. Returns true once, on the frame the beat runs out. */
  advance(dt: number): boolean {
    if (!this.running) return false;
    this.left -= dt;
    if (this.left > 0) return false;
    this.running = false;
    return true;
  }
}
