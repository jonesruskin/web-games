import type { AdOutcome, AdType, Platform } from "./platform";

export interface AdsManagerOptions {
  readonly platform: Platform;
  /** Minimum time between the end of one ad and the start of the next ("never back-to-back"). */
  readonly minGapMs: number;
  /**
   * No ad the player didn't ask for during this long after the session starts.
   * Rewarded ads are always player-initiated, so they are allowed.
   */
  readonly noUnaskedAdsBeforeMs: number;
  /** Pause the simulation (called when an ad is requested). */
  readonly pauseGame: () => void;
  /** Resume the simulation (called when the ad ends, however it ends). */
  readonly resumeGame: () => void;
  /** Mute audio (called only once the ad has actually started). */
  readonly muteAudio: () => void;
  readonly unmuteAudio: () => void;
  /** Milliseconds, monotonic. Defaults to `performance.now()`. */
  readonly now?: () => number;
}

export type AdRefusal = "busy" | "too-soon-after-last-ad" | "too-early-in-session";

/**
 * Applies the studio's ad rules on top of the platform:
 * - one ad at a time, never back-to-back;
 * - no unasked-for (midgame) ad early in the session;
 * - pause on request, mute only on start, resume and unmute when it ends;
 * - a reward only when the ad finished (never on error or adblock).
 */
export class AdsManager {
  private readonly o: AdsManagerOptions;
  private readonly now: () => number;
  private readonly sessionStart: number;
  private lastAdEndedAt = Number.NEGATIVE_INFINITY;
  private busy = false;

  constructor(options: AdsManagerOptions) {
    this.o = options;
    this.now = options.now ?? (() => performance.now());
    this.sessionStart = this.now();
  }

  get isShowingAd(): boolean {
    return this.busy;
  }

  /** Why an ad of this type can't be shown right now, or null if it can. */
  refusal(type: AdType): AdRefusal | null {
    if (this.busy) return "busy";
    const t = this.now();
    if (t - this.lastAdEndedAt < this.o.minGapMs) return "too-soon-after-last-ad";
    if (type === "midgame" && t - this.sessionStart < this.o.noUnaskedAdsBeforeMs) return "too-early-in-session";
    return null;
  }

  canShow(type: AdType): boolean {
    return this.refusal(type) === null;
  }

  /** Player tapped an offer. Resolves true only if they earned the reward. */
  async showRewarded(): Promise<boolean> {
    return (await this.show("rewarded")) === "finished";
  }

  /** A natural pause (e.g. a level end). Resolves true if an ad played to the end. */
  async showMidgame(): Promise<boolean> {
    return (await this.show("midgame")) === "finished";
  }

  private async show(type: AdType): Promise<AdOutcome | "refused"> {
    if (!this.canShow(type)) return "refused";
    this.busy = true;
    let muted = false;
    this.o.pauseGame();
    this.o.platform.gameplayStop();
    try {
      return await this.o.platform.requestAd(type, {
        onStarted: () => {
          muted = true;
          this.o.muteAudio();
        },
      });
    } catch {
      return "unavailable";
    } finally {
      if (muted) this.o.unmuteAudio();
      this.lastAdEndedAt = this.now();
      this.busy = false;
      this.o.platform.gameplayStart();
      this.o.resumeGame();
    }
  }
}
