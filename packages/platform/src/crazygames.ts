import type { AdOutcome, AdRequestHooks, AdType, InviteParams, Platform, PlatformSettings, PlatformUser, RoomInfo } from "./platform";
import type { CrazyGamesSdk, CrazyGamesSettings } from "./sdk-types";
import type { KeyValueStorage } from "./storage";

/**
 * Saves go to the SDK data module (cloud saves for logged-in players, localStorage
 * for guests). If the module is disabled or over its 1 MB limit, fall back to the
 * given storage so progress is never thrown away.
 */
class SdkDataStorage implements KeyValueStorage {
  private failed = false;
  constructor(
    private readonly sdk: CrazyGamesSdk,
    private readonly fallback: KeyValueStorage,
  ) {}

  private warnOnce(error: unknown): void {
    if (!this.failed) console.warn("[platform] SDK data module failed; using local storage", error);
    this.failed = true;
  }

  getItem(key: string): string | null {
    if (!this.failed) {
      try {
        return this.sdk.data.getItem(key);
      } catch (error) {
        this.warnOnce(error);
      }
    }
    return this.fallback.getItem(key);
  }

  setItem(key: string, value: string): void {
    if (!this.failed) {
      try {
        this.sdk.data.setItem(key, value);
        return;
      } catch (error) {
        this.warnOnce(error);
      }
    }
    this.fallback.setItem(key, value);
  }

  removeItem(key: string): void {
    try {
      this.sdk.data.removeItem(key);
    } catch (error) {
      this.warnOnce(error);
    }
    this.fallback.removeItem(key);
  }
}

/** Never let a platform call crash the game. */
function safely(label: string, fn: () => void): void {
  try {
    fn();
  } catch (error) {
    console.warn(`[platform] ${label} failed`, error);
  }
}

/** The only place in the studio that calls the CrazyGames SDK. `sdk.init()` must already have resolved. */
export class CrazyGamesPlatform implements Platform {
  readonly kind: "crazygames" | "crazygames-local";
  readonly storage: KeyValueStorage;

  constructor(
    private readonly sdk: CrazyGamesSdk,
    fallbackStorage: KeyValueStorage,
  ) {
    this.kind = sdk.environment === "crazygames" ? "crazygames" : "crazygames-local";
    this.storage = new SdkDataStorage(sdk, fallbackStorage);
  }

  get locale(): string | undefined {
    try {
      return this.sdk.user.systemInfo.locale || undefined;
    } catch {
      return undefined;
    }
  }

  get settings(): PlatformSettings {
    try {
      return { muteAudio: Boolean(this.sdk.game.settings.muteAudio) };
    } catch {
      return { muteAudio: false };
    }
  }

  loadingStart(): void {
    safely("loadingStart", () => this.sdk.game.loadingStart());
  }
  loadingStop(): void {
    safely("loadingStop", () => this.sdk.game.loadingStop());
  }
  gameplayStart(): void {
    safely("gameplayStart", () => this.sdk.game.gameplayStart());
  }
  gameplayStop(): void {
    safely("gameplayStop", () => this.sdk.game.gameplayStop());
  }
  happytime(): void {
    safely("happytime", () => this.sdk.game.happytime());
  }

  requestAd(type: AdType, hooks: AdRequestHooks = {}): Promise<AdOutcome> {
    return new Promise<AdOutcome>((resolve) => {
      let settled = false;
      const settle = (outcome: AdOutcome) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };
      try {
        this.sdk.ad.requestAd(type, {
          adStarted: () => hooks.onStarted?.(),
          adFinished: () => settle("finished"),
          adError: (error) => {
            console.info(`[platform] ${type} ad unavailable: ${error.code}`);
            settle("unavailable");
          },
        });
      } catch (error) {
        console.warn("[platform] requestAd failed", error);
        settle("unavailable");
      }
    });
  }

  async hasAdblock(): Promise<boolean> {
    try {
      return await this.sdk.ad.hasAdblock();
    } catch {
      return false;
    }
  }

  get isInstantMultiplayer(): boolean {
    try {
      return this.sdk.game.isInstantMultiplayer === true;
    } catch {
      return false;
    }
  }

  get inviteParams(): InviteParams | null {
    try {
      return this.sdk.game.inviteParams ?? null;
    } catch {
      return null;
    }
  }

  updateRoom(info: RoomInfo): void {
    safely("updateRoom", () => this.sdk.game.updateRoom?.(info));
  }

  leftRoom(): void {
    safely("leftRoom", () => this.sdk.game.leftRoom?.());
  }

  onJoinRoom(listener: (params: InviteParams) => void): () => void {
    const wrapped = (p: InviteParams) => listener(p ?? {});
    safely("addJoinRoomListener", () => this.sdk.game.addJoinRoomListener?.(wrapped));
    return () => safely("removeJoinRoomListener", () => this.sdk.game.removeJoinRoomListener?.(wrapped));
  }

  onSettingsChange(listener: (settings: PlatformSettings) => void): () => void {
    const wrapped = (s: CrazyGamesSettings) => listener({ muteAudio: Boolean(s.muteAudio) });
    safely("addSettingsChangeListener", () => this.sdk.game.addSettingsChangeListener(wrapped));
    return () => safely("removeSettingsChangeListener", () => this.sdk.game.removeSettingsChangeListener(wrapped));
  }

  async getUser(): Promise<PlatformUser | null> {
    try {
      if (!this.sdk.user.isUserAccountAvailable) return null;
      const user = await this.sdk.user.getUser();
      return user ? { username: user.username } : null;
    } catch {
      return null;
    }
  }
}
