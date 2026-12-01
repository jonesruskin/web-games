import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdsManager } from "../src/ads";
import { MockPlatform } from "../src/mock";

const MIN = 60_000;

function setup(adOutcome: "finished" | "unavailable" = "finished") {
  let now = 0;
  const platform = new MockPlatform({ adOutcome, adDurationMs: 0 });
  const log: string[] = [];
  const ads = new AdsManager({
    platform,
    minGapMs: 3 * MIN,
    noUnaskedAdsBeforeMs: 3 * MIN,
    pauseGame: () => log.push("pause"),
    resumeGame: () => log.push("resume"),
    muteAudio: () => log.push("mute"),
    unmuteAudio: () => log.push("unmute"),
    now: () => now,
  });
  return {
    ads,
    platform,
    log,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe("AdsManager", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("allows a player-requested rewarded ad in the first minutes", async () => {
    const s = setup();
    expect(s.ads.canShow("rewarded")).toBe(true);
    await expect(s.ads.showRewarded()).resolves.toBe(true);
    expect(s.log).toEqual(["pause", "mute", "unmute", "resume"]);
  });

  it("refuses a midgame ad in the first 3 minutes", async () => {
    const s = setup();
    expect(s.ads.refusal("midgame")).toBe("too-early-in-session");
    await expect(s.ads.showMidgame()).resolves.toBe(false);
    expect(s.platform.calls.some((c) => c.name === "requestAd")).toBe(false);
    s.advance(3 * MIN);
    expect(s.ads.canShow("midgame")).toBe(true);
  });

  it("never shows ads back-to-back", async () => {
    const s = setup();
    await s.ads.showRewarded();
    expect(s.ads.refusal("rewarded")).toBe("too-soon-after-last-ad");
    await expect(s.ads.showRewarded()).resolves.toBe(false);
    s.advance(3 * MIN - 1);
    expect(s.ads.canShow("rewarded")).toBe(false);
    s.advance(1);
    expect(s.ads.canShow("rewarded")).toBe(true);
  });

  it("refuses a second ad while one is playing", async () => {
    const s = setup();
    const first = s.ads.showRewarded();
    expect(s.ads.isShowingAd).toBe(true);
    expect(s.ads.refusal("rewarded")).toBe("busy");
    await first;
    expect(s.ads.isShowingAd).toBe(false);
  });

  it("gives no reward and does not mute when the ad is unavailable, but still resumes", async () => {
    const s = setup("unavailable");
    await expect(s.ads.showRewarded()).resolves.toBe(false);
    expect(s.log).toEqual(["pause", "resume"]);
  });

  it("stops and restarts gameplay events around the ad", async () => {
    const s = setup();
    await s.ads.showRewarded();
    const names = s.platform.calls.map((c) => c.name);
    expect(names).toEqual(["gameplayStop", "requestAd", "gameplayStart"]);
  });
});
