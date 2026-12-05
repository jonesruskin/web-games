import type { LocaleLoader } from "@studio/platform";
import en from "./en.json";

/** English is required and bundled. */
export const LOCALES: Readonly<Record<string, LocaleLoader>> = {
  en: () => en,
};

export const FALLBACK_LOCALE = "en";
