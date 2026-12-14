import { Buildable } from './Buildable.js';
import { CFG } from '../config.js';
import { LightOrb } from '../entities/LightOrb.js';

/** A marked ancient tree the fox can fund for removal; citizens cut it down in daylight. */
export class ClearTree extends Buildable {
  constructor(x, variant = 0) {
    super(x);
    this.kind = 'tree';
    this.variant = variant;
    this.cost = CFG.trees.cost;
    this.buildTime = CFG.trees.chopTime;
    this.maxBuilders = 1;
    this.cleared = false;
    this.fallT = 0;      // >0 while falling animation plays
    this.slotWall = null; // wall this tree blocks (if any)
    this.half = 6;
  }
  get tier() { return this.cleared ? 0 : 1; }

  refreshPlan() {
    this.unlocked = !this.cleared && this.fallT <= 0;
    this.cost = CFG.trees.cost;
  }
  canInvest() { return !this.cleared && super.canInvest(); }
  needsBuilder() { return !this.cleared && super.needsBuilder(); }

  work(g, dt) {
    this.progress += dt / this.buildTime;
    this.workFlash = 0.15;
    if (this.progress >= 1 && !this.cleared) this.complete(g);
  }

  complete(g) {
    this.cleared = true;
    this.fallT = 1.4;
    this.funded = false;
    const n = CFG.trees.dropMin + Math.floor(Math.random() * (CFG.trees.dropMax - CFG.trees.dropMin + 1));
    for (let i = 0; i < n; i++) {
      g.orbs.push(new LightOrb(this.x + (Math.random() - 0.5) * 24, 40, 1, { vx: (Math.random() - 0.5) * 60, vh: 60, owner: 'free' }));
    }
    g.world.thinAround(this.x, CFG.trees.thinRadius);
    if (g.audio) g.audio.sfx('treefall');
    g.camera.shake(2, 0.3);
    g.onStructureChanged('tree', this);
  }

  update(dt) { if (this.fallT > 0) this.fallT = Math.max(0, this.fallT - dt); }

  serialize() { return { paid: this.paid, funded: this.funded, progress: this.progress, cleared: this.cleared }; }
  restore(d) { Object.assign(this, d); if (this.cleared) this.fallT = 0; }
}
