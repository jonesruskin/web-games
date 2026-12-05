import { describe, expect, it } from "vitest";
import { CrazyGamesPlatform } from "../src/crazygames";
import { MockPlatform } from "../src/mock";
import type { CrazyGamesSdk } from "../src/sdk-types";
import { MemoryStorage } from "../src/storage";
import { fakeSdk } from "./fake-sdk";

function withRoomData(sdk: CrazyGamesSdk, calls: string[], joined: Set<(p: Readonly<Record<string, string>>) => void>): CrazyGamesSdk {
  return {
    ...sdk,
    game: {
      ...sdk.game,
      settings: sdk.game.settings,
      isInstantMultiplayer: true,
      inviteParams: { room: "eu-abc" },
      updateRoom: (info) => calls.push(`updateRoom:${JSON.stringify(info)}`),
      leftRoom: () => calls.push("leftRoom"),
      addJoinRoomListener: (l) => joined.add(l),
      removeJoinRoomListener: (l) => joined.delete(l),
    },
  };
}

describe("room data", () => {
  it("forwards room data to the SDK and reads instant multiplayer and invite params", () => {
    const f = fakeSdk();
    const joined = new Set<(p: Readonly<Record<string, string>>) => void>();
    const p = new CrazyGamesPlatform(withRoomData(f.sdk, f.calls, joined), new MemoryStorage());
    expect(p.isInstantMultiplayer).toBe(true);
    expect(p.inviteParams).toEqual({ room: "eu-abc" });
    p.updateRoom({ roomId: "eu-abc", isJoinable: true, inviteParams: { room: "eu-abc" } });
    p.leftRoom();
    expect(f.calls).toEqual(['updateRoom:{"roomId":"eu-abc","isJoinable":true,"inviteParams":{"room":"eu-abc"}}', "leftRoom"]);
    const got: unknown[] = [];
    const off = p.onJoinRoom((params) => got.push(params));
    for (const l of joined) l({ room: "eu-xyz" });
    expect(got).toEqual([{ room: "eu-xyz" }]);
    off();
    expect(joined.size).toBe(0);
  });

  it("never crashes on an SDK without room data", () => {
    const p = new CrazyGamesPlatform(fakeSdk().sdk, new MemoryStorage());
    expect(p.isInstantMultiplayer).toBe(false);
    expect(p.inviteParams).toBeNull();
    expect(() => p.updateRoom({ roomId: "x" })).not.toThrow();
    expect(() => p.leftRoom()).not.toThrow();
    expect(() => p.onJoinRoom(() => {})()).not.toThrow();
  });

  it("the mock records room data and can simulate a join", () => {
    const m = new MockPlatform({ inviteParams: { room: "r1" }, instantMultiplayer: true });
    expect(m.inviteParams).toEqual({ room: "r1" });
    m.updateRoom({ roomId: "r1" });
    m.updateRoom({ isJoinable: false });
    expect(m.room).toEqual({ roomId: "r1", isJoinable: false });
    let joined: unknown = null;
    m.onJoinRoom((params) => (joined = params));
    m.simulateJoinRoom({ room: "r2" });
    expect(joined).toEqual({ room: "r2" });
  });
});
