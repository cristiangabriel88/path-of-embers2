import { CFG } from '../config.js';
import { LightOrb } from './LightOrb.js';
import { Projectile } from './Projectile.js';
import { approach, clamp } from '../core/util.js';

const F = CFG.fox;

export class Fox {
  constructor(x = 0) {
    this.x = x; this.vx = 0; this.z = 0; this.vz = 0;
    this.facing = 1;
    this.state = 'idle'; this.animT = 0;
    this.light = F.startLight; this.glow = this.light;
    this.cap = Infinity; this.visCap = F.capacity[0];   // no carry limit; visCap only scales glow/HUD
    this.stamina = F.stamina; this.winded = false; this.regenT = 0; this.sprinting = false;
    this.invuln = 0; this.hurtT = 0; this.throwT = 0; this.throwCd = 0; this.collectT = 0;
    this.holdT = 0; this.holding = false; this.investing = false; this.target = null; this.investT = 0; this.investTicks = 0;
    this.idleT = 0; this.stepT = 0;
    this.fainted = false; this.faintT = 0; this.weakT = 0;
    this.tip = { x, y: CFG.view.groundY - 14 };
    this.dryT = 0;
    this.gait = 0;
  }
  capacity() { return this.cap; }
  get moving() { return Math.abs(this.vx) > 8; }

  /** Collect light (from orbs, citizens, plants...). Returns how much was accepted. */
  addLight(n) {
    const take = Math.max(0, Math.min(n, this.cap - this.light));
    this.light += take;
    return take;
  }
  collectLight(g, value, x, h) {
    const t = this.addLight(value);
    this.collectT = 0.3;
    g.fx.burst(this.tip.x, this.tip.y, 5, { speed: 28, color: ['#ffd878', '#fff2b0'], life: 0.45 });
    if (g.audio && t > 0) g.audio.sfx('collect');
  }

  tailTarget() { return { x: this.tip.x, y: this.tip.y }; }

  findTarget(g) {
    let best = null, bd = 1e9;
    for (const s of g.investables) {
      if (!s.canInvest()) continue;
      const d = Math.abs(s.x - this.x);
      const reach = F.investRange + (s.half || 0);
      if (d <= reach && d < bd) { best = s; bd = d; }
    }
    return best;
  }

  throwLight(g) {
    if (this.throwCd > 0) return;
    this.throwCd = F.throwCd;
    if (this.light <= 0) {
      g.fx.burst(this.tip.x, this.tip.y, 4, { speed: 14, color: ['#6a6480'], add: false, life: 0.5, g: -10 });
      if (g.audio) g.audio.sfx('dry');
      return;
    }
    this.light--;
    this.throwT = 0.28;
    g.projectiles.push(Projectile.lightBall(this.x + this.facing * 12, CFG.view.groundY - 13, this.facing));
    if (g.audio) g.audio.sfx('throw');
  }

  hit(g, fromX, dmg = 1) {
    if (this.invuln > 0 || this.fainted) return false;
    const dir = this.x >= fromX ? 1 : -1;
    if (this.light > 0) {
      const n = Math.min(this.light, F.hitLoss * Math.ceil(dmg));
      this.light -= n;
      for (let i = 0; i < n; i++) {
        g.orbs.push(new LightOrb(this.x, 12, 1, { vx: (Math.random() - 0.3) * 90 * dir + dir * 30, vh: 90 + Math.random() * 80, ttl: F.scatterTtl, lockT: 0.7 }));
      }
      this.vx = dir * F.knock; this.vz = 90; this.z = 0.1;
      this.hurtT = 0.4; this.invuln = F.invuln;
      g.camera.shake(2.5, 0.25);
      if (g.audio) g.audio.sfx('hurt');
    } else {
      this.faint(g);
    }
    return true;
  }

  faint(g) {
    this.fainted = true; this.faintT = F.faintTime; this.vx = 0; this.holding = false; this.investing = false;
    this.invuln = F.faintTime + 1;
    g.fx.burst(this.x, CFG.view.groundY - 10, 12, { speed: 40, color: ['#ffd878'], life: 0.8 });
    if (g.audio) g.audio.sfx('faint');
  }

  update(g, dt) {
    const inp = g.input;
    this.visCap = F.capacity[g.flame.tier - 1];
    this.invuln = Math.max(0, this.invuln - dt);
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.throwT = Math.max(0, this.throwT - dt);
    this.collectT = Math.max(0, this.collectT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.weakT = Math.max(0, this.weakT - dt);
    this.animT += dt;
    this.glow += (this.light - this.glow) * (1 - Math.exp(-5 * dt));
    if (this.light > this.cap) this.light = this.cap;

    if (this.fainted) {
      this.faintT -= dt;
      if (this.faintT <= 0) {
        this.fainted = false;
        this.x = g.flame.x + (Math.random() < 0.5 ? -1 : 1) * 36;
        this.stamina = 0; this.winded = true; this.weakT = F.weakTime; this.invuln = 2;
        g.camera.snap(this.x);
        g.fx.burst(this.x, CFG.view.groundY - 10, 14, { speed: 40, color: ['#ffd878', '#fff2b0'], life: 0.8 });
      }
      this.state = 'faint';
      return;
    }

    // --- movement ---
    const dir = (inp.down('right') ? 1 : 0) - (inp.down('left') ? 1 : 0);
    const wantSprint = inp.down('sprint') && dir !== 0 && this.stamina > 0 && !this.winded && this.hurtT <= 0;
    this.sprinting = wantSprint;
    const max = wantSprint ? F.run : F.walk;
    if (this.hurtT > 0) {
      this.vx = approach(this.vx, 0, F.decel * 0.5 * dt);
    } else if (dir !== 0) {
      this.facing = dir;
      const target = dir * max;
      this.vx = approach(this.vx, target, (Math.abs(this.vx) < Math.abs(target) && Math.sign(this.vx) === dir ? F.accel : F.decel * 1.4) * dt);
    } else {
      this.vx = approach(this.vx, 0, F.decel * dt);
    }
    this.gait = (this.gait + Math.abs(this.vx) * dt / (Math.abs(this.vx) > 100 ? 54 : 27)) % 1000;
    this.x = clamp(this.x + this.vx * dt, -CFG.world.halfWidth + 90, CFG.world.halfWidth - 90); // up into the cave mouth
    if (this.z > 0 || this.vz > 0) { this.vz -= 520 * dt; this.z += this.vz * dt; if (this.z <= 0) { this.z = 0; this.vz = 0; } }

    // stamina
    if (wantSprint && Math.abs(this.vx) > 20) { this.stamina = Math.max(0, this.stamina - F.drain * dt); this.regenT = F.regenDelay; if (this.stamina <= 0) this.winded = true; }
    else {
      this.regenT -= dt;
      if (this.regenT <= 0) this.stamina = Math.min(F.stamina, this.stamina + F.regen * (this.weakT > 0 ? 0.5 : 1) * dt);
    }
    if (this.winded && this.stamina >= F.sprintMin) this.winded = false;

    // footsteps
    if (this.moving && this.z <= 0) {
      this.stepT -= dt * (Math.abs(this.vx) / F.walk);
      if (this.stepT <= 0) { this.stepT = 0.3; if (g.audio) g.audio.sfx('step', { run: this.sprinting }); if (this.sprinting) g.fx.burst(this.x - this.facing * 6, CFG.view.groundY, 1, { speed: 12, color: '#7a6a52', add: false, life: 0.4, g: -4, size: 1, size1: 2 }); }
    }

    // --- action: tap = throw light, hold near a structure = invest ---
    if (inp.pressed('act')) {
      this.holdT = 0; this.holding = true; this.investing = false; this.investTicks = 0; this.investT = 0;
      this.target = this.findTarget(g);
      if (!this.target) { this.throwLight(g); this.holding = false; }
    }
    if (this.holding) {
      if (inp.down('act')) {
        this.holdT += dt;
        this.target = this.findTarget(g);
        if (this.target && this.holdT >= F.investMin) {
          this.investing = true;
          this.investT -= dt;
          if (this.investT <= 0 && this.light > 0) {
            const tgt = this.target;
            if (tgt.invest(g)) {
              this.light--;
              this.investTicks++;
              this.investT = Math.max(F.invIntervalMin, F.invInterval0 - this.investTicks * 0.035);
              const gy = CFG.view.groundY;
              const ty = gy - 12 - Math.min(18, (tgt.height || 20) * 0.5);
              g.fx.seek(this.tip.x, this.tip.y, () => ({ x: tgt.x, y: ty }), { speed: 190 });
              if (g.audio) g.audio.sfx('spend');
            }
          }
        } else if (this.investing && !this.target) {
          this.investing = false;
        }
      } else this.holding = false;
    }
    if (inp.released('act')) {
      if (this.holding && !this.investing && this.holdT < F.tapMax) this.throwLight(g);
      this.holding = false; this.investing = false;
    }
    if (!inp.down('act')) { this.holding = false; this.investing = false; }

    // --- state ---
    if (this.moving || this.investing || this.throwT > 0) this.idleT = 0; else this.idleT += dt;
    let s;
    if (this.hurtT > 0) s = 'hurt';
    else if (this.throwT > 0) s = 'throw';
    else if (this.investing || (this.collectT > 0 && !this.moving)) s = 'collect';
    else if (this.moving) s = this.sprinting ? 'run' : 'walk';
    else s = this.idleT > F.sitAfter ? 'sit' : 'idle';
    if (s !== this.state) { this.state = s; if (s === 'sit') this.animT = 0; }

    // tail light grows with carried light; tail glow lights surroundings
    this.tip.x = this.x - this.facing * 14;
    this.tip.y = CFG.view.groundY - 16 - this.z;
  }

  serialize() { return { x: this.x, light: this.light, stamina: this.stamina }; }
  restore(d) { this.x = d.x; this.light = d.light; this.glow = d.light; this.stamina = d.stamina; }
}
