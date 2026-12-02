import { FixedStepClock } from "@studio/core";
import { createTranslator } from "@studio/platform";
import { render } from "preact";
import { BALANCE } from "./content/balance";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { computeLayout } from "./render/layout";
import { ShelterScene } from "./render/scene";
import type { Command, CommandResult } from "./sim/commands";
import { isChild, workerSlots } from "./sim/queries";
import { Simulation } from "./sim/simulation";
import type { SimEvent } from "./sim/state";
import { tickAtYear } from "./sim/time";
import { App } from "./ui/App";
import { INTRO_LINES } from "./ui/Intro";
import type { Actions, Moment, UiState } from "./ui/model";
import { Store } from "./ui/store";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;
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
  if (debugYear !== null) {
    sim = Simulation.create(randomSeed(), tickAtYear(debugYear));
  } else {
    const loaded = saves.load();
    newRun = loaded.status !== "loaded";
    sim = loaded.status === "loaded" ? Simulation.restore(loaded.data) : Simulation.create(randomSeed());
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
    party: [],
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
    }
    return res;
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
      patch({ introStep: -1, hint: playIntro ? "tapMira" : null });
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

  const actions: Actions = {
    t,
    locale: locale.code,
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
    upgrade: (room) => void run({ type: "upgrade", room }),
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
    toggleScout: (id) => {
      const p = ui.value.party;
      patch({ party: p.includes(id) ? p.filter((x) => x !== id) : [...p, id] });
    },
    sendExpedition: (ring) => {
      if (run({ type: "expedition", ring, members: ui.value.party }).ok) patch({ party: [], panel: null });
    },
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
      onRoomTap: (id) => {
        const v = ui.value;
        if (v.introStep >= 0) return;
        if (v.mode === "assign" && v.selectedDweller !== null) {
          assignTo(v.selectedDweller, id);
          patch({ mode: "normal" });
          return;
        }
        if (v.mode === "build") {
          toast(t("error.cellTaken"));
          return;
        }
        actions.selectRoom(v.selectedRoom === id ? null : id);
      },
      onCellTap: (floor, col) => {
        const v = ui.value;
        if (v.mode === "build" && v.buildType) {
          if (run({ type: "build", room: v.buildType, floor, col }).ok) patch({ mode: "normal", buildType: null });
        } else patch({ selectedDweller: null, selectedRoom: null, mode: "normal" });
      },
      onDigTap: () => {
        if (ui.value.mode === "build") run({ type: "dig" });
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
        if (m) moment({ kind: "passing", text: t("moment.passing", { name: m.name }), sub: t("moment.passingYears", { from: Math.max(0, Math.round(m.birthYear)), to: Math.round(m.deathYear) }) });
        break;
      }
      case "lostToStorm": {
        const m = s.memorials.find((x) => x.id === e.dweller);
        moment({ kind: "lost", text: t("moment.lost", { name: m ? m.name : "" }) });
        break;
      }
      case "expeditionReturned":
        moment({ kind: "info", text: t("moment.expedition", { scrap: e.result.scrap }), faces: e.result.doses.map((x) => x.dweller) });
        break;
      case "built": {
        const r = s.rooms.find((x) => x.id === e.room);
        if (r) moment({ kind: "info", text: t("moment.built", { room: t(`room.${r.type}`) }) });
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

  const clock = new FixedStepClock({ stepsPerSecond: BALANCE.time.simStepsPerSecond, maxFrameSeconds: BALANCE.time.maxFrameSeconds * speed });
  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / MS_PER_SECOND, BALANCE.time.maxFrameSeconds);
    const steps = clock.advance(((now - last) / MS_PER_SECOND) * speed, () => sim.step());
    last = now;
    if (steps > 0) {
      snapshots.set(sim.snapshot());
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
      hintDweller: v.hint === "tapMira" ? (sim.state.dwellers.find((d) => d.founderId === "mira")?.id ?? null) : null,
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[surface-day] failed to start", error);
});
