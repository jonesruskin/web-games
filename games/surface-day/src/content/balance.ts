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

export interface MissionDef {
  readonly id: string;
  /** rushes | sweeps | tiles | births | couples | festivals | level | floors | population | haul | rooms:<type> | zone:<zone> */
  readonly kind: string;
  readonly target: number;
  readonly reward: Partial<Record<"food" | "water" | "scrap" | "knowledge", number>>;
}

export const BALANCE = {
  /** GDD Section 5, "Clocks". */
  time: {
    /** Fixed simulation step rate (Hz). */
    simStepsPerSecond: 10,
    /** Active play: 1 game year = 90 real seconds. */
    activeSecondsPerYear: 90,
    /** Offline (Quiet Years): 1 game year = 30 real minutes. */
    offlineMinutesPerYear: 30,
    /** Offline progress is capped at 8 real hours (= 16 game years). */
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
    /**
     * Each level up costs this × the previous cost (build cost for L1→L2). Fun pass: 10 levels
     * of smaller steps instead of 3 big ones, so there is always another upgrade in reach.
     */
    upgradeCostMultiplier: 1.8,
    /** Output (and Storage capacity, Clinic speed) multiplier per level above 1. */
    levelOutputMultiplier: 1.35,
    maxLevel: 10,
    /** A new floor costs this × the floor number (floor 3 = 75), × digCostGrowth per floor past 3. */
    digCostPerFloor: 25,
    digCostGrowth: 1.3,
    /** Each room of a type you already own makes the next one cost this much more (idle-style scaling). */
    buildCostGrowth: 1.35,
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
   * Expeditions as Geiger Sweeps (GDD Sections 10 and 23): a push-your-luck run on a
   * fogged grid. Every uncovered tile adds dose; hidden hotspots add much more.
   */
  expeditions: {
    cols: 5,
    rows: 4,
    /**
     * Per zone: exposure (tile dose = surface dose × exposure × traits), hotspot count and
     * multiplier (a hotspot adds tile dose × hotspotMultiplier), airlock recharge after a run,
     * and loot: [kind, weight, min, max].
     */
    zones: {
      stacks: {
        exposure: 0.0027,
        hotspots: 3,
        hotspotMultiplier: 8,
        rechargeSeconds: 15,
        loot: [
          ["nothing", 22, 0, 0],
          ["scrap", 40, 3, 6],
          ["food", 14, 3, 6],
          ["water", 12, 3, 6],
          ["knowledge", 9, 2, 5],
          ["cache", 3, 14, 24],
        ],
      },
      ring1: {
        exposure: 0.02,
        hotspots: 4,
        hotspotMultiplier: 6,
        rechargeSeconds: 30,
        loot: [
          ["nothing", 14, 0, 0],
          ["scrap", 40, 5, 9],
          ["food", 14, 5, 10],
          ["water", 12, 5, 10],
          ["knowledge", 10, 4, 8],
          ["cache", 10, 20, 35],
        ],
      },
      ring2: {
        exposure: 0.15,
        hotspots: 5,
        hotspotMultiplier: 6,
        rechargeSeconds: 45,
        loot: [
          ["nothing", 10, 0, 0],
          ["scrap", 40, 12, 20],
          ["food", 14, 10, 18],
          ["water", 12, 10, 18],
          ["knowledge", 12, 8, 15],
          ["cache", 12, 50, 80],
        ],
      },
      ring3: {
        exposure: 0.6,
        hotspots: 6,
        hotspotMultiplier: 6,
        rechargeSeconds: 60,
        loot: [
          ["nothing", 8, 0, 0],
          ["scrap", 40, 25, 45],
          ["food", 12, 20, 35],
          ["water", 12, 20, 35],
          ["knowledge", 14, 15, 30],
          ["cache", 14, 120, 180],
        ],
      },
    },
    radHardy: 0.6,
    clumsy: 1.25,
    geigerSense: 0.3,
    /** Scavenger finds 40% more; Pathfinder's first step into the fog is free. */
    scavengerLoot: 1.4,
    sickFrom: 50,
    severeFrom: 100,
    severeLostChance: 0.3,
    sickMinutes: 3,
    severeSickMinutes: 6,
    /** Every 25 lifetime dose costs 1 year of lifespan. */
    lifetimeDosePerYear: 25,
  },

  /** Rush tapping (GDD Section 23): tap a staffed room for an instant burst of its output. */
  rush: {
    /** Charges each production room holds. */
    maxCharges: 6,
    /** Seconds to refill one charge. */
    rechargeSeconds: 5,
    /** Each tap yields this many minutes of the room's current output. */
    yieldMinutes: 0.25,
    /** Taps within this many seconds of each other build a combo. */
    comboWindowSeconds: 1.6,
    /** Extra multiplier per combo step, up to comboMax. */
    comboStep: 0.1,
    comboMax: 2,
  },

  /**
   * Missions (GDD Section 23): a chain of short goals, two on screen at a time.
   * kind + target are checked against the shelter; reward is paid on Claim.
   */
  /** GDD Section 7, "Offline progress (Quiet Years)". */
  quietYears: {
    /** Rooms run at 50% while the player is away (Night Owl rooms at 100%). */
    productionMultiplier: 0.5,
    /** People eat and drink at the same reduced pace, so nobody comes back to empty stores. */
    consumptionMultiplier: 0.5,
    /** Shorter absences catch up silently, without the welcome-back screen. */
    minAwayMinutesForSummary: 3,
    /** The "Double it" rewarded ad doubles the resources (never the time). */
    adMultiplier: 2,
    /**
     * "Expeditions continue" while away: one safe scavenging trip per this many real
     * minutes, in the furthest open zone, paying that zone's average loot for this many
     * tiles (no hotspots, no dose). The haul may go over the storage caps until it's spent.
     */
    scoutTripMinutes: 10,
    tilesPerTrip: 8,
  },

  /** Trait codex (GDD Section 23): the first time a trait appears in the shelter, it pays scrap by rarity. */
  codex: {
    discoveryScrap: { common: 10, uncommon: 20, rare: 40, gift: 80 },
  },

  /** GDD Section 13, "The daily broadcast": a free gift on the first open of each day. */
  daily: {
    giftScrap: 20,
    /** The gift also pays this many minutes of the shelter's scrap income, so it stays worth opening. */
    giftIncomeMinutes: 3,
    /** Each day in a row adds 25% to the gift, up to day 7. */
    streakStep: 0.25,
    streakMaxDays: 7,
    /** A brand-new player sees the Radio card only after this much play, so the opening stays clear. */
    notBeforeSeconds: 240,
    /** Number of radio lines in the locale file (broadcast.0 … broadcast.N-1). */
    broadcastLines: 12,
  },

  missions: [
    { id: "m01", kind: "rushes", target: 3, reward: { scrap: 15 } },
    { id: "m02", kind: "sweeps", target: 1, reward: { scrap: 20 } },
    { id: "m03", kind: "rooms:quarters", target: 2, reward: { food: 20, scrap: 15 } },
    { id: "m04", kind: "rushes", target: 25, reward: { scrap: 25 } },
    { id: "m05", kind: "tiles", target: 15, reward: { scrap: 30 } },
    { id: "m06", kind: "rooms:storage", target: 1, reward: { scrap: 35 } },
    { id: "m07", kind: "births", target: 1, reward: { food: 30, water: 30 } },
    { id: "m08", kind: "level", target: 2, reward: { scrap: 45 } },
    { id: "m09", kind: "rooms:commons", target: 1, reward: { scrap: 35 } },
    { id: "m10", kind: "festivals", target: 1, reward: { scrap: 30, food: 20 } },
    { id: "m11", kind: "sweeps", target: 6, reward: { scrap: 40 } },
    { id: "m12", kind: "couples", target: 1, reward: { scrap: 40 } },
    { id: "m13", kind: "zone:ring1", target: 1, reward: { scrap: 60 } },
    { id: "m14", kind: "rooms:workshop", target: 1, reward: { scrap: 50 } },
    { id: "m15", kind: "floors", target: 3, reward: { scrap: 60 } },
    { id: "m16", kind: "haul", target: 60, reward: { scrap: 40, knowledge: 20 } },
    { id: "m17", kind: "population", target: 9, reward: { scrap: 60 } },
    { id: "m18", kind: "rooms:archive", target: 1, reward: { scrap: 50 } },
    { id: "m19", kind: "level", target: 3, reward: { scrap: 90 } },
    { id: "m20", kind: "births", target: 3, reward: { food: 60, water: 60 } },
    { id: "m21", kind: "rushes", target: 300, reward: { scrap: 90 } },
    { id: "m22", kind: "population", target: 12, reward: { scrap: 110 } },
    { id: "m23", kind: "sweeps", target: 25, reward: { scrap: 110 } },
    { id: "m24", kind: "floors", target: 4, reward: { scrap: 130 } },
    { id: "m25", kind: "zone:ring2", target: 1, reward: { scrap: 180 } },
    { id: "m26", kind: "population", target: 16, reward: { scrap: 180 } },
    { id: "m27", kind: "haul", target: 250, reward: { scrap: 200, knowledge: 60 } },
    { id: "m28", kind: "births", target: 10, reward: { food: 120, water: 120 } },
  ] as readonly MissionDef[],
  /** How many missions are on screen at once. */
  activeMissions: 2,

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
