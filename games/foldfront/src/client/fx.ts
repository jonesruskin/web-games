/** Cosmetic particles: confetti, paper shreds, rings and floating numbers. Client only. */
import { TAU } from "../lib/math";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  life: number;
  max: number;
  color: string;
  shape: 0 | 1;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
  size: number;
}

const MAX_PARTICLES = 900;

export class Fx {
  particles: Particle[] = [];
  rings: Ring[] = [];
  texts: FloatText[] = [];
  /** Screen shake strength in world units, decays. */
  shake = 0;

  burst(x: number, y: number, n: number, colors: readonly string[], speed = 220, size = 6, life = 0.7, shape: 0 | 1 = 0): void {
    for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * TAU;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        rot: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 14,
        size: size * (0.5 + Math.random() * 0.8),
        life: life * (0.6 + Math.random() * 0.6),
        max: life,
        color: colors[Math.floor(Math.random() * colors.length)] ?? "#fff",
        shape,
      });
    }
  }

  ring(x: number, y: number, r0: number, r1: number, color: string, life = 0.45, width = 3): void {
    this.rings.push({ x, y, r0, r1, life, max: life, color, width });
  }

  text(x: number, y: number, text: string, color: string, size = 18, life = 1.1): void {
    this.texts.push({ x, y, text, life, max: life, color, size });
  }

  update(dt: number): void {
    const drag = Math.pow(0.08, dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.rot += p.spin * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= 40 * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.shake *= Math.pow(0.02, dt);
  }

  draw(ctx: CanvasRenderingContext2D, scale: number): void {
    for (const p of this.particles) {
      const a = Math.min(1, p.life / (p.max * 0.5));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else {
        ctx.beginPath();
        ctx.moveTo(p.size, 0);
        ctx.lineTo(-p.size * 0.6, -p.size * 0.6);
        ctx.lineTo(-p.size * 0.4, p.size * 0.7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width / scale;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * t, 0, TAU);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life / (t.max * 0.4));
      ctx.font = `800 ${t.size / scale}px system-ui, sans-serif`;
      ctx.lineWidth = 4 / scale;
      ctx.strokeStyle = "rgba(8,10,25,0.85)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
