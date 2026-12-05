/**
 * Types for the parts of the CrazyGames HTML5 SDK v3 that we use.
 *
 * Checked against the live docs on 2026-12-01:
 *   https://docs.crazygames.com/sdk/intro/       (script URL, init, environment)
 *   https://docs.crazygames.com/sdk/game/        (loading/gameplay events, happytime, settings)
 *   https://docs.crazygames.com/sdk/video-ads/   (requestAd, callbacks, error codes, hasAdblock)
 *   https://docs.crazygames.com/sdk/data/        (data module: localStorage-like, synchronous)
 *   https://docs.crazygames.com/sdk/user/        (systemInfo.locale, getUser, isUserAccountAvailable)
 *   https://docs.crazygames.com/sdk/game/#room-data (isInstantMultiplayer, inviteParams, updateRoom, leftRoom,
 *                                                  addJoinRoomListener/removeJoinRoomListener), checked 2026-12-05
 * Re-check these before every submission; the SDK changes.
 */

export const CRAZYGAMES_SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

/** `local` on localhost/127.0.0.1, `crazygames` on CrazyGames, `disabled` anywhere else (every call throws). */
export type CrazyGamesEnvironment = "local" | "crazygames" | "disabled";

export type CrazyGamesAdType = "midgame" | "rewarded";

export type CrazyGamesAdErrorCode = "adsDisabled" | "unfilled" | "adblock" | "adCooldown" | "other";

export interface CrazyGamesSdkError {
  readonly code: string;
  readonly message: string;
}

export interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: CrazyGamesSdkError) => void;
}

export interface CrazyGamesSettings {
  readonly muteAudio: boolean;
  readonly disableChat: boolean;
}

export interface CrazyGamesSystemInfo {
  readonly countryCode: string;
  readonly locale: string;
  readonly device: { readonly type: "desktop" | "tablet" | "mobile" };
  readonly os: { readonly name: string; readonly version: string };
  readonly browser: { readonly name: string; readonly version: string };
  readonly applicationType: string;
}

export interface CrazyGamesUser {
  readonly username: string;
  readonly profilePictureUrl: string;
}

export interface CrazyGamesSdk {
  init(): Promise<void>;
  readonly environment: CrazyGamesEnvironment;
  readonly game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    readonly settings: CrazyGamesSettings;
    addSettingsChangeListener(listener: (settings: CrazyGamesSettings) => void): void;
    removeSettingsChangeListener(listener: (settings: CrazyGamesSettings) => void): void;
    /** Room data (multiplayer). Optional so an older SDK without them never crashes a game. */
    readonly isInstantMultiplayer?: boolean;
    readonly inviteParams?: Readonly<Record<string, string>> | null;
    updateRoom?(info: { roomId?: string; isJoinable?: boolean; inviteParams?: Readonly<Record<string, string>> }): void;
    leftRoom?(): void;
    addJoinRoomListener?(listener: (inviteParams: Readonly<Record<string, string>>) => void): void;
    removeJoinRoomListener?(listener: (inviteParams: Readonly<Record<string, string>>) => void): void;
  };
  readonly ad: {
    requestAd(type: CrazyGamesAdType, callbacks: CrazyGamesAdCallbacks): void;
    hasAdblock(): Promise<boolean>;
  };
  readonly data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    clear(): void;
  };
  readonly user: {
    readonly isUserAccountAvailable: boolean;
    readonly systemInfo: CrazyGamesSystemInfo;
    getUser(): Promise<CrazyGamesUser | null>;
  };
}

export interface CrazyGamesGlobal {
  readonly SDK: CrazyGamesSdk;
}
