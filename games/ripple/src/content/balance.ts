/**
 * Every number in Ripple lives here (games/ripple/CLAUDE.md, hard rule 3).
 * Starting values from the GDD; tune them with the balancing bots (tools/balance).
 */
export const BALANCE = {
  time: {
    startYear: 1900,
    endYear: 2100,
    /** Simulation steps per real second at 1× speed. */
    ticksPerSecond: 10,
    /** Steps in one game year (4 s at 1×, so a whole run is about 13 minutes). */
    ticksPerYear: 40,
    /** The step in the year when winter settles (food and firewood are taken). */
    winterTick: 36,
    /** Speeds the player can pick. */
    speeds: [0, 1, 2, 4],
    /** Longest real frame turned into sim steps (hidden tabs do not burst). */
    maxFrameSeconds: 0.25,
  },

  start: {
    wood: 40,
    food: 30,
    stone: 0,
    /** The founding family: adults and children. */
    adults: 2,
    children: 2,
    /** Share of open meadow tiles that start with a lone tree. */
    meadowTreeChance: 0.18,
    /** Trees on the map's forest tiles start this many years old, plus up to `ageSpread`. */
    forestAge: 14,
    ageSpread: 30,
  },

  trees: {
    /** Tree places on each land tile. */
    slots: 4,
    /** Years for a sapling to grow into a tree that can be felled. */
    matureYears: 12,
    /** Yearly chance that a grown tree drops a seed on a free place nearby. */
    seedChance: 0.07,
    /** How far seeds fall, in tiles. */
    seedRange: 1,
    /** Steps a felled tree takes to fall. */
    fallTicks: 8,
    /** Years a stump takes to rot away (it blocks replanting). */
    stumpYears: 6,
    /** Wood one felled tree gives. */
    logWood: 5,
  },

  villagers: {
    /** Tiles walked per step at 1× (before upgrades). */
    walkPerTick: 0.24,
    /** Age at which children start to work. */
    workAge: 14,
    /** Age at which elders retire to the mainland. */
    retireAge: 72,
    /** Starting age range for arriving adults. */
    adultAgeMin: 19,
    adultAgeSpread: 16,
    /** Steps of work for each job action. */
    chopTicks: 14,
    plantTicks: 10,
    fishTicks: 26,
    quarryTicks: 24,
    haulTicks: 4,
    /** Adults with no job forage near home (berries, or deadwood when wood runs lower than food): steps per basket, its yield, range in tiles. */
    forageTicks: 12,
    forageFood: 1,
    forageRange: 2,
    /** Builders per construction site. */
    buildersPerSite: 2,
    /** Most villagers on an island (keeps the sim light). */
    max: 90,
  },

  economy: {
    /** Each person eats this much every winter. */
    foodPerPerson: 1,
    /** Each lived-in house burns this much wood every winter. */
    woodPerHouse: 1,
    /** Harsh winters multiply both. */
    harshWinterFactor: 2,
    /** A fisher's catch. */
    fishFood: 4,
    /** A quarry worker's load. */
    stoneLoad: 3,
    /** Farm: work steps for one harvest with one farmer, and the food it gives. */
    farmTicksPerHarvest: 60,
    farmHarvestFood: 8,
    /** A working mill raises harvests of farms within its range by this share. */
    millBonus: 0.5,
    millRange: 2,
    /** Farms on the flood plain grow this share more (river silt), which is why people build there. */
    siltBonus: 0.5,
    /** How far workers look for trees, free places and fields, in tiles. */
    workRange: 3,
    /** Storage at the dock, and per storehouse (each resource). */
    dockStorage: 120,
    storehouseStorage: 120,
    /** Share of a finished building's cost returned when it is pulled down. */
    demolishRefund: 0.5,
  },

  /** Weights for suggested building spots (tutorial hints and bots). */
  suggest: {
    /** Penalty per tile walked from the dock, and the most nearby tree tiles that count. */
    distance: 1,
    treeTilesCap: 10,
    floodRisk: 6,
    silt: 3,
    treeTile: 1,
    openTile: 0.5,
    protects: 4,
  },

  people: {
    /** Yearly chance a house with room has a baby, when food is plentiful. */
    birthChance: 0.22,
    /** "Plentiful": food in store per person. */
    plentyFoodPerPerson: 2,
    /** Yearly chance a newcomer family arrives when houses have room and people are happy. */
    arrivalChance: 0.45,
    arrivalHappiness: 50,
    arrivalAdults: 2,
    /** Happiness: starting value, and its limits. */
    happinessStart: 65,
    happinessMax: 100,
    /** Lost each winter for every person without food or warmth, and for each homeless person. */
    hungerPenalty: 6,
    homelessPenalty: 3,
    /** Regained each winter when everyone is fed, warm and housed. */
    contentGain: 6,
    /** Each well adds this to the happiness ceiling and gain (up to `maxWells`). */
    wellGain: 2,
    maxWells: 3,
    /** Below this happiness, after a hungry winter, the hungriest family leaves. */
    leaveHappiness: 45,
  },

  floods: {
    /** The flood rises over this many steps, then falls. */
    durationTicks: 30,
    /** The step in the year when it peaks. */
    peakTick: 18,
    /** Land within this many tiles of the river floods. */
    reach: 1,
    /** A levee protects land within this many tiles of it. */
    leveeReach: 2,
    /** Saplings younger than this many years drown. */
    saplingYears: 4,
    /** Ruins stand this many years. */
    ruinYears: 8,
  },

  eras: {
    /** People and houses needed for the Village era. */
    villagePeople: 14,
    villageHouses: 4,
  },

  timeline: {
    /** Rewind choices, in years. */
    rewindYears: [5, 10, 25],
    /** Rewinds per run before upgrades. */
    charges: 1,
    /** How many years ahead the dial shows disasters, before upgrades. */
    foresightYears: 15,
    /** Years of snapshots kept for rewinding. */
    keepYears: 60,
    /** Erased buildings show as echoes for this many years after the rewind point. */
    echoYears: 30,
    /** Footprints wear a path; wear fades by this share each year. */
    pathFade: 0.35,
    /** Wear added per footstep on a tile, and its cap. */
    stepWear: 1,
    maxWear: 40,
  },

  legacy: {
    perPerson: 10,
    perBuilding: 4,
    perFamily: 25,
    perQuest: 30,
    /** Bonus for reaching the final year rather than collapsing. */
    finished: 100,
    /** Legacy points per Chrono energy earned. */
    pointsPerChrono: 25,
  },

  quests: {
    /** Letters open at once. */
    active: 3,
    /** Steps between quest checks. */
    checkTicks: 10,
  },

  saves: {
    autosaveIntervalSeconds: 30,
  },

  platform: {
    sdkTimeoutSeconds: 5,
  },
} as const;

export type Balance = typeof BALANCE;
