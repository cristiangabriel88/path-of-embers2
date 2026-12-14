import { Buildable } from './Buildable.js';
import { CFG } from '../config.js';

/** Optional watchtower placed just inland of a wall. Not a citizen class: any citizen may climb it at night. */
export class Tower extends Buildable {
  constructor(wall) {
    super(wall.x - wall.side * CFG.towers.offset);
    this.kind = 'tower';
    this.wall = wall;
    this.side = wall.side;
    this.built = false;
    this.ruin = false;
    this.hp = 0;
    this.half = 9;
    this.hitFlash = 0;
    this.buildTime = CFG.towers.buildTime;
    this.occupants = new Set();
    this.repairer = null;
    this.unlocked = false;
  }
  get tier() { return this.built ? 1 : 0; }
  get maxHp() { return CFG.towers.hp; }
  get standing() { return this.built && this.hp > 0; }
  get damaged() { return this.built && this.hp < this.maxHp - 0.5; }
  get height() { return CFG.towers.height; }

  refreshPlan(g) {
    this.unlocked = g.flame.tier >= CFG.towers.needFire && this.wall.tier > 0 && !this.built;
    if (this.funded) return;
    this.cost = this.ruin ? Math.ceil(CFG.towers.cost * CFG.towers.rebuildFactor) : CFG.towers.cost;
    this.blocked = false;
    if (this.unlocked && this.paid >= this.cost) this.markFunded(g);
  }

  complete(g) {
    this.built = true; this.ruin = false; this.hp = this.maxHp;
    this.funded = false; this.paid = 0; this.progress = 0;
    if (g.audio) g.audio.sfx('built');
    g.fx.burst(this.x, g.groundY - 30, 20, { speed: 55, color: ['#ffd878', '#fff2b0'], life: 0.9 });
    g.onStructureChanged('tower', this);
  }

  damage(g, amt) {
    if (!this.standing) return;
    this.hp -= amt; this.hitFlash = 0.18;
    if (g.audio) g.audio.sfx('wallhit');
    if (this.hp <= 0) {
      this.built = false; this.ruin = true; this.hp = 0; this.paid = 0; this.funded = false; this.progress = 0;
      g.fx.burst(this.x, g.groundY - 24, 30, { speed: 80, color: ['#5a4430', '#7a6048', '#3a2c20'], add: false, life: 1, g: 200, size: 2 });
      if (g.audio) g.audio.sfx('wallbreak');
      g.camera.shake(3, 0.35);
      g.onStructureChanged('tower-lost', this);
    }
  }

  serialize() { return { built: this.built, ruin: this.ruin, hp: this.hp, paid: this.paid, funded: this.funded, progress: this.progress }; }
  restore(d) { Object.assign(this, d); }
}
