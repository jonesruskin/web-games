/**
 * Achievements (GDD Section 8): long-term goals across runs, each paying Chrono once. Checked by
 * the game controller from the run's facts; the ids double as locale keys `achievement.<id>`.
 */
export interface AchievementDef {
  readonly id: string;
  readonly chrono: number;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "finish", chrono: 10 },
  { id: "city", chrono: 10 },
  { id: "cityFast", chrono: 20 },
  { id: "people100", chrono: 20 },
  { id: "orrery", chrono: 25 },
  { id: "noRewind", chrono: 20 },
  { id: "unscathed", chrono: 30 },
  { id: "families15", chrono: 15 },
  { id: "townhouses10", chrono: 15 },
  { id: "gold150", chrono: 15 },
  { id: "fernholm", chrono: 20 },
  { id: "cinder", chrono: 30 },
  { id: "allIslands", chrono: 40 },
  { id: "daily", chrono: 10 },
  { id: "streak3", chrono: 20 },
  { id: "chronicle20", chrono: 25 },
];

/** Thresholds the checks use (kept here with the achievements they belong to). */
export const ACHIEVEMENT_GOALS = {
  cityBefore: 1980,
  people: 100,
  families: 15,
  townhouses: 10,
  gold: 150,
  streak: 3,
  chronicle: 20,
} as const;
