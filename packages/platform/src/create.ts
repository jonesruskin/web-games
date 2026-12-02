import { CrazyGamesPlatform } from "./crazygames";
import { MockPlatform } from "./mock";
import type { Platform } from "./platform";
import type { CrazyGamesGlobal, CrazyGamesSdk } from "./sdk-types";
import { CRAZYGAMES_SDK_URL } from "./sdk-types";
import type { KeyValueStorage } from "./storage";
import { browserStorage } from "./storage";

export interface CreatePlatformOptions {
  /** `mock` or `crazygames` forces a choice (e.g. from a `?platform=` query param). */
  readonly force?: string | null;
  /** Defaults to `location.hostname` / `location.protocol`. */
  readonly hostname?: string;
  readonly protocol?: string;
  /** Give up on the SDK script after this long and use the mock. */
  readonly scriptTimeoutMs: number;
  readonly storage?: KeyValueStorage;
  /** Locale for the mock (defaults to `navigator.language`). */
  readonly mockLocale?: string;
  /** For tests: replaces script loading. */
  readonly loadSdk?: (timeoutMs: number) => Promise<CrazyGamesSdk>;
}

/** Hosts where we never try the real SDK: dev machines, LAN testing on a phone, file://. */
export function isLocalHost(hostname: string, protocol: string): boolean {
  if (protocol === "file:") return true;
  const h = hostname.toLowerCase();
  return (
    h === "" ||
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    h === "::1" ||
    h.endsWith(".local") ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

/** Inject the CrazyGames SDK script and wait for `window.CrazyGames.SDK`. */
export function loadCrazyGamesSdk(timeoutMs: number): Promise<CrazyGamesSdk> {
  return new Promise((resolve, reject) => {
    const existing = (globalThis as { CrazyGames?: CrazyGamesGlobal }).CrazyGames;
    if (existing?.SDK) {
      resolve(existing.SDK);
      return;
    }
    const script = document.createElement("script");
    script.src = CRAZYGAMES_SDK_URL;
    script.async = true;
    const timer = setTimeout(() => reject(new Error("CrazyGames SDK load timed out")), timeoutMs);
    script.onload = () => {
      clearTimeout(timer);
      const sdk = (globalThis as { CrazyGames?: CrazyGamesGlobal }).CrazyGames?.SDK;
      if (sdk) resolve(sdk);
      else reject(new Error("CrazyGames SDK loaded but window.CrazyGames.SDK is missing"));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error("CrazyGames SDK failed to load"));
    };
    document.head.appendChild(script);
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

/**
 * Pick the platform for this page:
 * - `force: "mock"`, or a local host / file:// → MockPlatform (no network).
 * - otherwise load and init the CrazyGames SDK; if it fails or reports
 *   `disabled` (not a CrazyGames domain) → MockPlatform.
 * - `force: "crazygames"` tries the SDK even on localhost (its local mode shows test overlays).
 */
export async function createPlatform(options: CreatePlatformOptions): Promise<Platform> {
  const storage = options.storage ?? browserStorage();
  const hostname = options.hostname ?? globalThis.location?.hostname ?? "";
  const protocol = options.protocol ?? globalThis.location?.protocol ?? "";
  const mock = () =>
    new MockPlatform({
      storage,
      locale: options.mockLocale ?? globalThis.navigator?.language,
      verbose: true,
    });

  if (options.force === "mock") return mock();
  if (options.force !== "crazygames" && isLocalHost(hostname, protocol)) return mock();

  try {
    const load = options.loadSdk ?? loadCrazyGamesSdk;
    const sdk = await load(options.scriptTimeoutMs);
    await withTimeout(sdk.init(), options.scriptTimeoutMs, "CrazyGames SDK init");
    if (sdk.environment === "disabled") {
      console.info("[platform] CrazyGames SDK is disabled on this domain; using the mock");
      return mock();
    }
    return new CrazyGamesPlatform(sdk, storage);
  } catch (error) {
    console.warn("[platform] CrazyGames SDK unavailable; using the mock", error);
    return mock();
  }
}
