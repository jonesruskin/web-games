import { describe, expect, it, vi } from "vitest";
import { createPlatform, isLocalHost } from "../src/create";
import { MemoryStorage } from "../src/storage";
import { fakeSdk } from "./fake-sdk";

const base = { scriptTimeoutMs: 50, storage: new MemoryStorage(), mockLocale: "en-GB" };

describe("isLocalHost", () => {
  it("treats dev machines, LAN addresses and file:// as local", () => {
    for (const h of ["localhost", "127.0.0.1", "192.168.1.20", "10.0.0.5", "172.20.1.1", "mybox.local", ""]) {
      expect(isLocalHost(h, "http:"), h).toBe(true);
    }
    expect(isLocalHost("anything", "file:")).toBe(true);
    expect(isLocalHost("games.crazygames.com", "https:")).toBe(false);
    expect(isLocalHost("172.40.1.1", "https:")).toBe(false);
  });
});

describe("createPlatform", () => {
  it("uses the mock on localhost without loading the SDK", async () => {
    const loadSdk = vi.fn();
    const p = await createPlatform({ ...base, hostname: "localhost", protocol: "http:", loadSdk });
    expect(p.kind).toBe("mock");
    expect(p.locale).toBe("en-GB");
    expect(loadSdk).not.toHaveBeenCalled();
  });

  it("uses the mock when forced", async () => {
    const loadSdk = vi.fn();
    const p = await createPlatform({ ...base, force: "mock", hostname: "x.crazygames.com", protocol: "https:", loadSdk });
    expect(p.kind).toBe("mock");
    expect(loadSdk).not.toHaveBeenCalled();
  });

  it("uses the real SDK on CrazyGames, after init", async () => {
    const f = fakeSdk({ environment: "crazygames" });
    const p = await createPlatform({
      ...base,
      hostname: "games.crazygames.com",
      protocol: "https:",
      loadSdk: () => Promise.resolve(f.sdk),
    });
    expect(p.kind).toBe("crazygames");
    expect(f.calls[0]).toBe("init");
  });

  it("can force the real SDK on localhost (local mode)", async () => {
    const f = fakeSdk({ environment: "local" });
    const p = await createPlatform({
      ...base,
      force: "crazygames",
      hostname: "localhost",
      protocol: "http:",
      loadSdk: () => Promise.resolve(f.sdk),
    });
    expect(p.kind).toBe("crazygames-local");
  });

  it("falls back to the mock when the SDK is disabled on this domain", async () => {
    const f = fakeSdk({ environment: "disabled" });
    const p = await createPlatform({ ...base, hostname: "example.com", protocol: "https:", loadSdk: () => Promise.resolve(f.sdk) });
    expect(p.kind).toBe("mock");
  });

  it("falls back to the mock when the script fails or init hangs", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failed = await createPlatform({
      ...base,
      hostname: "example.com",
      protocol: "https:",
      loadSdk: () => Promise.reject(new Error("blocked")),
    });
    expect(failed.kind).toBe("mock");

    const f = fakeSdk();
    const hanging = { ...f.sdk, init: () => new Promise<void>(() => {}) };
    const hung = await createPlatform({
      ...base,
      hostname: "example.com",
      protocol: "https:",
      loadSdk: () => Promise.resolve(hanging),
    });
    expect(hung.kind).toBe("mock");
    warn.mockRestore();
  });
});
