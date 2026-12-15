import { CFG } from '../config.js';
import { LightOrb } from './LightOrb.js';
import { clamp } from '../core/util.js';

/** Rabbit or deer. Flees from the fox and citizens; releases light when hunted. */
export class Animal {
  constructor(kind, x, zone) {
    this.kind = kind;
    this.cfg = CFG.animals[kind];
    this.x = x; this.vx = 0; this.facing = Math.random() < 0.5 ? -1 : 1;
    this.hp = this.cfg.hp;
    this.zone = zone;
    this.state = 'idle'; this.stateT = Math.random() * 2; this.goal = x;
    this.hop = 0; this.z = 0;
    this.dead = false; this.dying = 0; this.pending = 0; this.hunter = null;
    this.animT = Math.random() * 10; this.fleeing = false;
    this.id = 0;
  }
  get w() { return this.kind === 'deer' ? 14 : 5; }
  get h() { return this.kind === 'deer' ? 22 : 8; }

  hurt(g, dmg) {
    if (this.dying > 0) return;
    this.hp -= dmg;
    g.fx.burst(this.x, CFG.view.groundY - this.h / 2, 5, { speed: 30, color: ['#ffd878', '#fff2b0'], life: 0.5 });
    if (this.hp <= 0) this.die(g);
    else { this.fleeing = true; this.stateT = 3; }
  }

  die(g) {
    this.dying = 0.7; this.vx = 0;
    const n = this.cfg.reward;
    for (let i = 0; i < n; i++) {
      g.orbs.push(new LightOrb(this.x + (Math.random() - 0.5) * 8, this.h * 0.6, 1, { vx: (Math.random() - 0.5) * 70, vh: 90 + Math.random() * 60, owner: 'hunt' }));
    }
    g.fx.burst(this.x, CFG.view.groundY - this.h / 2, 12, { speed: 45, color: ['#ffd878', '#fff2b0', '#b0a090'], life: 0.8 });
    if (g.audio) g.audio.sfx('animal');
    g.stats.hunted = (g.stats.hunted || 0) + 1;
  }

  update(g, dt) {
    this.animT += dt;
    if (this.dying > 0) { this.dying -= dt; if (this.dying <= 0) this.dead = true; return; }
    // threats: fox and joined citizens
    let threat = null, td = this.cfg.fleeR;
    const fox = g.fox;
    if (!fox.fainted) { const d = Math.abs(fox.x - this.x); if (d < td) { td = d; threat = fox; } }
    for (const c of g.citizens) {
      if (!c.joined) continue;
      const d = Math.abs(c.x - this.x);
      if (d < td * (c.state === 'hunting' || c.state === 'aiming' ? 0.7 : 0.9)) { td = d; threat = c; }
    }
    const lo = this.zone ? this.zone.a - 90 : -CFG.world.halfWidth + 220;
    const hi = this.zone ? this.zone.b + 90 : CFG.world.halfWidth - 220;
    const hard = CFG.world.halfWidth - 220;
    this.stateT -= dt;
    this.fleeT = Math.max(0, (this.fleeT || 0) - dt);
    let target = 0;
    const smooth = this.kind === 'deer' ? 2.6 : 8;
    if (threat) {
      // pick a direction once and keep running that way (no dithering back and forth)
      if (!this.fleeing || !this.fleeDir) this.fleeDir = this.x >= threat.x ? 1 : -1;
      this.fleeing = true;
      this.fleeT = Math.max(this.fleeT, 2.4 + Math.random() * 0.8);
    }
    if (this.fleeing) {
      if ((this.x < -hard && this.fleeDir < 0) || (this.x > hard && this.fleeDir > 0)) this.fleeDir = -this.fleeDir; // world edge only
      const k = Math.min(1, this.fleeT / 1.6);            // ease out: gallop -> trot -> walk
      target = this.fleeDir * this.cfg.flee * (0.28 + 0.72 * k);
      this.facing = this.fleeDir;
      if (this.fleeT <= 0) { this.fleeing = false; this.fleeDir = 0; this.state = 'idle'; this.stateT = 1.5 + Math.random() * 2; this.goal = this.x; }
    } else if (this.stateT <= 0) {
      if (Math.random() < 0.5) { this.state = 'idle'; this.stateT = 1 + Math.random() * 3; this.goal = this.x; }
      else { this.state = 'wander'; this.stateT = 1 + Math.random() * 2.5; this.goal = clamp(this.x + (Math.random() - 0.5) * 140, lo, hi); }
    }
    if (!this.fleeing && this.state === 'wander') {
      const dx = this.goal - this.x;
      if (Math.abs(dx) < 3) { this.state = 'idle'; target = 0; }
      else { target = Math.sign(dx) * this.cfg.speed; this.facing = Math.sign(dx); }
    }
    this.vx += (target - this.vx) * Math.min(1, dt * smooth);
    this.x = clamp(this.x + this.vx * dt, -CFG.world.halfWidth + 200, CFG.world.halfWidth - 200);
    this.gait = ((this.gait || 0) + Math.abs(this.vx) * dt / (Math.abs(this.vx) > 55 ? 64 : 30)) % 1000;
    // rabbit hop arc
    if (this.kind === 'rabbit') {
      if (Math.abs(this.vx) > 6) { this.hop += dt * (this.fleeing ? 11 : 7); this.z = Math.abs(Math.sin(this.hop)) * (this.fleeing ? 6 : 3); }
      else { this.z = 0; }
    }
  }

  serialize() { return { kind: this.kind, x: this.x, hp: this.hp, zone: this.zone ? this.zone.id : -1 }; }
}
