/**
 * The 11 room types (GDD Section 8). Numbers live in balance.ts; this is the data
 * that isn't a number: how each room unlocks and what it is for.
 */
export const ROOM_TYPES = [
  "airlock",
  "quarters",
  "hydroponics",
  "water",
  "generator",
  "storage",
  "commons",
  "school",
  "archive",
  "clinic",
  "workshop",
] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export type UnlockRule =
  | { readonly kind: "prebuilt" }
  | { readonly kind: "minutes" }
  | { readonly kind: "firstBirth" }
  /** GDD: "first expedition" (M3). Until expeditions exist, the first illness unlocks it too. */
  | { readonly kind: "firstExpeditionOrIllness" };

export const ROOM_UNLOCKS: Readonly<Record<RoomType, UnlockRule>> = {
  airlock: { kind: "prebuilt" },
  quarters: { kind: "prebuilt" },
  hydroponics: { kind: "prebuilt" },
  water: { kind: "prebuilt" },
  generator: { kind: "prebuilt" },
  storage: { kind: "minutes" },
  commons: { kind: "minutes" },
  school: { kind: "firstBirth" },
  archive: { kind: "minutes" },
  clinic: { kind: "firstExpeditionOrIllness" },
  workshop: { kind: "minutes" },
};

/** Rooms that can't be built a second time. */
export const UNIQUE_ROOMS: ReadonlySet<RoomType> = new Set<RoomType>(["airlock"]);
