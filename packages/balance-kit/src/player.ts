/**
 * Playing one simulated player: a bot drives a headless simulation, probes record
 * when milestones first happen, and metrics are read at the end.
 */

/** The smallest thing the kit needs from a game's simulation. */
export interface HeadlessSim {
  readonly tick: number;
  step(): void;
}

export interface Bot<S extends HeadlessSim> {
  /** Look at the simulation and act on it (through the game's own command API). */
  decide(sim: S): void;
}

/** A named milestone: the first tick at which `reached` is true. */
export interface Probe<S extends HeadlessSim> {
  readonly id: string;
  reached(sim: S): boolean;
}

export interface PlayerSpec<S extends HeadlessSim> {
  readonly sim: S;
  readonly bot: Bot<S>;
  /** The bot decides once every this many ticks. */
  readonly decideEvery: number;
  readonly maxTicks: number;
  readonly probes: readonly Probe<S>[];
  /** Check probes every this many ticks (default 1). Higher is faster, less precise. */
  readonly probeEvery?: number;
  /** Read once at the end. */
  readonly metrics: (sim: S) => Record<string, number>;
  /** Optional: sample these values every `sampleEvery` ticks (for charts over time). */
  readonly sample?: (sim: S) => Record<string, number>;
  readonly sampleEvery?: number;
}

export interface PlayerResult {
  readonly seed: number;
  readonly style: string;
  /** Tick of first reach per probe id, or null if never reached. */
  readonly milestones: Record<string, number | null>;
  readonly metrics: Record<string, number>;
  /** Sampled series: one array per key, one value per sample. */
  readonly samples: Record<string, number[]>;
}

export function playPlayer<S extends HeadlessSim>(spec: PlayerSpec<S>, seed: number, style: string): PlayerResult {
  const { sim, bot, decideEvery, maxTicks, probes } = spec;
  const milestones: Record<string, number | null> = {};
  const pending = new Set(probes.map((p) => p.id));
  for (const p of probes) milestones[p.id] = null;
  const samples: Record<string, number[]> = {};
  const sampleEvery = spec.sampleEvery ?? 0;
  const probeEvery = Math.max(1, spec.probeEvery ?? 1);

  for (let i = 0; i < maxTicks; i++) {
    if (i % decideEvery === 0) bot.decide(sim);
    if (pending.size > 0 && i % probeEvery === 0) {
      for (const p of probes) {
        if (pending.has(p.id) && p.reached(sim)) {
          milestones[p.id] = sim.tick;
          pending.delete(p.id);
        }
      }
    }
    if (spec.sample && sampleEvery > 0 && i % sampleEvery === 0) {
      for (const [k, v] of Object.entries(spec.sample(sim))) (samples[k] ??= []).push(v);
    }
    sim.step();
  }
  return { seed, style, milestones, metrics: spec.metrics(sim), samples };
}
