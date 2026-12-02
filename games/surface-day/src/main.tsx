import { FixedStepClock } from "@studio/core";
import { AdsManager, createTranslator } from "@studio/platform";
import { render } from "preact";
import { BALANCE } from "./content/balance";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { computeLayout } from "./render/layout";
import { ShelterScene } from "./render/scene";
import type { Command, CommandResult } from "./sim/commands";
import { isChild, workerSlots } from "./sim/queries";
import { rushResource } from "./sim/rush";
import { sfx } from "./ui/sfx";
import { PALETTE } from "./ui/palette";
import { Simulation } from "./sim/simulation";
import type { QuietSummary } from "./sim/quiet";
import type { SimEvent } from "./sim/state";
import { tickAtYear } from "./sim/time";
import { App } from "./ui/App";
import { INTRO_LINES } from "./ui/Intro";
import type { Actions, Moment, UiState } from "./ui/model";
import { Store } from "./ui/store";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const DATE_PAD = 2;

/** The device's local date as "YYYY-MM-DD" (debug: ?today= overrides it). */
function localDay(): string {
  const forced = new URLSearchParams(location.search).get("today");
  if (forced) return forced;
  const d = new Date();
  const pad = (n: number) => String(n).padStart(DATE_PAD, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const MOMENT_SECONDS = 7;
const TOAST_SECONDS = 2.6;
const MAX_MOMENTS = 6;

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

declare global {
  interface Window {
    /** Read-only hooks for automated tests and debugging. */
    __surfaceDay?: {
      platform: string;
      locale: string;
      snapshot: () => unknown;
      state: () => unknown;
      renderer: string;
      dwellerPoint: (id: number) => { x: number; y: number } | null;
      cellPoint: (floor: number, col: number) => { x: number; y: number } | null;
      founderId: (founder: string) => number | null;
    };
  }
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const { platform, locale, saves } = await boot(params);
  const t = createTranslator(locale.strings);
  document.title = t("game.title");
  document.documentElement.lang = locale.code;

  // Debug: ?reset clears the save; ?year=N starts a throwaway run at year N (never saved).
  if (params.has("reset")) saves.clear();
  const yearParam = params.get("year");
  const debugYear = yearParam !== null && Number.isFinite(Number(yearParam)) ? Number(yearParam) : null;

  let sim: Simulation;
  let newRun = false;
  let quiet: QuietSummary | null = null;
  // Debug: ?away=MINUTES pretends you were away that long (to playtest the Quiet Years).
  const awayParam = Number(params.get("away"));
  const debugAwayMs = Number.isFinite(awayParam) && awayParam > 0 ? awayParam * MS_PER_MINUTE : null;
  if (debugYear !== null) {
    sim = Simulation.create(randomSeed(), tickAtYear(debugYear));
  } else {
    const loaded = saves.load();
    newRun = loaded.status !== "loaded";
    sim = loaded.status === "loaded" ? Simulation.restore(loaded.data) : Simulation.create(randomSeed());
    // The Quiet Years: time away carries on in the shelter (GDD Section 7).
    const awayMs = debugAwayMs ?? (loaded.status === "loaded" ? Date.now() - loaded.savedAt : 0);
    if (awayMs > 0) quiet = sim.runQuietYears(awayMs);
  }

  const playIntro = newRun && params.get("intro") !== "0";
  // Debug: ?speed=N fast-forwards time (for playtests and automated tests).
  const MAX_SPEED = 50;
  const speed = Math.min(MAX_SPEED, Math.max(1, Number(params.get("speed")) || 1));
  const snapshots = new Store(sim.snapshot());
  const ui = new Store<UiState>({
    introStep: playIntro ? 0 : -1,
    panel: null,
    selectedDweller: null,
    selectedRoom: null,
    mode: "normal",
    buildType: null,
    introduceFor: null,
    hint: null,
    toast: null,
    moments: [],
    scroll: 0,
    layout: computeLayout(window.innerWidth, window.innerHeight, sim.state.floors),
    scout: null,
    reveal: null,
    sweepResult: null,
    combo: { n: 0, until: 0 },
    muted: false,
    quiet: quiet?.worthShowing ? quiet : null,
    quietDoubled: null,
    today: localDay(),
  });
  const patch = (p: Partial<UiState>) => ui.set({ ...ui.value, ...p });

  let scene: ShelterScene | null = null;
  let nextId = 1;
  let toastTimer = 0;
  const toast = (text: string) => {
    window.clearTimeout(toastTimer);
    patch({ toast: { id: nextId++, text } });
    toastTimer = window.setTimeout(() => patch({ toast: null }), TOAST_SECONDS * MS_PER_SECOND);
  };
  /** Send a command; explain a refusal in one line. */
  const run = (cmd: Command): CommandResult => {
    const res = sim.command(cmd);
    if (!res.ok) {
      const key = `error.${res.reason}`;
      toast(locale.strings[key] ? t(key) : t("error.generic"));
      sfx.play("error");
    }
    return res;
  };

  // Juice helpers: where each resource lives on the top bar, and its colour.
  const RES_COLOR: Record<string, number> = { food: PALETTE.healing, water: 0x3e7a86, scrap: PALETTE.warning, knowledge: PALETTE.ink };
  const statPoint = (res: string): { x: number; y: number } | undefined => {
    const id = res === "knowledge" ? "bar-archive" : `stat-${res}`;
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el) return undefined;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const bump = (res: string) => {
    const el = document.querySelector(`[data-testid="stat-${res}"]`);
    if (!el) return;
    el.classList.remove("stat--bump");
    void (el as HTMLElement).offsetWidth;
    el.classList.add("stat--bump");
  };
  const fmtGain = (n: number) => (n >= 10 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString());
  /** Rewards fly from a point to their counters with a pop and a chime. */
  const reward = (x: number, y: number, gains: Partial<Record<string, number>>, big = false) => {
    let dy = 0;
    for (const [res, n] of Object.entries(gains)) {
      if (!n || n <= 0) continue;
      const color = RES_COLOR[res] ?? PALETTE.ink;
      scene?.popup(x, y - dy, `+${fmtGain(n)}`, color, big);
      scene?.burst(x, y, color, big ? 10 : 4, statPoint(res), () => {
        sfx.play("coin");
        bump(res);
      });
      dy += (scene?.getLayout().rem ?? 16) * 1.4;
    }
  };
  const moment = (m: Omit<Moment, "id">) => {
    const id = nextId++;
    patch({ moments: [...ui.value.moments, { ...m, id }].slice(-MAX_MOMENTS) });
    window.setTimeout(() => patch({ moments: ui.value.moments.filter((x) => x.id !== id) }), MOMENT_SECONDS * MS_PER_SECOND * (m.kind === "info" ? 1 : 1.5));
  };

  // Hints that lead into the real actions (GDD Section 3, as far as M2 systems go).
  const advanceHint = (from: UiState["hint"]) => {
    if (ui.value.hint !== from) return;
    const next = from === "tapMira" ? "drag" : from === "drag" ? "build" : null;
    patch({ hint: next });
  };

  let introTimer = 0;
  const advanceIntro = () => {
    window.clearTimeout(introTimer);
    const next = ui.value.introStep + 1;
    if (next >= INTRO_LINES.length) {
      patch({ introStep: -1 });
      return;
    }
    patch({ introStep: next });
    const last = next === INTRO_LINES.length - 1;
    if (last) scene?.slamDoor();
    introTimer = window.setTimeout(advanceIntro, (last ? BALANCE.opening.finalCaptionSeconds : BALANCE.opening.captionSeconds) * MS_PER_SECOND);
  };
  if (playIntro) introTimer = window.setTimeout(advanceIntro, BALANCE.opening.captionSeconds * MS_PER_SECOND);

  const name = (id: number) => {
    const d = sim.state.dwellers.find((x) => x.id === id);
    return d ? d.firstName : "";
  };

  // Ads go through the studio's ads manager: pause the sim, mute on start, one at a time.
  let paused = false;
  const ads = new AdsManager({
    platform,
    minGapMs: BALANCE.ads.minGapSeconds * MS_PER_SECOND,
    noUnaskedAdsBeforeMs: BALANCE.ads.noUnaskedAdsBeforeSeconds * MS_PER_SECOND,
    pauseGame: () => (paused = true),
    resumeGame: () => (paused = false),
    muteAudio: () => sfx.setAdMuted(true),
    unmuteAudio: () => sfx.setAdMuted(false),
  });

  const actions: Actions = {
    t,
    locale: locale.code,
    get muted() {
      return ui.value.muted;
    },
    openPanel: (p) => patch({ panel: p, selectedDweller: null, selectedRoom: null, mode: "normal", buildType: null, introduceFor: p === "family" ? ui.value.introduceFor : null }),
    selectDweller: (id) => {
      patch({ selectedDweller: id, selectedRoom: null, panel: null, mode: "normal", introduceFor: null });
      if (id !== null) advanceHint("tapMira");
    },
    selectRoom: (id) => patch({ selectedRoom: id, selectedDweller: null, mode: "normal" }),
    startBuild: (type) => {
      patch({ panel: null, mode: "build", buildType: type, selectedDweller: null, selectedRoom: null });
      // No free space? Show the dig strip.
      const s = sim.state;
      const free = Array.from({ length: s.floors * BALANCE.building.gridWidth }).some((_, i) => !s.rooms.some((r) => r.floor === Math.floor(i / BALANCE.building.gridWidth) && r.col === i % BALANCE.building.gridWidth));
      if (!free) scene?.revealDigRow();
      advanceHint("build");
    },
    cancelMode: () => patch({ mode: "normal", buildType: null }),
    startAssign: (id) => patch({ mode: "assign", selectedDweller: id }),
    unassign: (id) => void run({ type: "assign", dweller: id, room: null }),
    upgrade: (room) => {
      if (run({ type: "upgrade", room }).ok) sfx.play("build");
    },
    festival: () => void run({ type: "festival" }),
    startIntroduce: (id) => patch({ introduceFor: id, panel: "family", selectedDweller: null }),
    introduce: (a, b) => {
      if (run({ type: "introduce", a, b }).ok) patch({ introduceFor: null, panel: null });
    },
    moveHomeTo: (dweller, partner) => {
      const home = sim.state.dwellers.find((d) => d.id === partner)?.home;
      if (home !== null && home !== undefined) run({ type: "moveHome", dweller, room: home });
      else toast(t("error.noBeds"));
    },
    pickScout: (id) => patch({ scout: id }),
    startSweep: (zone) => {
      const s = sim.state;
      const scout = ui.value.scout ?? s.dwellers.find((d) => !isChild(s, d) && !d.away && d.sickness <= 0)?.id;
      if (scout === undefined || scout === null) return;
      if (run({ type: "sweep", zone, scout }).ok) {
        sfx.play("click");
        patch({ panel: null, sweepResult: null });
      }
    },
    reveal: (tile) => {
      const res = run({ type: "reveal", tile });
      if (!res.ok || !res.tile) return;
      const board = document.querySelector(".sweep");
      if (res.tile.kind === "hotspot") {
        sfx.play("hotspot");
        board?.classList.remove("jolt");
        void (board as HTMLElement | null)?.offsetWidth;
        board?.classList.add("jolt");
      } else if (res.tile.loot !== "nothing" && res.tile.amount > 0) sfx.play("loot");
      else sfx.play("reveal");
    },
    goHome: () => {
      if (run({ type: "returnHome" }).ok) sfx.play("home");
    },
    closeSweepResult: () => patch({ sweepResult: null }),
    claim: (mission, x, y) => {
      const m = BALANCE.missions.find((mm) => mm.id === mission);
      if (!m || !run({ type: "claim", mission }).ok) return;
      sfx.play("claim");
      reward(x, y, m.reward, true);
      scene?.shake(0.25, 0.2);
    },
    closeReveal: () => patch({ reveal: null }),
    doubleQuiet: () => {
      void ads.showRewarded().then((earned) => {
        if (!earned) {
          toast(t("error.adUnavailable"));
          return;
        }
        const res = run({ type: "doubleQuiet" });
        if (res.ok && res.bonus) {
          patch({ quietDoubled: res.bonus });
          sfx.play("claim");
        }
      });
    },
    closeQuiet: () => {
      sim.command({ type: "closeQuiet" });
      patch({ quiet: null, quietDoubled: null });
      sfx.play("click");
    },
    claimGift: (x, y) => {
      const res = run({ type: "gift", day: ui.value.today });
      if (!res.ok || !res.gift) return;
      sfx.play("claim");
      reward(x, y, { scrap: res.gift.scrap }, true);
      scene?.shake(0.2, 0.2);
      moment({ kind: "info", text: t("gift.moment"), sub: t(`broadcast.${res.gift.line}`) });
    },
    toggleMute: () => {
      sfx.unlock();
      sfx.setMuted(!sfx.isMuted);
      patch({ muted: sfx.isMuted });
    },
    openRoom: (id) => patch({ selectedRoom: id, selectedDweller: null, panel: null, mode: "normal" }),
    dismissMoment: (id) => patch({ moments: ui.value.moments.filter((m) => m.id !== id) }),
    introTap: advanceIntro,
  };

  const uiRoot = document.getElementById("ui");
  const sceneHost = document.getElementById("scene");
  if (!uiRoot || !sceneHost) throw new Error("index.html is missing #ui or #scene");
  render(<App sim={sim} snapshots={snapshots} ui={ui} actions={actions} />, uiRoot);

  const assignTo = (dweller: number, room: number | null) => {
    if (room === null) return;
    const r = sim.state.rooms.find((x) => x.id === room);
    if (!r) return;
    if (workerSlots(r) === 0 && r.type === "quarters") {
      run({ type: "moveHome", dweller, room });
      return;
    }
    if (run({ type: "assign", dweller, room }).ok) advanceHint("drag");
  };

  try {
    scene = await ShelterScene.create(sceneHost, {
      sim,
      doorOpen: playIntro,
      onDwellerTap: (id) => {
        const v = ui.value;
        if (v.introStep >= 0) return;
        actions.selectDweller(v.selectedDweller === id && v.mode === "normal" ? null : id);
      },
      onRoomTap: (id, sx, sy) => {
        const v = ui.value;
        if (v.introStep >= 0) return;
        sfx.unlock();
        if (v.mode === "assign" && v.selectedDweller !== null) {
          assignTo(v.selectedDweller, id);
          patch({ mode: "normal" });
          return;
        }
        if (v.mode === "build") {
          toast(t("error.cellTaken"));
          return;
        }
        // Production rooms: a tap rushes them (GDD Section 23). Others open their card.
        const room = sim.state.rooms.find((r) => r.id === id);
        if (room && rushResource(room)) {
          const res = sim.command({ type: "rush", room: id });
          if (res.ok && res.gain) {
            sfx.play("tap", res.gain.combo);
            reward(sx, sy, { [res.gain.resource]: res.gain.amount });
            patch({ combo: { n: res.gain.combo, until: performance.now() + BALANCE.rush.comboWindowSeconds * MS_PER_SECOND }, selectedRoom: null, selectedDweller: null });
            return;
          }
          if (!res.ok && res.reason === "noCharge") {
            scene?.popup(sx, sy, "…", PALETTE.ink);
            return;
          }
          if (!res.ok && res.reason === "nobodyWorking") toast(t("error.nobodyWorking"));
        }
        actions.selectRoom(v.selectedRoom === id ? null : id);
      },
      onRoomHold: (id) => {
        if (ui.value.introStep < 0) actions.openRoom(id);
      },
      onCellTap: (floor, col) => {
        const v = ui.value;
        if (v.mode === "build" && v.buildType) {
          if (run({ type: "build", room: v.buildType, floor, col }).ok) {
            sfx.play("build");
            scene?.shake(0.2, 0.15);
            patch({ mode: "normal", buildType: null });
          }
        } else patch({ selectedDweller: null, selectedRoom: null, mode: "normal" });
      },
      onDigTap: () => {
        if (ui.value.mode === "build" && run({ type: "dig" }).ok) {
          sfx.play("build");
          scene?.shake(0.4, 0.3);
        }
      },
      onDrop: (dweller, room) => assignTo(dweller, room),
      onBackgroundTap: () => patch({ selectedDweller: null, selectedRoom: null, mode: ui.value.mode === "build" ? "build" : "normal" }),
      onScroll: (scroll, layout) => patch({ scroll, layout }),
    });
  } catch (error) {
    console.warn("[render] PixiJS failed to start; continuing without the scene", error);
  }
  window.addEventListener("resize", () => {
    if (!scene) patch({ layout: computeLayout(window.innerWidth, window.innerHeight, sim.state.floors) });
  });

  window.__surfaceDay = {
    platform: platform.kind,
    locale: locale.code,
    snapshot: () => sim.snapshot(),
    state: () => sim.state,
    renderer: scene ? "pixi" : "none",
    dwellerPoint: (id) => scene?.dwellerPoint(id) ?? null,
    cellPoint: (floor, col) => scene?.cellPoint(floor, col) ?? null,
    founderId: (f) => sim.state.dwellers.find((d) => d.founderId === f)?.id ?? null,
  };

  if (debugYear === null) {
    saves.startAutosave({ intervalMs: AUTOSAVE_INTERVAL_MS, getData: () => sim.save(), document, window });
  }

  // Turn simulation events into moment cards (events already in a loaded save are old news).
  const seen = new WeakSet<SimEvent>(sim.state.events);
  const describe = (e: SimEvent) => {
    const s = sim.state;
    switch (e.type) {
      case "birth": {
        const c = s.dwellers.find((d) => d.id === e.dweller);
        const [ga, gb] = c?.guardians ?? [];
        sfx.play("birth");
        if (ui.value.reveal === null) {
          patch({ reveal: e.dweller });
          break;
        }
        moment({
          kind: "birth",
          text: t("moment.birth", { name: c ? c.firstName : "" }),
          sub: e.twins ? t("moment.twins") : t("moment.birthOf", { a: name(ga ?? -1), b: name(gb ?? -1) }),
          faces: [ga, e.dweller, gb].filter((x): x is number => x !== undefined),
        });
        break;
      }
      case "expecting":
        moment({ kind: "info", text: t("moment.expecting", { a: name(e.a), b: name(e.b) }), faces: [e.a, e.b] });
        break;
      case "couple":
        moment({ kind: "info", text: t("moment.couple", { a: name(e.a), b: name(e.b) }), faces: [e.a, e.b] });
        break;
      case "noSpark":
        moment({ kind: "info", text: t("moment.noSpark", { a: name(e.a), b: name(e.b) }) });
        break;
      case "comingOfAge":
        moment({ kind: "info", text: t("moment.comingOfAge", { name: name(e.dweller) }), faces: [e.dweller] });
        break;
      case "illness":
        moment({ kind: "info", text: t("moment.illness", { name: name(e.dweller) }), faces: [e.dweller] });
        break;
      case "passing": {
        const m = s.memorials.find((x) => x.id === e.dweller);
        if (m) moment({ kind: "passing", text: t("moment.passing", { name: m.name }), sub: t("moment.passingYears", { age: Math.floor(m.deathYear - m.birthYear) }) });
        break;
      }
      case "lostToStorm": {
        const m = s.memorials.find((x) => x.id === e.dweller);
        moment({ kind: "lost", text: t("moment.lost", { name: m ? m.name : "" }) });
        break;
      }
      case "expeditionReturned":
        patch({ sweepResult: e.result });
        if (e.result.outcome === "fine") sfx.play("claim");
        break;
      case "built": {
        const r = s.rooms.find((x) => x.id === e.room);
        if (r) moment({ kind: "info", text: t("moment.built", { room: t(`room.${r.type}`) }) });
        sfx.play("upgrade");
        break;
      }
      case "festival":
        moment({ kind: "info", text: t("moment.festival") });
        break;
      default:
        break;
    }
  };
  const pollEvents = () => {
    for (const e of sim.state.events) {
      if (seen.has(e)) continue;
      seen.add(e);
      describe(e);
    }
  };

  // Sound: starts on the first tap; the portal's mute setting always wins (CrazyGames requirement).
  window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });
  sfx.setPortalMuted(platform.settings.muteAudio);
  platform.onSettingsChange((st) => sfx.setPortalMuted(st.muteAudio));
  document.addEventListener("visibilitychange", () => sfx.setPortalMuted(document.visibilityState === "hidden" || platform.settings.muteAudio));

  // Coming back to the tab: the time away becomes Quiet Years, like a fresh visit.
  let hiddenAt: number | null = null;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    if (hiddenAt === null || debugYear !== null) return;
    const away = Date.now() - hiddenAt;
    hiddenAt = null;
    const q = sim.runQuietYears(away);
    for (const e of sim.state.events) seen.add(e);
    snapshots.set(sim.snapshot());
    patch({ today: localDay(), ...(q.worthShowing ? { quiet: q, quietDoubled: null } : {}) });
  });

  const clock = new FixedStepClock({ stepsPerSecond: BALANCE.time.simStepsPerSecond, maxFrameSeconds: BALANCE.time.maxFrameSeconds * speed });
  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / MS_PER_SECOND, BALANCE.time.maxFrameSeconds);
    const steps = paused ? 0 : clock.advance(((now - last) / MS_PER_SECOND) * speed, () => sim.step());
    last = now;
    if (steps > 0) {
      snapshots.set(sim.snapshot());
      sfx.setGeigerRate(snapshots.value.geigerTicksPerSecond);
      pollEvents();
      // Drop a selection whose dweller is gone; a child can't be in assign mode.
      const v = ui.value;
      const sel = sim.state.dwellers.find((d) => d.id === v.selectedDweller);
      if (v.selectedDweller !== null && (!sel || (v.mode === "assign" && isChild(sim.state, sel)))) patch({ selectedDweller: null, mode: "normal" });
    }
    const v = ui.value;
    scene?.frame(dt, snapshots.value, {
      selectedDweller: v.selectedDweller,
      selectedRoom: v.selectedRoom,
      mode: v.mode,
      buildType: v.buildType,
      hintDweller: null,
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[surface-day] failed to start", error);
});
