import { Buildable } from './Buildable.js';
import { CFG } from '../config.js';

export class Wall extends Buildable {
  constructor(side, slot, x) {
    super(x);
    this.kind = 'wall';
    this.side = side;
    this.slot = slot;
    this.tier = 0;
    this.hp = 0;
    this.ruinTier = 0;
    this.target = 1;
    this.blockerTree = null;
    this.prev = null;       // inner wall on the same side
    this.hitFlash = 0;
    this.repairer = null;
    this.half = 7;
    this.unlocked = slot === 0;
  }

  get maxHp() { return this.tier ? CFG.walls.tiers[this.tier - 1].hp : 0; }
  get standing() { return this.tier > 0 && this.hp > 0; }
  get height() { return this.tier ? CFG.walls.tiers[this.tier - 1].h : 0; }
  get hpFrac() { return this.maxHp ? this.hp / this.maxHp : 0; }
  get damaged() { return this.tier > 0 && this.hp < this.maxHp - 0.5; }
  /** a plan (upgrade or build) exists for this wall */
  get building() { return this.funded && this.progress > 0; }

  refreshPlan(g) {
    if (this.slot > 0) {
      const p = this.prev;
      this.unlocked = (p.tier > 0 || p.ruinTier > 0) && (!this.blockerTree || this.blockerTree.cleared);
    }
    if (this.funded) return;
    const T = CFG.walls.tiers, ft = g.flame.tier;
    let target = 0, cost = 0, blocked = false;
    if (this.tier === 0) {
      const want = this.ruinTier || 1;
      target = Math.max(1, Math.min(want, ft));
      cost = this.ruinTier ? Math.ceil(T[target - 1].cost * CFG.walls.rebuildFactor) : T[0].cost;
    } else if (this.tier < 4) {
      target = this.tier + 1;
      cost = T[target - 1].cost;
      blocked = ft < T[target - 1].needFire;
    } else blocked = true;
    this.target = target; this.cost = cost; this.blocked = blocked;
    if (!blocked && cost > 0 && this.paid >= cost) this.markFunded(g);
  }

  complete(g) {
    const wasNew = this.tier === 0;
    this.tier = this.target;
    this.ruinTier = 0;
    this.hp = this.maxHp;
    this.funded = false; this.paid = 0; this.progress = 0;
    this.repairer = null;
    if (g.audio) g.audio.sfx('built');
    g.fx.burst(this.x, g.groundY - 14, 18, { speed: 55, color: ['#ffd878', '#fff2b0', '#d9a64a'], life: 0.9 });
    g.camera.shake(1.5, 0.2);
    g.onStructureChanged(wasNew ? 'wall-new' : 'wall-up', this);
  }

  damage(g, amt) {
    if (!this.standing) return;
    this.hp -= amt;
    this.hitFlash = 0.18;
    if (g.audio) g.audio.sfx('wallhit');
    g.fx.burst(this.x - this.side * 4, g.groundY - 14 - Math.random() * 10, 3, { speed: 35, color: ['#5a4430', '#7a6048', '#3a2c20'], add: false, life: 0.5, g: 160 });
    if (this.hp <= 0) this.destroy(g);
  }

  destroy(g) {
    this.ruinTier = this.tier;
    this.tier = 0; this.hp = 0; this.paid = 0; this.funded = false; this.progress = 0;
    g.fx.burst(this.x, g.groundY - 12, 26, { speed: 70, color: ['#5a4430', '#7a6048', '#3a2c20', '#8a8a92'], add: false, life: 0.9, g: 190, size: 2 });
    for (let i = 0; i < 6; i++) g.fx.smoke(this.x + (Math.random() - 0.5) * 14, g.groundY - 6, { life: 1.8, size1: 8 });
    if (g.audio) g.audio.sfx('wallbreak');
    g.camera.shake(3, 0.35);
    g.onStructureChanged('wall-lost', this);
  }

  serialize() { return { tier: this.tier, hp: this.hp, paid: this.paid, funded: this.funded, progress: this.progress, ruin: this.ruinTier }; }
  restore(d) { this.tier = d.tier; this.hp = d.hp; this.paid = d.paid; this.funded = d.funded; this.progress = d.progress; this.ruinTier = d.ruin; }
}
