/**
 * Every tunable number in Surface Day lives here (games/surface-day/CLAUDE.md, hard rule 2).
 * Values are the GDD's starting values; the balancing harness (M1+) tunes them.
 *
 * M0 holds the time model and radiation decay (GDD Section 5), plus the timings
 * the platform layer needs (autosave, ads). Later milestones add their sections.
 */

export interface IsotopeGroup {
  /** Stable id, used for locale keys and saves. */
  readonly id: "short" | "mid" | "long";
  /** Surface dose this group contributes at year 0. */
  readonly initialDose: number;
  readonly halfLifeYears: number;
}

export interface DoseThreshold {
  readonly id: "ring1" | "ring2" | "ring3" | "surfaceDay";
  /** Opens once the raw surface dose is at or below this. */
  readonly dose: number;
}

/** Per-room numbers (GDD Section 8). Index 0/1/2 = level 1/2/3. */
export interface RoomBalance {
  /** Scrap to build (also the base for upgrade costs). */
  readonly cost: number;
  /** Worker slots per level. */
  readonly workers: readonly [number, number, number];
  /** What each worker produces per real minute at level 1, if anything. */
  readonly output?: { readonly resource: "food" | "water" | "power" | "scrap" | "knowledge"; readonly perWorker: number };
  /** Power drawn when built and finished. */
  readonly powerDemand: number;
  /** Beds per level (Quarters only). */
  readonly beds?: readonly [number, number, number];
}

export const BALANCE = {
  /** GDD Section 5, "Clocks". */
  time: {
    /** Fixed simulation step rate (Hz). */
    simStepsPerSecond: 10,
    /** Active play: 1 game year = 90 real seconds. */
    activeSecondsPerYear: 90,
    /** Offline (Quiet Years): 1 game year = 30 real minutes. Used from M5. */
    offlineMinutesPerYear: 30,
    /** Offline progress is capped at 8 real hours (= 16 game years). Used from M5. */
    offlineCapHours: 8,
    /** The run starts at year 0.55 so the first halving lands 40 s in. */
    runStartYear: 0.55,
    /** Longest frame turned into sim steps; longer frames (frozen tab) are clamped. */
    maxFrameSeconds: 0.25,
  },

  /** GDD Section 5: D(t) = 800·2^(−t/1) + 160·2^(−t/8) + 40·2^(−t/30). */
  radiation: {
    isotopeGroups: [
      { id: "short", initialDose: 800, halfLifeYears: 1 },
      { id: "mid", initialDose: 160, halfLifeYears: 8 },
      { id: "long", initialDose: 40, halfLifeYears: 30 },
    ] as readonly IsotopeGroup[],
    /** Named thresholds, highest dose first (GDD Sections 5 and 10). */
    thresholds: [
      { id: "ring1", dose: 200 },
      { id: "ring2", dose: 40 },
      { id: "ring3", dose: 15 },
      /** Surface Day with no research needs raw dose ≤ 2. */
      { id: "surfaceDay", dose: 2 },
    ] as readonly DoseThreshold[],
    /** Numeric solver for "when will the dose reach X?" (dose only ever falls). */
    solver: { maxYearsAhead: 2000, iterations: 60 },
    /** Surface Day: effective dose ≤ 2 (GDD Section 5). Used from M4. */
    surfaceDay: {
      maxEffectiveDose: 2,
      deconShowerFactor: 0.5,
      shieldedHomesteadsFactor: 0.5,
      radHardyMajorityFactor: 0.8,
      radHardyMajorityShare: 0.5,
    },
  },

  /** Geiger counter (GDD Section 18): ticks per second = dose ÷ 100, clamped 0.2–8. */
  geiger: {
    dosePerTickPerSecond: 100,
    minTicksPerSecond: 0.2,
    maxTicksPerSecond: 8,
  },

  /** The opening (GDD Section 3). */
  opening: {
    /** Each story caption of the cold open stays this long unless tapped. */
    captionSeconds: 2.8,
    /** The last line ("6 people. 1 door…") holds longer, after the door slams. */
    finalCaptionSeconds: 3.6,
    /** "Every scripted beat has a 6-second auto-advance if the player ignores it." */
    beatAutoAdvanceSeconds: 6,
    /** 0:52 "Ana & Theo are expecting · 0:45" → the birth reveal at 1:37. */
    firstPregnancyAtSeconds: 52,
  },

  /** Resources (GDD Section 7). All rates are per real minute of active play. */
  economy: {
    start: { food: 80, water: 80, scrap: 60, knowledge: 0 },
    baseCaps: { food: 150, water: 150, scrap: 200 },
    /** Added per Storage room (scaled by its level multiplier). */
    capsPerStorage: { food: 250, water: 250, scrap: 300 },
    consumption: { adultFood: 1, adultWater: 1, childFood: 0.5, childWater: 0.5 },
    elderKnowledgePerMinute: 1,
    /** Economy rates are recomputed this often (ticks) and applied every tick in between. */
    rateRecalcTicks: 10,
    /** How many recent events the simulation keeps for the UI. */
    eventLogSize: 64,
  },

  /** Rooms (GDD Section 8). */
  rooms: {
    airlock: { cost: 60, workers: [1, 2, 3], powerDemand: 1 },
    quarters: { cost: 30, workers: [0, 0, 0], powerDemand: 1, beds: [4, 6, 8] },
    hydroponics: { cost: 40, workers: [2, 3, 4], output: { resource: "food", perWorker: 3 }, powerDemand: 2 },
    water: { cost: 40, workers: [2, 3, 4], output: { resource: "water", perWorker: 3 }, powerDemand: 2 },
    generator: { cost: 50, workers: [2, 3, 4], output: { resource: "power", perWorker: 4 }, powerDemand: 0 },
    storage: { cost: 35, workers: [0, 0, 0], powerDemand: 0 },
    commons: { cost: 50, workers: [1, 2, 3], powerDemand: 2 },
    school: { cost: 60, workers: [1, 2, 3], powerDemand: 2 },
    archive: { cost: 60, workers: [2, 3, 4], output: { resource: "knowledge", perWorker: 2 }, powerDemand: 2 },
    clinic: { cost: 60, workers: [1, 2, 3], powerDemand: 2 },
    workshop: { cost: 70, workers: [2, 3, 4], output: { resource: "scrap", perWorker: 1 }, powerDemand: 2 },
  } satisfies Record<string, RoomBalance>,

  building: {
    buildSeconds: 30,
    /** Each level up costs this × the previous cost (build cost for L1→L2). */
    upgradeCostMultiplier: 2.5,
    /** Output (and Storage capacity, Clinic speed) multiplier per level above 1. */
    levelOutputMultiplier: 1.6,
    maxLevel: 3,
    /** A new floor costs this × the floor number (floor 3 = 120). */
    digCostPerFloor: 40,
    gridWidth: 3,
    /** Unlocks by minutes of active play (GDD Section 8). Others unlock on events. */
    unlockMinutes: { storage: 1, commons: 2, archive: 8, workshop: 8 },
  },

  /** Morale (GDD Sections 7 and 9). */
  morale: {
    start: 70,
    max: 100,
    /** Inspired ≥ 80: +15%. Low 15–29: −30%. Despair < 15: no work until morale recovers past 20. */
    inspiredFrom: 80,
    inspiredOutput: 1.15,
    lowBelow: 30,
    lowOutput: 0.7,
    despairBelow: 15,
    despairRecoverAbove: 20,
    storesFullShare: 0.5,
    storesFullGainPerMinute: 2,
    storesFullGainUpTo: 70,
    /** M1 assumption: 70 is the resting level, so boosts above it (festivals, births) fade by this much a minute. */
    easeBackAbovePerMinute: 1,
    shortageLossPerMinute: 2,
    crowdingPerExtraPerson: 5,
    crowdingMaxPenalty: 30,
    festival: 15,
    birthInFamily: 10,
    deathInFamily: 20,
    deathRecoveryMinutes: 5,
    /** Pairing: "both having morale over 70". */
    pairingMoraleAbove: 70,
  },

  /** Shortages are soft (GDD Section 7). */
  shortage: {
    workMultiplier: 0.75,
    illAfterMinutes: 3,
  },

  clinic: {
    healMinutes: 3,
    /** Without a staffed Clinic, sickness still passes, just slower. */
    noClinicSlowdown: 3,
  },

  commons: {
    festivalFoodCost: 20,
    festivalCooldownMinutes: 3,
  },

  /** Life stages (GDD Section 6). */
  life: {
    adultAge: 16,
    elderAge: 60,
    /** GDD starting values 20–40; tuned in M1 (harness: founders could only have ~3 children). */
    fertileFrom: 18,
    fertileTo: 45,
    passingAgeMin: 72,
    passingAgeMax: 80,
    elderWorkMultiplier: 0.5,
  },

  /** Pairing and births (GDD Section 6). Inheritance rules arrive in M3. */
  pairing: {
    baseCompatibility: 50,
    sharedHobby: 10,
    sameQuarters: 10,
    bothHappy: 10,
    coupleFrom: 60,
    bondYears: 2,
    pregnancyYears: 0.5,
    yearsBetweenChildren: 3,
    softCapChildren: 4,
    /** Chance per game year that a ready couple starts expecting (M1 assumption, tuned by the harness). */
    conceptionPerYear: 1.0,
    hobbies: 6,
  },

  /** Trait effects that matter before M3 (GDD Section 6). */
  traits: {
    workBonus: 1.5,
    restlessWork: 1.2,
    warmHeartMorale: 5,
    glumMorale: -5,
    leaderRoom: 1.15,
    sparkRoom: 1.4,
    clumsyRoom: 0.9,
    heartyFood: 0.7,
    longLivedYears: 8,
    frailYears: -15,
    matchmakerBond: 2,
    storytellerFestival: 1.5,
    steadyHandsHeal: 1.5,
    twinChance: 0.25,
  },

  /**
   * Expeditions (GDD Section 10). M1 has the core: trips, scrap and dose.
   * Event cards, story cards, Wanderers and special finds arrive in M3.
   */
  expeditions: {
    rings: {
      ring1: { tripMinutes: 2, hotspot: 1, scrapMin: 20, scrapMax: 30 },
      ring2: { tripMinutes: 5, hotspot: 2.5, scrapMin: 50, scrapMax: 80 },
      ring3: { tripMinutes: 10, hotspot: 6, scrapMin: 120, scrapMax: 180 },
    },
    /** dose = D(t) × minutes × hotspot × suit × traits × 0.1 */
    doseFactor: 0.1,
    suitMk1: 1.0,
    startingSuits: 2,
    radHardy: 0.6,
    clumsy: 1.25,
    geigerSense: 0.3,
    scavengerScrap: 1.4,
    pathfinderSpeed: 0.7,
    sickFrom: 50,
    severeFrom: 100,
    severeLostChance: 0.3,
    sickMinutes: 3,
    severeSickMinutes: 6,
    /** Every 25 lifetime dose costs 1 year of lifespan. */
    lifetimeDosePerYear: 25,
  },

  /** Research (GDD Section 12). The tree itself arrives in M4. */
  research: {
    tierCosts: [20, 40, 80, 160, 320],
  },

  /** Faces (GDD Sections 6 and 18): parts come from either guardian; accessories are personal. */
  faces: {
    accessoryChance: 0.25,
  },

  /** Saves (games/surface-day/CLAUDE.md, hard rule 6). */
  saves: {
    autosaveIntervalSeconds: 30,
  },

  /** Ads (GDD Section 16). Wired to game moments in M5. */
  ads: {
    /** "Never two ads in a row": minimum gap between ads. Assumed 3 min (the SDK's midgame interval). */
    minGapSeconds: 180,
    /** "No ad in the first 3 minutes except an offer the player taps." */
    noUnaskedAdsBeforeSeconds: 180,
  },

  platform: {
    /** Give up waiting for the CrazyGames SDK after this long and run with the local mock. */
    sdkTimeoutSeconds: 5,
  },
} as const;
