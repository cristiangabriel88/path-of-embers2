import { CFG } from '../config.js';

const GY = CFG.view.groundY;

/** Physical projectile: citizen arrows (ballistic) and the fox's light ball. */
export class Projectile {
  constructor(kind, x, y, vx, vy) {
    this.kind = kind;          // 'arrow' | 'light'
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.g = kind === 'arrow' ? CFG.arrows.gravity : CFG.fox.ballGravity;
    this.age = 0;
    this.life = kind === 'arrow' ? 6 : CFG.fox.ballLife;
    this.dead = false;
    this.stuck = false; this.stuckT = 0;
    this.dmg = kind === 'arrow' ? CFG.citizens.arrowDamage : CFG.fox.ballDamage;
    this.hunt = false;         // hunting arrows may hit animals
    this.target = null;        // entity this shot was aimed at (pending-hit bookkeeping)
    this.trailT = 0;
    this.angle = Math.atan2(vy, vx);
  }

  static lightBall(x, y, facing) {
    return new Projectile('light', x, y, facing * CFG.fox.ballSpeed, -34);
  }
  static arrow(x, y, vx, vy, opts = {}) {
    const p = new Projectile('arrow', x, y, vx, vy);
    p.hunt = !!opts.hunt; p.target = opts.target || null;
    if (p.target) p.target.pending = (p.target.pending || 0) + 1;
    return p;
  }
  /** release the "an arrow is on its way to you" counter exactly once */
  releaseTarget() {
    if (this.target) { this.target.pending = Math.max(0, (this.target.pending || 1) - 1); this.target = null; }
  }
}

/**
 * Solve launch velocity so a projectile fired from (sx,sy) at angle theta passes through (tx,ty).
 * Returns {vx, vy, t} or null when unreachable with maxSpeed.
 */
export function solveShot(sx, sy, tx, ty, theta, g, maxSpeed) {
  const dx = tx - sx, d = Math.abs(dx);
  if (d < 1) return null;
  const dir = dx < 0 ? -1 : 1;
  const up = sy - ty;
  const c = Math.cos(theta), s = Math.sin(theta);
  const den = 2 * c * c * (d * Math.tan(theta) - up);
  if (den <= 0.0001) return null;
  const v = Math.sqrt((g * d * d) / den);
  if (!isFinite(v) || v > maxSpeed) return null;
  return { vx: dir * v * c, vy: -v * s, t: d / (v * c), v };
}
export { GY };
