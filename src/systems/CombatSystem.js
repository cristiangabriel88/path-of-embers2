import { CFG } from '../config.js';
import { Projectile, solveShot } from '../entities/Projectile.js';
import { LightOrb } from '../entities/LightOrb.js';
import { clamp } from '../core/util.js';

const GY = CFG.view.groundY;

/**
 * Build an arrow aimed at `target` with a proper ballistic solution (lead included).
 * mode 'night' uses high arcs (they visibly clear walls), 'hunt' uses flatter ones.
 */
export function makeArrow(g, sx, sy, target, mode) {
  const ty = GY - Math.min(target.h * 0.55, 18);
  let tx = target.x, sol = null;
  const d0 = Math.abs(tx - sx);
  let theta = mode === 'hunt' ? clamp(0.3 + d0 / 650, 0.3, 0.62) : clamp(0.6 + d0 / 900, 0.6, 0.86);
  for (let attempt = 0; attempt < 3 && !sol; attempt++) {
    tx = target.x;
    for (let i = 0; i < 3; i++) {
      sol = solveShot(sx, sy, tx, ty, theta, CFG.arrows.gravity, CFG.arrows.maxSpeed);
      if (!sol) break;
      tx = target.x + (target.vx || 0) * sol.t;
    }
    if (!sol) theta = attempt === 0 ? 0.78 : 0.45; // try 45 degrees, then a flatter arc
  }
  if (!sol) return null;
  const j = 1 + (Math.random() - 0.5) * 0.05;
  const a = (Math.random() - 0.5) * 0.02;
  const vx = sol.vx * j, vy = sol.vy * j + a * sol.v;
  return Projectile.arrow(sx, sy, vx, vy, { hunt: mode === 'hunt', target });
}

function endProjectile(p) { p.dead = true; p.releaseTarget(); }

export function updateProjectiles(g, dt) {
  const list = g.projectiles;
  for (const p of list) {
    if (p.dead) continue;
    p.age += dt;
    if (p.stuck) {
      p.stuckT += dt;
      if (p.stuckT > 1.4) p.dead = true;
      continue;
    }
    if (p.age > p.life) { finishMiss(g, p); continue; }
    const sp = Math.hypot(p.vx, p.vy);
    const steps = Math.max(1, Math.ceil((sp * dt) / 3));
    const sub = dt / steps;
    for (let s = 0; s < steps && !p.dead && !p.stuck; s++) {
      p.vy += p.g * sub;
      p.x += p.vx * sub;
      p.y += p.vy * sub;
      if (!collide(g, p)) { /* continue */ }
    }
    if (p.dead || p.stuck) continue;
    p.angle = Math.atan2(p.vy, p.vx);
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = p.kind === 'arrow' ? 0.022 : 0.03;
      g.fx.add({ x: p.x, y: p.y, vx: 0, vy: 0, life: p.kind === 'arrow' ? 0.3 : 0.4, size: p.kind === 'arrow' ? 1 : 2, size1: 0, color: p.kind === 'arrow' ? '#ffd070' : '#fff0b0', add: true });
    }
    if (Math.abs(p.x) > CFG.world.halfWidth + 100) endProjectile(p);
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) { list[i].releaseTarget(); list[i] = list[list.length - 1]; list.pop(); }
}

function finishMiss(g, p) {
  if (p.kind === 'light') dropLight(g, p);
  endProjectile(p);
}

function dropLight(g, p) {
  g.orbs.push(new LightOrb(p.x, Math.max(6, GY - p.y), 1, { vx: p.vx * 0.1, owner: 'free', lockT: 0.25 }));
  g.fx.burst(p.x, p.y, 5, { speed: 20, color: ['#ffd878'], life: 0.4 });
}

/** returns true if the projectile hit something */
function collide(g, p) {
  if (p.kind === 'arrow') {
    for (const s of g.shadows) {
      if (s.dying > 0) continue;
      if (Math.abs(p.x - s.x) <= s.w / 2 + 2 && p.y >= GY - s.h - 3 && p.y <= GY + 2) {
        s.damage(g, p.dmg);
        impact(g, p, '#ffd070');
        endProjectile(p);
        return true;
      }
    }
    if (p.hunt) {
      for (const a of g.animals) {
        if (a.dying > 0 || a.dead) continue;
        if (Math.abs(p.x - a.x) <= a.w / 2 + 3 && p.y >= GY - a.h - a.z - 3 && p.y <= GY + 2) {
          a.hurt(g, p.dmg);
          impact(g, p, '#ffe8a0');
          endProjectile(p);
          return true;
        }
      }
    }
    if (p.y >= GY && p.vy > 0) {
      p.y = GY; p.stuck = true; p.vx = p.vy = 0; p.releaseTarget();
      g.fx.burst(p.x, GY, 3, { speed: 20, color: ['#7a6a52'], add: false, life: 0.4 });
      return false;
    }
  } else {
    for (const h of g.hollows) {
      if (h.restoring || h.dead) continue;
      if (Math.abs(p.x - h.x) <= 9 && p.y >= GY - 28 && p.y <= GY) {
        if (h.restore(g)) { p.dead = true; g.stats.restoredPending = (g.stats.restoredPending || 0) + 1; return true; }
      }
    }
    for (const s of g.shadows) {
      if (s.dying > 0) continue;
      if (Math.abs(p.x - s.x) <= s.w / 2 + 2 && p.y >= GY - s.h - 3 && p.y <= GY + 2) {
        s.damage(g, p.dmg);
        impact(g, p, '#fff0b0');
        p.dead = true;
        return true;
      }
    }
    if (p.y >= GY - 3) { dropLight(g, p); p.dead = true; return false; }
  }
  return false;
}

function impact(g, p, col) {
  g.fx.burst(p.x, p.y, 7, { speed: 45, color: [col, '#fff2b0'], life: 0.45, g: 60 });
}
