/**
 * Sound, synthesised with the Web Audio API (no audio files; GDD Section 18).
 * Starts on the first tap (browsers require a gesture). Mute obeys the player's
 * button and the portal's muteAudio setting.
 */
export type Sound =
  | "tap"
  | "coin"
  | "build"
  | "upgrade"
  | "claim"
  | "birth"
  | "reveal"
  | "loot"
  | "hotspot"
  | "home"
  | "click"
  | "error";

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private portalMuted = false;
  private adMuted = false;
  private geigerRate = 0;
  private geigerTimer = 0;

  /** Call from a user gesture. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.effectiveMuted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.scheduleGeiger();
    } catch {
      this.ctx = null;
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  private get effectiveMuted(): boolean {
    return this.muted || this.portalMuted || this.adMuted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyVolume();
  }

  setPortalMuted(m: boolean): void {
    this.portalMuted = m;
    this.applyVolume();
  }

  /** Silence while an ad plays (CrazyGames requirement). */
  setAdMuted(m: boolean): void {
    this.adMuted = m;
    this.applyVolume();
  }

  private applyVolume(): void {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.effectiveMuted ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  /** The Geiger counter follows the real surface dose (GDD Section 18). */
  setGeigerRate(ticksPerSecond: number): void {
    this.geigerRate = ticksPerSecond;
  }

  private scheduleGeiger(): void {
    window.clearTimeout(this.geigerTimer);
    const rate = Math.max(0.05, this.geigerRate);
    const gap = (-Math.log(1 - Math.random()) / rate) * 1000;
    this.geigerTimer = window.setTimeout(() => {
      this.click(0.06);
      this.scheduleGeiger();
    }, gap);
  }

  private click(volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.effectiveMuted) return;
    const len = Math.floor(ctx.sampleRate * 0.004);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.master);
    src.start();
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, volume: number, slideTo?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  play(sound: Sound, combo = 0): void {
    if (!this.ctx || this.effectiveMuted) return;
    const semis = (n: number) => Math.pow(2, n / 12);
    switch (sound) {
      case "tap": {
        // A soft pluck that climbs with the combo.
        const f = 330 * semis(Math.min(combo, 12));
        this.tone(f, 0, 0.12, "triangle", 0.25);
        this.tone(f * 2, 0, 0.06, "sine", 0.08);
        break;
      }
      case "coin":
        this.tone(1320, 0, 0.08, "square", 0.05);
        this.tone(1760, 0.05, 0.12, "square", 0.05);
        break;
      case "build":
        this.tone(140, 0, 0.25, "sine", 0.35, 70);
        this.tone(420, 0.02, 0.1, "triangle", 0.1);
        break;
      case "upgrade":
        [0, 4, 7, 12].forEach((n, i) => this.tone(392 * semis(n), i * 0.06, 0.18, "triangle", 0.18));
        break;
      case "claim":
        [0, 4, 7, 12, 16].forEach((n, i) => this.tone(523 * semis(n), i * 0.07, 0.25, "square", 0.07));
        this.tone(1046, 0.36, 0.5, "triangle", 0.15);
        break;
      case "birth":
        // A little music-box phrase (GDD Section 18).
        [0, 7, 12, 11, 7, 9, 12, 16].forEach((n, i) => this.tone(784 * semis(n), i * 0.16, 0.6, "sine", 0.14));
        break;
      case "reveal":
        this.tone(660, 0, 0.07, "sine", 0.12, 990);
        break;
      case "loot":
        this.tone(988, 0, 0.1, "triangle", 0.14);
        this.tone(1319, 0.07, 0.16, "triangle", 0.12);
        break;
      case "hotspot":
        this.tone(220, 0, 0.35, "sawtooth", 0.18, 110);
        this.tone(233, 0, 0.35, "sawtooth", 0.12, 116);
        for (let i = 0; i < 8; i++) window.setTimeout(() => this.click(0.25), i * 25);
        break;
      case "home":
        [12, 7, 4, 0].forEach((n, i) => this.tone(440 * semis(n), i * 0.08, 0.2, "triangle", 0.12));
        break;
      case "click":
        this.tone(900, 0, 0.03, "sine", 0.06);
        break;
      case "error":
        this.tone(180, 0, 0.15, "square", 0.06, 150);
        break;
    }
  }
}

export const sfx = new Sfx();
