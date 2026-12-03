import { createTranslator } from "@studio/platform";
import { render } from "preact";
import { BALANCE } from "./content/balance";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { emptySave, type RippleSave } from "./platform/save-schema";
import { IslandScene } from "./render/scene";
import { App } from "./ui/App";
import { Game } from "./ui/game";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;
/** HUD space the island is framed around (CSS pixels): the dial bar at the bottom. */
const BOTTOM_INSET = 90;
const TOP_INSET = 0;
/** Gap kept between the letter card and the island. */
const CARD_GAP = 8;

declare global {
  interface Window {
    /** Read-only hooks for automated tests and debugging. */
    __ripple?: {
      platform: string;
      locale: string;
      renderer: string;
      view: () => { index: number; id: string; year: number; mode: string; nudges: readonly unknown[]; complete: boolean };
      tilePoint: (tile: number) => { x: number; y: number } | null;
    };
  }
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const { platform, locale, saves } = await boot(params);
  const t = createTranslator(locale.strings);
  document.title = t("game.title");
  document.documentElement.lang = locale.code;

  if (params.has("reset")) saves.clear();
  const loaded = saves.load();
  const save: RippleSave = loaded.status === "loaded" ? loaded.data : emptySave();
  const letterParam = Number(params.get("letter"));
  const start = Number.isInteger(letterParam) && letterParam > 0 ? letterParam - 1 : save.current;

  const game = new Game(start, save.letters, {
    onComplete: (id, nudges, stars) => {
      const prev = save.letters[id];
      if (!prev || stars > prev.stars || (stars === prev.stars && nudges < prev.nudges)) save.letters[id] = { nudges, stars };
      saves.save(save);
      platform.happytime();
    },
    onLetterChange: (index) => {
      save.current = index;
      saves.save(save);
    },
  });

  const uiRoot = document.getElementById("ui");
  const sceneHost = document.getElementById("scene");
  if (!uiRoot || !sceneHost) throw new Error("index.html is missing #ui or #scene");
  render(<App game={game} t={t} />, uiRoot);

  // If WebGL is unavailable the HUD still runs without the scene.
  let scene: IslandScene | null = null;
  try {
    scene = IslandScene.create(sceneHost, game.view.value.island, {
      onTileTap: (tile, x, y) => game.tapTile(tile, x, y),
      onBackgroundTap: () => game.closeMenu(),
    });
    scene.setInsets(TOP_INSET, BOTTOM_INSET);
    if (new URLSearchParams(location.search).has("hq")) scene.adaptive = false;
  } catch (error) {
    console.warn("[render] WebGL failed to start; continuing without the scene", error);
  }
  let shownIsland = game.view.value.island;

  window.__ripple = {
    platform: platform.kind,
    locale: locale.code,
    renderer: scene ? "three" : "none",
    view: () => {
      const v = game.view.value;
      return { index: v.index, id: v.def.id, year: v.year, mode: v.mode.kind, nudges: v.nudges, complete: v.result.complete };
    },
    tilePoint: (tile) => (scene ? scene.tileScreenPoint(tile) : null),
  };

  saves.startAutosave({ intervalMs: AUTOSAVE_INTERVAL_MS, getData: () => save, document, window });

  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / MS_PER_SECOND, BALANCE.reveal.maxFrameSeconds);
    last = now;
    game.tick(dt);
    const v = game.view.value;
    if (scene) {
      if (v.island !== shownIsland) {
        scene.setIsland(v.island);
        shownIsland = v.island;
      }
      // Frame the island beside the letter card, so no tile hides (or is untappable) under it.
      const card = uiRoot.querySelector(".card");
      if (card) scene.setInsets(TOP_INSET, BOTTOM_INSET, Math.round(card.getBoundingClientRect().right + CARD_GAP));
      const selected = v.mode.kind === "menu" || v.mode.kind === "target" ? v.mode.tile : -1;
      scene.frame(dt, { history: v.shown, baseline: v.baseline, year: v.year, targets: game.targets, selected, nudges: v.nudges, wave: v.wave });
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[ripple] failed to start", error);
});
