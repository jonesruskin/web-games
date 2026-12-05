import { describe, expect, it } from "vitest";
import { BALANCE } from "../../src/content/balance";
import type { ServerText, Snapshot } from "../../src/net/protocol";
import { MSG_SNAPSHOT, Reader, decodeInput, decodeSnapshot, dqPos, encodeInput, parseClientText, qPos, sanitizeName } from "../../src/net/protocol";
import { Room } from "../../src/net/room";
import { LocalTransport } from "../../src/net/transport";

function client(room: Room, name = "Tester") {
  const texts: ServerText[] = [];
  const snaps: Snapshot[] = [];
  const id = room.join(
    {
      send: (d) => {
        if (typeof d === "string") texts.push(JSON.parse(d) as ServerText);
        else {
          const r = new Reader(d);
          expect(r.u8()).toBe(MSG_SNAPSHOT);
          snaps.push(decodeSnapshot(r));
          expect(r.remaining).toBe(0);
        }
      },
    },
    name,
    800,
    450,
  );
  return { id, texts, snaps };
}

describe("protocol", () => {
  it("round-trips inputs", () => {
    const buf = encodeInput({ seq: 70000, mx: 0.5, my: -1, aim: 2, fire: true, ability: false });
    const r = new Reader(buf);
    r.u8();
    const i = decodeInput(r);
    expect(i.seq).toBe(70000 & 0xffff);
    expect(i.mx).toBeCloseTo(0.5, 1);
    expect(i.my).toBe(-1);
    expect(i.aim).toBeCloseTo(2, 3);
    expect(i.fire).toBe(true);
    expect(i.ability).toBe(false);
  });

  it("quantises positions to within 0.1 units", () => {
    for (const v of [-3000, -1234.5, 0, 2999.9]) expect(Math.abs(dqPos(qPos(v)) - v)).toBeLessThan(0.1);
  });

  it("rejects malformed client messages and cleans names", () => {
    expect(parseClientText("nope")).toBeNull();
    expect(parseClientText('{"t":"cmd","cmd":{"type":"refold","form":"rocket"}}')).toBeNull();
    expect(parseClientText('{"t":"cmd","cmd":{"type":"crease","track":9}}')).toBeNull();
    expect(parseClientText('{"t":"cmd","cmd":{"type":"crease","track":2}}')).toEqual({ t: "cmd", cmd: { type: "crease", track: 2 } });
    expect(sanitizeName("<b>Bad Name!!</b> with a very long tail")).toMatch(/^[A-Za-z0-9._-]{1,16}$/);
  });
});

describe("room", () => {
  it("welcomes a crew, keeps 24 crews and streams decodable snapshots", () => {
    const room = new Room({ id: "t", seed: 1, online: true });
    expect(room.world.crafts).toHaveLength(BALANCE.room.targetCrews);
    const a = client(room);
    expect(room.world.crafts).toHaveLength(BALANCE.room.targetCrews);
    expect(a.texts[0]).toMatchObject({ t: "welcome", you: a.id });
    for (let i = 0; i < 60; i++) room.step();
    expect(a.snaps.length).toBe(60 / BALANCE.sim.snapshotEvery);
    const last = a.snaps[a.snaps.length - 1] as Snapshot;
    expect(last.you?.id).toBe(a.id);
    expect(last.crafts.some((c) => c.id === a.id)).toBe(true);
    expect(last.crumples.length).toBeGreaterThan(0);
    expect(a.texts.some((t) => t.t === "roster")).toBe(true);
    expect(a.texts.some((t) => t.t === "meta")).toBe(true);
  });

  it("applies inputs and commands from the crew", () => {
    const room = new Room({ id: "t", seed: 2, online: true });
    const a = client(room);
    const me = room.world.craft(a.id);
    if (!me) throw new Error("no craft");
    const x0 = me.x;
    for (let i = 0; i < 30; i++) {
      room.message(a.id, encodeInput({ seq: i + 1, mx: 1, my: 0, aim: 0, fire: false, ability: false }));
      room.step();
    }
    expect(me.x).toBeGreaterThan(x0 + 100);
    me.wallet = 100;
    room.message(a.id, JSON.stringify({ t: "cmd", cmd: { type: "refold", form: "junk" } }));
    expect(me.form).toBe("junk");
    const last = a.snaps[a.snaps.length - 1] as Snapshot;
    expect(last.ack).toBe(30);
  });

  it("a leaving crew is replaced by a bot", () => {
    const room = new Room({ id: "t", seed: 3, online: true });
    const a = client(room);
    room.leave(a.id);
    expect(room.world.crafts).toHaveLength(BALANCE.room.targetCrews);
    expect(room.world.crafts.every((c) => c.bot)).toBe(true);
  });
});

describe("team spread", () => {
  it("two humans joining a fresh room land on different teams", () => {
    const room = new Room({ id: "t", seed: 4, online: true });
    const a = client(room, "A");
    const b = client(room, "B");
    expect(room.world.craft(a.id)?.team).not.toBe(room.world.craft(b.id)?.team);
    for (const t of [0, 1, 2]) expect(room.world.crafts.filter((c) => c.team === t)).toHaveLength(8);
  });
});

describe("frame-rate independence", () => {
  it("runs the same number of sim steps at 60, 144 and 165 Hz", () => {
    const seconds = 10;
    const steps = [60, 144, 165].map((hz) => {
      const tr = new LocalTransport(7);
      let n = 0;
      const step = tr.room.step.bind(tr.room);
      tr.room.step = () => {
        n++;
        step();
      };
      for (let i = 0; i < seconds * hz; i++) tr.update(1 / hz);
      return n;
    });
    const expected = seconds * BALANCE.sim.stepsPerSecond;
    for (const n of steps) expect(Math.abs(n - expected)).toBeLessThanOrEqual(1);
  });
});
