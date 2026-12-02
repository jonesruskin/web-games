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
