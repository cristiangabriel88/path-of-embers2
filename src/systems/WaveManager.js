import { CFG } from '../config.js';
import { Shadow } from '../entities/Shadow.js';

const E = CFG.enemies;

/** Plans each night's attack (sides, counts, strength) and spawns the shadows in a staggered stream. */
export class WaveManager {
  constructor(g) {
    this.g = g;
    this.plan = null;
    this.queue = [];
    this.t = 0;
    this.sideBias = Math.random() < 0.5 ? -1 : 1;
  }

  /** Strength numbers for night n. */
  static nightParams(n) {
    return {
      count: Math.min(E.maxCount, E.baseCount + E.perNight * (n - 1)),
      hp: Math.round(E.hp + E.hpPerNight * (n - 1)),
      speed: Math.min(E.speedMax, E.speed + E.speedPerNight * (n - 1)),
      wallDmg: E.wallDmg * (1 + E.wallDmgPerNight * (n - 1)),
      big: n >= E.bigFrom ? Math.min(6, Math.floor((n - 2) / 2)) : 0,
    };
  }

  makePlan(n) {
    let sides;
    const a = this.sideBias;
    if (n === 1) sides = [a];
    else if (n === 2) sides = [-a];
    else if (n === 3) sides = [a];
    else if (n >= 7 || n % 3 === 1) sides = [-1, 1];
    else sides = [n % 2 ? -a : a];
    return { n, sides, ...WaveManager.nightParams(n) };
  }

  onDusk(n) { this.plan = this.makePlan(n); }

  onNight(n) {
    if (!this.plan || this.plan.n !== n) this.plan = this.makePlan(n);
    const p = this.plan;
    this.queue = [];
    const per = Math.ceil(p.count / p.sides.length);
    for (const side of p.sides) {
      for (let i = 0; i < per; i++) {
        const big = i >= per - Math.ceil(p.big / p.sides.length) && p.big > 0;
        this.queue.push({ side, at: (i / per) * E.spawnSpan + Math.random() * 1.2, big });
      }
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.t = 0;
  }

  spawnDistance(side) {
    const g = this.g;
    let outer = 120;
    for (const w of g.walls) if (w.side === side && w.standing) outer = Math.max(outer, Math.abs(w.x));
    return Math.min(CFG.world.halfWidth - 30, Math.max(E.spawnMin, outer + E.spawnBeyond));
  }

  update(dt) {
    const g = this.g;
    if (g.time.phase !== 'night' || !this.queue.length) return;
    this.t += dt;
    while (this.queue.length && this.queue[0].at <= this.t) {
      const q = this.queue.shift();
      const p = this.plan;
      const sh = new Shadow(q.side * this.spawnDistance(q.side), { hp: p.hp, speed: p.speed, wallDmg: p.wallDmg, big: q.big });
      sh.id = g.nextId();
      g.shadows.push(sh);
      if (g.audio) g.audio.sfx('spawn');
    }
  }

  onDawn() {
    this.queue = [];
    for (const s of this.g.shadows) s.dissolve(this.g);
  }

  serialize() { return { plan: this.plan, queue: this.queue, t: this.t, bias: this.sideBias }; }
  restore(d) { if (!d) return; this.plan = d.plan; this.queue = d.queue || []; this.t = d.t || 0; this.sideBias = d.bias ?? this.sideBias; }
}
