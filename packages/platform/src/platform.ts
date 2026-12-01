import type { KeyValueStorage } from "./storage";

export type AdType = "midgame" | "rewarded";

/**
 * How an ad request ended. Only `finished` earns a reward.
 * `unavailable` covers no fill, adblock, cooldown, ads disabled and errors:
 * the game should quietly hide the offer, never show an error pop-up.
 */
export type AdOutcome = "finished" | "unavailable";

export interface AdRequestHooks {
  /** The ad is actually playing: mute audio now (not before). */
  readonly onStarted?: () => void;
}

export interface PlatformUser {
  readonly username: string;
}

export interface PlatformSettings {
  readonly muteAudio: boolean;
}

/**
 * Everything a game may ask of the host portal. Games only ever talk to this
 * interface; the CrazyGames SDK is called from `CrazyGamesPlatform` alone.
 */
export interface Platform {
  /** `crazygames` (real SDK on the portal), `crazygames-local` (real SDK on localhost) or `mock`. */
  readonly kind: "crazygames" | "crazygames-local" | "mock";
  /** Key-value storage for saves (SDK data module on CrazyGames, localStorage otherwise). */
  readonly storage: KeyValueStorage;
  /** The player's locale, e.g. "en-US", if the platform knows it. */
  readonly locale: string | undefined;
  readonly settings: PlatformSettings;

  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  /** Celebration effect for special moments. Use sparingly. */
  happytime(): void;

  requestAd(type: AdType, hooks?: AdRequestHooks): Promise<AdOutcome>;
  hasAdblock(): Promise<boolean>;

  /** Returns an unsubscribe function. */
  onSettingsChange(listener: (settings: PlatformSettings) => void): () => void;
  getUser(): Promise<PlatformUser | null>;
}
