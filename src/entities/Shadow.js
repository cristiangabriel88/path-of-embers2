import { CFG } from '../config.js';

const E = CFG.enemies;
const GY = CFG.view.groundY;

/** Hostile creature of darkness. Walks to the flame, gnawing through walls in its way. */
export class Shadow {
  constructor(x, p = {}) {
    this.x = x;
    this.vx = 0;
    this.big = !!p.big;
    this.scale = this.big ? E.big.scale : 1;
    this.maxHp = p.hp || E.hp;
    this.hp = this.maxHp;
    this.speed = (p.speed || E.speed) * (0.92 + Math.random() * 0.16) * (this.big ? E.big.speed : 1);
    this.wallDmg = (p.wallDmg || E.wallDmg) * (this.big ? 1.8 : 1);
    this.dmg = this.big ? E.big.dmg : E.citizenDmg;
    this.facing = x > 0 ? -1 : 1;
    this.state = 'walk';
    this.attackT = 0; this.cd = Math.random() * 0.5; this.atkTarget = null;
    this.flash = 0; this.dying = 0; this.dead = false; this.pending = 0;
    this.animT = Math.random() * 10;
    this.id = 0;
    this.dissolved = false;
  }
  get w() { return 12 * this.scale; }
  get h() { return 30 * this.scale; }
  get range() { return E.attackRange * (this.big ? 1.3 : 1); }

  damage(g, amt) {
    if (this.dying > 0) return;
    this.hp -= amt;
    this.flash = 0.14;
    g.fx.burst(this.x, GY - this.h * 0.55, 5, { speed: 40, color: ['#ffd878', '#fff2b0', '#241a3a'], life: 0.5, g: 20 });
    for (let i = 0; i < 2; i++) g.fx.smoke(this.x, GY - this.h * 0.6, { color: 'rgba(14,10,24,0.8)', life: 0.9, size1: 6 });
    if (g.audio) g.audio.sfx('impact');
    if (this.hp <= 0) this.die(g, true);
  }

  die(g, credited) {
    if (this.dying > 0) return;
    this.dying = 0.9; this.vx = 0; this.state = 'die'; this.attackT = 0;
    if (credited) g.stats.kills++;
    g.fx.burst(this.x, GY - this.h * 0.5, 14, { speed: 50, color: ['#ffd878', '#fff2b0'], life: 1.2, g: -14, size: 1 });
    for (let i = 0; i < 8; i++) g.fx.smoke(this.x + (Math.random() - 0.5) * 8, GY - Math.random() * this.h, { color: 'rgba(14,10,24,0.85)', life: 1.6, size1: 9 * this.scale, rise: 20 });
    if (g.audio) g.audio.sfx('shadowdie');
  }

  dissolve(g) { if (this.dying <= 0) this.die(g, false); }

  /** nearest standing blocker inward of us on the same side */
  blocker(g) {
    let best = null, bd = -1;
    const ax = Math.abs(this.x), s = Math.sign(this.x);
    for (const b of g.blockers) {
      if (Math.sign(b.x) !== s) continue;
      const bx = Math.abs(b.x);
      if (bx > ax) continue;
      if (ax < bx + b.half - 2) continue; // already inside its footprint (spawned/overlapped) -> ignore
      if (bx > bd) { bd = bx; best = b; }
    }
    return best;
  }

  shielded(g, tx) {
    const a = Math.min(this.x, tx), b = Math.max(this.x, tx);
    for (const w of g.blockers) if (w.x > a && w.x < b) return true;
    return false;
  }

  update(g, dt) {
    this.animT += dt;
    this.flash = Math.max(0, this.flash - dt);
    if (this.dying > 0) { this.dying -= dt; if (this.dying <= 0) this.dead = true; return; }
    // trailing smoke
    if (Math.random() < dt * 14) g.fx.smoke(this.x - this.facing * 4 * this.scale, GY - 4 - Math.random() * 14 * this.scale, { color: 'rgba(12,8,22,0.7)', life: 1.1, size1: 6 * this.scale, rise: 8 });

    if (this.attackT > 0) {
      this.attackT -= dt;
      this.state = 'attack';
      if (this.attackT <= 0) { this.strike(g); this.cd = E.attackCooldown; this.state = 'walk'; }
      return;
    }
    this.cd -= dt;
    const flame = g.flame;
    const inward = Math.sign(flame.x - this.x) || -Math.sign(this.x) || 1;
    let moveDir = inward;
    let attack = null;

    const blk = this.blocker(g);
    const stop = blk ? Math.abs(blk.x) + blk.half + 2 * this.scale : 0;
    const atBlock = blk && Math.abs(this.x) <= stop + 1.2;

    if (atBlock) {
      attack = { kind: 'struct', ref: blk };
    } else if (Math.abs(this.x - flame.x) <= CFG.flame.reach + this.range && flame.alive) {
      attack = { kind: 'flame', ref: flame };
    } else {
      // exposed fox / citizens within chase range
      let tgt = null, td = E.chaseRange;
      const consider = (e, kind) => {
        const d = Math.abs(e.x - this.x);
        if (d < td && !this.shielded(g, e.x)) { td = d; tgt = { kind, ref: e }; }
      };
      if (!g.fox.fainted && g.fox.invuln <= 0) consider(g.fox, 'fox');
      for (const c of g.citizens) if (c.joined && c.state !== 'hollowed' && c.invuln <= 0 && !c.tower) consider(c, 'citizen');
      if (tgt) {
        if (td <= this.range) attack = tgt;
        else moveDir = Math.sign(tgt.ref.x - this.x) || inward;
      }
    }

    if (attack) {
      this.vx = 0; this.state = 'walk';
      this.facing = Math.sign((attack.kind === 'struct' ? attack.ref.x : attack.ref.x) - this.x) || this.facing;
      if (this.cd <= 0) { this.attackT = E.attackWindup; this.atkTarget = attack; this.state = 'attack'; }
      return;
    }

    this.facing = moveDir;
    let nx = this.x + moveDir * this.speed * dt;
    if (moveDir === inward && blk) {
      // never tunnel through a wall, even with a large dt
      if (Math.abs(nx) < stop) nx = Math.sign(this.x) * stop;
    }
    this.vx = (nx - this.x) / Math.max(dt, 1e-4);
    this.x = nx;
    this.state = 'walk';
  }

  strike(g) {
    const a = this.atkTarget; this.atkTarget = null;
    if (!a) return;
    const r = this.range + 7;
    if (a.kind === 'struct') {
      if (a.ref.standing && Math.abs(a.ref.x - this.x) <= a.ref.half + r + 4) a.ref.damage(g, this.wallDmg);
    } else if (a.kind === 'flame') {
      if (Math.abs(a.ref.x - this.x) <= CFG.flame.reach + r) a.ref.hit(g, CFG.enemies.flameDmg * (this.big ? 2 : 1));
    } else if (a.kind === 'fox') {
      if (Math.abs(a.ref.x - this.x) <= r + 4) a.ref.hit(g, this.x, this.big ? 2 : 1);
    } else if (a.kind === 'citizen') {
      if (!a.ref.dead && Math.abs(a.ref.x - this.x) <= r + 4) a.ref.hit(g, this.dmg, this.x);
    }
    g.fx.burst(this.x + this.facing * 8, GY - 12, 4, { speed: 30, color: ['#241a3a', '#4a3a6a'], add: false, life: 0.4 });
  }

  serialize() { return { x: this.x, hp: this.hp, maxHp: this.maxHp, big: this.big, speed: this.speed / (this.big ? E.big.speed : 1), wallDmg: this.wallDmg / (this.big ? 1.8 : 1) }; }
}
