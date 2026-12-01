import { describe, expect, it } from "vitest";
import en from "../../src/content/locale/en.json";
import { BALANCE } from "../../src/content/balance";

describe("English locale", () => {
  it("has a string for every threshold", () => {
    for (const t of BALANCE.radiation.thresholds) {
      expect(en).toHaveProperty(`threshold.${t.id}`);
    }
  });

  it("has no empty strings", () => {
    for (const [key, value] of Object.entries(en)) expect(value.trim(), key).not.toBe("");
  });
});
