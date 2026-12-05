/**
 * Foldfront.io client entry: boot the platform, connect (online room or local bot arena), then run the
 * frame loop: sample input at the simulation rate, predict our craft, interpolate the rest, draw.
 */
import type { Platform, Translate } from "@studio/platform";
import { AdsManager, createTranslator } from "@studio/platform";
import { Sfx } from "./client/audio";
import { Fx } from "./client/fx";
import { Hud } from "./client/hud";
import { Input } from "./client/input";
import { NetState } from "./client/netstate";
import type { Camera } from "./client/render";
import { Renderer } from "./client/render";
import "./client/styles.css";
import { BALANCE } from "./content/balance";
import { FORMS, childrenOf } from "./content/forms";
import { COLORS, PAPER_CONFETTI, TEAM_PALETTES } from "./content/teams";
import type { ClientText, SnapYou } from "./net/protocol";
import { PROTOCOL_VERSION, encodeInput } from "./net/protocol";
import type { Transport } from "./net/transport";
import { LocalTransport, SocketTransport } from "./net/transport";
import { boot } from "./platform/boot";
import { statsFor } from "./sim/craft";
import type { Command, CreaseTrack, GameEvent, TeamId } from "./sim/types";

const SPS = BALANCE.sim.stepsPerSecond;
const STEP = 1 / SPS;
const MS = 1000;
const MAX_DPR = 2;
const HINTS_KEY = "foldfront.hints.v1";
const MINIMAP_SCALE = 10;
const LOCAL_DELAY_MS = 70;

declare global {
  interface Window {
    __foldfront?: {
      mode: () => string;
      you: () => SnapYou | null;
      phase: () => string;
      roster: () => { id: number; name: string; bot: boolean }[];
      grant?: (folds: number) => void;
      unfold?: () => void;
      skip?: (seconds: number) => void;
    };
  }
}

function randomSeed(): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] ?? 1;
}

async function connect(serverUrl: string | null, room: string | null): Promise<Transport> {
  if (serverUrl) {
    const url = room ? `${serverUrl}${serverUrl.includes("?") ? "&" : "?"}room=${encodeURIComponent(room)}` : serverUrl;
    try {
      return await SocketTransport.connect(url, BALANCE.platform.serverConnectTimeoutSeconds * MS);
    } catch (e) {
      console.warn("[foldfront] server unreachable, starting the local arena", e);
    }
  }
  return new LocalTransport(randomSeed());
}

class Game {
  private readonly canvas = document.getElementById("game") as HTMLCanvasElement;
  private readonly renderer: Renderer;
  private readonly hud: Hud;
  private readonly input: Input;
  private readonly sfx = new Sfx();
  private readonly fx = new Fx();
  private readonly ads: AdsManager;
  private net: NetState;
  private transport: Transport;
  private seq = 0;
  private inputAcc = 0;
  private last = performance.now() / MS;
  private cam: Camera = { x: 0, y: 0, scale: 1, w: 1, h: 1 };
  private cssScale = 1;
  private bankStep = 0;
  private shotTimer = 0;
  private lastLinks = 0;
  private hintsDone: Set<string>;
  private hintStart = performance.now() / MS;
  private firstFrame = true;
  private lastTeam: TeamId | -1 = -1;
  private midgameShownFor = 0;
  private viewSent = "";

  constructor(
    private readonly platform: Platform,
    private readonly t: Translate,
    private readonly name: string,
    transport: Transport,
    private readonly debug: boolean,
  ) {
    this.renderer = new Renderer(this.canvas);
    this.input = new Input(this.canvas);
    this.input.onGesture = () => this.sfx.unlock();
    this.input.onKey = (k) => this.key(k);
    this.hud = new Hud(document.body, t, {
      crease: (track) => this.command({ type: "crease", track }),
      refold: (form) => this.command({ type: "refold", form }),
      keepForm: () => void this.keepForm(),
      setAbilityButton: (down) => (this.input.abilityButton = down),
    });
    this.ads = new AdsManager({
      platform,
      minGapMs: 60 * MS,
      noUnaskedAdsBeforeMs: BALANCE.client.midgameMinSecondsSinceStart * MS,
      pauseGame: () => this.setLocalPaused(true),
      resumeGame: () => this.setLocalPaused(false),
      muteAudio: () => this.sfx.setMuted(true),
      unmuteAudio: () => this.sfx.setMuted(platform.settings.muteAudio),
    });
    this.sfx.setMuted(platform.settings.muteAudio);
    platform.onSettingsChange((s) => this.sfx.setMuted(s.muteAudio));
    platform.onJoinRoom((p) => {
      const room = p.room;
      if (typeof room === "string" && room) void this.switchRoom(room);
    });
    let done: string[];
    try {
      done = JSON.parse(platform.storage.getItem(HINTS_KEY) ?? "[]") as string[];
    } catch {
      done = [];
    }
    this.hintsDone = new Set(done);
    this.transport = transport;
    this.net = this.attach(transport);
    this.hud.adsAvailable = true;
    void platform.hasAdblock().then((b) => (this.hud.adsAvailable = !b));
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => this.setLocalPaused(document.hidden));
    this.resize();
    this.exposeDebug();
    requestAnimationFrame(() => this.frame());
  }

  private attach(transport: Transport): NetState {
    const net = new NetState(transport.kind === "local" ? LOCAL_DELAY_MS : BALANCE.client.interpolationDelayMs);
    transport.onMessage = (d) => net.receive(d, performance.now() / MS);
    transport.onClose = () => {
      if (transport === this.transport && transport.kind === "online") void this.fallbackToLocal();
    };
    const view = this.viewHalf();
    this.sendText({ t: "hello", name: this.name, version: PROTOCOL_VERSION, vw: view.w, vh: view.h }, transport);
    return net;
  }

  private async switchRoom(room: string): Promise<void> {
    const url = this.serverUrl();
    if (!url) return;
    const next = await connect(url, room);
    this.transport.onClose = () => {};
    this.transport.close();
    this.transport = next;
    this.net = this.attach(next);
  }

  private async fallbackToLocal(): Promise<void> {
    this.platform.leftRoom();
    const next = await connect(null, null);
    this.transport = next;
    this.net = this.attach(next);
    this.hud.toast(this.t("hud.local"));
  }

  serverUrl(): string | null {
    const p = new URLSearchParams(location.search);
    return p.get("server") ?? ((import.meta.env.VITE_SERVER_URL as string | undefined) || null);
  }

  private setLocalPaused(paused: boolean): void {
    if (this.transport instanceof LocalTransport) this.transport.setPaused(paused || this.ads.isShowingAd);
  }

  private sendText(m: ClientText, transport: Transport = this.transport): void {
    transport.send(JSON.stringify(m));
  }

  private command(cmd: Command): void {
    this.sfx.click();
    this.sendText({ t: "cmd", cmd });
  }

  private async keepForm(): Promise<void> {
    const ok = await this.ads.showRewarded();
    if (ok) this.sendText({ t: "cmd", cmd: { type: "keepForm" } });
  }

  private key(k: string): void {
    const you = this.net.latest?.you;
    if (!you) return;
    const kids = childrenOf(you.form);
    if (this.hud.refoldOpen && ["1", "2", "3"].includes(k)) {
      const form = kids[Number(k) - 1];
      if (form) {
        this.command({ type: "refold", form });
        this.hud.toggleRefold(false);
      }
      return;
    }
    if (["1", "2", "3", "4"].includes(k)) this.command({ type: "crease", track: (Number(k) - 1) as CreaseTrack });
    if (k === "r" && kids.length > 0) this.hud.toggleRefold();
    if (k === "escape") this.hud.toggleRefold(false);
  }

  // ───────────────────────────── layout ─────────────────────────────

  private tier(): number {
    return FORMS[this.net?.form() ?? "dart"].tier;
  }

  private resize(): void {
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const span = BALANCE.client.viewSpanByTier[this.tier() - 1] ?? BALANCE.client.viewSpanByTier[0];
    this.cssScale = Math.min(w, h) / span;
    this.cam.scale = this.cssScale * dpr;
    this.cam.w = this.canvas.width;
    this.cam.h = this.canvas.height;
    const mm = this.hud.minimap;
    mm.width = Math.round(mm.clientWidth * dpr);
    mm.height = Math.round(mm.clientHeight * dpr);
  }

  private viewHalf(): { w: number; h: number } {
    return { w: Math.ceil(window.innerWidth / 2 / this.cssScale), h: Math.ceil(window.innerHeight / 2 / this.cssScale) };
  }

  // ───────────────────────────── frame ─────────────────────────────

  private frame(): void {
    const now = performance.now() / MS;
    const dt = Math.min(0.1, now - this.last);
    this.last = now;
    this.transport.update(dt);
    const net = this.net;
    const snap = net.latest;
    const you = snap?.you ?? null;

    if (snap && this.firstFrame) {
      this.firstFrame = false;
      this.platform.loadingStop();
      this.platform.gameplayStart();
      if (net.online) this.platform.updateRoom({ roomId: net.roomId, isJoinable: true, inviteParams: { room: net.roomId } });
    }

    // Resize the view when we change tier.
    const key = `${this.tier()}`;
    if (key !== this.viewSent) {
      this.viewSent = key;
      this.resize();
      const v = this.viewHalf();
      this.sendText({ t: "view", vw: v.w, vh: v.h });
    }

    // Inputs at the simulation rate, predicted locally.
    const own = net.ownPosition(dt);
    const screenX = (own.x - this.cam.x) * this.cssScale + window.innerWidth / 2;
    const screenY = (own.y - this.cam.y) * this.cssScale + window.innerHeight / 2;
    const controls = this.input.sample(screenX, screenY);
    this.inputAcc += dt;
    while (this.inputAcc >= STEP) {
      this.inputAcc -= STEP;
      this.seq = (this.seq + 1) & 0xffff;
      const blocked = this.hud.refoldOpen && !this.input.touchMode;
      const inp = { seq: this.seq, mx: controls.mx, my: controls.my, aim: controls.aim, fire: controls.fire && !blocked, ability: controls.ability };
      this.transport.send(encodeInput(inp));
      net.predict(inp, you);
    }

    // Camera follows our craft (with a little lead toward the aim).
    if (you) {
      const lead = you.alive ? 60 : 0;
      const tx = (you.alive ? own.x : you.x) + Math.cos(controls.aim) * lead * (this.input.touchMode ? 0 : 1);
      const ty = (you.alive ? own.y : you.y) + Math.sin(controls.aim) * lead * (this.input.touchMode ? 0 : 1);
      const k = 1 - Math.exp(-dt * 8);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
      if (you.alive && controls.fire && !this.hud.refoldOpen) {
        this.shotTimer -= dt;
        if (this.shotTimer <= 0) {
          const st = statsFor(you.form, you.creases);
          this.shotTimer = st.weapon.reload / st.rateMult;
          this.sfx.shoot();
        }
      }
    }

    this.handleEvents(net.events.splice(0), you);

    // Scene.
    const crafts = net.crafts(now);
    if (you && you.alive) {
      const mine = crafts.find((c) => c.id === you.id);
      if (mine) {
        mine.x = own.x;
        mine.y = own.y;
        mine.aim = controls.aim;
      }
    }
    this.renderer.updateChains(crafts);
    this.fx.update(dt);
    const yourTeam: TeamId = you?.team ?? 0;
    this.renderer.draw(
      this.cam,
      {
        now,
        you: you?.id ?? -1,
        yourTeam,
        crafts,
        darts: net.darts(now),
        crumples: net.lerpList(now, (s) => s.crumples),
        scraps: net.lerpList(now, (s) => s.scraps),
        lotuses: net.lerpList(now, (s) => s.lotuses),
        forts: snap?.forts ?? [],
        ceasefire: (snap?.time ?? 0) < BALANCE.match.ceasefireSeconds,
        names: (id) => net.name(id),
        showHomeArrow: !!you && you.alive && you.links >= you.cap * 0.5,
      },
      this.fx,
    );
    this.drawSticks();
    this.drawMinimap(you);
    if (snap) {
      this.hud.update({
        you,
        forts: snap.forts,
        phase: snap.phase,
        time: snap.time,
        phaseLeft: snap.phaseLeft,
        winner: snap.winner,
        leaderboard: net.leaderboard,
        rank: net.rank,
        crews: net.crewCount,
        roster: net.roster,
        online: net.online,
        touch: this.input.touchMode,
      });
      this.updateHints(you, now);
    }
    requestAnimationFrame(() => this.frame());
  }

  // ───────────────────────────── events → juice ─────────────────────────────

  private near(x: number, y: number, r = 900): boolean {
    return Math.abs(x - this.cam.x) < r && Math.abs(y - this.cam.y) < r;
  }

  private handleEvents(events: GameEvent[], you: SnapYou | null): void {
    const t = this.t;
    const teamName = (team: number) => t(`team.${TEAM_PALETTES[team]?.key ?? "ember"}`);
    for (const e of events) {
      switch (e.t) {
        case "hit": {
          const colors = e.what === "crumple" ? COLORS.kraft : e.what === "fort" ? ["#fff", COLORS.gold] : PAPER_CONFETTI;
          this.fx.burst(e.x, e.y, e.what === "craft" ? 6 : 3, colors, 160, 5, 0.35);
          if (this.near(e.x, e.y, 500)) {
            if (e.what === "craft") this.sfx.hitCraft();
            else if (e.what === "crumple") this.sfx.hitCrumple();
            else if (e.what === "fort") this.sfx.hitFort();
          }
          break;
        }
        case "break":
          this.fx.burst(e.x, e.y, 10 + e.size * 8, e.size === 3 ? [COLORS.gold, "#fff3c4"] : COLORS.kraft, 260, 9, 0.8, 1);
          if (this.near(e.x, e.y, 700)) this.sfx.breakCrumple(e.size);
          break;
        case "snip": {
          const link = this.renderer.chainOf(e.craft)?.[e.index];
          const team = this.net.teamOf(e.craft) ?? 0;
          if (link) {
            this.fx.burst(link.x, link.y, 14, [TEAM_PALETTES[team]?.base ?? "#fff", "#fff"], 200, 7, 0.6);
            this.fx.ring(link.x, link.y, 4, 40, "#fff", 0.35, 3);
          }
          if (e.craft === you?.id) {
            this.sfx.snip();
            this.hud.toast(t("toast.snipped"), "#ff9b8f");
          } else if (e.by === you?.id) this.sfx.snip();
          break;
        }
        case "unfold": {
          const vTeam = this.net.teamOf(e.victim) ?? 0;
          const p = TEAM_PALETTES[vTeam];
          this.fx.burst(e.x, e.y, 40, [p?.base ?? "#fff", p?.light ?? "#fff", "#fff"], 360, 12, 1.1, 1);
          this.fx.ring(e.x, e.y, 10, 120, p?.light ?? "#fff", 0.6, 4);
          if (this.near(e.x, e.y)) this.sfx.unfold(e.victim === you?.id || e.killer === you?.id);
          if (e.victim === you?.id) {
            this.fx.shake = 30;
            this.hud.setKiller(e.killer >= 0 ? this.net.name(e.killer) : "");
          }
          if (e.killer >= 0) {
            const kTeam = this.net.teamOf(e.killer) ?? 0;
            this.hud.feedLine(`${this.net.name(e.killer)} ✂ ${this.net.name(e.victim)}`, TEAM_PALETTES[kTeam]?.light ?? "#fff");
          }
          if (e.killer === you?.id) this.fx.text(e.x, e.y - 30, "✂", COLORS.gold, 28);
          break;
        }
        case "bank":
          if (e.craft === you?.id && you) {
            this.sfx.bank(this.bankStep++);
            this.fx.text(you.x, you.y - 40, `+${e.value}`, COLORS.gold, 20, 0.9);
            if (this.bankStep % 4 === 1) this.fx.ring(you.x, you.y, 20, 70, COLORS.gold, 0.4, 3);
            this.hintsSeen("bank");
          }
          break;
        case "pickup":
          if (e.craft === you?.id && you) {
            this.sfx.pickup(you.links, e.gold);
            this.hintsSeen("mine");
            if (you.links + 1 >= you.cap && this.lastLinks < you.cap) this.hud.toast(t("toast.chainFull"), COLORS.gold);
            this.lastLinks = you.links + 1;
          }
          break;
        case "ability": {
          const c = this.net.latest?.crafts.find((k) => k.id === e.craft);
          if (c && this.near(c.x, c.y)) {
            this.fx.ring(c.x, c.y, 10, 90, TEAM_PALETTES[c.team]?.light ?? "#fff", 0.4, 3);
            if (e.craft === you?.id) this.sfx.ability();
          }
          if (e.craft === you?.id) this.hintsSeen("ability");
          break;
        }
        case "refold": {
          const c = this.net.latest?.crafts.find((k) => k.id === e.craft);
          if (c) {
            this.fx.burst(c.x, c.y, 30, [TEAM_PALETTES[c.team]?.base ?? "#fff", "#fff", COLORS.gold], 260, 9, 0.9, 1);
            this.fx.ring(c.x, c.y, 10, 140, COLORS.gold, 0.6, 4);
          }
          if (e.craft === you?.id) {
            this.sfx.refold();
            this.hud.toast(t("toast.refold", { form: t(`form.${e.form}`) }), COLORS.gold);
            this.platform.happytime();
            this.hintsSeen("refold");
          }
          break;
        }
        case "fortDown": {
          this.sfx.alarm();
          const mine = this.lastTeam === e.team;
          this.hud.toast(
            mine ? t("toast.yourFortDown", { by: teamName(e.by) }) : t("toast.fortDown", { team: teamName(e.team), by: teamName(e.by) }),
            TEAM_PALETTES[e.by]?.light ?? "#fff",
          );
          break;
        }
        case "fortLevel":
          if (e.team === you?.team) this.hud.toast(t("toast.fortLevel", { team: teamName(e.team), level: e.level }), TEAM_PALETTES[e.team]?.light);
          break;
        case "ceasefireEnd":
          this.sfx.alarm();
          this.hud.toast(t("toast.ceasefireEnd"), "#cfe4ff");
          break;
        case "matchEnd": {
          const win = you?.team === e.winner;
          this.sfx.fanfare(win);
          if (win) this.platform.happytime();
          this.platform.gameplayStop();
          // A natural break: at most one midgame ad per match, never early in the session.
          const match = this.net.latest?.matchNumber ?? 0;
          if (this.midgameShownFor !== match) {
            this.midgameShownFor = match;
            setTimeout(() => void this.ads.showMidgame(), 2500);
          }
          break;
        }
        case "matchStart":
          this.platform.gameplayStart();
          this.hud.toast(t("toast.matchStart"));
          this.bankStep = 0;
          break;
      }
    }
    if (you) this.lastTeam = you.team;
  }

  // ───────────────────────────── hints ─────────────────────────────

  private hintsSeen(key: string): void {
    if (this.hintsDone.has(key)) return;
    this.hintsDone.add(key);
    try {
      this.platform.storage.setItem(HINTS_KEY, JSON.stringify([...this.hintsDone]));
    } catch {
      /* storage full or blocked: hints just show again next time */
    }
  }

  private updateHints(you: SnapYou | null, now: number): void {
    const t = this.t;
    if (!you || !you.alive) {
      this.hud.setHint(null);
      return;
    }
    const since = now - this.hintStart;
    let hint: string | null = null;
    if (!this.hintsDone.has("move")) {
      hint = this.input.touchMode ? t("hint.moveTouch") : t("hint.move");
      if (since > 7) this.hintsSeen("move");
    } else if (!this.hintsDone.has("mine")) hint = t("hint.mine");
    else if (!this.hintsDone.has("bank") && you.links >= Math.min(6, you.cap)) hint = t("hint.bank");
    else if (!this.hintsDone.has("refold") && childrenOf(you.form).length > 0 && you.wallet >= ((BALANCE.refold.costs as readonly number[])[FORMS[you.form].tier] ?? Infinity))
      hint = t("hint.refold");
    else if (!this.hintsDone.has("ability") && this.hintsDone.has("refold"))
      hint = t("hint.ability", { ability: t(`ability.${FORMS[you.form].ability.kind}`) });
    this.hud.setHint(hint);
  }

  // ───────────────────────────── overlays on the canvas ─────────────────────────────

  private drawSticks(): void {
    if (!this.input.touchMode) return;
    const ctx = this.renderer.ctx;
    const dpr = this.cam.w / window.innerWidth;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { move, aim } = this.input.sticks();
    for (const s of [move, aim]) {
      if (!s) continue;
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.ox, s.oy, 60, 0, Math.PI * 2);
      ctx.stroke();
      const dx = s.x - s.ox;
      const dy = s.y - s.oy;
      const d = Math.hypot(dx, dy);
      const k = d > 60 ? 60 / d : 1;
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.arc(s.ox + dx * k, s.oy + dy * k, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawMinimap(you: SnapYou | null): void {
    const c = this.hud.minimap;
    const ctx = c.getContext("2d");
    if (!ctx || c.width === 0) return;
    const S = c.width;
    const H = BALANCE.world.halfSize;
    const k = S / (H * 2);
    const map = (v: number) => (v + H) * k;
    ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = "rgba(255,211,77,0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, BALANCE.world.centreZoneRadius * k, 0, Math.PI * 2);
    ctx.stroke();
    const snap = this.net.latest;
    snap?.forts.forEach((f, team) => {
      const a = BALANCE.teams.fortAngles[team] ?? 0;
      const x = map(Math.cos(a) * BALANCE.world.fortDistance);
      const y = map(Math.sin(a) * BALANCE.world.fortDistance);
      const p = TEAM_PALETTES[team];
      ctx.fillStyle = f.alive ? (p?.base ?? "#fff") : "rgba(150,150,170,0.5)";
      ctx.beginPath();
      ctx.arc(x, y, S * 0.05, 0, Math.PI * 2);
      ctx.fill();
      if (f.alive) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = S * 0.015;
        ctx.beginPath();
        ctx.arc(x, y, S * 0.065, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * f.hp) / Math.max(1, f.maxHp));
        ctx.stroke();
      }
    });
    if (you) {
      ctx.fillStyle = TEAM_PALETTES[you.team]?.light ?? "#fff";
      for (const [ax, ay] of this.net.allies) {
        ctx.beginPath();
        ctx.arc(map(ax * MINIMAP_SCALE), map(ay * MINIMAP_SCALE), S * 0.018, 0, Math.PI * 2);
        ctx.fill();
      }
      const vw = window.innerWidth / 2 / this.cssScale;
      const vh = window.innerHeight / 2 / this.cssScale;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.strokeRect(map(this.cam.x - vw), map(this.cam.y - vh), vw * 2 * k, vh * 2 * k);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(map(this.cam.x), map(this.cam.y), S * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private exposeDebug(): void {
    window.__foldfront = {
      mode: () => this.transport.kind,
      you: () => this.net.latest?.you ?? null,
      phase: () => this.net.latest?.phase ?? "connecting",
      roster: () => [...this.net.roster.values()].map((c) => ({ id: c.id, name: c.name, bot: c.bot })),
    };
    if (this.debug && this.transport instanceof LocalTransport) {
      const room = this.transport.room;
      window.__foldfront.grant = (folds: number) => {
        const c = room.world.craft(this.net.you);
        if (c) c.wallet += folds;
      };
      window.__foldfront.unfold = () => {
        const c = room.world.craft(this.net.you);
        if (c) {
          c.spawnShield = 0;
          c.hp = 0;
        }
      };
      window.__foldfront.skip = (seconds: number) => {
        room.world.time += seconds;
      };
    }
  }
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const { platform, locale, name } = await boot(params);
  const t = createTranslator(locale.strings);
  document.title = t("game.title");
  document.documentElement.lang = locale.code;
  const serverUrl = params.get("server") ?? ((import.meta.env.VITE_SERVER_URL as string | undefined) || null);
  const room = params.get("room") ?? platform.inviteParams?.room ?? null;
  const transport = await connect(serverUrl, room);
  new Game(platform, t, name, transport, params.has("debug"));
}

void main();

