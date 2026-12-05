/** Connect to the platform (CrazyGames SDK or local mock), load the language and pick a display name. */
import type { LoadedLocale, Platform } from "@studio/platform";
import { createPlatform, loadLocale } from "@studio/platform";
import { BALANCE } from "../content/balance";
import { FALLBACK_LOCALE, LOCALES } from "../content/locale";
import { sanitizeName } from "../net/protocol";

const MS = 1000;
const GUEST_DIGITS = 10000;

export interface BootResult {
  readonly platform: Platform;
  readonly locale: LoadedLocale;
  readonly name: string;
}

export async function boot(params: URLSearchParams): Promise<BootResult> {
  const platform = await createPlatform({
    force: params.get("platform") ?? (import.meta.env.VITE_PLATFORM as string | undefined) ?? null,
    scriptTimeoutMs: BALANCE.platform.sdkTimeoutSeconds * MS,
  });
  platform.loadingStart();
  const locale = await loadLocale({ requested: params.get("lang") ?? platform.locale, fallback: FALLBACK_LOCALE, available: LOCALES });
  const user = await platform.getUser();
  // CrazyGames usernames must be shown so friends recognise each other; guests get a paper name.
  const name = user ? sanitizeName(user.username) : `Folder${String(Math.floor(Math.random() * GUEST_DIGITS)).padStart(4, "0")}`;
  return { platform, locale, name };
}
