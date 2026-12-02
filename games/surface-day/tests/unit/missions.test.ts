import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import en from "../../src/content/locale/en.json";
import { activeMissions, missionProgress } from "../../src/sim/missions";
import { fresh, roomOf } from "./helpers";

describe("missions (GDD Section 23)", () => {
  it("shows the first two missions, and the first one is a 3-tap tutorial", () => {
    const { s } = fresh();
    const active = activeMissions(s);
    expect(active.map((m) => m.id)).toEqual(["m01", "m02"]);
    expect(active[0]?.kind).toBe("rushes");
  });

  it("can't be claimed before it's done; pays its reward when it is", () => {
    const { sim, s } = fresh();
    expect(sim.command({ type: "claim", mission: "m01" })).toEqual({ ok: false, reason: "notDone" });
    for (let i = 0; i < 3; i++) sim.command({ type: "rush", room: roomOf(s, "hydroponics").id });
    const scrap = s.resources.scrap;
    expect(sim.command({ type: "claim", mission: "m01" }).ok).toBe(true);
    expect(s.resources.scrap).toBe(scrap + 15);
    expect(activeMissions(s).map((m) => m.id)).toEqual(["m02", "m03"]);
    expect(sim.command({ type: "claim", mission: "m01" })).toEqual({ ok: false, reason: "notActive" });
  });

  it("measures progress from the shelter's state", () => {
    const { s } = fresh();
    const quarters = BALANCE.missions.find((m) => m.kind === "rooms:quarters")!;
    expect(missionProgress(s, quarters)).toBe(1);
    const floors = BALANCE.missions.find((m) => m.kind === "floors")!;
    expect(missionProgress(s, floors)).toBe(2);
  });

  it("has unique ids, positive targets and a description for every kind", () => {
    const ids = BALANCE.missions.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of BALANCE.missions) {
      expect(m.target).toBeGreaterThan(0);
      const kind = m.kind.split(":")[0]!;
      expect(en, m.kind).toHaveProperty([`mission.${kind}`]);
    }
  });
});
