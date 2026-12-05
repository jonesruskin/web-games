/**
 * Foldfront multiplayer server: rooms over WebSocket.
 *   PORT (default 8787), REGION (default "eu"), STATIC_DIR (optional: also serve the built client).
 * Clients connect to ws://host:port/?room=<id> to join a specific room, or without a room for matchmaking.
 */
import { randomBytes, randomInt } from "node:crypto";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { BALANCE } from "../src/content/balance";
import { parseClientText } from "../src/net/protocol";
import { Room } from "../src/net/room";

const PORT = Number(process.env.PORT ?? 8787);
const REGION = (process.env.REGION ?? "eu").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "eu";
const STATIC_DIR = process.env.STATIC_DIR ? resolve(process.env.STATIC_DIR) : null;
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 40);
const EMPTY_ROOM_SECONDS = 60;
const MAX_MESSAGE_BYTES = 1024;
const MAX_MESSAGES_PER_SECOND = 90;
const STEP_MS = 1000 / BALANCE.sim.stepsPerSecond;
const MAX_CATCH_UP_STEPS = 5;

const rooms = new Map<string, { room: Room; emptySince: number }>();

function newRoomId(): string {
  return `${REGION}-${randomBytes(4).toString("hex")}`;
}

function createRoom(id = newRoomId()): Room {
  const room = new Room({ id, seed: randomInt(0, 0x7fffffff), online: true });
  rooms.set(id, { room, emptySince: Date.now() });
  console.info(`[rooms] created ${id} (${rooms.size} rooms)`);
  return room;
}

/** Fullest room that still has space, so players meet each other. */
function matchmake(): Room | null {
  let best: Room | null = null;
  for (const { room } of rooms.values()) {
    if (room.full) continue;
    if (!best || room.humans > best.humans) best = room;
  }
  if (best) return best;
  return rooms.size < MAX_ROOMS ? createRoom() : null;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const http = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, region: REGION, rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.room.humans, 0) }));
    return;
  }
  if (STATIC_DIR) {
    const path = normalize(join(STATIC_DIR, url.pathname === "/" ? "index.html" : url.pathname));
    if (path.startsWith(STATIC_DIR) && existsSync(path) && statSync(path).isFile()) {
      res.writeHead(200, { "content-type": MIME[extname(path)] ?? "application/octet-stream" });
      createReadStream(path).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end("not found");
});

const wss = new WebSocketServer({ server: http, maxPayload: MAX_MESSAGE_BYTES });

wss.on("connection", (ws: WebSocket, req) => {
  const url = new URL(req.url ?? "/", "http://x");
  const wanted = (url.searchParams.get("room") ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 24);
  let room: Room | null = null;
  let crewId = -1;
  let budget = MAX_MESSAGES_PER_SECOND;
  const refill = setInterval(() => (budget = MAX_MESSAGES_PER_SECOND), 1000);

  ws.on("message", (raw, isBinary) => {
    if (--budget < 0) return;
    if (!isBinary) {
      const text = (Array.isArray(raw) ? Buffer.concat(raw) : Buffer.isBuffer(raw) ? raw : Buffer.from(raw)).toString("utf8");
      if (crewId < 0) {
        const m = parseClientText(text);
        if (!m || m.t !== "hello") return;
        const existing = wanted ? rooms.get(wanted)?.room : undefined;
        room = existing && !existing.full ? existing : wanted && !existing && rooms.size < MAX_ROOMS ? createRoom(wanted) : matchmake();
        if (!room) {
          ws.send(JSON.stringify({ t: "full" }));
          ws.close();
          return;
        }
        crewId = room.join({ send: (d) => ws.readyState === ws.OPEN && ws.send(d) }, m.name, m.vw, m.vh);
        if (crewId < 0) ws.close();
        return;
      }
      room?.message(crewId, text);
      return;
    }
    if (!room || crewId < 0) return;
    const buf = Array.isArray(raw) ? Buffer.concat(raw) : Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    room.message(crewId, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  });

  ws.on("close", () => {
    clearInterval(refill);
    if (room && crewId >= 0) room.leave(crewId);
  });
});

// One loop steps every room at the fixed rate, catching up a few steps if the process stalls.
let last = performance.now();
let acc = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(acc + now - last, STEP_MS * MAX_CATCH_UP_STEPS);
  last = now;
  while (acc >= STEP_MS) {
    acc -= STEP_MS;
    for (const entry of rooms.values()) entry.room.step();
  }
  for (const [id, entry] of rooms) {
    if (entry.room.humans > 0) entry.emptySince = Date.now();
    else if (Date.now() - entry.emptySince > EMPTY_ROOM_SECONDS * 1000) {
      rooms.delete(id);
      console.info(`[rooms] closed ${id} (${rooms.size} rooms)`);
    }
  }
}, STEP_MS / 2);

http.listen(PORT, () => console.info(`[foldfront] listening on :${PORT} (region ${REGION})`));
