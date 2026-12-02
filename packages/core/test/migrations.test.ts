import { describe, expect, it } from "vitest";
import { SaveMigrationError, createMigrator } from "../src/migrations";

interface V3 {
  name: string;
  coins: number;
  tags: string[];
}

const isV3 = (d: unknown): d is V3 =>
  typeof d === "object" &&
  d !== null &&
  typeof (d as V3).name === "string" &&
  typeof (d as V3).coins === "number" &&
  Array.isArray((d as V3).tags);

const migrator = createMigrator<V3>({
  currentVersion: 3,
  migrations: {
    // v1 { player, gold } -> v2 { name, coins }
    2: (d) => {
      const v1 = d as { player: string; gold: number };
      return { name: v1.player, coins: v1.gold };
    },
    // v2 -> v3 adds tags
    3: (d) => ({ ...(d as object), tags: [] }),
  },
  validate: isV3,
});

describe("createMigrator", () => {
  it("wraps data at the current version", () => {
    expect(migrator.wrap({ name: "a", coins: 1, tags: [] }, 1000)).toEqual({
      version: 3,
      savedAt: 1000,
      data: { name: "a", coins: 1, tags: [] },
    });
  });

  it("upgrades a v1 save through every step", () => {
    const out = migrator.migrate({ version: 1, savedAt: 5, data: { player: "Mira", gold: 60 } });
    expect(out).toEqual({ version: 3, savedAt: 5, data: { name: "Mira", coins: 60, tags: [] } });
  });

  it("upgrades a v2 save with only the remaining step", () => {
    const out = migrator.migrate({ version: 2, savedAt: 5, data: { name: "Joss", coins: 3 } });
    expect(out.data).toEqual({ name: "Joss", coins: 3, tags: [] });
  });

  it("passes current-version saves straight through", () => {
    const env = migrator.wrap({ name: "Ana", coins: 9, tags: ["x"] }, 7);
    expect(migrator.migrate(JSON.parse(JSON.stringify(env)))).toEqual(env);
  });

  it("refuses saves from a newer build", () => {
    expect(() => migrator.migrate({ version: 4, savedAt: 0, data: {} })).toThrow(/newer than this build/);
  });

  it("refuses things that are not envelopes, and bad versions", () => {
    expect(() => migrator.migrate(null)).toThrow(SaveMigrationError);
    expect(() => migrator.migrate("hello")).toThrow(SaveMigrationError);
    expect(() => migrator.migrate({ version: 1.5, savedAt: 0, data: {} })).toThrow(SaveMigrationError);
    expect(() => migrator.migrate({ version: 0, savedAt: 0, data: {} })).toThrow(SaveMigrationError);
  });

  it("refuses data that fails validation after migrating", () => {
    expect(() => migrator.migrate({ version: 3, savedAt: 0, data: { name: 1 } })).toThrow(/validation/);
  });

  it("refuses to build a migrator with a missing step", () => {
    expect(() =>
      createMigrator({ currentVersion: 3, migrations: { 2: (d) => d }, validate: (_d): _d is unknown => true }),
    ).toThrow(/Missing save migration to version 3/);
    expect(() => createMigrator({ currentVersion: 0, migrations: {}, validate: (_d): _d is unknown => true })).toThrow(
      RangeError,
    );
  });
});
