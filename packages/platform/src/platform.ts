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

/** Room data for multiplayer games (CrazyGames Join/Invite). Any combination of fields may be sent. */
export interface RoomInfo {
  /** Unique across regions, e.g. "eu-1a2b3c". */
  readonly roomId?: string;
  readonly isJoinable?: boolean;
  /** Passed to friends who join through CrazyGames. */
  readonly inviteParams?: Readonly<Record<string, string>>;
}

export type InviteParams = Readonly<Record<string, string>>;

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

  /** True when the portal launched the game for instant multiplayer (go straight into a room). */
  readonly isInstantMultiplayer: boolean;
  /** Invite parameters if the game was opened from an invite, else null. */
  readonly inviteParams: InviteParams | null;
  /** Tell the portal which room the player is in, and whether friends can join it. */
  updateRoom(info: RoomInfo): void;
  /** The player left their room. */
  leftRoom(): void;
  /** A friend's invite was accepted while the game is running. Returns an unsubscribe function. */
  onJoinRoom(listener: (params: InviteParams) => void): () => void;

  /** Returns an unsubscribe function. */
  onSettingsChange(listener: (settings: PlatformSettings) => void): () => void;
  getUser(): Promise<PlatformUser | null>;
}
