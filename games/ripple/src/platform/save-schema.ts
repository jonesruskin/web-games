import { createMigrator } from "@studio/core";

/**
 * Ripple save format.
 * Version history (add a migration for every bump):
 *   v1 (M0): which letter the player is on, and the best result for each answered letter.
 */
export interface LetterRecord {
  /** Fewest nudges that completed it. */
  readonly nudges: number;
  /** 1 (complete) or 2 (at or under par). */
  readonly stars: number;
}

export interface RippleSave {
  current: number;
  letters: Record<string, LetterRecord>;
}

export const SAVE_KEY = "ripple/save";

export function emptySave(): RippleSave {
  return { current: 0, letters: {} };
}

export function isRippleSave(data: unknown): data is RippleSave {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Record<string, unknown>;
  if (!Number.isInteger(d.current) || (d.current as number) < 0) return false;
  if (typeof d.letters !== "object" || d.letters === null || Array.isArray(d.letters)) return false;
  return Object.values(d.letters as Record<string, unknown>).every((r) => {
    if (typeof r !== "object" || r === null) return false;
    const rec = r as Record<string, unknown>;
    return Number.isInteger(rec.nudges) && Number.isInteger(rec.stars);
  });
}

export const saveMigrator = createMigrator<RippleSave>({
  currentVersion: 1,
  migrations: {},
  validate: isRippleSave,
});
