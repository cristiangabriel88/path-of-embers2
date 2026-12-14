// Layered drifting fog. Bands sit at the base of each depth layer (so mist pools between trunks and
// swallows distant tree bases), scroll with their layer's parallax plus a slow wind drift, are tinted
// toward the sun's colour on the sun side, and are masked across the screen by the regional fog density.
import { CFG } from '../../config.js';
import { makeCanvas } from './SpriteBank.js';
import { hash } from './TreeArt.js';

const W = CFG.view.w, GY = CFG.view.groundY;
const TW = 512;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function periodicNoise(x, y, period, seed) {
  const fx = x, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
  const fy = y, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
  const h = (a, b) => hash(((a % period) + period) % period, b, seed);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

/** Tileable wisp texture: low-frequency fbm, thresholded into soft banks, heavier toward the bottom. */
function fogTexture(h, seed) {
  const c = makeCanvas(TW, h), g = c.getContext('2d'), img = g.createImageData(TW, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < TW; x++) {
    let n = 0, amp = 0.55, tot = 0;
    for (let o = 0; o < 4; o++) { const per = 4 << o; n += periodicNoise((x / TW) * per, (y / h) * (1.2 + o) + o * 7, per, seed + o) * amp; tot += amp; amp *= 0.5; }
    n /= tot;
    const t = y / (h - 1), env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)), 0.7) * (0.35 + 0.65 * t);
    let a = clamp((n - 0.32) / 0.42, 0, 1); a = a * a * (3 - 2 * a);
    d[(y * TW + x) * 4] = 255; d[(y * TW + x) * 4 + 1] = 255; d[(y * TW + x) * 4 + 2] = 255;
    d[(y * TW + x) * 4 + 3] = Math.round(255 * clamp(a * env * 0.9 + env * 0.18, 0, 1));
  }
  g.putImageData(img, 0, 0);
  return c;
}

export const FOG_BANDS = {
  far: { y: GY - 76, h: 50, p: 0.1, drift: 1.2, a: 0.7, tex: 0 },
  dist: { y: GY - 66, h: 60, p: 0.22, drift: 2.5, a: 0.62, tex: 1 },
  mid: { y: GY - 84, h: 84, p: 0.42, drift: 4, a: 0.55, tex: 0 },
  back: { y: GY - 70, h: 76, p: 0.7, drift: 6, a: 0.42, tex: 1 },
  front: { y: GY - 40, h: 54, p: 1.12, drift: 9, a: 0.3, tex: 2 },
};

export class Fog {
  constructor(forest) {
    this.forest = forest;
    this.tex = [fogTexture(64, 11), fogTexture(64, 29), fogTexture(64, 47)];
    this.scratch = makeCanvas(W, 96);
    this.drift = 0;
  }

  update(dt, wind) { this.drift += dt * (0.6 + wind * 0.8); }

  /** Regional density at a screen x for a band of parallax p. */
  density(camX, sx, p) { return this.forest.param('fog', camX + (sx - W / 2) / Math.max(0.3, p)); }

  draw(ctx, name, camX, atm, warm) {
    const B = FOG_BANDS[name];
    const amount = atm.fog * B.a;
    if (amount < 0.02) return;
    const s = this.scratch, g = s.getContext('2d'), h = B.h;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, s.width, s.height);
    const off = (((camX * B.p + this.drift * B.drift) % TW) + TW) % TW;
    const tex = this.tex[B.tex];
    for (let x = -Math.round(off); x < W; x += TW) g.drawImage(tex, x, 0, TW, h);
    // soft base haze so the bank never reads as separate puffs
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, 'rgba(255,255,255,0)'); base.addColorStop(0.7, 'rgba(255,255,255,0.35)'); base.addColorStop(1, 'rgba(255,255,255,0.55)');
    g.fillStyle = base; g.fillRect(0, 0, W, h);
    // colour: cool body, warm toward the sun
    g.globalCompositeOperation = 'source-in';
    const col = g.createLinearGradient(0, 0, W, 0);
    const sx = atm.sun && atm.sun.a > 0.05 ? clamp(atm.sun.x / W, 0, 1) : 0.5, sunK = atm.sun ? atm.sun.a * (1 - atm.sun.el * 0.6) : 0;
    const c0 = atm.fogCol, c1 = atm.fogSun;
    const mixc = (k) => `rgb(${Math.round(c0[0] + (c1[0] - c0[0]) * k)},${Math.round(c0[1] + (c1[1] - c0[1]) * k)},${Math.round(c0[2] + (c1[2] - c0[2]) * k)})`;
    for (let i = 0; i <= 6; i++) { const t = i / 6; col.addColorStop(t, mixc(clamp(1 - Math.abs(t - sx) * 2.2, 0, 1) * sunK)); }
    g.fillStyle = col; g.fillRect(0, 0, W, h);
    // warm firelight and foxlight inside the fog at night
    if (warm) {
      g.globalCompositeOperation = 'source-atop';
      for (const L of warm) { g.globalAlpha = L.a; g.drawImage(L.img, L.x - L.r, L.y - B.y - L.r, L.r * 2, L.r * 2); }
      g.globalAlpha = 1;
    }
    // regional density mask
    g.globalCompositeOperation = 'destination-in';
    const m = g.createLinearGradient(0, 0, W, 0);
    for (let i = 0; i <= 8; i++) { const t = i / 8; m.addColorStop(t, `rgba(0,0,0,${clamp(0.12 + this.density(camX, t * W, B.p) * 1.05, 0, 1).toFixed(3)})`); }
    g.fillStyle = m; g.fillRect(0, 0, W, h);
    g.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(amount, 0, 1);
    ctx.drawImage(s, 0, 0, W, h, 0, B.y, W, h);
    ctx.globalAlpha = 1;
  }
}
