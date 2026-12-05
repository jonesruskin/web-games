/**
 * Every gameplay number in Foldfront (CLAUDE.md hard rule 2). Units: world units, seconds, folds.
 * Form stats are in forms.ts.
 */
export const BALANCE = {
  sim: {
    stepsPerSecond: 30,
    /** Snapshots are sent every N simulation steps (30 / 2 = 15 Hz). */
    snapshotEvery: 2,
    /** Entity ids are 16-bit on the wire. */
    idLimit: 0xffff,
  },

  world: {
    halfSize: 3000,
    /** Crafts closer than this to the edge are pushed back in. */
    edgeMargin: 120,
    edgePush: 1400,
    fortDistance: 2100,
    centreZoneRadius: 1100,
    /** Spatial hash cell size. */
    cellSize: 160,
  },

  teams: {
    count: 3,
    /** Angles (radians) of the three Forts around the centre: top, bottom-left, bottom-right. */
    fortAngles: [-Math.PI / 2, (5 * Math.PI) / 6, Math.PI / 6],
  },

  room: {
    maxCrews: 30,
    /** Bots keep the room at this many crews. */
    targetCrews: 24,
    viewHalfWidthMax: 1500,
    viewHalfHeightMax: 1000,
    viewMargin: 160,
    /** Bytes in an input message after its type byte. */
    inputBytes: 7,
  },

  match: {
    durationSeconds: 900,
    ceasefireSeconds: 100,
    intermissionSeconds: 12,
  },

  craft: {
    /** Velocity damping per second when not thrusting (fraction kept per second). */
    dragPerSecond: 0.06,
    respawnSeconds: 3,
    spawnShieldSeconds: 3,
    regenDelaySeconds: 3,
    /** Crafts colliding with crumples take this damage per second of overlap. */
    crumpleContactDps: 30,
    crumplePush: 900,
    craftPush: 600,
    /** Pick-up reach added to the craft's radius. */
    pickupReach: 30,
    /** Folds paid straight to the killer, by the victim's tier (index = tier - 1). */
    killBounty: [10, 20, 35, 55],
    /** Extra 1-fold scraps scattered on unfolding, by tier. */
    unfoldScraps: [4, 8, 12, 18],
    nameMaxLength: 16,
    /** Share of the lost tier's refold cost returned to the wallet on unfolding. */
    unfoldRefund: 0.6,
  },

  creases: {
    maxLevel: 5,
    costs: [15, 30, 55, 90, 140],
    hullPerLevel: 0.12,
    dartDamagePerLevel: 0.08,
    dartRatePerLevel: 0.05,
    wingsPerLevel: 0.05,
    chainLinksPerLevel: 3,
  },

  refold: {
    /** Cost to refold into a form of tier N (index = N - 1). */
    costs: [0, 50, 140, 300],
  },

  chain: {
    spacing: 15,
    linkRadius: 7,
    /** Distance from the craft centre to the first link, added to the craft radius. */
    gap: 6,
    /** Seconds between banked links while in the dock ring. */
    bankInterval: 0.06,
    goldValue: 4,
    /** Scattered links fly outward at this speed. */
    scatterSpeed: 160,
  },

  scrap: {
    radius: 8,
    lifeSeconds: 25,
    /** The craft that dropped a scrap cannot catch it again for this long. */
    dropperLockSeconds: 1.2,
    friction: 0.04,
    max: 600,
  },

  crumples: {
    target: 220,
    /** Fraction of spawns placed in the centre zone. */
    centreBias: 0.45,
    goldChance: 0.05,
    maxGold: 2,
    speedMin: 8,
    speedMax: 28,
    spinMax: 0.6,
    respawnPerSecond: 3,
    /** Never spawn closer than this to a Fort. */
    fortClearance: 420,
    /** By size: 0 small, 1 medium, 2 large, 3 golden. */
    sizes: [
      { radius: 22, hp: 30, scraps: 3, gold: 0, splitInto: -1, splitCount: 0 },
      { radius: 40, hp: 90, scraps: 5, gold: 0, splitInto: 0, splitCount: 2 },
      { radius: 70, hp: 240, scraps: 8, gold: 0, splitInto: 1, splitCount: 2 },
      { radius: 36, hp: 220, scraps: 0, gold: 7, splitInto: -1, splitCount: 0 },
    ],
    /** Spawn weights for sizes 0..2 (gold is rolled separately). */
    spawnWeights: [0.35, 0.4, 0.25],
  },

  forts: {
    heartRadius: 80,
    dockRadius: 210,
    turretOrbit: 130,
    turretRange: 480,
    turretReload: 1.0,
    turretDartSpeed: 900,
    turretDartLife: 0.8,
    turretBaseDamage: 10,
    turretDamagePerLevel: 2,
    /** Fund needed for levels 1..5. */
    levelFund: [0, 300, 900, 2000, 4000],
    baseHp: 2400,
    hpPerLevel: 1200,
    /** Turrets at level 1; one more per level. */
    baseTurrets: 2,
    regenDelaySeconds: 8,
    regenFractionPerSecond: 0.01,
    /** After this many seconds Forts stop regenerating (overtime pressure). */
    regenEndsAtSeconds: 600,
    turretSpin: 0.4,
  },

  darts: {
    /** Damage multiplier when a dart hits a crumple (mining is a bit faster than fighting). */
    crumpleMultiplier: 1.2,
    /** Damage multiplier against Forts. */
    fortMultiplier: 1,
    max: 900,
  },

  abilities: {
    lotusLife: 12,
    lotusMax: 2,
    lotusRange: 520,
    lotusReload: 0.45,
    lotusDamage: 11,
    lotusRadius: 22,
    lotusHp: 160,
    ramFortDamage: 450,
    ramCraftDamage: 90,
    snipDamage: 30,
    homingRange: 700,
    magnetPull: 460,
    streamerSpeed: 720,
    streamerLife: 0.42,
    swarmSpeed: 720,
    swarmLife: 1.3,
    swarmHoming: 4.5,
    swarmSpread: 1.4,
    lanceRadius: 9,
    turretDartRadius: 5,
    dashPush: 300,
  },

  bots: {
    /** Bots think every N steps. */
    thinkEvery: 3,
    aimJitter: 0.12,
    engageRange: 500,
    /** While pushing a Fort, raiders only fight crafts this close. */
    pushEngageRange: 280,
    fleeHpFraction: 0.3,
    /** Bank when the chain is at least this full. */
    bankFraction: 0.75,
    raidAfterSeconds: 180,
    raidMinTier: 2,
    /** Miners join raids only this late, and only at tier 3+. */
    minerRaidAfterSeconds: 540,
    minerRaidMinTier: 3,
    /** Raiders gather at a rally point this far outside the target's turret range, then push together. */
    rallyOffset: 450,
    rallyRadius: 420,
    rallySize: 3,
    pushSeconds: 45,
    raidHpFraction: 0.4,
    abilityChance: 0.04,
    leadFactor: 0.8,
    orbitDistance: 260,
    /** Chance per think that a bot spends spare folds on a crease. */
    creaseChance: 0.3,
    names: {
      first: ["Paper", "Fold", "Crease", "Kami", "Tsuru", "Pleat", "Ink", "Quill", "Wisp", "Moth", "Nori", "Sumi", "Tako", "Rook", "Pip", "Zig", "Lumen", "Echo", "Sora", "Kiri"],
      second: ["fox", "wing", "tail", "star", "smith", "drift", "leaf", "spark", "byte", "loop", "dash", "moon", "jet", "fern", "kit", "ray", "hop", "glow"],
      /** Bots get a number suffix up to this. */
      suffixMax: 99,
      /** Fraction of bots with a suffix. */
      suffixChance: 0.4,
    },
  },

  scoring: {
    /** Score per point of Fort damage dealt. */
    fortDamage: 0.05,
  },

  platform: {
    sdkTimeoutSeconds: 4,
    serverConnectTimeoutSeconds: 4,
  },

  client: {
    interpolationDelayMs: 110,
    /** World units visible across the shorter screen axis, by tier. */
    viewSpanByTier: [780, 840, 910, 1000],
    predictionSnap: 220,
    predictionBlendPerSecond: 10,
    inputSendHz: 30,
    rewardedCooldownSeconds: 0,
    midgameMinSecondsSinceStart: 180,
  },
} as const;

export type Balance = typeof BALANCE;
