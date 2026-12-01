import { FixedStepClock } from "@studio/core";
import { createTranslator } from "@studio/platform";
import { render } from "preact";
import { BALANCE } from "./content/balance";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { ShelterScene } from "./render/scene";
import { Simulation } from "./sim/simulation";
import { tickAtYear } from "./sim/time";
import { App } from "./ui/App";
import { Store } from "./ui/store";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 1;
}

declare global {
  interface Window {
    /** Read-only hooks for automated tests and debugging. */
    __surfaceDay?: { platform: string; locale: string; snapshot: () => unknown; renderer: string };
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
  if (debugYear !== null) {
    sim = Simulation.create(randomSeed(), tickAtYear(debugYear));
  } else {
    const loaded = saves.load();
    sim = loaded.status === "loaded" ? Simulation.restore(loaded.data) : Simulation.create(randomSeed());
  }

  const snapshots = new Store(sim.snapshot());
  const uiRoot = document.getElementById("ui");
  const sceneHost = document.getElementById("scene");
  if (!uiRoot || !sceneHost) throw new Error("index.html is missing #ui or #scene");
  render(<App snapshots={snapshots} t={t} locale={locale.code} />, uiRoot);

  // The renderer is decoration in M0: if WebGL is unavailable the dial still runs.
  let scene: ShelterScene | null = null;
  try {
    scene = await ShelterScene.create(sceneHost);
  } catch (error) {
    console.warn("[render] PixiJS failed to start; continuing without the backdrop", error);
  }

  window.__surfaceDay = {
    platform: platform.kind,
    locale: locale.code,
    snapshot: () => sim.snapshot(),
    renderer: scene ? "pixi" : "none",
  };

  if (debugYear === null) {
    saves.startAutosave({
      intervalMs: AUTOSAVE_INTERVAL_MS,
      getData: () => sim.save(),
      document,
      window,
    });
  }

  const clock = new FixedStepClock({
    stepsPerSecond: BALANCE.time.simStepsPerSecond,
    maxFrameSeconds: BALANCE.time.maxFrameSeconds,
  });

  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const steps = clock.advance((now - last) / MS_PER_SECOND, () => sim.step());
    last = now;
    if (steps > 0) {
      const snap = sim.snapshot();
      snapshots.set(snap);
      scene?.update(snap);
    }
    requestAnimationFrame(frame);
  };
  scene?.update(snapshots.value);
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[surface-day] failed to start", error);
});
