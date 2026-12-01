import type { Migrator } from "@studio/core";
import { SaveMigrationError } from "@studio/core";
import type { KeyValueStorage } from "./storage";

export interface SaveManagerOptions<T> {
  readonly storage: KeyValueStorage;
  /** Storage key, e.g. "surface-day/save". */
  readonly key: string;
  readonly migrator: Migrator<T>;
  /** Milliseconds since the epoch, for `savedAt`. Defaults to `Date.now()`. */
  readonly clock?: () => number;
}

export type LoadResult<T> =
  | { readonly status: "empty" }
  | { readonly status: "loaded"; readonly data: T; readonly savedAt: number; readonly fromVersion: number }
  | { readonly status: "corrupt"; readonly backupKey: string; readonly error: string };

/** Something with add/removeEventListener: `document` or `window` in the browser, a stub in tests. */
export interface EventSource {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface AutosaveOptions<T> {
  readonly intervalMs: number;
  readonly getData: () => T;
  /** Usually `document` (visibilitychange). */
  readonly document?: EventSource & { readonly visibilityState?: string };
  /** Usually `window` (pagehide, for iOS Safari which skips visibilitychange on close). */
  readonly window?: EventSource;
}

/**
 * Versioned JSON saves. Reads upgrade old versions through the migrator; a save
 * that can't be read is copied to a backup key rather than overwritten.
 */
export class SaveManager<T> {
  private readonly o: SaveManagerOptions<T>;
  private readonly clock: () => number;

  constructor(options: SaveManagerOptions<T>) {
    this.o = options;
    this.clock = options.clock ?? (() => Date.now());
  }

  get backupKey(): string {
    return `${this.o.key}.corrupt`;
  }

  load(): LoadResult<T> {
    let raw: string | null;
    try {
      raw = this.o.storage.getItem(this.o.key);
    } catch (error) {
      console.warn("[save] could not read storage", error);
      return { status: "empty" };
    }
    if (raw === null || raw === "") return { status: "empty" };
    try {
      const parsed: unknown = JSON.parse(raw);
      const fromVersion = (parsed as { version?: unknown }).version;
      const env = this.o.migrator.migrate(parsed);
      return {
        status: "loaded",
        data: env.data,
        savedAt: env.savedAt,
        fromVersion: typeof fromVersion === "number" ? fromVersion : env.version,
      };
    } catch (error) {
      const message = error instanceof SaveMigrationError || error instanceof Error ? error.message : String(error);
      console.warn(`[save] save unreadable (${message}); backed up to ${this.backupKey}`);
      try {
        this.o.storage.setItem(this.backupKey, raw);
      } catch {
        // Nothing more we can do; never throw from load.
      }
      return { status: "corrupt", backupKey: this.backupKey, error: message };
    }
  }

  /** Returns false (and logs) if storage refused the write. */
  save(data: T): boolean {
    try {
      const env = this.o.migrator.wrap(data, this.clock());
      this.o.storage.setItem(this.o.key, JSON.stringify(env));
      return true;
    } catch (error) {
      console.warn("[save] write failed", error);
      return false;
    }
  }

  clear(): void {
    this.o.storage.removeItem(this.o.key);
  }

  /**
   * Save every `intervalMs`, when the tab is hidden, and on pagehide.
   * Returns a function that stops autosaving.
   */
  startAutosave(options: AutosaveOptions<T>): () => void {
    const saveNow = () => {
      this.save(options.getData());
    };
    const timer = setInterval(saveNow, options.intervalMs);
    const doc = options.document;
    const onVisibility = () => {
      if (!doc || doc.visibilityState === undefined || doc.visibilityState === "hidden") saveNow();
    };
    doc?.addEventListener("visibilitychange", onVisibility);
    options.window?.addEventListener("pagehide", saveNow);
    return () => {
      clearInterval(timer);
      doc?.removeEventListener("visibilitychange", onVisibility);
      options.window?.removeEventListener("pagehide", saveNow);
    };
  }
}
