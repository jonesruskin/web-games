/**
 * Versioned save migrations.
 *
 * Every save is wrapped in an envelope `{ version, savedAt, data }`. When the
 * game's save format changes, bump `currentVersion` and add a migration from the
 * previous version. Old saves are upgraded one step at a time (v1 -> v2 -> v3).
 */
export interface SaveEnvelope<T = unknown> {
  readonly version: number;
  /** Milliseconds since the Unix epoch, as given by the caller. */
  readonly savedAt: number;
  readonly data: T;
}

/** Upgrades data from version N-1 to version N. */
export type Migration = (data: unknown) => unknown;

export interface MigratorOptions<T> {
  readonly currentVersion: number;
  /** `migrations[n]` upgrades a version n-1 save to version n. Needed for 2..currentVersion. */
  readonly migrations: Readonly<Record<number, Migration>>;
  /** Final check on the upgraded data; throw or return false if it is not a valid T. */
  readonly validate: (data: unknown) => data is T;
}

export interface Migrator<T> {
  readonly currentVersion: number;
  wrap(data: T, savedAt: number): SaveEnvelope<T>;
  /** Upgrade any supported envelope to the current version. Throws SaveMigrationError. */
  migrate(raw: unknown): SaveEnvelope<T>;
}

export class SaveMigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaveMigrationError";
  }
}

function isEnvelope(raw: unknown): raw is SaveEnvelope {
  if (typeof raw !== "object" || raw === null) return false;
  const r = raw as Record<string, unknown>;
  return Number.isInteger(r.version) && typeof r.savedAt === "number" && "data" in r;
}

export function createMigrator<T>(options: MigratorOptions<T>): Migrator<T> {
  const { currentVersion, migrations, validate } = options;
  if (!Number.isInteger(currentVersion) || currentVersion < 1) {
    throw new RangeError("currentVersion must be an integer >= 1");
  }
  for (let v = 2; v <= currentVersion; v++) {
    if (typeof migrations[v] !== "function") {
      throw new RangeError(`Missing save migration to version ${v}`);
    }
  }

  return {
    currentVersion,
    wrap(data, savedAt) {
      return { version: currentVersion, savedAt, data };
    },
    migrate(raw) {
      if (!isEnvelope(raw)) throw new SaveMigrationError("Not a save envelope");
      if (raw.version < 1) throw new SaveMigrationError(`Unknown save version ${raw.version}`);
      if (raw.version > currentVersion) {
        throw new SaveMigrationError(
          `Save version ${raw.version} is newer than this build (version ${currentVersion})`,
        );
      }
      let data: unknown = raw.data;
      for (let v = raw.version + 1; v <= currentVersion; v++) {
        const step = migrations[v];
        if (!step) throw new SaveMigrationError(`Missing save migration to version ${v}`);
        data = step(data);
      }
      if (!validate(data)) throw new SaveMigrationError("Save data failed validation");
      return { version: currentVersion, savedAt: raw.savedAt, data };
    },
  };
}
