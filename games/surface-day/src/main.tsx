import { FixedStepClock } from "@studio/core";
import { createTranslator } from "@studio/platform";
import { render } from "preact";
import { BALANCE } from "./content/balance";
import { FOUNDERS } from "./content/founders";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { ShelterScene } from "./render/scene";
import { Simulation } from "./sim/simulation";
import { tickAtYear } from "./sim/time";
import type { UiState } from "./ui/App";
import { App } from "./ui/App";
import { BeatTimer } from "./ui/beat-timer";
import { INTRO_LINES } from "./ui/Intro";
import { Store } from "./ui/store";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;
/** The founder the first hint points at (GDD Section 3, 0:15: "Mira glows"). */
const FIRST_HINT = "mira";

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
      renderer: string;
      dwellerPoint: (id: string) => { x: number; y: number } | null;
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

  // The cold open plays at the start of a new run only; returning players go straight in.
  const playIntro = newRun && params.get("intro") !== "0";
  const snapshots = new Store(sim.snapshot());
  const ui = new Store<UiState>({ introStep: playIntro ? 0 : -1, selected: null, hint: null });
  const patch = (p: Partial<UiState>) => ui.set({ ...ui.value, ...p });

  let scene: ShelterScene | null = null;
  // Story captions and the first hint count rendered time (see the frame loop), so a slow
  // start-up or a hidden tab never lets a beat expire before the player has seen it.
  const introTimer = new BeatTimer();
  const hintTimer = new BeatTimer();
  const showHint = () => {
    patch({ hint: FIRST_HINT });
    hintTimer.start(BALANCE.opening.beatAutoAdvanceSeconds * 2);
  };
  const advanceIntro = () => {
    introTimer.stop();
    const next = ui.value.introStep + 1;
    if (next >= INTRO_LINES.length) {
      patch({ introStep: -1 });
      if (playIntro) showHint();
      return;
    }
    patch({ introStep: next });
    const last = next === INTRO_LINES.length - 1;
    if (last) scene?.slamDoor();
    introTimer.start(last ? BALANCE.opening.finalCaptionSeconds : BALANCE.opening.captionSeconds);
  };
  if (playIntro) introTimer.start(BALANCE.opening.captionSeconds);

  const select = (id: string | null) => {
    if (ui.value.introStep >= 0) return;
    if (id) {
      hintTimer.stop();
      patch({ selected: id, hint: null });
    } else patch({ selected: null });
  };

  const uiRoot = document.getElementById("ui");
  const sceneHost = document.getElementById("scene");
  if (!uiRoot || !sceneHost) throw new Error("index.html is missing #ui or #scene");
  render(
    <App snapshots={snapshots} ui={ui} t={t} locale={locale.code} onIntroTap={advanceIntro} onCloseCard={() => select(null)} />,
    uiRoot,
  );

  // If WebGL is unavailable the HUD still runs without the scene.
  try {
    scene = await ShelterScene.create(sceneHost, {
      founders: FOUNDERS,
      doorOpen: playIntro,
      onDwellerTap: (id) => select(id),
      onBackgroundTap: () => select(null),
    });
  } catch (error) {
    console.warn("[render] PixiJS failed to start; continuing without the scene", error);
  }

  window.__surfaceDay = {
    platform: platform.kind,
    locale: locale.code,
    snapshot: () => sim.snapshot(),
    renderer: scene ? "pixi" : "none",
    dwellerPoint: (id) => scene?.dwellerPoint(id) ?? null,
  };

  if (debugYear === null) {
    saves.startAutosave({ intervalMs: AUTOSAVE_INTERVAL_MS, getData: () => sim.save(), document, window });
  }

  const clock = new FixedStepClock({
    stepsPerSecond: BALANCE.time.simStepsPerSecond,
    maxFrameSeconds: BALANCE.time.maxFrameSeconds,
  });

  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / MS_PER_SECOND, BALANCE.time.maxFrameSeconds);
    const steps = clock.advance((now - last) / MS_PER_SECOND, () => sim.step());
    last = now;
    if (introTimer.advance(dt)) advanceIntro();
    if (hintTimer.advance(dt)) patch({ hint: null });
    if (steps > 0) snapshots.set(sim.snapshot());
    scene?.frame(dt, snapshots.value, ui.value.selected, ui.value.hint);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[surface-day] failed to start", error);
});
