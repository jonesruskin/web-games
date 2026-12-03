import { AdsManager, createTranslator } from "@studio/platform";
import { render } from "preact";
import { Synth } from "./audio/synth";
import { BALANCE } from "./content/balance";
import { AUTOSAVE_INTERVAL_MS, boot } from "./platform/boot";
import { emptySave, type RippleSave } from "./platform/save-schema";
import { IslandScene } from "./render/scene";
import { App } from "./ui/App";
import { Game } from "./ui/game";
import "./ui/styles.css";

const MS_PER_SECOND = 1000;
/** Space kept for the HUD when framing the island (CSS pixels). */
const TOP_INSET = 66;
const BOTTOM_INSET = 70;
const PANEL_GAP = 8;

declare global {
  interface Window {
    /** Hooks for automated tests and debugging. */
    __ripple?: {
      platform: string;
      locale: string;
      renderer: string;
      state: () => { year: number; tick: number; people: number; era: number; charges: number; ended: string | null; buildings: { kind: string; tile: number; built: boolean }[] };
      tilePoint: (tile: number) => { x: number; y: number } | null;
      suggest: (kind: string) => number;
      /** Run the sim fast (tests): advance `years` without rendering. */
      skip: (years: number) => void;
      /** Tiles glowing with a disaster warning. */
      glowTiles: () => number;
      /** Screen point of a villager (tests), and villager ids. */
      villagerPoint: (id: number) => { x: number; y: number } | null;
      villagers: () => number[];
      /** Test hook: put resources in store and set the era (to reach late content quickly). */
      grant: (res: Partial<Record<string, number>>, era?: number) => void;
      place: (kind: string) => boolean;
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

  const synth = new Synth(save.meta.muted || platform.settings.muteAudio);
  platform.onSettingsChange((s) => synth.setMuted(s.muteAudio || game.meta.muted));
  let scene: IslandScene | null = null;

  const game = new Game(save, {
    tilePoint: (tile) => (scene ? scene.tileScreenPoint(tile) : null),
    play: (sound, volume) => synth.play(sound, volume),
    save: (data) => saves.save(data),
    celebrate: () => platform.happytime(),
    setMuted: (m) => synth.setMuted(m || platform.settings.muteAudio),
    playing: (active) => (active ? platform.gameplayStart() : platform.gameplayStop()),
    rewarded: () => ads.showRewarded(),
    midgame: async () => {
      await ads.showMidgame();
    },
    reload: () => {
      // The scene is built per island: tear it down and build the new island in place.
      saves.save(game.saveData());
      scene?.dispose();
      scene = makeScene();
    },
    now: () => new Date(),
  });
  const ads = new AdsManager({
    platform,
    minGapMs: BALANCE.platform.adGapSeconds * MS_PER_SECOND,
    noUnaskedAdsBeforeMs: BALANCE.platform.noMidgameBeforeSeconds * MS_PER_SECOND,
    pauseGame: () => game.setAdPaused(true),
    resumeGame: () => game.setAdPaused(false),
    muteAudio: () => synth.setMuted(true),
    unmuteAudio: () => synth.setMuted(game.meta.muted || platform.settings.muteAudio),
  });

  const uiRoot = document.getElementById("ui");
  const sceneHost = document.getElementById("scene");
  if (!uiRoot || !sceneHost) throw new Error("index.html is missing #ui or #scene");
  render(<App game={game} t={t} />, uiRoot);

  // Browsers allow sound only after a gesture: start it on the first tap or key.
  const unlock = () => synth.unlock();
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? synth.suspend() : synth.resume()));

  function makeScene(): IslandScene | null {
    if (!sceneHost) return null;
    try {
      const made = IslandScene.create(sceneHost, game.island, {
        onTileTap: (tile, x, y) => game.tapTile(tile, x, y),
        onVillagerTap: (id) => game.selectVillager(id),
        onBackgroundTap: () => game.closeMenu(),
      });
      made.setInsets(TOP_INSET, BOTTOM_INSET);
      if (params.has("hq")) made.adaptive = false;
      return made;
    } catch (error) {
      console.warn("[render] WebGL failed to start; continuing without the scene", error);
      return null;
    }
  }
  scene = makeScene();

  window.__ripple = {
    platform: platform.kind,
    locale: locale.code,
    renderer: scene ? "three" : "none",
    state: () => {
      const s = game.sim.state;
      return {
        year: game.sim.year,
        tick: s.tick,
        people: s.villagers.filter((v) => v.phase !== "leave").length,
        era: s.era,
        charges: game.sim.charges,
        ended: s.ended,
        buildings: s.buildings.map((b) => ({ kind: b.kind, tile: b.tile, built: b.built })),
      };
    },
    tilePoint: (tile) => (scene ? scene.tileScreenPoint(tile) : null),
    suggest: (kind) => game.suggest(kind),
    skip: (years) => game.skip(years),
    glowTiles: () => Array.from(game.floodGlow() ?? []).filter((g) => g > 0).length,
    villagerPoint: (id) => (scene ? scene.villagerScreenPoint(id) : null),
    villagers: () => game.sim.state.villagers.map((v) => v.id),
    grant: (res, era) => game.grant(res, era),
    place: (kind) => game.placeSuggested(kind),
  };

  saves.startAutosave({ intervalMs: AUTOSAVE_INTERVAL_MS, getData: () => game.saveData(), document, window });

  platform.loadingStop();
  platform.gameplayStart();

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / MS_PER_SECOND, BALANCE.time.maxFrameSeconds);
    last = now;
    game.tick(dt);
    if (scene) {
      // Frame the island beside the letters panel, so nothing hides under it.
      const panel = uiRoot.querySelector(".letters");
      const left = panel && window.innerWidth > window.innerHeight ? Math.round(panel.getBoundingClientRect().right + PANEL_GAP) : 0;
      scene.setInsets(TOP_INSET, BOTTOM_INSET, left);
      sceneHost.classList.toggle("rewinding", game.view.value.rewinding);
      const v = game.view.value;
      scene.frame(dt, {
        island: game.island,
        state: game.sim.state,
        echoes: game.sim.echoes,
        alpha: game.alpha,
        selected: v.menu ? v.menu.tile : -1,
        hint: v.hint ? v.hint.tile : -1,
        glow: game.floodGlow(),
        danger: v.danger,
        villager: game.selectedVillager,
        follow: game.followId >= 0,
      });
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((error: unknown) => {
  console.error("[ripple] failed to start", error);
});
