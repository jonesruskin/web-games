import { describe, expect, it } from "vitest";
import { emptySave, isRippleSave, saveMigrator } from "../../src/platform/save-schema";

describe("save schema", () => {
  it("accepts an empty save and a played one", () => {
    expect(isRippleSave(emptySave())).toBe(true);
    expect(isRippleSave({ current: 2, letters: { "thimble-hale": { nudges: 1, stars: 2 } } })).toBe(true);
  });

  it("rejects broken data", () => {
    for (const bad of [null, 3, { current: -1, letters: {} }, { current: 0, letters: [] }, { current: 0, letters: { a: { nudges: "1", stars: 1 } } }]) {
      expect(isRippleSave(bad)).toBe(false);
    }
  });

  it("is at version 1", () => {
    expect(saveMigrator.currentVersion).toBe(1);
  });
});
