// Shafts of sun (or moon) light through openings in the canopy. Each shaft is a soft cached texture
// skewed along the light direction, drawn additively behind the gameplay trees so trunks occlude it,
// with a faint second pass in front, a pool of light on the floor and dust motes glinting inside it.
import { CFG } from '../../config.js';
import { makeCanvas } from './SpriteBank.js';

const W = CFG.view.w, GY = CFG.view.groundY;
const P = 0.86;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function rayTexture() {
  const w = 32, h = 256, c = makeCanvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * 2 - 1, t = y / (h - 1);
    const prof = Math.exp(-u * u * 2.6) * (0.82 + 0.18 * Math.sin(u * 9.0 + 1.3)) ;
    const fin = Math.min(1, t / 0.4), ease = fin * fin * (3 - 2 * fin);
    const vert = ease * (Math.pow(1 - t, 0.9) * 0.85 + 0.15 * (1 - t));
    const a = clamp(prof * vert, 0, 1);
    const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class LightRays {
  constructor(forest) {
    this.forest = forest;
    this.tex = rayTexture();
    this.tint = makeCanvas(32, 256);
    this.col = '';
  }

  tinted(col) {
    const key = col.map((v) => v | 0).join(',');
    if (key !== this.col) {
      const g = this.tint.getContext('2d');
      g.globalCompositeOperation = 'copy'; g.drawImage(this.tex, 0, 0);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${key})`; g.fillRect(0, 0, 32, 256);
      g.globalCompositeOperation = 'source-over';
      this.col = key;
    }
    return this.tint;
  }

  /** Visible shafts with their current strength. */
  active(camX, atm, time) {
    const out = [];
    if (atm.rays < 0.02) return out;
    const top = 24, len = GY + 2 - top, reach = Math.abs(atm.tilt) * len + 40;
    for (const r of this.forest.rays) {
      const sx = (r.x - camX) * P + W / 2;
      if (sx < -reach - 30 || sx > W + reach + 30) continue;
      const breathe = 0.55 + 0.45 * Math.sin(time * 0.11 + r.ph) * Math.sin(time * 0.047 + r.ph * 1.7);
      const fog = this.forest.param('fog', r.x);
      // shafts need leaves to pour through: in open sky they would read as streaks
      const canopy = clamp(this.forest.param('canopy', r.x) * 1.6, 0.15, 1);
      const k = atm.rays * r.k * clamp(breathe, 0.1, 1) * (0.5 + 0.6 * fog) * canopy;
      if (k < 0.03) continue;
      out.push({ x: sx, top, len, w: r.w, k, foot: sx + atm.tilt * len, ph: r.ph });
    }
    return out;
  }

  draw(ctx, rays, atm, strength = 1) {
    if (!rays.length) return;
    const tex = this.tinted(atm.rayCol);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    for (const r of rays) {
      ctx.globalAlpha = clamp(r.k * 0.42 * strength, 0, 1);
      ctx.setTransform(1, 0, atm.tilt, 1, r.x, r.top);
      ctx.drawImage(tex, -r.w, 0, r.w * 2, r.len);
      ctx.globalAlpha = clamp(r.k * 0.22 * strength, 0, 1);
      ctx.drawImage(tex, -r.w * 0.45, 0, r.w * 0.9, r.len * 0.85);
    }
    ctx.restore();
  }

  /** Pools of light where shafts reach the floor, and glinting motes inside them. */
  drawFloorAndDust(ctx, rays, atm, time, glow, ox = 0, oy = 0) {
    if (!rays.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const c = atm.rayCol;
    for (const r of rays) {
      ctx.globalAlpha = clamp(r.k * 0.5, 0, 1);
      ctx.drawImage(glow, r.foot - r.w * 2.4 + ox, GY - 6 + oy, r.w * 4.8, 12);
      const n = Math.round(6 + r.w * 0.5);
      for (let i = 0; i < n; i++) {
        const s = ((i * 0.618 + time * (0.006 + (i % 3) * 0.002) + r.ph) % 1);
        const y = r.top + s * r.len, across = Math.sin(i * 12.9898 + r.ph) * r.w * 0.7 + Math.sin(time * 0.3 + i) * 2;
        const x = r.x + atm.tilt * (y - r.top) + across;
        const tw = 0.5 + 0.5 * Math.sin(time * (1.3 + (i % 4) * 0.4) + i * 3.1);
        const a = r.k * atm.dust * tw * Math.sin(s * Math.PI);
        if (a < 0.05) continue;
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 1, 1);
      }
    }
    ctx.restore();
  }
}
