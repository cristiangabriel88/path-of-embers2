import { CFG } from '../config.js';

/** The last flame: heart of the settlement. Upgrades itself once fully funded. */
export class Flame {
  constructor() {
    this.x = 0;
    this.kind = 'flame';
    this.tier = 1;
    this.hp = CFG.flame.tiers[0].hp;
    this.paid = 0;
    this.upgrading = false;
    this.upgradeT = 0;
    this.hitFlash = 0;
    this.threat = 0;
    this.half = 14;
    this.alive = true;
    this.flicker = 1;
    this.t = Math.random() * 100;
  }
  get cfg() { return CFG.flame.tiers[this.tier - 1]; }
  get maxHp() { return this.cfg.hp; }
  get radius() { return this.cfg.radius; }
  get cost() { return this.tier < 4 ? CFG.flame.tiers[this.tier].cost : 0; }
  get maxed() { return this.tier >= 4; }
  get unlocked() { return !this.maxed && !this.upgrading; }
  get blocked() { return this.maxed; }
  get funded() { return this.upgrading; }

  canInvest() { return this.alive && !this.maxed && !this.upgrading && this.paid < this.cost; }
  invest(g) {
    if (!this.canInvest()) return false;
    this.paid++;
    if (this.paid >= this.cost) {
      this.upgrading = true; this.upgradeT = CFG.flame.upgradeTime;
      if (g.audio) g.audio.sfx('flameup');
    }
    return true;
  }

  hit(g, dmg) {
    if (!this.alive) return;
    this.hp -= dmg;
    this.hitFlash = 0.2;
    this.threat = 6;
    if (g.audio) g.audio.sfx('flamehit');
    g.fx.burst(this.x, g.groundY - 16, 6, { speed: 40, color: ['#ff9a3c', '#ffd070'], life: 0.5 });
    g.camera.shake(2.5, 0.25);
    if (this.hp <= 0) { this.hp = 0; this.alive = false; g.onFlameExtinguished(); }
  }

  update(g, dt) {
    this.t += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.threat = Math.max(0, this.threat - dt);
    this.flicker = 0.85 + Math.sin(this.t * 11) * 0.06 + Math.sin(this.t * 23.7) * 0.05 + Math.sin(this.t * 5.3) * 0.04;
    if (!this.alive) return;
    if (this.upgrading) {
      this.upgradeT -= dt;
      if (Math.random() < dt * 22) g.fx.burst(this.x + (Math.random() - 0.5) * 30, g.groundY - 10 - Math.random() * 20, 1, { speed: 40, color: ['#ffd878', '#fff2b0'], life: 0.8, up: -40 });
      if (this.upgradeT <= 0) {
        this.upgrading = false; this.tier++; this.paid = 0;
        this.hp = this.maxHp;
        g.fx.burst(this.x, g.groundY - 20, 60, { speed: 110, color: ['#ffd878', '#fff2b0', '#ff9a3c'], life: 1.4, g: 10 });
        g.camera.shake(3, 0.5);
        g.fox.light = Math.min(g.fox.light, g.fox.capacity());
        if (g.audio) g.audio.sfx('flamedone');
        g.onStructureChanged('flame', this);
      }
    }
    if (this.hp < this.maxHp && this.threat <= 0 && g.time.phase !== 'night') this.hp = Math.min(this.maxHp, this.hp + CFG.flame.regen * dt);
    // smoke / embers
    if (Math.random() < dt * 9) g.fx.smoke(this.x + (Math.random() - 0.5) * 6, g.groundY - 20 - this.tier * 4, { life: 2.6 + this.tier * 0.4, rise: 14, size1: 6 + this.tier });
    if (Math.random() < dt * (6 + this.tier * 3)) {
      g.fx.add({ x: this.x + (Math.random() - 0.5) * 8, y: g.groundY - 16 - this.tier * 3, vx: (Math.random() - 0.5) * 14, vy: -18 - Math.random() * 26, g: -2, drag: 0.1, life: 1.6 + Math.random(), size: 1, size1: 0.5, color: Math.random() < 0.5 ? '#ffb040' : '#ff7a2a', add: true, flicker: true, wob: 2 });
    }
  }

  serialize() { return { tier: this.tier, hp: this.hp, paid: this.paid, upgrading: this.upgrading, upgradeT: this.upgradeT }; }
  restore(d) { Object.assign(this, d); }
}
