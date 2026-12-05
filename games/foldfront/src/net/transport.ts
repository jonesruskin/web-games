/**
 * How the client talks to a Room: over a WebSocket (online) or to a Room running in this tab (local
 * arena with bot crews). Both carry exactly the same bytes.
 */
import { FixedStepClock } from "@studio/core";
import { BALANCE } from "../content/balance";
import { Room } from "./room";

export interface Transport {
  readonly kind: "local" | "online";
  send(data: ArrayBuffer | string): void;
  onMessage: (data: ArrayBuffer | string) => void;
  onClose: () => void;
  /** Local arena only: advance the in-tab room by real time. */
  update(frameSeconds: number): void;
  close(): void;
}

const MAX_FRAME_SECONDS = 0.25;

export class LocalTransport implements Transport {
  readonly kind = "local" as const;
  onMessage: (data: ArrayBuffer | string) => void = () => {};
  onClose: () => void = () => {};
  readonly room: Room;
  private crewId = -1;
  private readonly inbox: (ArrayBuffer | string)[] = [];
  private readonly clock = new FixedStepClock({ stepsPerSecond: BALANCE.sim.stepsPerSecond, maxFrameSeconds: MAX_FRAME_SECONDS });
  private joinArgs: { name: string; vw: number; vh: number } | null = null;

  constructor(seed: number) {
    this.room = new Room({ id: "local", seed, online: false });
  }

  send(data: ArrayBuffer | string): void {
    if (typeof data === "string" && this.crewId < 0) {
      // The first text message is the hello: join then.
      try {
        const m = JSON.parse(data) as { t?: string; name?: string; vw?: number; vh?: number };
        if (m.t === "hello") this.joinArgs = { name: String(m.name ?? "Paper"), vw: Number(m.vw ?? 0), vh: Number(m.vh ?? 0) };
      } catch {
        /* ignore */
      }
      if (this.joinArgs) {
        const a = this.joinArgs;
        this.crewId = this.room.join({ send: (d) => this.inbox.push(d) }, a.name, a.vw, a.vh);
      }
      return;
    }
    if (this.crewId >= 0) this.room.message(this.crewId, data);
  }

  update(frameSeconds: number): void {
    this.clock.advance(frameSeconds, () => this.room.step());
    while (this.inbox.length > 0) this.onMessage(this.inbox.shift() as ArrayBuffer | string);
  }

  /** Pause the local arena (ads, hidden tab). */
  setPaused(paused: boolean): void {
    this.clock.setPaused(paused);
  }

  close(): void {
    this.onClose();
  }
}

export class SocketTransport implements Transport {
  readonly kind = "online" as const;
  onMessage: (data: ArrayBuffer | string) => void = () => {};
  onClose: () => void = () => {};
  private constructor(private readonly ws: WebSocket) {
    ws.binaryType = "arraybuffer";
    ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => this.onMessage(e.data);
    ws.onclose = () => this.onClose();
  }

  /** Connect, or reject after the timeout. */
  static connect(url: string, timeoutMs: number): Promise<SocketTransport> {
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
        return;
      }
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error("connect timed out"));
      }, timeoutMs);
      ws.onopen = () => {
        clearTimeout(timer);
        resolve(new SocketTransport(ws));
      };
      ws.onerror = () => {
        clearTimeout(timer);
        reject(new Error("connect failed"));
      };
    });
  }

  send(data: ArrayBuffer | string): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
  }

  update(): void {}

  close(): void {
    this.ws.close();
  }
}
