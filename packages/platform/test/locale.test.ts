import { describe, expect, it, vi } from "vitest";
import { createTranslator, loadLocale, resolveLocale } from "../src/locale";

const available = {
  en: () => ({ hello: "Hello", bye: "Goodbye", year: "Year {year}" }),
  fr: () => Promise.resolve({ hello: "Bonjour" }),
  "pt-BR": () => ({ hello: "Olá" }),
};

describe("resolveLocale", () => {
  const codes = Object.keys(available);
  it("matches exactly, then by language, then falls back", () => {
    expect(resolveLocale("pt-BR", codes, "en")).toBe("pt-BR");
    expect(resolveLocale("pt_br", codes, "en")).toBe("pt-BR");
    expect(resolveLocale("pt-PT", codes, "en")).toBe("pt-BR");
    expect(resolveLocale("fr-CA", codes, "en")).toBe("fr");
    expect(resolveLocale("de-DE", codes, "en")).toBe("en");
    expect(resolveLocale(undefined, codes, "en")).toBe("en");
    expect(resolveLocale("", codes, "en")).toBe("en");
  });
});

describe("loadLocale", () => {
  it("loads English when asked for English", async () => {
    const l = await loadLocale({ requested: "en-US", fallback: "en", available });
    expect(l.code).toBe("en");
    expect(l.strings.hello).toBe("Hello");
  });

  it("fills keys missing from a translation with English", async () => {
    const l = await loadLocale({ requested: "fr-FR", fallback: "en", available });
    expect(l.code).toBe("fr");
    expect(l.strings).toEqual({ hello: "Bonjour", bye: "Goodbye", year: "Year {year}" });
  });

  it("falls back to English if a translation fails to load", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const l = await loadLocale({
      requested: "fr",
      fallback: "en",
      available: { ...available, fr: () => Promise.reject(new Error("404")) },
    });
    expect(l.code).toBe("en");
    warn.mockRestore();
  });

  it("requires the fallback locale", async () => {
    await expect(loadLocale({ requested: "fr", fallback: "en", available: { fr: () => ({}) } })).rejects.toThrow();
  });
});

describe("createTranslator", () => {
  it("interpolates params and shows the key for missing strings", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const t = createTranslator({ year: "Year {year}", two: "{a} and {b}" });
    expect(t("year", { year: "0.55" })).toBe("Year 0.55");
    expect(t("two", { a: 1 })).toBe("1 and {b}");
    expect(t("nope")).toBe("nope");
    t("nope");
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
