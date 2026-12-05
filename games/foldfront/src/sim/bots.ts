/**
 * Bot crews. Pure: they read the world and produce inputs and commands, using the world's seeded RNG.
 * Bots are a fair stand-in for players: same crafts, same rules, no wall hacks beyond their screen.
 */
import { BALANCE } from "../content/balance";
import type { FormId } from "../content/forms";
import { FORMS, childrenOf } from "../content/forms";
import { HALF, dist2, len, wrapAngle } from "../lib/math";
import type { Craft, Crumple, Fort, Input, Scrap } from "./types";
import { CREASE_TRACKS, CRUMPLE_GOLD } from "./types";
import type { World } from "./world";

const B = BALANCE.bots;

type Personality = "miner" | "raider" | "hunter";

/** Preferred tier-2 line per personality. */
const LINE: Record<Personality, FormId> = { miner: "junk", raider: "swallow", hunter: "crane" };
const PERSONALITIES: readonly Personality[] = ["miner", "raider", "hunter"];

interface Brain {
  readonly personality: Personality;
  strafe: number;
  crumple: number;
  input: Input;
}

export function botName(world: World, taken: ReadonlySet<string>): string {
  const n = B.names;
  for (;;) {
    let name = world.rng.pick(n.first) + world.rng.pick(n.second);
    if (world.rng.chance(n.suffixChance)) name += String(world.rng.int(1, n.suffixMax));
    if (!taken.has(name)) return name;
  }
}

export class BotDriver {
  private readonly brains = new Map<number, Brain>();
  /** Per team: until when its raiders push the target Fort. */
  private readonly pushUntil = new Map<number, number>();

  constructor(private readonly world: World) {}

  forget(id: number): void {
    this.brains.delete(id);
  }

  /** Call once per simulation step, before `world.step()`. */
  update(): void {
    const w = this.world;
    for (const c of w.crafts) {
      if (!c.bot) continue;
      let brain = this.brains.get(c.id);
      if (!brain) {
        brain = { personality: w.rng.pick(PERSONALITIES), strafe: w.rng.chance(HALF) ? 1 : -1, crumple: -1, input: c.input };
        this.brains.set(c.id, brain);
      }
      if ((w.tick + c.id) % B.thinkEvery === 0) brain.input = this.think(c, brain);
      w.setInput(c.id, brain.input);
    }
  }

  private think(c: Craft, brain: Brain): Input {
    const w = this.world;
    if (!c.alive || w.phase !== "play") return { mx: 0, my: 0, aim: c.aim, fire: false, ability: false, seq: 0 };
    this.spend(c, brain);
    const s = w.stats(c);
    const home = w.forts[c.team] as Fort;
    const hpFrac = c.hp / s.maxHp;
    const pushing = brain.personality !== "miner" && w.time < (this.pushUntil.get(c.team) ?? 0);
    const threat = this.nearestThreat(c, pushing ? B.pushEngageRange : B.engageRange);
    let mx = 0;
    let my = 0;
    let aim = c.aim;
    let fire = false;
    let ability = false;
    let raiding = false;

    const toward = (x: number, y: number) => {
      const dx = x - c.x;
      const dy = y - c.y;
      const d = len(dx, dy) || 1;
      mx = dx / d;
      my = dy / d;
      return d;
    };
    const aimAt = (x: number, y: number, vx: number, vy: number, speed: number) => {
      const d = Math.sqrt(dist2(c.x, c.y, x, y));
      const t = (d / speed) * B.leadFactor;
      aim = Math.atan2(y + vy * t - c.y, x + vx * t - c.x) + w.rng.range(-B.aimJitter, B.aimJitter);
    };

    if (threat && hpFrac < B.fleeHpFraction) {
      toward(home.x, home.y);
      aimAt(threat.x, threat.y, threat.vx, threat.vy, s.weapon.speed);
      fire = true;
      ability = w.rng.chance(B.abilityChance);
    } else if (threat) {
      // Raiders go for the chain when there is one worth cutting.
      const link = brain.personality === "raider" ? threat.links[threat.links.length >> 1] : undefined;
      if (link) aimAt(link.x, link.y, threat.vx, threat.vy, s.weapon.speed);
      else aimAt(threat.x, threat.y, threat.vx, threat.vy, s.weapon.speed);
      const d = toward(threat.x, threat.y);
      const want = B.orbitDistance + s.radius;
      const k = d > want ? 1 : -1;
      const ox = mx;
      const oy = my;
      mx = ox * k - oy * brain.strafe * HALF;
      my = oy * k + ox * brain.strafe * HALF;
      fire = true;
      ability = w.rng.chance(B.abilityChance);
      if (w.rng.chance(B.abilityChance)) brain.strafe = -brain.strafe;
    } else if (c.links.length >= s.chainCap * B.bankFraction || (c.links.length > 0 && w.phase === "play" && this.nearHome(c, home))) {
      toward(home.x, home.y);
      aim = Math.atan2(my, mx);
    } else {
      const target = this.raidTarget(c, brain);
      if (target) {
        raiding = true;
        const push = this.pushUntil.get(c.team) ?? 0;
        if (w.time < push) {
          const d = toward(target.x, target.y);
          aimAt(target.x, target.y, 0, 0, s.weapon.speed);
          const reach = s.weapon.speed * s.weapon.life + BALANCE.forts.heartRadius;
          if (d < reach) {
            const ox = mx;
            mx = -my * brain.strafe;
            my = ox * brain.strafe;
            fire = true;
            ability = w.rng.chance(B.abilityChance);
          }
        } else {
          const rally = this.rallyPoint(target);
          const d = toward(rally.x, rally.y);
          aim = Math.atan2(target.y - c.y, target.x - c.x);
          if (d < B.rallyRadius) {
            mx *= HALF;
            my *= HALF;
            const r2 = B.rallyRadius * B.rallyRadius;
            const gathered = w.crafts.filter((o) => o.alive && o.team === c.team && dist2(o.x, o.y, rally.x, rally.y) < r2).length;
            if (gathered >= B.rallySize) this.pushUntil.set(c.team, w.time + B.pushSeconds);
          }
        }
      } else {
        const scrap = this.nearestScrap(c);
        if (scrap) {
          toward(scrap.x, scrap.y);
          aim = Math.atan2(my, mx);
        } else {
          const k = this.pickCrumple(c, brain);
          if (k) {
            const r = (BALANCE.crumples.sizes[k.size]?.radius ?? 0) + s.radius;
            const d = toward(k.x, k.y);
            if (d < r + B.orbitDistance * HALF) {
              const ox = mx;
              mx = -my * brain.strafe * HALF;
              my = ox * brain.strafe * HALF;
            }
            aimAt(k.x, k.y, k.vx, k.vy, s.weapon.speed);
            fire = d < s.weapon.speed * s.weapon.life;
          } else {
            toward(0, 0);
          }
        }
      }
    }
    if (!raiding) this.avoidEnemyForts(c, (x, y) => {
      mx += x;
      my += y;
    });
    return { mx, my, aim: wrapAngle(aim), fire, ability, seq: 0 };
  }

  private spend(c: Craft, brain: Brain): void {
    const w = this.world;
    const kids = childrenOf(c.form);
    if (kids.length > 0) {
      const cost = BALANCE.refold.costs[FORMS[kids[0] as FormId].tier - 1] ?? 0;
      if (c.wallet >= cost) {
        const line = LINE[brain.personality];
        const pick = kids.includes(line) && w.rng.chance(HALF + HALF * HALF) ? line : w.rng.pick(kids);
        w.command(c.id, { type: "refold", form: pick });
        return;
      }
      if (FORMS[c.form].tier < BALANCE.refold.costs.length - 1) return;
    }
    if (!w.rng.chance(B.creaseChance)) return;
    const track = w.rng.pick(CREASE_TRACKS);
    w.command(c.id, { type: "crease", track });
  }

  private nearestThreat(c: Craft, range: number): Craft | null {
    let best: Craft | null = null;
    let bestD = range * range;
    for (const o of this.world.crafts) {
      if (!o.alive || o.team === c.team || o.veil > 0 || o.spawnShield > 0) continue;
      const d = dist2(o.x, o.y, c.x, c.y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private nearHome(c: Craft, home: Fort): boolean {
    const r = BALANCE.forts.dockRadius + BALANCE.forts.turretRange;
    return dist2(c.x, c.y, home.x, home.y) < r * r;
  }

  private nearestScrap(c: Craft): Scrap | null {
    const w = this.world;
    if (c.links.length >= w.stats(c).chainCap) return null;
    let best: Scrap | null = null;
    let bestD = B.engageRange * B.engageRange;
    for (const s of w.scraps) {
      if (s.lock > 0 && s.dropper === c.id) continue;
      const d = dist2(s.x, s.y, c.x, c.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private pickCrumple(c: Craft, brain: Brain): Crumple | null {
    const w = this.world;
    const current = w.crumples.find((k) => k.id === brain.crumple);
    if (current) return current;
    let best: Crumple | null = null;
    let bestScore = Infinity;
    for (const k of w.crumples) {
      if (this.inEnemyFortRange(c, k.x, k.y)) continue;
      let score = dist2(k.x, k.y, c.x, c.y);
      if (k.size === CRUMPLE_GOLD) score *= HALF * HALF;
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
    }
    brain.crumple = best ? best.id : -1;
    return best;
  }

  private raidTarget(c: Craft, brain: Brain): Fort | null {
    const w = this.world;
    if (w.ceasefire || c.hp < w.stats(c).maxHp * B.raidHpFraction) return null;
    const tier = FORMS[c.form].tier;
    if (brain.personality === "miner") {
      if (w.time < B.minerRaidAfterSeconds || tier < B.minerRaidMinTier) return null;
    } else if (w.time < B.raidAfterSeconds || tier < B.raidMinTier) return null;
    let best: Fort | null = null;
    let bestHp = Infinity;
    for (const f of w.forts) {
      if (!f.alive || f.team === c.team) continue;
      if (f.hp < bestHp) {
        bestHp = f.hp;
        best = f;
      }
    }
    return best;
  }

  private rallyPoint(f: Fort): { x: number; y: number } {
    const d = len(f.x, f.y) || 1;
    const off = BALANCE.forts.turretRange + B.rallyOffset;
    return { x: f.x - (f.x / d) * off, y: f.y - (f.y / d) * off };
  }

  private inEnemyFortRange(c: Craft, x: number, y: number): boolean {
    const r = BALANCE.forts.turretRange + BALANCE.forts.dockRadius;
    return this.world.forts.some((f) => f.alive && f.team !== c.team && dist2(f.x, f.y, x, y) < r * r);
  }

  private avoidEnemyForts(c: Craft, add: (x: number, y: number) => void): void {
    const r = BALANCE.forts.turretRange + BALANCE.forts.dockRadius;
    for (const f of this.world.forts) {
      if (!f.alive || f.team === c.team) continue;
      const d = Math.sqrt(dist2(f.x, f.y, c.x, c.y));
      if (d < r && d > 0) add((c.x - f.x) / d, (c.y - f.y) / d);
    }
  }
}
