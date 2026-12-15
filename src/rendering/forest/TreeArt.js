// Tree artwork library. Each design is its own structural recipe — trunk path, branching skeleton,
// roots, foliage placement — painted into a material-index buffer with deliberate pixel clusters:
// leaf "stamps" layered dark->light so light gathers in clumps, needle boughs that hang from irregular
// whorls, bark with broken vertical grooves. No canvas here: output is a Uint8Array of materials.
import { mulberry32 } from '../../core/util.js';
import { lv, at } from './Materials.js';

const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export class IBuf {
  constructor(w, h) { this.w = w; this.h = h; this.m = new Uint8Array(w * h); }
  set(x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.m[y * this.w + x] = v; }
  get(x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.m[y * this.w + x] : 0; }
  under(x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h && !this.m[y * this.w + x]) this.m[y * this.w + x] = v; }
  clear(x, y) { this.set(x, y, 0); }
}

export function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, y, seed, sc) {
  const fx = x / sc, fy = y / sc, ix = Math.floor(fx), iy = Math.floor(fy);
  let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

// ------------------------------------------------------------------ primitives
/** Centre line through control points (bottom -> top), Catmull-Rom; returns x(y). */
export function centerline(pts) {
  const n = pts.length, yb = Math.round(pts[0][1]), yt = Math.round(pts[n - 1][1]);
  const len = Math.max(1, yb - yt + 1), xs = new Float32Array(len).fill(NaN);
  const P = (i) => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const segs = Math.max(6, Math.ceil(Math.abs(p2[1] - p1[1]) * 2.5));
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const x = cr(p0[0], p1[0], p2[0], p3[0]), y = cr(p0[1], p1[1], p2[1], p3[1]);
      const yi = Math.round(y) - yt; if (yi >= 0 && yi < len) xs[yi] = x;
    }
  }
  let last = pts[n - 1][0];
  for (let i = 0; i < len; i++) { if (isNaN(xs[i])) xs[i] = last; else last = xs[i]; }
  const f = (y) => xs[clamp(Math.round(y) - yt, 0, len - 1)];
  f.yb = yb; f.yt = yt;
  return f;
}

/** A curved limb (quadratic bezier) shaded as a cylinder lit from above-left. */
export function limb(B, x0, y0, cx, cy, x1, y1, w0, w1, fam, bias = 0) {
  const len = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
  const steps = Math.max(2, Math.ceil(len * 1.6));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, it = 1 - t;
    const x = it * it * x0 + 2 * it * t * cx + t * t * x1, y = it * it * y0 + 2 * it * t * cy + t * t * y1;
    const w = w0 + (w1 - w0) * t;
    if (w < 1.4) { B.set(x, y, lv(fam, clamp(0.36 + bias, 0, 0.99))); continue; }
    const r = w / 2, R = Math.ceil(r), rx = Math.round(x), ry = Math.round(y);
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      if (ox * ox + oy * oy > r * r + 0.3) continue;
      const v = 0.5 - 0.42 * (oy / r) - 0.14 * (ox / r) + bias;
      B.set(rx + ox, ry + oy, lv(fam, clamp(v, 0, 0.99)));
    }
  }
}

/** Trunk along a centre line with taper, root flare, bark grooves, birch marks, moss. */
export function trunk(B, o) {
  const cl = o.cl || centerline(o.pts);
  const yb = cl.yb, yt = cl.yt, span = Math.max(1, yb - yt), seed = o.seed | 0;
  const nG = o.grooves ? Math.max(1, Math.round(o.w0 / 3.1)) : 0;
  const G = [];
  for (let i = 0; i < nG; i++) G.push({ u: -0.78 + 1.56 * (i + 0.5) / nG + (hash(i, 1, seed) - 0.5) * 0.22, ph: hash(i, 2, seed) * 6.28, ph2: hash(i, 3, seed) * 6.28, f: 0.04 + hash(i, 4, seed) * 0.05, k: 2 + (i % 3) });
  for (let y = yt; y <= yb; y++) {
    const t = (yb - y) / span;
    const cx = cl(y);
    let w = o.w0 + (o.w1 - o.w0) * Math.pow(t, 0.85);
    if (o.flare) { const k = Math.max(0, 1 - (yb - y) / (o.flareH || o.w0 * 2)); w += o.flare * o.w0 * k * k; }
    const half = Math.max(0.5, w / 2);
    const xa = Math.round(cx - half), xb = Math.max(xa, Math.round(cx + half) - 1);
    for (let x = xa; x <= xb; x++) {
      const u = clamp((x + 0.5 - cx) / half, -1, 1);
      let v = Math.max(0, -0.55 * u + 0.83 * Math.sqrt(Math.max(0, 1 - u * u))) * 0.86 + (o.bias || 0);
      if (xb - xa < 1) v = 0.5 + (o.bias || 0);
      else if (xb - xa < 2) v = (x === xa ? 0.62 : 0.28) + (o.bias || 0);
      let fam = o.fam;
      if (o.birch) {
        const rough = t < 0.08 + hash(x, 0, seed) * 0.06;
        if (rough) { fam = 'BARK'; v -= 0.12; if (hash(x, y >> 1, seed) < 0.25) v -= 0.25; }
        else if (hash(7, y, seed) < 0.13) {
          const s0 = -0.85 + hash(8, y, seed) * 1.5, ln = (1 + Math.floor(hash(9, y, seed) * 3)) / half;
          if (u >= s0 && u <= s0 + ln) { B.set(x, y, at('BMARK', 0)); continue; }
        }
      }
      if (o.patchFam && vnoise(x * 0.7, y * 0.22, seed + 11, 5) > 0.6) fam = o.patchFam;
      for (const g of G) {
        const ug = g.u + 0.16 * Math.sin(y * g.f + g.ph) + 0.06 * Math.sin(y * 0.21 + g.ph2);
        const dpx = (u - ug) * half;
        if (Math.abs(dpx) < 0.5 && hash(g.k, Math.floor(y / g.k), seed) > 0.16) v -= 0.3;
        else if (dpx > -1.5 && dpx <= -0.5 && hash(x, y, seed + 3) > 0.55) v += 0.1;
      }
      if (o.smooth && hash(x >> 1, y, seed + 5) < 0.018) v -= 0.22;
      if (o.moss) {
        const thr = o.moss * (1 - t * 1.7) * (u < 0.25 ? 1 : 0.5);
        if (thr > 0 && vnoise(x, y * 0.7, seed + 5, 3.2) < thr * 0.8) { B.set(x, y, lv('MOSS', clamp(v * 0.9 + 0.12, 0, 0.99))); continue; }
      }
      B.set(x, y, lv(fam, clamp(v, 0, 0.99)));
    }
  }
  return cl;
}

/** Surface roots: flaring into the soil, or arching out of it (o.arch) leaving dark gaps beneath. */
export function roots(B, rng, cx, by, w, o = {}) {
  const n = o.n || 2, fam = o.fam || 'BARK';
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const sy = by - w * (0.12 + rng() * 0.3 + (o.arch ? 0.45 + k * 0.22 : 0));
    const sx = cx + side * w * (0.28 + rng() * 0.12);
    const reach = w * (0.45 + rng() * 0.55 + k * 0.35) * (o.spread || 1);
    const ex = cx + side * (w * 0.45 + reach), ey = by + 1;
    const ccx = o.arch ? sx + side * reach * 0.6 : sx + side * reach * 0.28;
    const ccy = o.arch ? sy - w * 0.08 : by - w * 0.08;
    limb(B, sx, sy, ccx, ccy, ex, ey, Math.max(1.5, w * (o.arch ? 0.32 : 0.4) * (1 - k * 0.18)), 1, fam, -0.04);
    if (o.moss && rng() < o.moss) { const mx = lerp(sx, ex, 0.4), my = lerp(sy, ey, 0.3) - 1; for (let j = 0; j < 3 + rng() * 4; j++) B.set(mx + j * side, my + (j > 3 ? 1 : 0), at('MOSS', 1 + (j % 2))); }
  }
}

const STAMPS = {
  leaf3: [['.##', '###', '-#-'], ['##.', '###', '.--'], ['.#.', '###', '#--'], ['+#.', '###', '.-#'], ['.##', '##-', '.-.'], ['.#..', '####', '.--.']],
  leaf2: [['#.', '#-'], ['.#', '#-'], ['##', '-.'], ['.#.', '##-']],
  needle: [['###.', '.--.'], ['.###', '-.-.'], ['.##', '##-'], ['##..', '.##-']],
  birch: [['.#', '##', '-.'], ['#.', '#-', '.-'], ['.#.', '##-', '.-.'], ['#', '#', '-']],
};
const LDX = -0.5, LDY = -0.64, LDZ = 0.58;

/**
 * A foliage cluster: lumpy mass from overlapping lobes, lit as a soft volume, then textured with leaf
 * stamps painted dark-to-light so highlights gather in clumps. o.d: detail 0 (silhouette) .. 3 (full).
 */
export function cluster(B, rng, cx, cy, rx, ry, fam, o = {}) {
  const d = o.d ?? 3, seed = (o.seed ?? 0) + Math.round(cx * 7 + cy * 13);
  rx = Math.max(1, rx); ry = Math.max(1, ry);
  const x0 = Math.floor(cx - rx * 1.25 - 2), x1 = Math.ceil(cx + rx * 1.25 + 2);
  const y0 = Math.floor(cy - ry * 1.25 - 2), y1 = Math.ceil(cy + ry * 1.25 + 2);
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, mask = new Uint8Array(mw * mh);
  const blobs = [[cx, cy, rx * 0.74, ry * 0.74]];
  const k = Math.min(16, 2 + Math.round((rx * ry) / 16));
  for (let i = 0; i < k; i++) {
    const a = rng() * 6.283, dd = Math.sqrt(rng()) * 0.64, br = 0.3 + rng() * 0.32;
    blobs.push([cx + Math.cos(a) * dd * rx, cy + Math.sin(a) * dd * ry * (o.droop && Math.sin(a) > 0 ? 1.25 : 1), rx * br + 0.6, ry * br + 0.6]);
  }
  // leaf masses have bumpy tops and flatter, shaded undersides
  const flat = o.droop ? 9 : (o.flat ?? 0.42);
  for (const [bx, by, brx, bry] of blobs) {
    for (let y = Math.floor(by - bry); y <= Math.ceil(by + bry); y++) for (let x = Math.floor(bx - brx); x <= Math.ceil(bx + brx); x++) {
      const dx = (x - bx) / brx, dy = (y - by) / bry;
      if (dx * dx + dy * dy > 1) continue;
      if (y - cy > ry * (flat + 0.22 * hash(x >> 1, 7, seed))) continue;
      const mx = x - x0, my = y - y0; if (mx < 0 || my < 0 || mx >= mw || my >= mh) continue;
      mask[my * mw + mx] = 1;
    }
  }
  const inM = (x, y) => { const mx = x - x0, my = y - y0; return mx >= 0 && my >= 0 && mx < mw && my < mh && mask[my * mw + mx] === 1; };
  const bias = o.bias || 0, ao = o.ao;
  const val = (x, y) => {
    const nx = (x - cx) / (rx * 1.05), ny = (y - cy) / (ry * 1.05);
    const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
    return 0.08 + Math.max(0, LDX * nx + LDY * ny + LDZ * nz) * 0.9 + bias + (ao ? ao(x, y) : 0);
  };
  let holes = null;
  if (o.holes && d >= 2) {
    holes = new Set();
    const nh = Math.round(o.holes * (rx * ry) / 20);
    for (let i = 0; i < nh; i++) {
      const hx = Math.round(cx + (rng() - 0.5) * rx * 1.4), hy = Math.round(cy + (rng() - 0.5) * ry * 1.3);
      const sw = 1 + (rng() < 0.45 ? 1 : 0), sh = 1 + (rng() < 0.3 ? 1 : 0);
      for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) holes.add((hy + yy) * 65536 + hx + xx);
    }
  }
  const put = (x, y, m) => { if (holes && holes.has(y * 65536 + x)) return; B.set(x, y, m); };
  if (d <= 1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inM(x, y)) continue;
      const v = val(x, y);
      let L = d === 0 ? (v > 0.55 ? 2 : 1) : (v < 0.36 ? 1 : v < 0.64 ? 2 : 3);
      if (!inM(x, y - 1) && v > 0.3) L = Math.min(3, L + 1);
      put(x, y, at(fam, L));
    }
    return;
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inM(x, y)) put(x, y, lv(fam, clamp(val(x, y) - 0.24, 0, 0.55)));
  const s = d >= 3 ? 3 : 2;
  const set = STAMPS[o.stamp] || (d >= 3 ? STAMPS.leaf3 : STAMPS.leaf2);
  const pts = [];
  for (let gy = y0; gy <= y1; gy += s * 0.85) for (let gx = x0; gx <= x1; gx += s) {
    const jx = Math.round(gx + (hash(gx | 0, gy | 0, seed) - 0.5) * s * 0.9), jy = Math.round(gy + (hash(gy | 0, gx | 0, seed + 1) - 0.5) * s * 0.9);
    if (!inM(jx, jy)) continue;
    pts.push([val(jx, jy) + (hash(jx, jy, seed + 2) - 0.5) * 0.2, jx, jy]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  const maxL = d >= 3 ? 4 : 3;
  for (const [vv, jx, jy] of pts) {
    const L = clamp(Math.floor(vv * 5), 0, 4);
    const st = set[(hash(jx, jy, seed + 3) * set.length) | 0];
    const oy = st.length >> 1, ox = st[0].length >> 1;
    for (let r = 0; r < st.length; r++) for (let c = 0; c < st[r].length; c++) {
      const ch = st[r][c]; if (ch === '.' || ch === ' ') continue;
      const x = jx + c - ox, y = jy + r - oy;
      if (!inM(x, y) && (y > cy + ry * 0.4 || hash(x, y, seed + 4) < 0.45)) continue;
      const lvl = ch === '-' ? L - 1 : ch === '+' ? (L >= 3 ? L + 1 : L) : L;
      put(x, y, at(fam, clamp(lvl, 0, maxL)));
    }
  }
}

/** Hanging moss / lichen strand. */
export function strand(B, x, y, len, fam = 'MOSS') {
  for (let i = 0; i < len; i++) {
    const xx = x + Math.round(Math.sin(i * 0.55 + x) * 0.6);
    B.under(xx, y + i, at(fam, i < len * 0.3 ? 2 : i < len * 0.75 ? 1 : 0));
  }
}

/** A cavity in a trunk. */
function hollow(B, x, y, rx, ry) {
  for (let yy = Math.floor(y - ry - 1); yy <= y + ry + 1; yy++) for (let xx = Math.floor(x - rx - 1); xx <= x + rx + 1; xx++) {
    const dx = (xx - x) / rx, dy = (yy - y) / ry, dd = dx * dx + dy * dy;
    if (dd > 1.35) continue;
    if (dd > 1) B.set(xx, yy, dx + dy < 0 ? at('BARK', 0) : at('BARK', 3));
    else B.set(xx, yy, dy > 0.55 ? at('BARK', 0) : at('HEART', 0));
  }
}

/** Jagged, splintered top for broken trunks. */
function jagTop(B, cl, yTop, w, depth, rng) {
  const cx = cl(yTop), half = w / 2;
  const spikes = [rng() * 2 - 1, rng() * 2 - 1];
  for (let x = Math.round(cx - half) - 1; x <= Math.round(cx + half) + 1; x++) {
    const u = (x + 0.5 - cx) / half;
    let cut = depth * (0.5 + 0.5 * Math.abs(Math.sin(u * 3.1 + spikes[0] * 2)));
    for (const s of spikes) if (Math.abs(u - s) < 0.18) cut *= 0.15;
    cut = Math.round(cut * (0.75 + hash(x, 3, 9) * 0.5));
    for (let y = yTop - 2; y < yTop + cut; y++) B.clear(x, y);
    const top = yTop + cut;
    if (B.get(x, top)) { B.set(x, top, at('DEAD', 2)); if (B.get(x, top + 1) && hash(x, 4, 9) < 0.6) B.set(x, top + 1, at('DEAD', 1)); }
  }
}

/**
 * Recursive broadleaf skeleton from one or more starts; returns a painter so designs can interleave
 * back foliage -> limbs -> trunk -> front foliage, which is what makes branches read inside the crown.
 */
export function growCrown(B, rng, P, s) {
  const segs = [], tips = [];
  const minLen = s.minLen ?? Math.max(2, P.h * 0.028);
  const rec = (x, y, ang, len, w, depth, dead) => {
    const a2 = ang + (rng() - 0.5) * (s.curve ?? 0.5);
    const ex = x + Math.cos(a2) * len, ey = y + Math.sin(a2) * len;
    const cxp = x + Math.cos(ang) * len * 0.55, cyp = y + Math.sin(ang) * len * 0.55;
    const w1 = Math.max(1, w * (s.taper ?? 0.62));
    segs.push([x, y, cxp, cyp, ex, ey, w, w1, dead]);
    if (depth >= s.maxDepth || len < minLen) { tips.push({ x: ex, y: ey, ang: a2, depth, dead }); return; }
    const n = depth === 0 && s.split0 ? s.split0 : (rng() < (s.tri ?? 0.25) ? 3 : 2);
    for (let i = 0; i < n; i++) {
      const tt = n === 1 ? 0 : i / (n - 1) - 0.5;
      let ca = a2 + tt * (s.spread ?? 1.1) * (0.8 + rng() * 0.4) + (rng() - 0.5) * 0.3;
      ca += (-PI / 2 - ca) * (s.up ?? 0.15);
      let dd = dead || (depth >= 1 && rng() < (s.deadFrac || 0));
      if (s.bareSide && depth <= 1 && Math.cos(ca) * s.bareSide > 0.2) dd = true;
      rec(ex, ey, ca, len * (s.decay ?? 0.66) * (0.82 + rng() * 0.36), w1 * 0.88, depth + 1, dd);
    }
    if (depth >= 1 && !dead && rng() < (s.midLeaf ?? 0.3)) tips.push({ x: (x + ex) / 2, y: (y + ey) / 2, ang: a2, depth: depth + 0.5, mid: true });
  };
  for (const st of s.starts) rec(st.x, st.y, st.ang, st.len, st.w, st.depth || 0, !!st.dead);
  const cl = [];
  for (const t of tips) {
    if (t.dead) continue;
    if (s.sparse && rng() < s.sparse) { t.bare = true; continue; }
    const r = s.clusterR * (1 - 0.08 * Math.min(4, t.depth)) * (0.7 + rng() * 0.55) * (t.mid ? 0.8 : 1);
    const ax = s.aspect ?? 1.15, ay = s.aspectY ?? 0.85, back = rng() < (s.backFrac ?? 0.35);
    cl.push({ x: t.x + (rng() - 0.5) * r * 0.4, y: t.y - r * (s.lift ?? 0.25), rx: Math.max(1.2, r * ax), ry: Math.max(1.2, r * ay), back });
    // satellite clumps around the tip so leaves gather into irregular masses along the twigs
    const nSat = t.mid ? 0 : (s.fill ?? 2);
    for (let j = 0; j < nSat; j++) {
      if (rng() > 0.8) continue;
      const a = t.ang + PI + (rng() - 0.5) * 2.6, dd = r * (0.75 + rng() * 0.5), rr = r * (0.55 + rng() * 0.3);
      cl.push({ x: t.x + Math.cos(a) * dd, y: t.y + Math.sin(a) * dd * 0.8 - rr * 0.3, rx: Math.max(1.2, rr * ax), ry: Math.max(1.2, rr * ay), back: back || rng() < 0.3 });
    }
  }
  let top = Infinity, bot = -Infinity, L = Infinity, R = -Infinity;
  for (const c of cl) { top = Math.min(top, c.y - c.ry); bot = Math.max(bot, c.y + c.ry); L = Math.min(L, c.x - c.rx); R = Math.max(R, c.x + c.rx); }
  for (const g of segs) top = Math.min(top, g[5]);
  const mid = (top + bot) / 2, ch = Math.max(1, bot - top), mx = (L + R) / 2, cw = Math.max(1, R - L);
  const ao = (x, y) => ((mid - y) / ch) * 0.34 + ((mx - x) / cw) * 0.1;
  const opt = (c) => ({ d: P.d, stamp: s.stamp, holes: s.holes, droop: s.droop, ao, seed: P.seed, bias: (c.back ? -0.24 : 0) + (s.bias || 0) });
  return {
    tips, segs, cl, top, bot,
    back() { for (const c of cl) if (c.back) cluster(B, rng, c.x, c.y, c.rx, c.ry, s.leafFam, opt(c)); },
    limbs() {
      for (const g of segs) limb(B, g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8] ? 'DEAD' : s.barkFam, -0.04);
      if (P.d < 2) return;
      for (const t of tips) {
        if (t.mid) continue;
        const n = t.dead || t.bare ? 2 : (rng() < 0.55 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const a = t.ang + (rng() - 0.5) * 1.3, ln = P.h * 0.028 * (0.6 + rng() * 0.9) + 2;
          const ex = t.x + Math.cos(a) * ln, ey = t.y + Math.sin(a) * ln;
          limb(B, t.x, t.y, t.x + Math.cos(a) * ln * 0.5, t.y + Math.sin(a) * ln * 0.5 - 1, ex, ey, 1, 1, t.dead ? 'DEAD' : s.barkFam, 0);
          if (!t.dead && !t.bare && rng() < 0.7) { B.set(ex, ey - 1, at(s.leafFam, 2)); B.set(ex + 1, ey - 1, at(s.leafFam, 1)); }
        }
      }
    },
    front() { for (const c of cl) if (!c.back) cluster(B, rng, c.x, c.y, c.rx, c.ry, s.leafFam, opt(c)); },
  };
}

/** Moss strands hanging under foliage clusters (old, damp trees). */
function mossStrands(B, rng, cr, n, h) {
  for (let i = 0; i < n && cr.cl.length; i++) {
    const c = cr.cl[(rng() * cr.cl.length) | 0];
    strand(B, Math.round(c.x + (rng() - 0.5) * c.rx), Math.round(c.y + c.ry * 0.7), Math.round(3 + rng() * h * 0.035));
  }
}

/** Conifer: irregular whorls of drooping needle boughs on a straight-ish leader. */
function needleBough(B, x0, y0, len, side, s, P, bias) {
  const droop = s.droop ?? 0.3, sz = clamp(P.h / 190, 0.45, 1.6);
  const steps = Math.max(2, Math.round(len));
  const hs = hash(Math.round(x0), Math.round(y0), P.seed + 9);
  const flick = (s.flick ?? 0.07) * (0.4 + hs * 1.8), thick = 0.75 + hash(Math.round(y0), 3, P.seed) * 0.6;
  if (P.d >= 2 && len > 5) limb(B, x0, y0, x0 + side * len * 0.5, y0 + len * droop * 0.15, x0 + side * len * 0.85, y0 + len * droop * 0.55, Math.max(1, sz * 1.5), 1, 'BARK', bias);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (t < (s.inner ?? 0.1)) continue;
    const x = Math.round(x0 + side * len * t);
    const y = y0 + len * droop * Math.pow(t, 1.6) - len * flick * Math.pow(t, 4);
    const hl = Math.max(1, Math.round((1.4 + 4.4 * (1 - t * 0.6)) * sz * thick * (0.55 + hash(x, Math.round(y0), P.seed) * 0.9) * (P.d >= 2 ? 1 : 0.7)));
    const up = Math.max(1, Math.round(sz * (1.2 - t * 0.6)));
    for (let k = -up; k <= hl; k++) {
      const u = (k + up) / (hl + up);
      const v = 0.86 - u * 0.8 + (side < 0 ? 0.07 : -0.04) + bias + (s.light ? s.light(y) : 0);
      const xx = x + (u > 0.6 && hash(x, k, P.seed + 1) < 0.5 ? side : 0);
      B.set(xx, Math.round(y) + k, lv('NEEDLE', clamp(v, 0, P.d >= 3 ? 0.99 : 0.79)));
    }
  }
}

function conifer(B, rng, P, s) {
  const { h, d, bx, by } = P, top = by - h;
  const tw = Math.max(1, h * (s.tw ?? 0.03));
  const lean = (s.lean ?? (rng() - 0.5) * 0.04) * h;
  const pts = [[bx, by], [bx + lean * 0.12 + (rng() - 0.5) * h * 0.012, by - h * 0.4], [bx + lean * 0.5, by - h * 0.75], [bx + lean, top]];
  if (s.broken) pts[3] = [bx + lean + (rng() < 0.5 ? -1 : 1) * h * 0.05, top + h * 0.03];
  const cl = centerline(pts);
  const crownBase = by - h * (s.base ?? 0.15);
  const light = (y) => ((crownBase - y) / h) * 0.18 - 0.05;
  const S = { ...s, light };
  const whorls = (offset, k) => {
    const out = [];
    let y = top + Math.max(2, h * 0.035) + offset;
    while (y < crownBase) {
      const t = (y - top) / (crownBase - top);
      const halfW = h * (s.maxW ?? 0.24) * (0.08 + 0.92 * Math.pow(t, s.shape ?? 0.9)) * (0.8 + 0.4 * vnoise(y, 0, P.seed, h * 0.12));
      for (const side of [-1, 1]) {
        if (rng() < (s.gap ?? 0.12) * (t > 0.2 ? 1 : 0.3)) continue;
        out.push({ y: Math.round(y + (rng() - 0.5) * 3), side, len: halfW * (0.42 + rng() * 0.78) * k });
      }
      y += Math.max(d >= 2 ? 2.6 : 1.6, h * (s.step ?? 0.045) * (0.5 + rng() * 1.0));
    }
    return out;
  };
  const back = whorls(h * 0.02, 0.85), front = whorls(0, 1);
  for (const b of back) needleBough(B, cl(b.y), b.y, b.len, b.side, S, P, -0.26);
  // dead lower branches
  for (let i = 0; i < (s.dead ?? 3) && d >= 2; i++) {
    const y = crownBase + (by - h * 0.12 - crownBase) * rng(), side = rng() < 0.5 ? -1 : 1, x0 = cl(y);
    const len = 2 + rng() * h * 0.07, a = 0.25 + rng() * 0.6;
    limb(B, x0, y, x0 + side * len * 0.5, y + len * a * 0.4, x0 + side * len, y + len * a, 1, 1, rng() < 0.5 ? 'DEAD' : 'BARK', 0);
  }
  trunk(B, { cl, w0: tw, w1: Math.max(1, tw * 0.25), fam: 'BARK', grooves: d >= 2 && tw >= 4, flare: 0.7, flareH: tw * 2.6, moss: s.moss || 0, seed: P.seed });
  if (d >= 1 && tw >= 3) roots(B, rng, bx, by, tw, { n: 2 });
  const Sf = { ...S, inner: 0 };
  for (const b of front) needleBough(B, cl(b.y) - b.side * (rng() < 0.6 ? tw * 0.6 : 0), b.y, b.len, b.side, rng() < 0.65 ? Sf : S, P, 0);
  // spire
  const sp = Math.max(2, Math.round(h * 0.05));
  for (let i = 0; i < sp; i++) { const y = top + i, x = cl(y), wd = i < sp * 0.4 ? 0 : 1; for (let k = -wd; k <= wd; k++) B.set(x + k, y, at('NEEDLE', k < 0 ? 3 : k > 0 ? 1 : 2)); }
  if (s.lichen && d >= 2) for (let i = 0; i < s.lichen; i++) { const b = front[(rng() * front.length) | 0]; if (b) strand(B, Math.round(cl(b.y) + b.side * b.len * (0.3 + rng() * 0.6)), b.y + 3, Math.round(3 + rng() * 6), 'MOSS'); }
  return { sway: by - h * 0.42, tw, cl };
}

// ------------------------------------------------------------------ designs
const D = {};
const pick = (rng, a, b, p = 0.5) => (rng() < p ? a : b);

D.oakAncient = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(2, h * 0.078);
  const split = by - h * (0.28 + r() * 0.08);
  const lean = (r() - 0.5) * h * 0.06;
  const pts = [[bx, by], [bx + lean * 0.2 + (r() - 0.5) * h * 0.03, by - (by - split) * 0.5], [bx + lean, split]];
  const starts = [], nL = 3 + (r() < 0.5 ? 1 : 0);
  for (let i = 0; i < nL; i++) {
    const tt = i / (nL - 1) - 0.5;
    starts.push({ x: bx + lean + tt * tw * 0.5, y: split + 2, ang: -PI / 2 + tt * 1.8 + (r() - 0.5) * 0.3, len: h * (0.19 + r() * 0.07) * (1 - Math.abs(tt) * 0.25), w: tw * 0.6 });
  }
  const side = r() < 0.5 ? -1 : 1, ly = by - (by - split) * (0.72 + r() * 0.12);
  starts.push({ x: bx + lean * 0.6, y: ly, ang: -PI / 2 + side * (0.95 + r() * 0.3), len: h * 0.2, w: tw * 0.38, depth: 1 });
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 1.0, decay: 0.64, up: 0.06, curve: 0.75, taper: 0.62, leafFam: pick(r, 'LEAFE', 'LEAFO', 0.55), barkFam: 'BARK', clusterR: h * 0.058, backFrac: 0.4, deadFrac: 0.07, midLeaf: 0.45, holes: 0.25, aspect: 1.3, aspectY: 0.78 });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: d >= 2 ? 5 : 2, spread: 1.1, moss: 0.6 });
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.68, fam: 'BARK', grooves: d >= 2, flare: 0.7, flareH: tw * 2.2, moss: 0.55, seed: P.seed });
  cr.front();
  if (d >= 2) mossStrands(B, r, cr, 5, h);
  return { sway: split - (split - cr.top) * 0.25, tw, cl };
};

D.rootGiant = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(3, h * 0.072);
  const split = by - h * (0.56 + r() * 0.06);
  const pts = [[bx, by], [bx + (r() - 0.5) * h * 0.03, by - h * 0.25], [bx + (r() - 0.5) * h * 0.04, split]];
  const cl = centerline(pts);
  const starts = [];
  for (let i = 0; i < 4; i++) { const tt = i / 3 - 0.5; starts.push({ x: cl(split) + tt * tw * 0.4, y: split + 2, ang: -PI / 2 + tt * 1.5 + (r() - 0.5) * 0.25, len: h * (0.17 + r() * 0.05), w: tw * 0.5 }); }
  for (let i = 0; i < 3; i++) { const y = by - h * (0.33 + i * 0.07 + r() * 0.03), s = i % 2 ? 1 : -1; starts.push({ x: cl(y), y, ang: -PI / 2 + s * (0.9 + r() * 0.35), len: h * (0.12 + r() * 0.05), w: tw * 0.3, depth: 1, dead: r() < 0.3 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 1.05, decay: 0.64, up: 0.1, curve: 0.7, leafFam: 'LEAFE', barkFam: 'BARK', clusterR: h * 0.052, backFrac: 0.45, deadFrac: 0.05, midLeaf: 0.45, holes: 0.22, aspect: 1.3, aspectY: 0.8 });
  cr.back(); cr.limbs();
  roots(B, r, bx, by, tw, { n: d >= 2 ? 6 : 2, arch: d >= 2, spread: 1.05, moss: 0.8 });
  trunk(B, { cl, w0: tw, w1: tw * 0.62, fam: 'BARK', grooves: d >= 2, flare: 0.25, flareH: tw * 1.5, moss: 0.85, seed: P.seed });
  if (d >= 2) hollow(B, cl(by - h * 0.15) + tw * 0.08, by - h * 0.15, Math.max(1.5, tw * 0.2), Math.max(2.5, tw * 0.36));
  cr.front();
  if (d >= 2) mossStrands(B, r, cr, 9, h);
  return { sway: split - (split - cr.top) * 0.3, tw, cl };
};

D.beechTall = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.04);
  const split = by - h * (0.52 + r() * 0.08), s1 = (r() - 0.5) * h * 0.05;
  const pts = [[bx, by], [bx + s1 * 0.4, by - h * 0.25], [bx + s1, split], [bx + s1 * 0.7, split - h * 0.12]];
  const cl = centerline(pts);
  const starts = [{ x: cl(split - h * 0.12), y: split - h * 0.12, ang: -PI / 2 + (r() - 0.5) * 0.2, len: h * 0.12, w: tw * 0.5 }];
  const ns = 3 + Math.floor(r() * 3);
  for (let i = 0; i < ns; i++) {
    const y = lerp(split - h * 0.1, split + (by - split) * 0.14, i / ns), s = i % 2 ? 1 : -1;
    starts.push({ x: cl(y), y, ang: -PI / 2 + s * (0.55 + r() * 0.45), len: h * (0.11 + r() * 0.07), w: tw * 0.42, depth: 1 });
  }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 0.85, decay: 0.65, up: 0.28, curve: 0.45, leafFam: pick(r, 'LEAFE', 'LEAFY', 0.6), barkFam: 'GREY', clusterR: h * 0.05, aspect: 1.2, aspectY: 0.88, backFrac: 0.35, holes: 0.22, midLeaf: 0.5 });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 2, fam: 'GREY' });
  trunk(B, { cl, w0: tw, w1: tw * 0.6, fam: 'GREY', smooth: true, flare: 0.45, flareH: tw * 2.5, moss: 0.25, seed: P.seed });
  cr.front();
  return { sway: split, tw, cl };
};

D.ashSparse = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.034);
  const split = by - h * (0.44 + r() * 0.06), s1 = (r() - 0.5) * h * 0.06;
  const pts = [[bx, by], [bx + s1 * 0.5, by - h * 0.22], [bx + s1, split]];
  const starts = [];
  for (let i = 0; i < 3; i++) { const tt = i / 2 - 0.5; starts.push({ x: bx + s1, y: split, ang: -PI / 2 + tt * 1.1 + (r() - 0.5) * 0.2, len: h * (0.16 + r() * 0.05), w: tw * 0.55 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 4 : 2, spread: 1.15, decay: 0.7, up: 0.18, curve: 0.55, leafFam: pick(r, 'LEAFY', 'LEAFO'), barkFam: 'BARK', clusterR: h * 0.036, aspect: 1.2, aspectY: 0.85, backFrac: 0.3, sparse: 0.42, holes: 0.45, midLeaf: 0.25 });
  cr.back(); cr.limbs();
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.6, fam: 'BARK', grooves: d >= 2 && tw >= 4, flare: 0.5, flareH: tw * 2.4, moss: 0.15, seed: P.seed });
  cr.front();
  return { sway: split, tw, cl };
};

function birchStem(B, r, P, bx, h, lean, tw) {
  const { d, by } = P;
  const c = (r() - 0.5) * h * 0.07;
  const pts = [[bx, by], [bx + c * 0.6 + lean * 0.25, by - h * 0.3], [bx - c * 0.2 + lean * 0.6, by - h * 0.62], [bx + c * 0.3 + lean, by - h * 0.92]];
  const cl = centerline(pts);
  const starts = [{ x: cl(by - h * 0.92), y: by - h * 0.92, ang: -PI / 2 + (r() - 0.5) * 0.3, len: h * 0.08, w: Math.max(1, tw * 0.5) }];
  const ns = 5 + Math.floor(r() * 4);
  for (let i = 0; i < ns; i++) {
    const y = by - h * (0.42 + 0.48 * (i / ns) + (r() - 0.5) * 0.04), s = i % 2 ? 1 : -1;
    starts.push({ x: cl(y), y, ang: -PI / 2 + s * (0.55 + r() * 0.5), len: h * (0.09 + r() * 0.08) * (1 - (i / ns) * 0.4), w: Math.max(1, tw * 0.45), depth: 1 });
  }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 0.9, decay: 0.66, up: 0.04, curve: 0.5, leafFam: 'LEAFY', barkFam: 'GREY', clusterR: Math.max(1.5, h * 0.042), aspect: 0.95, aspectY: 1.15, stamp: 'birch', droop: true, holes: 0.5, backFrac: 0.3, midLeaf: 0.6, lift: 0 });
  cr.back(); cr.limbs();
  trunk(B, { cl, w0: tw, w1: Math.max(1, tw * 0.45), fam: 'BIRCH', birch: true, flare: 0.5, flareH: tw * 3, seed: P.seed + bx });
  cr.front();
  return cr;
}
D.birch = (B, r, P) => { const tw = Math.max(1, P.h * 0.026); birchStem(B, r, P, P.bx, P.h, (r() - 0.5) * P.h * 0.06, tw); return { sway: P.by - P.h * 0.55, tw }; };
D.birchTwin = (B, r, P) => {
  const tw = Math.max(1, P.h * 0.022), s = r() < 0.5 ? -1 : 1;
  birchStem(B, r, P, P.bx + s * Math.max(1, tw * 0.6), P.h * (0.72 + r() * 0.1), s * P.h * 0.14, tw * 0.85);
  birchStem(B, r, P, P.bx - s * Math.max(1, tw * 0.4), P.h, -s * P.h * 0.07, tw);
  return { sway: P.by - P.h * 0.5, tw: tw * 2 };
};

D.sapling = (B, r, P) => {
  const { h, bx, by } = P;
  const tw = Math.max(1, h * 0.03), c = (r() - 0.5) * h * 0.15;
  const pts = [[bx, by], [bx + c * 0.5, by - h * 0.5], [bx + c, by - h * 0.85]];
  const cl = centerline(pts);
  const starts = [{ x: bx + c, y: by - h * 0.85, ang: -PI / 2 + (r() - 0.5) * 0.4, len: h * 0.1, w: tw * 0.7 }];
  for (let i = 0; i < 2 + (r() < 0.5 ? 1 : 0); i++) { const y = by - h * (0.4 + r() * 0.35); starts.push({ x: cl(y), y, ang: -PI / 2 + (i % 2 ? 1 : -1) * (0.5 + r() * 0.5), len: h * (0.13 + r() * 0.1), w: 1, depth: 1 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: 2, spread: 1, decay: 0.7, up: 0.15, leafFam: pick(r, 'LEAFY', 'LEAFE'), barkFam: 'BARK', clusterR: Math.max(1.6, h * 0.075), aspect: 1.1, aspectY: 0.9, holes: 0.3, backFrac: 0.3, midLeaf: 0.5, minLen: 2 });
  cr.back(); cr.limbs(); trunk(B, { cl, w0: tw, w1: Math.max(1, tw * 0.6), fam: 'BARK', seed: P.seed }); cr.front();
  return { sway: by - h * 0.45, tw };
};

D.youngOak = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.058), split = by - h * (0.36 + r() * 0.06), s1 = (r() - 0.5) * h * 0.05;
  const pts = [[bx, by], [bx + s1 * 0.4, by - h * 0.2], [bx + s1, split]];
  const starts = [];
  for (let i = 0; i < 3; i++) { const tt = i / 2 - 0.5; starts.push({ x: bx + s1, y: split, ang: -PI / 2 + tt * 1.4 + (r() - 0.5) * 0.3, len: h * (0.17 + r() * 0.06), w: tw * 0.6 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 1.15, decay: 0.64, up: 0.12, curve: 0.65, leafFam: pick(r, 'LEAFO', 'LEAFE'), barkFam: 'BARK', clusterR: h * 0.075, aspect: 1.2, aspectY: 0.85, backFrac: 0.4, holes: 0.15, midLeaf: 0.45 });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 2 });
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.7, fam: 'BARK', grooves: d >= 2 && tw >= 4, flare: 0.6, flareH: tw * 2, moss: 0.2, seed: P.seed });
  cr.front();
  return { sway: split, tw, cl };
};

D.elmVase = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.052), split = by - h * (0.26 + r() * 0.06);
  const pts = [[bx, by], [bx + (r() - 0.5) * h * 0.02, by - h * 0.14], [bx, split]];
  const starts = [], n = 4;
  for (let i = 0; i < n; i++) { const tt = i / (n - 1) - 0.5; starts.push({ x: bx + tt * tw * 0.7, y: split, ang: -PI / 2 + tt * 0.85 + (r() - 0.5) * 0.15, len: h * (0.26 + r() * 0.08) * (1 - Math.abs(tt) * 0.3), w: tw * 0.48 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 1.0, decay: 0.6, up: 0.0, curve: 0.5, leafFam: 'LEAFE', barkFam: 'BARK', clusterR: h * 0.052, aspect: 1.35, aspectY: 0.8, backFrac: 0.4, holes: 0.25, midLeaf: 0.55, droop: true });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 3 });
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.8, fam: 'BARK', grooves: d >= 2, flare: 0.65, flareH: tw * 2, moss: 0.35, seed: P.seed });
  cr.front();
  if (d >= 2) mossStrands(B, r, cr, 3, h);
  return { sway: split - (split - cr.top) * 0.3, tw, cl };
};

D.leaner = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.04), dir = r() < 0.5 ? -1 : 1, L = h * (0.18 + r() * 0.1);
  const pts = [[bx, by], [bx + dir * L * 0.45, by - h * 0.3], [bx + dir * L * 0.85, by - h * 0.58], [bx + dir * L, by - h * 0.7]];
  const cl = centerline(pts);
  const starts = [{ x: bx + dir * L, y: by - h * 0.7, ang: -PI / 2 + dir * 0.25, len: h * 0.1, w: tw * 0.55, split0: 3 }];
  const y2 = by - h * 0.5; starts.push({ x: cl(y2), y: y2, ang: -PI / 2 - dir * 0.9, len: h * 0.12, w: tw * 0.35, depth: 1, dead: true });
  const cr = growCrown(B, r, P, { starts, split0: 3, maxDepth: d >= 2 ? 3 : 2, spread: 1.2, decay: 0.66, up: 0.1, curve: 0.6, leafFam: 'LEAFO', barkFam: 'GREY', clusterR: h * 0.066, aspect: 1.3, aspectY: 0.8, backFrac: 0.35, deadFrac: 0.12, holes: 0.3, midLeaf: 0.4 });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 3, spread: 0.9 });
  trunk(B, { cl, w0: tw, w1: tw * 0.6, fam: 'GREY', smooth: true, flare: 0.6, flareH: tw * 2.5, moss: 0.45, seed: P.seed });
  cr.front();
  return { sway: by - h * 0.62, tw, cl };
};

D.halfBare = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.05), split = by - h * (0.4 + r() * 0.06), side = r() < 0.5 ? -1 : 1;
  const pts = [[bx, by], [bx + (r() - 0.5) * h * 0.04, by - h * 0.22], [bx + (r() - 0.5) * h * 0.05, split]];
  const starts = [];
  for (let i = 0; i < 4; i++) { const tt = i / 3 - 0.5; starts.push({ x: pts[2][0], y: split, ang: -PI / 2 + tt * 1.5 + (r() - 0.5) * 0.2, len: h * (0.17 + r() * 0.06), w: tw * 0.55 }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 3 : 2, spread: 1.05, decay: 0.66, up: 0.1, curve: 0.7, leafFam: pick(r, 'LEAFO', 'LEAFE'), barkFam: 'BARK', clusterR: h * 0.055, aspect: 1.25, aspectY: 0.82, backFrac: 0.35, bareSide: side, deadFrac: 0.08, holes: 0.3, midLeaf: 0.4 });
  cr.back(); cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 3 });
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.7, fam: 'BARK', grooves: d >= 2 && tw >= 4, flare: 0.6, flareH: tw * 2.2, moss: 0.4, seed: P.seed });
  cr.front();
  return { sway: split, tw, cl };
};

D.coppice = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1, h * 0.026), n = 3;
  const stems = [];
  for (let i = 0; i < n; i++) { const tt = i / (n - 1) - 0.5; stems.push({ dx: tt * tw * 2.2, lean: tt * h * 0.32 + (r() - 0.5) * h * 0.05, hh: h * (0.72 + r() * 0.28) }); }
  stems.sort((a, b) => a.hh - b.hh);
  const fam = pick(r, 'LEAFO', 'LEAFY');
  for (const s of stems) {
    const pts = [[bx + s.dx, by], [bx + s.dx + s.lean * 0.4, by - s.hh * 0.45], [bx + s.dx + s.lean, by - s.hh * 0.82]];
    const top = pts[2];
    const cr = growCrown(B, r, P, { starts: [{ x: top[0], y: top[1], ang: -PI / 2 + s.lean / h * 0.8, len: s.hh * 0.1, w: tw * 0.6 }], maxDepth: d >= 2 ? 3 : 2, spread: 1.1, decay: 0.68, up: 0.15, leafFam: fam, barkFam: 'GREY', clusterR: h * 0.068, aspect: 1.25, aspectY: 0.85, backFrac: 0.35, holes: 0.3, midLeaf: 0.5 });
    cr.back(); cr.limbs(); trunk(B, { pts, w0: tw, w1: Math.max(1, tw * 0.6), fam: 'GREY', smooth: true, flare: 0.4, flareH: tw * 3, seed: P.seed + s.dx }); cr.front();
  }
  return { sway: by - h * 0.5, tw: tw * 3 };
};

D.deadSnag = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(1.5, h * 0.034), topY = by - h * (0.86 + r() * 0.12);
  const pts = [[bx, by], [bx + (r() - 0.5) * h * 0.06, by - h * 0.3], [bx + (r() - 0.5) * h * 0.08, by - h * 0.6], [bx + (r() - 0.5) * h * 0.1, topY]];
  const cl = centerline(pts);
  const starts = [], ns = 3 + Math.floor(r() * 3);
  for (let i = 0; i < ns; i++) { const y = by - h * (0.38 + r() * 0.45), s = i % 2 ? 1 : -1; starts.push({ x: cl(y), y, ang: -PI / 2 + s * (0.45 + r() * 0.8), len: h * (0.09 + r() * 0.13), w: tw * 0.45, dead: true }); }
  const cr = growCrown(B, r, P, { starts, maxDepth: d >= 2 ? 2 : 1, spread: 0.95, decay: 0.6, up: -0.04, curve: 0.9, leafFam: 'LEAFO', barkFam: 'DEAD', clusterR: 2 });
  cr.limbs();
  if (d >= 1) roots(B, r, bx, by, tw, { n: 3, fam: 'DEAD' });
  trunk(B, { cl, w0: tw, w1: Math.max(1, tw * 0.45), fam: 'DEAD', patchFam: 'BARK', grooves: d >= 2 && tw >= 3, flare: 0.8, flareH: tw * 2.5, moss: 0.3, seed: P.seed });
  if (d >= 2) {
    jagTop(B, cl, topY, Math.max(1, tw * 0.5), 3, r);
    for (let i = 0; i < 4; i++) { const y = by - h * (0.2 + r() * 0.6), s = r() < 0.5 ? -1 : 1, x0 = cl(y) + s * tw * 0.4; limb(B, x0, y, x0 + s * 1.5, y - 0.5, x0 + s * (2 + r() * 3), y + r() * 2, Math.min(2.5, tw * 0.5), 1, 'DEAD', 0.05); }
  }
  return { sway: by - h * 0.7, tw, cl };
};

D.brokenTrunk = (B, r, P) => {
  const { h, d, bx, by } = P;
  const tw = Math.max(3, h * 0.17);
  const pts = [[bx, by], [bx + (r() - 0.5) * tw * 0.3, by - h * 0.5], [bx + (r() - 0.5) * tw * 0.5, by - h]];
  if (d >= 1) roots(B, r, bx, by, tw, { n: 4, spread: 0.9, moss: 0.7 });
  const cl = trunk(B, { pts, w0: tw, w1: tw * 0.86, fam: 'BARK', grooves: d >= 2, flare: 0.55, flareH: tw * 1.4, moss: 0.95, seed: P.seed });
  jagTop(B, cl, by - h, tw * 0.86, h * 0.26, r);
  if (d >= 2) {
    // shelf fungi
    const fs = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < 2 + (r() < 0.5 ? 1 : 0); i++) {
      const y = Math.round(by - h * (0.25 + i * 0.16 + r() * 0.05)), x = Math.round(cl(y) + fs * tw * 0.5), w = 2 + Math.round(r() * 2);
      for (let k = 0; k <= w; k++) { B.set(x + fs * k, y, at('FUNGUS', 1)); B.set(x + fs * k, y + 1, at('FUNGUS', 0)); }
    }
    // living sprout from the side
    if (r() < 0.6) { const y = by - h * (0.55 + r() * 0.2), s = -fs, x0 = cl(y) + s * tw * 0.5; limb(B, x0, y, x0 + s * 3, y - 3, x0 + s * 5, y - 7, 1, 1, 'BARK', 0); cluster(B, r, x0 + s * 6, y - 9, Math.max(2, h * 0.06), Math.max(2, h * 0.045), 'LEAFY', { d, seed: P.seed, holes: 0.3 }); }
  }
  return { sway: by - h * 2, tw, cl };
};

D.spruce = (B, r, P) => conifer(B, r, P, { tw: 0.03, base: 0.07 + r() * 0.08, maxW: 0.2 + r() * 0.06, droop: 0.38, gap: 0.12, step: 0.042, shape: 0.85, dead: 3 });
D.spruceOld = (B, r, P) => conifer(B, r, P, { tw: 0.036, base: 0.3 + r() * 0.12, maxW: 0.16 + r() * 0.05, droop: 0.5, gap: 0.3, step: 0.05, shape: 0.7, dead: 6, broken: r() < 0.6, lichen: 9, moss: 0.4 });
D.firYoung = (B, r, P) => conifer(B, r, P, { tw: 0.04, base: 0.04, maxW: 0.28, droop: 0.22, gap: 0.05, step: 0.06, shape: 1.0, dead: 0, flick: 0.12 });

function scotsPine(B, r, P, lean) {
  const { h, d, bx, by } = P, top = by - h;
  const tw = Math.max(1.5, h * 0.028);
  const c1 = (r() - 0.5) * h * 0.05 + lean * 0.3, c2 = (r() - 0.5) * h * 0.06 + lean;
  const pts = [[bx, by], [bx + c1 * 0.4, by - h * 0.35], [bx + c1, by - h * 0.7], [bx + c2, top + h * 0.04]];
  const cl = centerline(pts);
  const crownBase = by - h * (0.62 + r() * 0.1);
  const pads = [], segs = [], nA = d >= 2 ? 5 + Math.floor(r() * 3) : 4, lee = Math.sign(lean) || 0;
  for (let i = 0; i < nA; i++) {
    const t = i / (nA - 1);
    const y = crownBase + (top + h * 0.06 - crownBase) * t + (r() - 0.5) * h * 0.03;
    const side = lee && r() < 0.7 ? lee : (i % 2 ? 1 : -1);
    const len = h * (0.06 + (1 - Math.abs(t - 0.35)) * 0.09) * (0.7 + r() * 0.6) * (lee && side === lee ? 1.35 : 1);
    const x0 = cl(y), ex = x0 + side * len, ey = y - len * (0.12 + r() * 0.35);
    segs.push([x0, y, x0 + side * len * 0.6, y + len * 0.06, ex, ey, Math.max(1, tw * 0.45), 1]);
    pads.push({ x: ex - side * len * 0.1, y: ey - 1, rx: h * (0.06 + r() * 0.035), ry: h * (0.026 + r() * 0.014) });
    pads.push({ x: lerp(x0, ex, 0.55), y: lerp(y, ey, 0.55) - 1, rx: h * (0.04 + r() * 0.02), ry: h * 0.02, back: r() < 0.6 });
  }
  pads.push({ x: cl(top + h * 0.04), y: top + h * 0.05, rx: h * 0.05, ry: h * 0.03 });
  const opt = (p) => ({ d, stamp: 'needle', bias: p.back ? -0.24 : 0, holes: 0.28, seed: P.seed, ao: (x, y) => ((crownBase - y) / h) * 0.45 - 0.08 });
  for (const p of pads) if (p.back) cluster(B, r, p.x, p.y, p.rx, p.ry, 'NEEDLE', opt(p));
  for (const s of segs) limb(B, ...s, 'BARK', 0.04);
  if (d >= 2) for (let i = 0; i < 4; i++) { const y = crownBase + (by - h * 0.2 - crownBase) * r(), s = r() < 0.5 ? -1 : 1, x0 = cl(y), len = 2 + r() * h * 0.03; limb(B, x0, y, x0 + s * len * 0.5, y + len * 0.2, x0 + s * len, y + len * 0.5, 1, 1, 'DEAD', 0); }
  trunk(B, { cl, w0: tw, w1: Math.max(1, tw * 0.45), fam: 'BARK', grooves: d >= 2 && tw >= 4, flare: 0.5, flareH: tw * 2.5, seed: P.seed, bias: 0.08 });
  for (const p of pads) if (!p.back) cluster(B, r, p.x, p.y, p.rx, p.ry, 'NEEDLE', opt(p));
  return { sway: crownBase - h * 0.04, tw, cl };
}
D.pineTall = (B, r, P) => scotsPine(B, r, P, 0);
D.pineLean = (B, r, P) => scotsPine(B, r, P, (r() < 0.5 ? -1 : 1) * P.h * (0.14 + r() * 0.08));

/** The marked ancient trees the fox can ask citizens to fell: old trees of several kinds, each carved with a rune. */
const RUNE_BASES = ['oakAncient', 'elmVase', 'beechTall', 'spruceOld', 'oakAncient', 'halfBare'];
D.runeOak = (B, r, P) => {
  const meta = D[RUNE_BASES[P.seed % RUNE_BASES.length]](B, r, P);
  const y = Math.round(P.by - Math.max(30, P.h * 0.13)), x = Math.round(meta.cl(y));
  const g = at('RUNE', 0);
  for (let i = -4; i <= 4; i++) B.set(x, y + i, g);
  B.set(x - 2, y - 4, g); B.set(x - 1, y - 4, g); B.set(x + 1, y - 4, g); B.set(x + 2, y - 4, g);
  B.set(x - 2, y - 1, g); B.set(x - 1, y, g); B.set(x + 1, y + 2, g); B.set(x + 2, y + 3, g); B.set(x - 2, y + 4, g); B.set(x - 1, y + 4, g);
  meta.mark = { x, y };
  return meta;
};

export const DESIGNS = D;
export const DESIGN_NAMES = Object.keys(D).filter((n) => n !== 'runeOak');

/**
 * Build one tree as a material map. d: detail 0 (far silhouette) .. 3 (gameplay plane).
 * Returns { w, h, m, ax (trunk base x), sway (row where wind sway begins), tw, mark }.
 */
export function buildTree(name, h, seed, d = 3) {
  const fn = D[name] || D.youngOak;
  const rng = mulberry32((seed * 9301 + 49297) | 0);
  h = Math.max(6, Math.round(h));
  // generous headroom: crowns may rise well above the nominal height and must never be clipped flat
  const W = Math.ceil(h * 1.25) + 30, H = h + 6 + Math.ceil(h * 0.8) + 24;
  const B = new IBuf(W, H);
  const P = { h, d, bx: W >> 1, by: H - 1, seed: seed | 0 };
  const meta = fn(B, rng, P) || {};
  return cropBuf(B, P.bx, P.by, meta);
}

export function cropBuf(B, ax, by, meta = {}) {
  let x0 = B.w, x1 = -1, y0 = B.h;
  for (let y = 0; y <= by; y++) for (let x = 0; x < B.w; x++) if (B.m[y * B.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; }
  if (x1 < 0) return { w: 1, h: 1, m: new Uint8Array(1), ax: 0, sway: 0, tw: 1, mark: null };
  const w = x1 - x0 + 1, h = by - y0 + 1, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) m.set(B.m.subarray((y + y0) * B.w + x0, (y + y0) * B.w + x0 + w), y * w);
  return { w, h, m, ax: ax - x0, sway: Math.max(0, Math.round((meta.sway ?? by - h * 0.5) - y0)), tw: meta.tw || 2, mark: meta.mark ? { x: meta.mark.x - x0, y: meta.mark.y - y0 } : null };
}
