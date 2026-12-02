import { createMigrator } from "@studio/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveManager, type EventSource } from "../src/save";
import { MemoryStorage } from "../src/storage";

interface Data {
  year: number;
}
const migrator = createMigrator<Data>({
  currentVersion: 2,
  migrations: { 2: (d) => ({ year: (d as { y: number }).y }) },
  validate: (d): d is Data => typeof (d as Data | null)?.year === "number",
});

class FakeTarget implements EventSource {
  visibilityState = "visible";
  private readonly listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, l: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(l);
  }
  removeEventListener(type: string, l: () => void) {
    this.listeners.get(type)?.delete(l);
  }
  fire(type: string) {
    for (const l of this.listeners.get(type) ?? []) l();
  }
}

describe("SaveManager", () => {
  let storage: MemoryStorage;
  let saves: SaveManager<Data>;
  beforeEach(() => {
    storage = new MemoryStorage();
    saves = new SaveManager({ storage, key: "game/save", migrator, clock: () => 1234 });
  });
  afterEach(() => vi.useRealTimers());

  it("reports an empty slot", () => {
    expect(saves.load()).toEqual({ status: "empty" });
  });

  it("round-trips data as a versioned envelope", () => {
    expect(saves.save({ year: 3.5 })).toBe(true);
    expect(JSON.parse(storage.getItem("game/save")!)).toEqual({ version: 2, savedAt: 1234, data: { year: 3.5 } });
    expect(saves.load()).toEqual({ status: "loaded", data: { year: 3.5 }, savedAt: 1234, fromVersion: 2 });
  });

  it("migrates old saves on load", () => {
    storage.setItem("game/save", JSON.stringify({ version: 1, savedAt: 9, data: { y: 7 } }));
    expect(saves.load()).toEqual({ status: "loaded", data: { year: 7 }, savedAt: 9, fromVersion: 1 });
  });

  it("backs up an unreadable save instead of losing it", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    storage.setItem("game/save", "{not json");
    const result = saves.load();
    expect(result.status).toBe("corrupt");
    expect(storage.getItem("game/save.corrupt")).toBe("{not json");
    storage.setItem("game/save", JSON.stringify({ version: 99, savedAt: 0, data: {} }));
    expect(saves.load().status).toBe("corrupt");
    warn.mockRestore();
  });

  it("returns false when storage refuses the write", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const full = new SaveManager<Data>({
      storage: { getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error("quota"); } },
      key: "k",
      migrator,
    });
    expect(full.save({ year: 1 })).toBe(false);
    warn.mockRestore();
  });

  it("autosaves every interval, when the tab is hidden, and on pagehide", () => {
    vi.useFakeTimers();
    const doc = new FakeTarget();
    const win = new FakeTarget();
    let year = 0;
    const spy = vi.spyOn(saves, "save");
    const stop = saves.startAutosave({ intervalMs: 30_000, getData: () => ({ year }), document: doc, window: win });

    year = 1;
    vi.advanceTimersByTime(29_999);
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(spy).toHaveBeenLastCalledWith({ year: 1 });

    year = 2;
    doc.fire("visibilitychange"); // still visible: no save
    expect(spy).toHaveBeenCalledTimes(1);
    doc.visibilityState = "hidden";
    doc.fire("visibilitychange");
    expect(spy).toHaveBeenLastCalledWith({ year: 2 });

    year = 3;
    win.fire("pagehide");
    expect(spy).toHaveBeenLastCalledWith({ year: 3 });
    expect(spy).toHaveBeenCalledTimes(3);

    stop();
    vi.advanceTimersByTime(120_000);
    doc.fire("visibilitychange");
    win.fire("pagehide");
    expect(spy).toHaveBeenCalledTimes(3);
  });
});
