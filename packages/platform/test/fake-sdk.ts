import type { CrazyGamesAdCallbacks, CrazyGamesEnvironment, CrazyGamesSdk, CrazyGamesSettings } from "../src/sdk-types";
import { MemoryStorage } from "../src/storage";

export type AdBehaviour = "finish" | { error: string } | "throw" | "silent";

/** A stand-in for window.CrazyGames.SDK that records calls. */
export function fakeSdk(opts: { environment?: CrazyGamesEnvironment; ad?: AdBehaviour; dataThrows?: boolean } = {}) {
  const calls: string[] = [];
  const data = new MemoryStorage();
  const settingsListeners = new Set<(s: CrazyGamesSettings) => void>();
  let settings: CrazyGamesSettings = { muteAudio: false, disableChat: false };
  const sdk: CrazyGamesSdk = {
    init: () => {
      calls.push("init");
      return Promise.resolve();
    },
    environment: opts.environment ?? "crazygames",
    game: {
      loadingStart: () => calls.push("loadingStart"),
      loadingStop: () => calls.push("loadingStop"),
      gameplayStart: () => calls.push("gameplayStart"),
      gameplayStop: () => calls.push("gameplayStop"),
      happytime: () => calls.push("happytime"),
      get settings() {
        return settings;
      },
      addSettingsChangeListener: (l) => settingsListeners.add(l),
      removeSettingsChangeListener: (l) => settingsListeners.delete(l),
    },
    ad: {
      requestAd: (type, cb: CrazyGamesAdCallbacks) => {
        calls.push(`requestAd:${type}`);
        const b = opts.ad ?? "finish";
        if (b === "throw") throw new Error("boom");
        if (b === "silent") return;
        if (b === "finish") {
          queueMicrotask(() => {
            cb.adStarted?.();
            cb.adFinished?.();
          });
        } else {
          queueMicrotask(() => cb.adError?.({ code: b.error, message: "test" }));
        }
      },
      hasAdblock: () => Promise.resolve(true),
    },
    data: {
      getItem: (k) => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- the real SDK throws plain { code, message } objects
        if (opts.dataThrows) throw { code: "dataModuleDisabled", message: "off" };
        return data.getItem(k);
      },
      setItem: (k, v) => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- the real SDK throws plain { code, message } objects
        if (opts.dataThrows) throw { code: "dataModuleDisabled", message: "off" };
        data.setItem(k, v);
      },
      removeItem: (k) => data.removeItem(k),
      clear: () => {},
    },
    user: {
      isUserAccountAvailable: true,
      systemInfo: {
        countryCode: "FR",
        locale: "fr-FR",
        device: { type: "mobile" },
        os: { name: "iOS", version: "18" },
        browser: { name: "Safari", version: "18" },
        applicationType: "web",
      },
      getUser: () => Promise.resolve({ username: "player1", profilePictureUrl: "" }),
    },
  };
  return {
    sdk,
    calls,
    data,
    changeSettings(s: CrazyGamesSettings) {
      settings = s;
      for (const l of settingsListeners) l(s);
    },
  };
}
