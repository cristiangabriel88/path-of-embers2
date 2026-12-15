import { CFG } from '../config.js';
import { Shadow } from '../entities/Shadow.js';

const E = CFG.enemies;

const WISP_SPEED = 420;
const GY = CFG.view.groundY;

/**
 * Plans each night's attack (sides, counts, strength) and releases the shadows in a staggered stream.
 * They pour out of the cave at the end of the world as fast, formless wisps and take shape at the
 * usual distance from the settlement, so the long road from the cave never changes the night's timing.
 */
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
    return Math.min(CFG.world.halfWidth - CFG.world.caveMouth, Math.max(E.spawnMin, outer + E.spawnBeyond));
  }

  update(dt) {
    const g = this.g;
    if (!g.wisps) g.wisps = [];
    this.updateWisps(dt);
    if (g.time.phase !== 'night' || !this.queue.length) return;
    this.t += dt;
    while (this.queue.length && this.queue[0].at <= this.t) {
      const q = this.queue.shift();
      g.wisps.push({ x: q.side * (CFG.world.halfWidth - CFG.world.caveMouth), side: q.side, dir: -q.side, big: q.big, ph: Math.random() * 6.28 });
    }
  }

  updateWisps(dt) {
    const g = this.g, p = this.plan;
    for (const w of g.wisps) {
      w.x += w.dir * WISP_SPEED * dt;
      if (Math.random() < dt * 30 && g.fx) g.fx.smoke(w.x - w.dir * 8, GY - 12 - Math.random() * 10, { color: 'rgba(12,8,22,0.7)', life: 0.9, size1: 5, rise: 6 });
      if (Math.abs(w.x) <= this.spawnDistance(w.side)) {
        w.done = true;
        const sh = new Shadow(w.side * this.spawnDistance(w.side), { hp: p ? p.hp : E.hp, speed: p ? p.speed : E.speed, wallDmg: p ? p.wallDmg : E.wallDmg, big: w.big });
        sh.id = g.nextId();
        g.shadows.push(sh);
        if (g.audio) g.audio.sfx('spawn');
      }
    }
    if (g.wisps.some((w) => w.done)) g.wisps = g.wisps.filter((w) => !w.done);
  }

  onDawn() {
    this.queue = [];
    this.g.wisps = [];
    for (const s of this.g.shadows) s.dissolve(this.g);
  }

  /** Wisps still on their way are saved as queued shadows (they leave the cave again on load). */
  serialize() { return { plan: this.plan, queue: [...(this.g.wisps || []).map((w) => ({ side: w.side, at: this.t, big: w.big })), ...this.queue], t: this.t, bias: this.sideBias }; }
  restore(d) { if (!d) return; this.plan = d.plan; this.queue = d.queue || []; this.t = d.t || 0; this.sideBias = d.bias ?? this.sideBias; }
}
