import type { LocaleLoader } from "@studio/platform";
import en from "./en.json";

/** English is required and bundled. Later languages are added here as lazy imports. */
export const LOCALES: Readonly<Record<string, LocaleLoader>> = {
  en: () => en,
};

export const FALLBACK_LOCALE = "en";
