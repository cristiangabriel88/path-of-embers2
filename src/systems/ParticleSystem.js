import { CFG } from '../config.js';

const GY = CFG.view.groundY;

/** Lightweight pooled particle system. y is absolute world-screen y (ground = groundY). */
export class ParticleSystem {
  constructor() {
    this.p = [];
    this.max = 1600;
    this.flies = [];
  }
  clear() { this.p.length = 0; }

  add(o) {
    if (this.p.length >= this.max) return null;
    const p = {
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, drag: o.drag || 0,
      life: o.life || 1, max: o.life || 1, size: o.size || 1, size1: o.size1 === undefined ? (o.size || 1) : o.size1,
      color: o.color || '#fff', add: !!o.add, seek: o.seek || null, flicker: !!o.flicker, wob: o.wob || 0, ph: Math.random() * 6.28,
    };
    this.p.push(p);
    return p;
  }

  burst(x, y, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? Math.random() * 6.283) + (Math.random() - 0.5) * (o.spread ?? 6.283);
      const sp = (o.speed || 30) * (0.4 + Math.random() * 0.8);
      this.add({
        x: x + (Math.random() - 0.5) * (o.jitter || 0), y: y + (Math.random() - 0.5) * (o.jitter || 0),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (o.up || 0), g: o.g ?? 40, drag: o.drag ?? 1.2,
        life: (o.life || 0.6) * (0.6 + Math.random() * 0.8), size: o.size || 1, size1: o.size1,
        color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : (o.color || '#ffd070'), add: o.add !== false,
      });
    }
  }

  smoke(x, y, o = {}) {
    this.add({
      x, y, vx: (Math.random() - 0.5) * 6 + (o.vx || 0), vy: -(o.rise || 12) - Math.random() * 6, drag: 0.4,
      life: o.life || 2.2, size: o.size || 2, size1: o.size1 || 7, color: o.color || 'rgba(120,115,130,0.5)', add: false, wob: 1,
    });
  }

  /** A light mote that flies to a (moving) target and calls onArrive. */
  seek(x, y, getTarget, o = {}) {
    return this.add({
      x, y, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 50, life: o.life || 1.6, size: 2, size1: 1,
      color: o.color || '#ffd878', add: true, flicker: true,
      seek: { get: getTarget, speed: o.speed || 150, arrive: o.arrive || null, t: 0 },
    });
  }

  update(dt) {
    const a = this.p;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.life -= dt;
      if (p.seek) {
        const s = p.seek;
        s.t += dt;
        const t = s.get();
        if (!t) { p.life = 0; } else {
          const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) || 1;
          const sp = s.speed * Math.min(1, 0.25 + s.t * 1.6);
          p.vx += (dx / d * sp - p.vx) * Math.min(1, dt * 6);
          p.vy += (dy / d * sp - p.vy) * Math.min(1, dt * 6);
          if (d < 5 || s.t > 3) { if (s.arrive) s.arrive(); p.life = 0; }
        }
      } else {
        p.vy += p.g * dt;
        if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= p.seek ? 1 : k; }
      }
      p.x += p.vx * dt + (p.wob ? Math.sin(p.life * 3 + p.ph) * p.wob * dt * 6 : 0);
      p.y += p.vy * dt;
      if (p.g > 0 && p.y > GY + 2 && !p.seek) { p.y = GY + 2; p.vy *= -0.2; p.vx *= 0.6; }
      if (p.life <= 0) { a[i] = a[a.length - 1]; a.pop(); }
    }
  }

  /** Ambient fireflies in world space around the camera. */
  updateFlies(dt, camX, strength, time) {
    const want = Math.round(26 * strength);
    while (this.flies.length < want) {
      this.flies.push({ x: camX + (Math.random() - 0.5) * 760, y: GY - 12 - Math.random() * 90, ph: Math.random() * 100, sp: 0.4 + Math.random() * 0.6, a: 0 });
    }
    while (this.flies.length > want) this.flies.pop();
    for (const f of this.flies) {
      f.ph += dt * f.sp;
      f.x += Math.sin(f.ph * 1.3) * 9 * dt;
      f.y += Math.cos(f.ph * 0.9) * 7 * dt;
      if (f.y > GY - 6) f.y = GY - 6;
      if (f.x < camX - 400) f.x += 800; else if (f.x > camX + 400) f.x -= 800;
      f.a = 0.5 + 0.5 * Math.sin(time * 2.2 + f.ph * 3);
    }
  }
}
