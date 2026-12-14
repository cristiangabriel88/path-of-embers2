import { CFG } from '../config.js';
import { LightOrb } from './LightOrb.js';

const C = CFG.citizens;

/** A restored human. Multifunctional: builds, repairs, hunts, collects light and defends. Driven by CitizenAI. */
export class Citizen {
  constructor(x, o = {}) {
    this.x = x; this.vx = 0; this.facing = 1;
    this.hp = C.hp; this.maxHp = C.hp;
    this.state = 'idle'; this.stateT = 0; this.animT = Math.random() * 10;
    this.purpose = '';           // why we are walking: join | wander | rest | position
    this.goalX = x;
    this.target = null;          // site / animal / orb / wall
    this.after = 'idle';         // state to return to after aiming+shooting
    this.carried = 0;
    this.joined = !!o.joined;
    this.tower = null;           // tower we are standing on (night)
    this.slotX = null;           // assigned defensive position
    this.thinkT = Math.random() * 0.3;
    this.aimT = 0; this.shotT = 0; this.cd = 1 + Math.random(); this.aimPoint = null;
    this.invuln = 0; this.dead = false;
    this.blacklist = new Map();  // target id -> time when usable again
    this.workT = 0; this.hammerT = 0;
    this.variant = Math.floor(Math.random() * 4);
    this.restoredFlash = o.flash || 0;
    this.id = 0;
    this.hollowT = 0;
    this.tx = 0;
    this.stuckT = 0; this.lastX = x;
  }
  get w() { return 8; }

  setState(s, target = null) {
    this.state = s; this.stateT = 0;
    if (target !== undefined) this.target = target;
    if (s !== 'defending' && s !== 'aiming' && s !== 'shooting') this.aimT = 0;
  }

  /** Move toward x; returns true when arrived. */
  moveTo(x, speed, dt) {
    const dx = x - this.x;
    if (Math.abs(dx) <= Math.max(1, speed * dt)) { this.x = x; this.vx = 0; return true; }
    this.facing = dx < 0 ? -1 : 1;
    this.vx = this.facing * speed;
    this.x += this.vx * dt;
    return false;
  }

  hit(g, dmg, fromX) {
    if (this.invuln > 0 || this.state === 'hollowed' || this.dead) return;
    this.hp -= dmg;
    this.invuln = C.invuln;
    const dir = this.x >= fromX ? 1 : -1;
    this.x += dir * 5;
    g.fx.burst(this.x, CFG.view.groundY - 14, 6, { speed: 40, color: ['#ffd878', '#c8b080'], life: 0.5 });
    if (g.audio) g.audio.sfx('hurt', { soft: true });
    if (this.hp <= 0) this.loseLight(g);
    else { this.setState('injured', null); this.tower = null; }
  }

  /** Excess damage: the citizen's inner light goes out and they become Hollow again. */
  loseLight(g) {
    this.setState('hollowed', null);
    this.hollowT = 1.3; this.tower = null;
    for (let i = 0; i < this.carried; i++) {
      g.orbs.push(new LightOrb(this.x, 16, 1, { vx: (Math.random() - 0.5) * 80, vh: 100 + Math.random() * 60, owner: 'free', lockT: 0.5 }));
    }
    this.carried = 0;
    g.fx.burst(this.x, CFG.view.groundY - 14, 16, { speed: 50, color: ['#ffd878', '#8a7a60'], life: 1, g: -10 });
    if (g.audio) g.audio.sfx('hollowed');
  }

  serialize() { return { x: this.x, hp: this.hp, carried: this.carried, joined: this.joined }; }
}
