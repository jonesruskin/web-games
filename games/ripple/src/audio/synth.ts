/**
 * Every sound in Ripple is synthesised here with Web Audio (no audio files, nothing to license).
 * Short, soft and woody: the village should sound like a music box, not an arcade.
 */
export type Sound = "chop" | "hammer" | "built" | "coin" | "quest" | "era" | "flood" | "rewind" | "winter" | "leave" | "arrive" | "tap" | "deny" | "plant" | "fanfare" | "storm" | "fire";

/** Shortest gap between two plays of the same sound (seconds), so busy villages do not roar. */
const MIN_GAP: Readonly<Record<Sound, number>> = {
  chop: 0.12,
  hammer: 0.15,
  built: 0.2,
  coin: 0.09,
  quest: 0.5,
  era: 1,
  flood: 2,
  rewind: 1,
  winter: 1,
  leave: 1,
  arrive: 0.5,
  tap: 0.03,
  deny: 0.2,
  plant: 0.15,
  fanfare: 1,
  storm: 2,
  fire: 1.5,
};

const MASTER = 0.5;

export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<Sound, number>();
  private muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : MASTER;
  }

  /** Browsers only allow audio after a user gesture: call this from one. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      d[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }

  /** Pause all sound (ads, hidden tab) without losing the mute setting. */
  suspend(): void {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  play(sound: Sound, volume = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (now - (this.last.get(sound) ?? -1) < MIN_GAP[sound]) return;
    this.last.set(sound, now);
    switch (sound) {
      case "chop":
        this.thock(now, 190 + Math.random() * 40, 0.08, 0.35 * volume, 1800);
        break;
      case "hammer":
        this.thock(now, 320 + Math.random() * 60, 0.05, 0.22 * volume, 3200);
        break;
      case "plant":
        this.noiseHit(now, 0.12, 900, 0.12 * volume);
        this.tone(now + 0.03, 660, 0.12, 0.05 * volume, "sine");
        break;
      case "coin":
        this.tone(now, 1320 + Math.random() * 80, 0.12, 0.05 * volume, "triangle");
        break;
      case "built":
        this.tone(now, 523, 0.25, 0.12, "triangle");
        this.tone(now + 0.09, 784, 0.35, 0.12, "triangle");
        break;
      case "arrive":
        this.bell(now, 880, 0.9, 0.1);
        this.bell(now + 0.15, 1175, 0.9, 0.08);
        break;
      case "quest":
        [659, 784, 988, 1319].forEach((f, k) => this.tone(now + k * 0.08, f, 0.4, 0.1, "triangle"));
        break;
      case "era":
      case "fanfare":
        [392, 494, 587, 784].forEach((f) => this.tone(now, f, 1.4, 0.07, "sawtooth", 1600));
        [784, 988, 1175].forEach((f, k) => this.tone(now + 0.35 + k * 0.12, f, 0.6, 0.08, "triangle"));
        break;
      case "flood":
        this.swell(now, 2.2, 350, 0.3);
        break;
      case "winter":
        this.swell(now, 1.6, 1800, 0.08);
        break;
      case "storm":
        // Howling wind, then a roll of thunder.
        this.swell(now, 2.6, 600, 0.22);
        this.thock(now + 0.6, 55, 0.6, 0.35, 160);
        break;
      case "fire":
        // Crackling: a burst of short, bright snaps over a low roar.
        this.swell(now, 1.4, 900, 0.1);
        for (let k = 0; k < 7; k++) this.noiseHit(now + k * 0.11 + Math.random() * 0.05, 0.03, 2600 + Math.random() * 1800, 0.12);
        break;
      case "leave":
        [523, 440, 349].forEach((f, k) => this.tone(now + k * 0.18, f, 0.5, 0.09, "triangle"));
        break;
      case "rewind": {
        // A tape running backwards: a falling sweep with a flutter.
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(1400, now);
        o.frequency.exponentialRampToValueAtTime(90, now + 1.1);
        lfo.frequency.value = 18;
        lg.gain.value = 40;
        lfo.connect(lg).connect(o.frequency);
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 2200;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.12, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        o.connect(f).connect(g).connect(this.master);
        o.start(now);
        lfo.start(now);
        o.stop(now + 1.25);
        lfo.stop(now + 1.25);
        this.bell(now + 1.15, 660, 1.2, 0.1);
        break;
      }
      case "tap":
        this.tone(now, 900, 0.05, 0.05, "sine");
        break;
      case "deny":
        this.tone(now, 180, 0.15, 0.1, "square", 900);
        break;
    }
  }

  private out(): GainNode {
    if (!this.master) throw new Error("audio not started");
    return this.master;
  }

  private tone(t: number, freq: number, dur: number, vol: number, type: OscillatorType, cutoff = 6000): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = type;
    o.frequency.value = freq;
    f.type = "lowpass";
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.out());
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private bell(t: number, freq: number, dur: number, vol: number): void {
    this.tone(t, freq, dur, vol, "sine");
    this.tone(t, freq * 2.76, dur * 0.4, vol * 0.3, "sine");
  }

  /** A woody knock: a pitched click falling fast, plus a burst of filtered noise. */
  private thock(t: number, freq: number, dur: number, vol: number, band: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq * 2, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
    o.connect(g).connect(this.out());
    o.start(t);
    o.stop(t + dur * 2);
    this.noiseHit(t, dur, band, vol * 0.6);
  }

  private noiseHit(t: number, dur: number, band: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = band;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out());
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /** Rushing water or wind: noise swelling through a sweeping filter. */
  private swell(t: number, dur: number, band: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(band * 0.4, t);
    f.frequency.linearRampToValueAtTime(band * 1.6, t + dur * 0.4);
    f.frequency.linearRampToValueAtTime(band * 0.5, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out());
    src.start(t);
    src.stop(t + dur + 0.05);
  }
}
