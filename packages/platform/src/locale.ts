/** A flat map of string keys to text, e.g. `{ "dial.year": "Year {year}" }`. */
export type LocaleStrings = Readonly<Record<string, string>>;

export type LocaleLoader = () => Promise<LocaleStrings> | LocaleStrings;

export interface LoadLocaleOptions {
  /** What the player wants, e.g. "fr-FR" from the SDK's systemInfo.locale. */
  readonly requested: string | undefined;
  /** The required language (English); every key must exist here. */
  readonly fallback: string;
  /** Available locales by code ("en", "fr", "pt-BR"…). Must include `fallback`. */
  readonly available: Readonly<Record<string, LocaleLoader>>;
}

export interface LoadedLocale {
  /** The locale actually used, e.g. "fr" or "en". */
  readonly code: string;
  readonly strings: LocaleStrings;
}

/** Best available code for a request: exact ("pt-BR"), then language ("pt"), then fallback. */
export function resolveLocale(requested: string | undefined, available: readonly string[], fallback: string): string {
  if (!requested) return fallback;
  const lower = new Map(available.map((c) => [c.toLowerCase(), c]));
  const norm = requested.replace("_", "-").toLowerCase();
  const exact = lower.get(norm);
  if (exact) return exact;
  const language = norm.split("-")[0] ?? "";
  const byLanguage = lower.get(language) ?? available.find((c) => c.toLowerCase().split("-")[0] === language);
  return byLanguage ?? fallback;
}

/** Load the best locale and fill any missing keys from the fallback language. */
export async function loadLocale(options: LoadLocaleOptions): Promise<LoadedLocale> {
  const { requested, fallback, available } = options;
  const fallbackLoader = available[fallback];
  if (!fallbackLoader) throw new Error(`Fallback locale "${fallback}" is not available`);
  const base = await fallbackLoader();
  const code = resolveLocale(requested, Object.keys(available), fallback);
  if (code === fallback) return { code, strings: base };
  try {
    const loader = available[code];
    const strings = loader ? await loader() : {};
    return { code, strings: { ...base, ...strings } };
  } catch (error) {
    console.warn(`[locale] could not load "${code}"; using "${fallback}"`, error);
    return { code: fallback, strings: base };
  }
}

export type TranslateParams = Readonly<Record<string, string | number>>;
export type Translate = (key: string, params?: TranslateParams) => string;

/**
 * `t("dial.year", { year: "0.55" })` → "Year 0.55". A missing key returns the
 * key itself (so it is visible in screenshots) and warns once.
 */
export function createTranslator(strings: LocaleStrings): Translate {
  const warned = new Set<string>();
  return (key, params) => {
    const template = strings[key];
    if (template === undefined) {
      if (!warned.has(key)) {
        warned.add(key);
        console.warn(`[locale] missing string "${key}"`);
      }
      return key;
    }
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
    );
  };
}
