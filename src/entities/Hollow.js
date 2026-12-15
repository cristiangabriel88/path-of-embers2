import { CFG } from '../config.js';
import { clamp } from '../core/util.js';

/** A neutral, light-less human wandering near an abandoned camp. */
export class Hollow {
  constructor(x, camp = null) {
    this.x = x; this.vx = 0; this.facing = Math.random() < 0.5 ? -1 : 1;
    this.camp = camp;
    this.state = 'idle'; this.stateT = Math.random() * 3; this.goal = x;
    this.restoreT = 0; this.restoring = false; this.dead = false;
    this.animT = Math.random() * 10;
    this.fromCitizen = false;
    this.variant = Math.floor(Math.random() * 3);
    this.id = 0;
  }
  get w() { return 8; }
  get h() { return 24; }

  restore(g) {
    if (this.restoring) return false;
    this.restoring = true; this.restoreT = CFG.hollow.restoreTime; this.vx = 0;
    g.fx.burst(this.x, CFG.view.groundY - 14, 22, { speed: 60, color: ['#ffd878', '#fff2b0', '#ffffff'], life: 1.1, g: -10 });
    if (g.audio) g.audio.sfx('restore');
    return true;
  }

  update(g, dt) {
    this.animT += dt;
    if (this.restoring) {
      this.restoreT -= dt;
      if (Math.random() < dt * 30) g.fx.burst(this.x, CFG.view.groundY - 16, 1, { speed: 24, color: ['#ffd878', '#fff2b0'], life: 0.7, g: -20 });
      if (this.restoreT <= 0) { this.dead = true; g.spawnRestoredCitizen(this); }
      return;
    }
    this.stateT -= dt;
    const home = this.camp ? this.camp.x : this.x;
    if (this.stateT <= 0) {
      if (this.state === 'idle') {
        this.state = 'wander'; this.stateT = 2 + Math.random() * 4;
        this.goal = clamp(home + (Math.random() - 0.5) * 140, -CFG.world.halfWidth + 220, CFG.world.halfWidth - 220);
      } else { this.state = 'idle'; this.stateT = 2 + Math.random() * 5; }
    }
    let target = 0;
    if (this.state === 'wander') {
      const dx = this.goal - this.x;
      if (Math.abs(dx) < 3) { this.state = 'idle'; this.stateT = 2 + Math.random() * 3; }
      else { target = Math.sign(dx) * CFG.hollow.speed; this.facing = Math.sign(dx); }
    }
    this.vx += (target - this.vx) * Math.min(1, dt * 3);
    this.x += this.vx * dt;
  }
}
