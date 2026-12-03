/**
 * Every number in Ripple lives here (games/ripple/CLAUDE.md, hard rule 2).
 * The GDD's numbers are starting values; tune them here, never in logic.
 */
export const BALANCE = {
  time: {
    /** The dial runs from the first year to the last, one sim step per year. */
    startYear: 1900,
    endYear: 2100,
    /** Nudges can be placed on years that are a multiple of this (keeps the dial readable). */
    nudgeYearStep: 1,
  },

  forest: {
    /** A tree counts as mature (seeds neighbours, gives wood, shelters beavers) at this age. */
    matureAge: 6,
    /** Yearly chance that a meadow with exactly one mature forest neighbour becomes a sapling. */
    spreadChanceOne: 0.04,
    /** Yearly chance with two or more mature forest neighbours. */
    spreadChanceTwo: 0.12,
    /** Yearly chance that birds drop a seed on an open meadow with no forest next to it. */
    wildSeedChance: 0.006,
    /** Forest age is stored in a byte, so it stops counting here. */
    maxAge: 250,
    /** Starting forests on the map begin at this age. */
    startAge: 20,
  },

  beavers: {
    /** A river tile needs this many mature forest neighbours to attract beavers... */
    forestNeighbors: 3,
    /** ...for this many years in a row before they build a dam there. */
    settleYears: 4,
  },

  town: {
    /** Wood must come from a mature forest within this many tiles of the new building. */
    woodRange: 3,
    houseWood: 1,
    millWood: 2,
    bakeryWood: 1,
    /** Farms start once the town has this many houses. */
    farmMinHouses: 2,
    /** The mill needs this many farms. */
    millMinFarms: 3,
    /** The bakery needs a mill and this many houses. */
    bakeryMinHouses: 5,
    /** The bakery must stand within this many tiles of the mill. */
    bakeryMillRange: 2,
    /** A household's children found their own household after this many years. */
    generationYears: 26,
    /** Every household burns one mature tree in wood range this often (firewood); with none, it moves away. */
    fuelYears: 10,
    /** Safety cap on households on one island. */
    maxHouseholds: 40,
  },

  floods: {
    /** A flooded building leaves a ruin for this many years before the land is meadow again. */
    ruinYears: 6,
  },

  reveal: {
    /** The fast-forward time-lapse: seconds of real time from the nudge year to the end year. */
    seconds: 5,
    /** Shortest reveal, for nudges placed late in the timeline. */
    minSeconds: 1.5,
    /** Animation steps per second (fixed step, so 60, 144 and 165 Hz look the same). */
    stepsPerSecond: 60,
    /** Longest frame turned into animation steps (hidden tabs do not burst). */
    maxFrameSeconds: 0.25,
  },

  ledger: {
    /** The ripple ledger shows at most this many caused events. */
    maxEntries: 6,
  },

  saves: {
    autosaveIntervalSeconds: 30,
  },

  platform: {
    /** How long to wait for the CrazyGames SDK script before falling back to the mock. */
    sdkTimeoutSeconds: 5,
  },
} as const;

export type Balance = typeof BALANCE;
