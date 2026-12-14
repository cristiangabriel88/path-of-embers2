// Woodland floor props, overhead canopy, foreground silhouettes and clouds, as material maps.
import { mulberry32 } from '../../core/util.js';
import { lv, at } from './Materials.js';
import { IBuf, hash, vnoise, limb, trunk, cluster, strand, cropBuf, buildTree, centerline } from './TreeArt.js';

const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mk = (w, h) => new IBuf(w, h);
const done = (B, ax, meta) => cropBuf(B, ax, B.h - 1, meta);

/** Fern: arching fronds with alternating pinnae. */
function fern(seed, size = 1) {
  const r = mulberry32(seed), w = Math.round(34 * size) + 6, h = Math.round(20 * size) + 4, B = mk(w, h), cx = w >> 1, by = h - 1;
  const fam = r() < 0.5 ? 'LEAFE' : 'LEAFY';
  const n = 5 + Math.floor(r() * 4);
  const fronds = [];
  for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5; fronds.push({ a: -PI / 2 + t * 2.4 + (r() - 0.5) * 0.25, len: (h - 3) * (0.75 + r() * 0.35) * (1 - Math.abs(t) * 0.35), back: Math.abs(t) < 0.25 && r() < 0.5 }); }
  fronds.sort((a, b) => (b.back ? 1 : 0) - (a.back ? 1 : 0));
  for (const f of fronds) {
    const steps = Math.round(f.len * 1.3);
    let px0 = cx, py0 = by;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const ang = f.a + Math.sign(Math.cos(f.a)) * t * t * 1.4; // arch over
      const x = px0 + Math.cos(ang) * 0.8, y = py0 + Math.sin(ang) * 0.8;
      px0 = x; py0 = y;
      const bias = f.back ? -0.25 : 0;
      B.set(x, y, lv(fam, clamp(0.45 + bias, 0, 0.9)));
      if (s % 2 === 0 && t > 0.08) {
        const pl = Math.max(1, Math.round((1 - t) * 3.2 * size + 0.5));
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        for (let k = 1; k <= pl; k++) {
          B.set(x + nx * k, y + ny * k + k * 0.3, lv(fam, clamp(0.3 + bias - k * 0.04, 0, 0.9)));
          B.set(x - nx * k, y - ny * k + k * 0.3, lv(fam, clamp(0.72 + bias - k * 0.06, 0, 0.99)));
        }
      }
    }
  }
  return done(B, cx, {});
}

function mushrooms(seed) {
  const r = mulberry32(seed), B = mk(16, 10), by = 9;
  const n = 2 + Math.floor(r() * 3), pale = r() < 0.35;
  for (let i = 0; i < n; i++) {
    const x = 3 + Math.round(r() * 9), hh = 2 + Math.round(r() * 3), cw = 1 + Math.round(r() * 2);
    for (let y = 0; y < hh; y++) B.set(x, by - y, at('FUNGUS', 1));
    for (let k = -cw; k <= cw; k++) { B.set(x + k, by - hh, pale ? at('FLOWER', 2) : at('FUNGUS', 0)); if (Math.abs(k) < cw) B.set(x + k, by - hh - 1, pale ? at('FLOWER', 2) : at('FUNGUS', 0)); }
    B.set(x + cw, by - hh, at('BARK', 1));
  }
  for (let x = 2; x < 14; x++) if (r() < 0.6) B.set(x, by, at('MOSS', r() < 0.5 ? 0 : 1));
  return done(B, 8, {});
}

function boulder(seed, w0, h0, mossK) {
  const r = mulberry32(seed), w = w0 + 2, h = h0 + 2, B = mk(w, h), by = h - 1, cx = w / 2;
  const top = (x) => by - h0 * Math.pow(Math.max(0, 1 - Math.pow((x - cx) / (w0 / 2), 2)), 0.45) * (0.85 + 0.3 * vnoise(x, 0, seed, 5));
  for (let x = 1; x < w - 1; x++) {
    const ty = Math.round(top(x));
    for (let y = ty; y <= by; y++) {
      const u = (x - cx) / (w0 / 2), vv = (y - ty) / Math.max(1, by - ty);
      let v = 0.75 - u * 0.35 - vv * 0.45 + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.12;
      if (y === ty) v += 0.12;
      let m = lv('ROCK', clamp(v, 0, 0.99));
      if (mossK && y - ty < 2 + mossK * 3 * vnoise(x, 1, seed + 3, 4) && vnoise(x, y, seed + 5, 3) < mossK) m = lv('MOSS', clamp(v, 0, 0.99));
      B.set(x, y, m);
    }
  }
  return done(B, Math.round(cx), {});
}

function fallenBranch(seed) {
  const r = mulberry32(seed), w = 30 + Math.round(r() * 14), B = mk(w + 4, 12), by = 11;
  const fam = r() < 0.5 ? 'DEAD' : 'BARK';
  limb(B, 2, by - 1, w * 0.5, by - 3 - r() * 2, w, by - 1, 2.2, 1.2, fam, 0);
  for (let i = 0; i < 3; i++) { const x = 6 + r() * (w - 12), a = -PI / 2 + (r() - 0.5) * 1.6, l = 3 + r() * 5; limb(B, x, by - 2, x + Math.cos(a) * l * 0.5, by - 2 + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, by - 2 + Math.sin(a) * l, 1, 1, fam, 0); }
  for (let x = 2; x < w; x++) if (hash(x, 1, seed) < 0.25) B.set(x, by, at('LITTER', (x & 1)));
  return done(B, (w + 4) >> 1, {});
}

function fallenLog(seed) {
  const r = mulberry32(seed), L = 52 + Math.round(r() * 30), R = 5 + Math.round(r() * 2), B = mk(L + 8, R * 2 + 8), by = B.h - 1;
  const cy = by - R;
  for (let x = 3; x < L; x++) {
    const rr = R + Math.round(vnoise(x, 0, seed, 9) * 1.2 - 0.4);
    for (let y = cy - rr; y <= by; y++) {
      const u = clamp((y - cy) / rr, -1, 1);
      let v = 0.72 - u * 0.55;
      if (Math.abs(Math.sin(x * 0.15 + Math.sin(y * 0.9) * 0.6 + seed)) > 0.93) v -= 0.3;
      let m = lv('BARK', clamp(v, 0, 0.99));
      if (u < -0.35 && vnoise(x, y, seed + 2, 4) < 0.62) m = lv('MOSS', clamp(v, 0, 0.99));
      B.set(x, y, m);
    }
  }
  // broken end with rings
  for (let y = -R; y <= R; y++) for (let x = -2; x <= 2; x++) {
    if ((x * x) / 6 + (y * y) / (R * R) > 1) continue;
    const d = Math.sqrt((x * x) / 4 + (y * y) / (R * R));
    B.set(L + x, cy + y, d > 0.8 ? at('BARK', 1) : at('DEAD', d > 0.45 ? 1 : 2));
  }
  // a sprig of fern and fungus on the log
  for (let i = 0; i < 2; i++) { const fx = 10 + Math.round(r() * (L - 24)); B.set(fx, cy - R - 1, at('FUNGUS', 0)); B.set(fx + 1, cy - R - 1, at('FUNGUS', 0)); B.set(fx, cy - R, at('FUNGUS', 1)); }
  return done(B, (L + 8) >> 1, {});
}

function ancientStone(seed) {
  const r = mulberry32(seed), w = 10 + Math.round(r() * 6), h = 18 + Math.round(r() * 14), B = mk(w + 4, h + 2), by = B.h - 1, cx = (w + 4) / 2;
  const tilt = (r() - 0.5) * 0.25;
  for (let y = by - h; y <= by; y++) {
    const t = (by - y) / h;
    const hw = (w / 2) * (0.62 + 0.38 * Math.sqrt(1 - t)) * (t > 0.85 ? 1 - (t - 0.85) * 3 : 1);
    const c = cx + tilt * (by - y);
    for (let x = Math.round(c - hw); x <= Math.round(c + hw); x++) {
      const u = (x - c) / Math.max(1, hw);
      let v = 0.7 - u * 0.45 + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.1 - (y === Math.round(by - h) ? 0 : 0);
      let m = lv('ROCK', clamp(v, 0, 0.99));
      if (vnoise(x, y, seed + 7, 4) < 0.25 + (1 - t) * 0.3) m = lv('MOSS', clamp(v, 0, 0.99));
      B.set(x, y, m);
    }
  }
  // worn carving
  const my = by - Math.round(h * 0.55);
  for (let a = 0; a < 9; a += 0.6) { const rr = a * 0.42; B.set(cx + Math.cos(a) * rr + tilt * (by - my), my + Math.sin(a) * rr, at('ROCK', 0)); }
  return done(B, Math.round(cx), {});
}

function flowers(seed, col) {
  const r = mulberry32(seed), B = mk(14, 12), by = 11;
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const x = 2 + Math.round(r() * 10), hh = 3 + Math.round(r() * 6), lean = r() < 0.5 ? 0 : (r() < 0.5 ? -1 : 1);
    for (let y = 0; y < hh; y++) B.set(x + (y > hh * 0.6 ? lean : 0), by - y, at('GRASS', y < 2 ? 0 : 1));
    const hx = x + lean, hy = by - hh;
    B.set(hx, hy, at('FLOWER', col)); if (r() < 0.6) B.set(hx + 1, hy, at('FLOWER', col)); if (r() < 0.4) B.set(hx, hy - 1, at('FLOWER', col));
  }
  return done(B, 7, {});
}

function shrub(seed, size) {
  const r = mulberry32(seed), w = Math.round(26 * size) + 8, h = Math.round(16 * size) + 6, B = mk(w, h), by = h - 1, cx = w / 2;
  const fam = r() < 0.5 ? 'LEAFE' : 'LEAFO';
  for (let i = 0; i < 3; i++) { const x = cx + (i - 1) * w * 0.2; limb(B, cx + (r() - 0.5) * 3, by, x, by - h * 0.5, x + (r() - 0.5) * 4, by - h * 0.7, 1.5, 1, 'BARK', 0); }
  for (let i = 0; i < 4; i++) {
    const x = cx + (r() - 0.5) * w * 0.55, y = by - h * (0.35 + r() * 0.25), rr = h * (0.28 + r() * 0.14);
    cluster(B, r, x, y, rr * 1.4, rr, fam, { d: 3, seed, bias: i < 2 ? -0.2 : 0, holes: 0.2, flat: 0.8 });
  }
  return done(B, Math.round(cx), {});
}

// ------------------------------------------------------------------ canopy and foreground
/** Overhead canopy that hangs into the top of the frame in dense woods. */
function drape(seed, w, h) {
  const r = mulberry32(seed), B = mk(w, h), fam = r() < 0.6 ? 'LEAFE' : 'NEEDLE';
  const P = { h: h * 2.2, d: 3, seed };
  const nb = 2 + Math.floor(r() * 2);
  const clusters = [];
  for (let i = 0; i < nb; i++) {
    const x0 = w * (0.1 + 0.8 * r()), dir = r() < 0.5 ? -1 : 1, len = w * (0.3 + r() * 0.3);
    const x1 = x0 + dir * len, y1 = h * (0.25 + r() * 0.3);
    limb(B, x0, -2, x0 + dir * len * 0.4, y1 * 0.9, x1, y1, Math.max(2, h * 0.08), 1.2, 'BARK', -0.1);
    for (let k = 0; k < 4; k++) { const t = 0.3 + k * 0.22; clusters.push([x0 + dir * len * t + (r() - 0.5) * 10, y1 * t + r() * 8, h * (0.16 + r() * 0.1)]); }
  }
  for (let i = 0; i < Math.round(w / 14); i++) clusters.push([r() * w, r() * h * 0.28, h * (0.18 + r() * 0.14)]);
  clusters.sort((a, b) => a[1] - b[1]);
  for (const [x, y, rr] of clusters) cluster(B, r, x, y, rr * 1.35, rr, fam, { d: 3, seed, bias: -0.18 + (y / h) * -0.1, holes: 0.3, ao: (xx, yy) => -yy / h * 0.25 });
  for (let i = 0; i < Math.round(w / 18); i++) { const x = Math.round(r() * w); let y = h - 1; while (y > 0 && !B.get(x, y)) y--; if (y > 2) strand(B, x, y + 1, Math.round(3 + r() * 10)); }
  return cropBuf(B, w >> 1, h - 1, {});
}

/** A near trunk, much larger than the gameplay plane, cut by both frame edges. */
function fgTrunk(seed, H) {
  const r = mulberry32(seed), w = 18 + Math.round(r() * 12), Wd = w * 4, B = mk(Wd, H), cx = Wd / 2;
  const pts = [[cx, H - 1], [cx + (r() - 0.5) * w * 0.4, H * 0.55], [cx + (r() - 0.5) * w * 0.8, 0]];
  const cl = trunk(B, { pts, w0: w * 1.08, w1: w * 0.9, fam: 'BARK', grooves: true, moss: 0.5, seed });
  if (r() < 0.8) { const y = H * (0.12 + r() * 0.2), s = r() < 0.5 ? -1 : 1, x0 = cl(y) + s * w * 0.4; limb(B, x0, y, x0 + s * w * 0.8, y - w * 0.3, x0 + s * w * 1.6, y - w * 0.2, w * 0.3, 3, 'BARK', 0); }
  return cropBuf(B, Math.round(cx), H - 1, {});
}

function fgFern(seed) { return fern(seed, 2.6); }

function fgBranch(seed) {
  const r = mulberry32(seed), w = 150 + Math.round(r() * 60), h = 80 + Math.round(r() * 30), B = mk(w, h);
  const dir = r() < 0.5 ? 1 : -1, x0 = dir > 0 ? 0 : w - 1;
  limb(B, x0, 0, x0 + dir * w * 0.45, h * 0.45, x0 + dir * w * 0.95, h * 0.55, 7, 1.5, 'BARK', 0);
  for (let i = 0; i < 9; i++) { const t = 0.25 + i * 0.09; const x = x0 + dir * w * t, y = h * 0.35 + Math.sin(t * PI) * h * 0.2; cluster(B, r, x + (r() - 0.5) * 14, y + (r() - 0.5) * 10, 9 + r() * 8, 6 + r() * 5, 'LEAFE', { d: 3, seed, holes: 0.3 }); }
  return cropBuf(B, 0, h - 1, {});
}

// ------------------------------------------------------------------ sky
function cloud(seed, w, h) {
  const r = mulberry32(seed), B = mk(w, h), by = h - 2;
  const lobes = [];
  const n = 4 + Math.floor(w / 18);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); lobes.push([w * (0.1 + 0.8 * t) + (r() - 0.5) * 8, by - h * (0.18 + Math.sin(t * PI) * 0.4 * (0.6 + r() * 0.6)), (h * 0.3 + r() * h * 0.25) * (0.6 + Math.sin(t * PI) * 0.6)]); }
  for (let y = 0; y <= by; y++) for (let x = 0; x < w; x++) {
    let best = -1;
    for (const [lx, ly, lr] of lobes) { const dx = (x - lx) / (lr * 1.5), dy = (y - ly) / lr, d = dx * dx + dy * dy; if (d < 1) best = Math.max(best, 1 - d + (ly - y) / h * 0.6); }
    if (best < 0) continue;
    const v = clamp(0.25 + (by - y) / h * 0.65 + (hash(x >> 2, y >> 1, seed) - 0.5) * 0.12, 0, 0.99);
    B.set(x, y, lv('CLOUD', v));
  }
  return cropBuf(B, w >> 1, h - 1, {});
}
function stratus(seed, w) {
  const r = mulberry32(seed), h = 6, B = mk(w, h);
  for (let x = 0; x < w; x++) {
    const t = x / w, th = Math.round((1 + Math.sin(t * PI) * 3) * (0.6 + vnoise(x, 0, seed, 14) * 0.8));
    for (let k = 0; k < th; k++) B.set(x, h - 2 - k + Math.round(Math.sin(t * 6 + seed) * 0.6), at('CLOUD', k === th - 1 ? 2 : k > 0 ? 1 : 0));
  }
  return cropBuf(B, w >> 1, h - 1, {});
}

// ------------------------------------------------------------------ catalogue
export const PROP_KINDS = ['fern', 'mush', 'rock', 'branch', 'log', 'stone', 'flower', 'shrub', 'stub', 'sapling'];
export function buildProp(kind, v, seed) {
  switch (kind) {
    case 'fern': return fern(seed, 0.75 + (v % 3) * 0.2);
    case 'mush': return mushrooms(seed);
    case 'rock': return boulder(seed, 9 + (v % 4) * 5, 5 + (v % 4) * 3, 0.35 + (v % 2) * 0.3);
    case 'branch': return fallenBranch(seed);
    case 'log': return fallenLog(seed);
    case 'stone': return ancientStone(seed);
    case 'flower': return flowers(seed, v % 3);
    case 'shrub': return shrub(seed, 0.7 + (v % 3) * 0.25);
    case 'stub': return buildTree('brokenTrunk', 16 + (v % 3) * 8, seed, 3);
    case 'sapling': return buildTree(v % 2 ? 'firYoung' : 'sapling', 22 + (v % 3) * 10, seed, 3);
  }
  return fern(seed, 1);
}
export const buildDrape = (v, seed) => drape(seed, 130 + (v % 4) * 40, 56 + (v % 3) * 22);
export function buildFg(kind, v, seed, H) {
  if (kind === 'trunk') return fgTrunk(seed, H);
  if (kind === 'fern') return fgFern(seed);
  if (kind === 'branch') return fgBranch(seed);
  return fgFern(seed);
}
export const buildCloud = (v, seed) => (v % 3 === 2 ? stratus(seed, 90 + (v % 4) * 30) : cloud(seed, 60 + (v % 4) * 26, 16 + (v % 3) * 6));
export { centerline };
