import { describe, expect, it, vi } from "vitest";
import { CrazyGamesPlatform } from "../src/crazygames";
import { MemoryStorage } from "../src/storage";
import { fakeSdk } from "./fake-sdk";

describe("CrazyGamesPlatform", () => {
  it("forwards game events to the SDK", () => {
    const f = fakeSdk();
    const p = new CrazyGamesPlatform(f.sdk, new MemoryStorage());
    p.loadingStart();
    p.loadingStop();
    p.gameplayStart();
    p.gameplayStop();
    p.happytime();
    expect(f.calls).toEqual(["loadingStart", "loadingStop", "gameplayStart", "gameplayStop", "happytime"]);
    expect(p.kind).toBe("crazygames");
  });

  it("reports local mode separately", () => {
    expect(new CrazyGamesPlatform(fakeSdk({ environment: "local" }).sdk, new MemoryStorage()).kind).toBe(
      "crazygames-local",
    );
  });

  it("reads the locale from systemInfo", () => {
    expect(new CrazyGamesPlatform(fakeSdk().sdk, new MemoryStorage()).locale).toBe("fr-FR");
  });

  it("resolves 'finished' and fires onStarted for a completed ad", async () => {
    const p = new CrazyGamesPlatform(fakeSdk().sdk, new MemoryStorage());
    const onStarted = vi.fn();
    await expect(p.requestAd("rewarded", { onStarted })).resolves.toBe("finished");
    expect(onStarted).toHaveBeenCalledOnce();
  });

  it("resolves 'unavailable' on adError (adblock, unfilled, cooldown…) and on exceptions", async () => {
    for (const code of ["adblock", "unfilled", "adCooldown", "adsDisabled", "other"]) {
      const p = new CrazyGamesPlatform(fakeSdk({ ad: { error: code } }).sdk, new MemoryStorage());
      await expect(p.requestAd("midgame")).resolves.toBe("unavailable");
    }
    const p = new CrazyGamesPlatform(fakeSdk({ ad: "throw" }).sdk, new MemoryStorage());
    await expect(p.requestAd("rewarded")).resolves.toBe("unavailable");
  });

  it("stores saves in the SDK data module", () => {
    const f = fakeSdk();
    const local = new MemoryStorage();
    const p = new CrazyGamesPlatform(f.sdk, local);
    p.storage.setItem("k", "v");
    expect(f.data.getItem("k")).toBe("v");
    expect(local.getItem("k")).toBeNull();
    expect(p.storage.getItem("k")).toBe("v");
  });

  it("falls back to local storage if the data module is disabled", () => {
    const f = fakeSdk({ dataThrows: true });
    const local = new MemoryStorage();
    const p = new CrazyGamesPlatform(f.sdk, local);
    p.storage.setItem("k", "v");
    expect(local.getItem("k")).toBe("v");
    expect(p.storage.getItem("k")).toBe("v");
  });

  it("passes settings changes (muteAudio) through and can unsubscribe", () => {
    const f = fakeSdk();
    const p = new CrazyGamesPlatform(f.sdk, new MemoryStorage());
    const seen: boolean[] = [];
    const off = p.onSettingsChange((s) => seen.push(s.muteAudio));
    f.changeSettings({ muteAudio: true, disableChat: false });
    off();
    f.changeSettings({ muteAudio: false, disableChat: false });
    expect(seen).toEqual([true]);
    expect(p.settings.muteAudio).toBe(false);
  });

  it("returns the user and adblock status", async () => {
    const p = new CrazyGamesPlatform(fakeSdk().sdk, new MemoryStorage());
    await expect(p.getUser()).resolves.toEqual({ username: "player1" });
    await expect(p.hasAdblock()).resolves.toBe(true);
  });
});
