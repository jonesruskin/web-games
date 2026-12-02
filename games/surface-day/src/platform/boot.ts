import type { LoadedLocale, Platform } from "@studio/platform";
import { SaveManager, createPlatform, loadLocale } from "@studio/platform";
import { BALANCE } from "../content/balance";
import { FALLBACK_LOCALE, LOCALES } from "../content/locale";
import type { SurfaceDaySave } from "./save-schema";
import { SAVE_KEY, saveMigrator } from "./save-schema";

const MS_PER_SECOND = 1000;

export interface BootResult {
  readonly platform: Platform;
  readonly locale: LoadedLocale;
  readonly saves: SaveManager<SurfaceDaySave>;
}

/** Connect to the platform (CrazyGames SDK or local mock), load the language and the save slot. */
export async function boot(params: URLSearchParams): Promise<BootResult> {
  const platform = await createPlatform({
    // ?platform= wins; a build can also pin one (VITE_PLATFORM=mock for preview links).
    force: params.get("platform") ?? (import.meta.env.VITE_PLATFORM as string | undefined) ?? null,
    scriptTimeoutMs: BALANCE.platform.sdkTimeoutSeconds * MS_PER_SECOND,
  });
  platform.loadingStart();
  const locale = await loadLocale({
    requested: params.get("lang") ?? platform.locale,
    fallback: FALLBACK_LOCALE,
    available: LOCALES,
  });
  const saves = new SaveManager<SurfaceDaySave>({ storage: platform.storage, key: SAVE_KEY, migrator: saveMigrator });
  return { platform, locale, saves };
}

export const AUTOSAVE_INTERVAL_MS = BALANCE.saves.autosaveIntervalSeconds * MS_PER_SECOND;
