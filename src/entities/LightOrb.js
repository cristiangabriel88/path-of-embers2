import { CFG } from '../config.js';

/**
 * A small golden orb of light lying in the world.
 * owner: 'hunt' orbs can be collected by citizens (and the fox); 'free' orbs only by the fox.
 */
export class LightOrb {
  constructor(x, h, value = 1, o = {}) {
    this.x = x; this.h = h; this.vx = o.vx || 0; this.vh = o.vh || 0;
    this.value = value; this.owner = o.owner || 'free'; this.ttl = o.ttl || 0;
    this.age = 0; this.homing = false; this.dead = false; this.claim = null;
    this.bob = Math.random() * 6.28; this.rest = false; this.hover = 7 + (o.hover || 0);
    this.lockT = o.lockT || 0; // can't be picked up immediately (for scatter)
  }

  update(g, dt) {
    this.age += dt;
    if (this.ttl && this.age > this.ttl) { this.dead = true; return; }
    const fox = g.fox;
    const canTake = !fox.fainted && fox.light < g.fox.capacity() && this.age > this.lockT;
    const dx = fox.x - this.x, dh = 14 - this.h;
    const d = Math.hypot(dx, dh);
    if (canTake && (this.homing || d < CFG.fox.magnet)) {
      this.homing = true;
      this.fly = (this.fly || 0) + dt;
      const sp = 70 + this.fly * 520;
      const k = Math.min(1, sp * dt / (d || 1));
      this.x += dx * k; this.h += dh * k;
      if (d < CFG.fox.pickup || (k >= 1)) {
        this.dead = true;
        g.fox.collectLight(g, this.value, this.x, this.h);
      }
      return;
    }
    this.homing = false; this.fly = 0;
    this.x += this.vx * dt; this.vx *= Math.pow(0.04, dt);
    if (!this.rest || this.vh !== 0 || this.h > this.hover + 3) {
      this.vh -= 320 * dt;
      this.h += this.vh * dt;
      if (this.h <= this.hover) {
        this.h = this.hover;
        if (Math.abs(this.vh) > 50) this.vh = -this.vh * 0.45; else { this.vh = 0; this.rest = true; }
      }
    } else {
      this.bob += dt * 2.4;
      this.h = this.hover + Math.sin(this.bob) * 1.6;
    }
  }
}
