import { describe, expect, it } from "vitest";
import { formatCountdown, formatDose, formatYear } from "../../src/ui/format";
import { gaugePosition } from "../../src/ui/gauge";

describe("formatting", () => {
  it("shows doses as whole numbers above 10 and one decimal below", () => {
    expect(formatDose(738.465, "en")).toBe("738");
    expect(formatDose(10.2, "en")).toBe("10");
    expect(formatDose(7.312, "en")).toBe("7.3");
    expect(formatDose(1000, "en")).toBe("1,000");
  });

  it("shows the year with two decimals", () => {
    expect(formatYear(0.55, "en")).toBe("0.55");
    expect(formatYear(58, "en")).toBe("58.00");
  });

  it("formats countdowns as m:ss, rounding down", () => {
    expect(formatCountdown(40.5)).toBe("0:40");
    expect(formatCountdown(37.5)).toBe("0:37");
    expect(formatCountdown(899.9)).toBe("14:59");
    expect(formatCountdown(3725)).toBe("1:02:05");
    expect(formatCountdown(-3)).toBe("0:00");
  });

  it("maps dose onto the dial on a log scale", () => {
    expect(gaugePosition(1000)).toBe(0);
    expect(gaugePosition(1)).toBe(1);
    expect(gaugePosition(0.01)).toBe(1);
    expect(gaugePosition(5000)).toBe(0);
    expect(gaugePosition(Math.sqrt(1000))).toBeCloseTo(0.5, 10);
  });
});
