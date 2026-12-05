import type { AdOutcome, AdRequestHooks, AdType, InviteParams, Platform, PlatformSettings, PlatformUser, RoomInfo } from "./platform";
import type { KeyValueStorage } from "./storage";
import { MemoryStorage } from "./storage";

export interface MockPlatformOptions {
  readonly storage?: KeyValueStorage;
  readonly locale?: string;
  /** What every ad request returns. Default: `finished`. */
  readonly adOutcome?: AdOutcome;
  /** How long a pretend ad plays, in milliseconds. Default: 1000. */
  readonly adDurationMs?: number;
  readonly muteAudio?: boolean;
  readonly user?: PlatformUser | null;
  /** Log every platform call to the console. Default: false. */
  readonly verbose?: boolean;
  readonly instantMultiplayer?: boolean;
  readonly inviteParams?: InviteParams | null;
}

export type MockCall = { readonly name: string; readonly args: readonly unknown[] };

/** Stands in for the CrazyGames SDK locally: no network, no real ads. */
export class MockPlatform implements Platform {
  readonly kind = "mock" as const;
  readonly storage: KeyValueStorage;
  readonly locale: string | undefined;
  /** Every call made, in order, for tests. */
  readonly calls: MockCall[] = [];
  adOutcome: AdOutcome;
  private readonly adDurationMs: number;
  private readonly verbose: boolean;
  private readonly user: PlatformUser | null;
  private currentSettings: PlatformSettings;
  private readonly listeners = new Set<(s: PlatformSettings) => void>();
  private readonly joinListeners = new Set<(p: InviteParams) => void>();
  readonly isInstantMultiplayer: boolean;
  readonly inviteParams: InviteParams | null;
  /** The last room info sent, for tests. */
  room: RoomInfo | null = null;

  constructor(options: MockPlatformOptions = {}) {
    this.storage = options.storage ?? new MemoryStorage();
    this.locale = options.locale;
    this.adOutcome = options.adOutcome ?? "finished";
    this.adDurationMs = options.adDurationMs ?? 1000;
    this.verbose = options.verbose ?? false;
    this.user = options.user ?? null;
    this.currentSettings = { muteAudio: options.muteAudio ?? false };
    this.isInstantMultiplayer = options.instantMultiplayer ?? false;
    this.inviteParams = options.inviteParams ?? null;
  }

  updateRoom(info: RoomInfo): void {
    this.record("updateRoom", info);
    this.room = { ...this.room, ...info };
  }

  leftRoom(): void {
    this.record("leftRoom");
    this.room = null;
  }

  onJoinRoom(listener: (params: InviteParams) => void): () => void {
    this.joinListeners.add(listener);
    return () => this.joinListeners.delete(listener);
  }

  /** Test helper: pretend a friend's invite was accepted. */
  simulateJoinRoom(params: InviteParams): void {
    for (const l of this.joinListeners) l(params);
  }

  private record(name: string, ...args: unknown[]): void {
    this.calls.push({ name, args });
    if (this.verbose) console.info(`[mock platform] ${name}`, ...args);
  }

  get settings(): PlatformSettings {
    return this.currentSettings;
  }

  loadingStart(): void {
    this.record("loadingStart");
  }
  loadingStop(): void {
    this.record("loadingStop");
  }
  gameplayStart(): void {
    this.record("gameplayStart");
  }
  gameplayStop(): void {
    this.record("gameplayStop");
  }
  happytime(): void {
    this.record("happytime");
  }

  requestAd(type: AdType, hooks: AdRequestHooks = {}): Promise<AdOutcome> {
    this.record("requestAd", type);
    const outcome = this.adOutcome;
    if (outcome !== "finished") return Promise.resolve(outcome);
    return new Promise((resolve) => {
      hooks.onStarted?.();
      setTimeout(() => resolve("finished"), this.adDurationMs);
    });
  }

  hasAdblock(): Promise<boolean> {
    this.record("hasAdblock");
    return Promise.resolve(false);
  }

  onSettingsChange(listener: (settings: PlatformSettings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Test helper: pretend the portal changed its settings. */
  setSettings(settings: PlatformSettings): void {
    this.currentSettings = settings;
    for (const l of this.listeners) l(settings);
  }

  getUser(): Promise<PlatformUser | null> {
    this.record("getUser");
    return Promise.resolve(this.user);
  }
}
