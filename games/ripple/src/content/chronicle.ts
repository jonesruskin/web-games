import { DISASTERS } from "../sim/types";
import { BUILD_MENU } from "./buildings";

/**
 * The Chronicle (GDD Section 8): firsts the player discovers across all runs. Each new entry pays
 * a little Chrono; the list shows what is still undiscovered as "???", a completionist hook.
 */
export const CHRONICLE: readonly string[] = [
  ...BUILD_MENU.map((k) => `build:${k}`),
  "townhouse",
  "era:2",
  "era:3",
  "era:4",
  ...DISASTERS.map((d) => `safe:${d}`),
  "rewind",
  "paradox",
  "finish",
];
