// Sky: gradient, stars, sun and moon with soft glow, slowly drifting pixel clouds (recoloured per
// keyframe), and the occasional distant flock of birds.
import { CFG } from '../../config.js';
import { buildCloud } from './PropArt.js';
import { recolor, makeCanvas } from './SpriteBank.js';
import { L_SKY } from './Materials.js';
import { mulberry32 } from '../../core/util.js';

const W = CFG.view.w, GY = CFG.view.groundY;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

export class Sky {
  constructor() {
    const r = mulberry32(99);
    this.stars = [];
    for (let i = 0; i < 150; i++) this.stars.push({ x: r() * W, y: r() * (GY - 100), b: 0.3 + r() * 0.7, ph: r() * 6.28, big: r() < 0.08 });
    this.clouds = [];
    for (let i = 0; i < 7; i++) this.clouds.push({ spr: buildCloud(i, 300 + i * 17), y: 26 + ((i * 41) % 110), x0: r() * 1400, sp: 1.2 + r() * 2.2, par: 0.02 + (i % 3) * 0.012 });
    this.cc = new Map();
    this.sun = makeCanvas(22, 22); { const g = this.sun.getContext('2d'); g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(11, 11, 8, 0, 7); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(10, 10, 6, 0, 7); g.fill(); }
    this.moon = makeCanvas(18, 18); { const g = this.moon.getContext('2d'); g.fillStyle = '#dfe6f2'; g.beginPath(); g.arc(9, 9, 7, 0, 7); g.fill(); g.fillStyle = '#c4ccdc'; for (const [x, y, rr] of [[6, 7, 1.5], [11, 11, 1.8], [7, 12, 1]]) { g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } }
    this.flock = null; this.nextFlock = 12;
  }

  cloud(i, kf) {
    const key = i * 8 + kf;
    let c = this.cc.get(key);
    if (!c) { c = recolor(this.clouds[i].spr, L_SKY, kf); this.cc.set(key, c); }
    return c;
  }

  draw(ctx, atm, camX, time, light) {
    const gr = ctx.createLinearGradient(0, 0, 0, GY);
    gr.addColorStop(0, rgb(atm.top)); gr.addColorStop(0.58, rgb(atm.mid)); gr.addColorStop(1, rgb(atm.hor));
    ctx.fillStyle = gr; ctx.fillRect(-4, -4, W + 8, GY + 8);
    if (atm.star > 0.02) {
      for (const s of this.stars) {
        const a = atm.star * s.b * (0.65 + 0.35 * Math.sin(time * 1.3 + s.ph)) * clamp(1.2 - s.y / (GY - 100), 0, 1);
        if (a < 0.03) continue;
        ctx.fillStyle = `rgba(236,240,255,${a.toFixed(2)})`;
        ctx.fillRect(s.x | 0, s.y | 0, 1, 1);
        if (s.big && a > 0.4) { ctx.globalAlpha = a * 0.35; ctx.fillRect((s.x | 0) - 1, s.y | 0, 3, 1); ctx.fillRect(s.x | 0, (s.y | 0) - 1, 1, 3); ctx.globalAlpha = 1; }
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (atm.sun && atm.sun.a > 0) {
      const s = atm.sun, low = 1 - s.el;
      ctx.globalAlpha = 0.5 * s.a; ctx.drawImage(light.warm, s.x - 120, s.y - 120, 240, 240);
      ctx.globalAlpha = (0.3 + low * 0.35) * s.a; ctx.drawImage(light.gold, s.x - 220, s.y - 90, 440, 180);
    }
    if (atm.moon && atm.moon.a > 0) { ctx.globalAlpha = 0.35 * atm.moon.a; ctx.drawImage(light.cool, atm.moon.x - 60, atm.moon.y - 60, 120, 120); }
    ctx.restore();
    if (atm.sun && atm.sun.a > 0) { ctx.globalAlpha = atm.sun.a; ctx.drawImage(this.sun, Math.round(atm.sun.x - 11), Math.round(atm.sun.y - 11)); ctx.globalAlpha = 1; }
    if (atm.moon && atm.moon.a > 0) { ctx.globalAlpha = atm.moon.a; ctx.drawImage(this.moon, Math.round(atm.moon.x - 9), Math.round(atm.moon.y - 9)); ctx.globalAlpha = 1; }
    // clouds
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i], span = W + 300;
      const x = ((((c.x0 + time * c.sp - camX * c.par) % span) + span) % span) - 150;
      ctx.globalAlpha = atm.cloudA * (0.6 + (i % 3) * 0.15);
      ctx.drawImage(this.cloud(i, atm.kA), Math.round(x), c.y);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha *= atm.t; ctx.drawImage(this.cloud(i, atm.kB), Math.round(x), c.y); }
    }
    ctx.globalAlpha = 1;
  }

  /** Rare distant flocks crossing the sky in daylight. */
  drawBirds(ctx, atm, dt, time) {
    this.nextFlock -= dt;
    if (!this.flock && this.nextFlock <= 0) {
      const day = atm.sun && atm.sun.a > 0.3;
      if (day) {
        const dir = Math.random() < 0.5 ? 1 : -1, n = 3 + Math.floor(Math.random() * 5);
        this.flock = { dir, x: dir > 0 ? -40 : W + 40, y: 50 + Math.random() * 80, sp: 16 + Math.random() * 10, birds: Array.from({ length: n }, (_, i) => ({ dx: -i * (6 + Math.random() * 4) * dir, dy: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (2 + Math.random() * 2), ph: Math.random() * 6 })) };
      }
      this.nextFlock = 35 + Math.random() * 60;
    }
    const f = this.flock;
    if (!f) return;
    f.x += f.dir * f.sp * dt; f.y += Math.sin(time * 0.3) * 0.05;
    if ((f.dir > 0 && f.x > W + 120) || (f.dir < 0 && f.x < -120)) { this.flock = null; return; }
    const h = atm.haze;
    ctx.fillStyle = `rgb(${(h[0] * 0.45) | 0},${(h[1] * 0.45) | 0},${(h[2] * 0.5) | 0})`;
    for (const b of f.birds) {
      const x = Math.round(f.x + b.dx), y = Math.round(f.y + b.dy), up = Math.sin(time * 9 + b.ph) > 0;
      ctx.fillRect(x, y, 1, 1);
      if (up) { ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); } else { ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); }
    }
  }
}
