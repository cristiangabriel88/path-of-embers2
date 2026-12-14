// Wind, falling leaves and floating pollen. Purely visual; nothing here touches the simulation.
import { CFG } from '../../config.js';

const W = CFG.view.w, GY = CFG.view.groundY;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** One coherent wind: a slow base breeze plus gusts that travel across the world from left to right. */
export class Wind {
  constructor() { this.t = 0; this.base = 0.3; }
  update(dt) { this.t += dt; const t = this.t; this.base = 0.32 + 0.22 * Math.sin(t * 0.05) + 0.12 * Math.sin(t * 0.13 + 1.3); }
  at(x) {
    const t = this.t, g = 0.5 + 0.5 * Math.sin(x * 0.0035 - t * 0.33) * Math.sin(x * 0.0011 - t * 0.12 + 2);
    return this.base + Math.pow(g, 3) * 0.75 + 0.06 * Math.sin(t * 1.1 + x * 0.02);
  }
}

const LEAF_COLS = [[108, 104, 58], [122, 90, 46], [80, 90, 48], [138, 106, 58], [96, 74, 40]];

export class AmbientFX {
  constructor() { this.leaves = []; this.pollen = []; this.acc = 0; }

  update(dt, camX, forest, wind, atm) {
    // leaves fall from canopies near the camera; more under trees, a few always drifting
    const canopy = forest.param('canopy', camX);
    this.acc += dt * (0.35 + canopy * 1.6) * (0.6 + wind.base);
    while (this.acc > 1) {
      this.acc -= 1;
      if (this.leaves.length > 34) break;
      this.leaves.push({ x: camX + (Math.random() - 0.5) * (W + 120), y: -6 + Math.random() * 90, vy: 7 + Math.random() * 7, ph: Math.random() * 6.28, fr: 1.5 + Math.random() * 2, c: LEAF_COLS[(Math.random() * LEAF_COLS.length) | 0], land: 0 });
    }
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const l = this.leaves[i];
      if (l.land > 0) { l.land += dt; if (l.land > 4) this.leaves.splice(i, 1); continue; }
      const w = wind.at(l.x);
      l.ph += dt * l.fr;
      l.x += (w * 16 + Math.sin(l.ph) * 9) * dt;
      l.y += (l.vy + Math.cos(l.ph * 2) * 4) * dt;
      if (l.y >= GY + 1 + (i % 3)) { l.y = GY + 1 + (i % 3); l.land = 0.01; }
      if (Math.abs(l.x - camX) > W) this.leaves.splice(i, 1);
    }
    // pollen in open, sunlit places
    const open = 1 - canopy * 0.7, want = Math.round(36 * atm.pollen * open);
    while (this.pollen.length < want) this.pollen.push({ x: camX + (Math.random() - 0.5) * W * 1.2, y: GY - 6 - Math.random() * 150, ph: Math.random() * 100, sp: 0.3 + Math.random() * 0.5 });
    while (this.pollen.length > want) this.pollen.pop();
    for (const p of this.pollen) {
      p.ph += dt * p.sp;
      p.x += (wind.at(p.x) * 6 + Math.sin(p.ph * 1.7) * 3) * dt;
      p.y += Math.sin(p.ph) * 3 * dt - 0.6 * dt;
      if (p.y < GY - 170) p.y = GY - 8;
      if (p.x < camX - W * 0.6) p.x += W * 1.2; else if (p.x > camX + W * 0.6) p.x -= W * 1.2;
    }
  }

  draw(ctx, camX, atm, ox = 0, oy = 0) {
    const a = atm.amb, lit = clamp(1 - atm.dark * 0.85, 0.15, 1);
    for (const l of this.leaves) {
      const x = Math.round(l.x - camX + W / 2 + ox), y = Math.round(l.y + oy);
      if (x < -2 || x > W + 2) continue;
      const fade = l.land > 0 ? clamp(1 - l.land / 4, 0, 1) : 1;
      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = `rgb(${(l.c[0] * a[0]) | 0},${(l.c[1] * a[1]) | 0},${(l.c[2] * a[2]) | 0})`;
      const flat = l.land > 0 || Math.sin(l.ph) > 0;
      ctx.fillRect(x, y, flat ? 2 : 1, flat ? 1 : 2);
    }
    if (atm.pollen > 0.02) {
      ctx.fillStyle = '#f4efd2';
      for (const p of this.pollen) {
        const x = Math.round(p.x - camX + W / 2 + ox), y = Math.round(p.y + oy);
        if (x < 0 || x > W) continue;
        ctx.globalAlpha = (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(p.ph * 3))) * atm.pollen * lit;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
}
