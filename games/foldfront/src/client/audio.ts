/** Fully synthesised paper sounds (Web Audio). No samples. */

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.55;
  private lastShot = 0;

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(ctx.destination);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  private get ready(): boolean {
    return !!this.ctx && !!this.master && !this.muted && this.ctx.state === "running";
  }

  private noiseBurst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = "bandpass", sweepTo?: number, delay = 0): void {
    if (!this.ready || !this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = "triangle", delay = 0, slideTo?: number): void {
    if (!this.ready || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private note(step: number, base = 523.25): number {
    const semis = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.max(0, step))] ?? 0;
    return base * Math.pow(2, semis / 12);
  }

  /** Our own shot: a papery "fwip". */
  shoot(volume = 1): void {
    const now = performance.now();
    if (now - this.lastShot < 45) return;
    this.lastShot = now;
    this.noiseBurst(0.07, 2600, 1.4, 0.16 * volume, "bandpass", 5200);
  }
  hitCrumple(): void {
    this.noiseBurst(0.06, 1800, 3, 0.1, "bandpass");
  }
  hitCraft(): void {
    this.noiseBurst(0.08, 900, 2, 0.16, "bandpass", 500);
  }
  hitFort(): void {
    this.tone(130, 0.12, 0.1, "square", 0, 90);
  }
  /** Crinkle: several quick noise ticks. */
  breakCrumple(size: number): void {
    const n = 3 + size * 2;
    for (let i = 0; i < n; i++) this.noiseBurst(0.04 + Math.random() * 0.05, 1500 + Math.random() * 3000, 4, 0.12, "bandpass", undefined, i * 0.025);
    if (size === 3) for (let i = 0; i < 4; i++) this.tone(this.note(5 + i, 880), 0.2, 0.06, "sine", i * 0.05);
  }
  pickup(chainLen: number, gold: boolean): void {
    this.tone(this.note(chainLen % 8, gold ? 880 : 660), 0.08, gold ? 0.09 : 0.05, "sine");
  }
  /** One note per banked burst, climbing the scale. */
  bank(step: number): void {
    this.tone(this.note(step % PENTATONIC.length), 0.16, 0.09, "triangle");
    this.tone(this.note((step % PENTATONIC.length) + 2), 0.12, 0.04, "sine", 0.03);
  }
  snip(): void {
    this.tone(900, 0.18, 0.12, "sawtooth", 0, 220);
    this.noiseBurst(0.1, 3000, 2, 0.12, "highpass");
  }
  unfold(near: boolean): void {
    this.noiseBurst(0.45, 4000, 0.8, near ? 0.3 : 0.12, "bandpass", 300);
  }
  refold(): void {
    this.noiseBurst(0.35, 400, 1, 0.18, "bandpass", 3000);
    [0, 2, 4, 5].forEach((s, i) => this.tone(this.note(s, 392), 0.35, 0.08, "triangle", 0.08 + i * 0.07));
  }
  ability(): void {
    this.noiseBurst(0.25, 600, 1.2, 0.16, "bandpass", 2400);
  }
  crease(): void {
    this.tone(this.note(4, 784), 0.1, 0.07, "square");
    this.tone(this.note(7, 784), 0.12, 0.05, "square", 0.06);
  }
  alarm(): void {
    for (let i = 0; i < 3; i++) this.tone(440, 0.14, 0.08, "square", i * 0.22, 330);
  }
  fanfare(win: boolean): void {
    const steps = win ? [0, 2, 4, 5, 7] : [4, 2, 1, 0];
    steps.forEach((s, i) => this.tone(this.note(s, 392), 0.4, 0.1, "triangle", i * 0.12));
  }
  click(): void {
    this.tone(1200, 0.04, 0.05, "square");
  }
}
