/**
 * Base class for anything the fox can fund with light and citizens then build:
 * walls, towers, clearable trees. The flame is handled separately (upgrades itself).
 */
export class Buildable {
  constructor(x) {
    this.x = x;
    this.cost = 0;
    this.paid = 0;
    this.funded = false;
    this.progress = 0;
    this.buildTime = 5;
    this.maxBuilders = 2;
    this.builders = new Set();
    this.unlocked = true;
    this.blocked = false;
    this.id = 0;
    this.kind = 'site';
    this.workFlash = 0;
  }

  /** Subclasses recompute cost / unlock state here every frame. */
  refreshPlan() {}

  canInvest() {
    return this.unlocked && !this.blocked && !this.funded && this.cost > 0 && this.paid < this.cost;
  }

  /** Called when the fox hands over one unit of light. */
  invest(g) {
    if (!this.canInvest()) return false;
    this.paid++;
    if (this.paid >= this.cost) this.markFunded(g);
    return true;
  }

  markFunded(g) {
    this.funded = true;
    this.progress = 0;
    if (g.audio) g.audio.sfx('funded');
    g.fx.burst(this.x, g.groundY - 10, 10, { speed: 40, color: ['#ffd878', '#fff2b0'], life: 0.7 });
  }

  needsBuilder() { return this.funded && this.builders.size < this.maxBuilders; }

  /** One builder contributes dt seconds of work. */
  work(g, dt) {
    this.progress += dt / this.buildTime;
    this.workFlash = 0.15;
    if (this.progress >= 1) this.complete(g);
  }

  complete() {}
}
