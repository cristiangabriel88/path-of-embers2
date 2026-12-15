// Landmarks of the wider world, painted as material maps (so every time-of-day palette applies):
// abandoned cabins, standing-stone circles, shrines, carts, statues, wells, waystones, giant logs,
// glowing fungi, footbridges, the waterfall cliffs seen behind the streams, and the rock walls at the
// ends of the world with the cave the shadows come from.
// Every builder returns { w, h, m, ax, sway: 0, marks } — `ax` is the anchor column standing on the
// walking line, `marks` lists points of interest (light sources, the cave mouth, the falling water).
import { mulberry32 } from '../../core/util.js';
import { lv, at } from './Materials.js';
import { IBuf, hash, vnoise, limb, cluster, strand, buildTree } from './TreeArt.js';

const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (B, ax, marks = []) => ({ w: B.w, h: B.h, m: B.m, ax: Math.round(ax), sway: 0, marks });

/** Copy a material sprite into a buffer (non-zero pixels only). */
function blit(B, s, bx, by) {
  for (let y = 0; y < s.h; y++) {
    const yy = by + y; if (yy < 0 || yy >= B.h) continue;
    for (let x = 0; x < s.w; x++) {
      const v = s.m[y * s.w + x]; if (!v) continue;
      const xx = bx + x; if (xx < 0 || xx >= B.w) continue;
      B.m[yy * B.w + xx] = v;
    }
  }
}
/** Grass and moss tufts along the base line. */
function baseTufts(B, x0, x1, by, seed, k = 0.5) {
  for (let x = x0; x <= x1; x++) {
    if (hash(x, 3, seed) > k) continue;
    const h = 1 + Math.floor(hash(x, 4, seed) * 3);
    for (let y = 0; y < h; y++) B.set(x, by - y, at(hash(x, 5, seed) < 0.5 ? 'GRASS' : 'MOSS', y === h - 1 ? 2 : 1));
  }
}
/** A horizontal log with round ends, lit from above. */
function logRow(B, x0, x1, y, r, seed, fam = 'BARK') {
  for (let x = Math.round(x0); x <= Math.round(x1); x++) for (let dy = -r; dy <= r; dy++) {
    const u = dy / r;
    let v = 0.62 - u * 0.5 + (hash(x >> 2, y, seed) - 0.5) * 0.1;
    if (Math.abs(Math.sin(x * 0.21 + y)) > 0.96) v -= 0.25;
    B.set(x, y + dy, lv(fam, clamp(v, 0, 0.99)));
  }
  for (const ex of [x0, x1]) for (let dy = -r; dy <= r; dy++) B.set(ex, y + dy, at('DEAD', Math.abs(dy) < r ? 2 : 1));
}

// ---------------------------------------------------------------- cabin
function cabin(seed) {
  const r = mulberry32(seed), B = new IBuf(96, 70), by = 69, x0 = 12, x1 = 82, wallTop = by - 34;
  // log walls
  for (let y = by - 2; y >= wallTop; y -= 5) logRow(B, x0 - (r() < 0.5 ? 3 : 2), x1 + (r() < 0.5 ? 3 : 2), y, 2, seed + y);
  // door (open, dark) with a fallen plank
  for (let y = by - 24; y <= by; y++) for (let x = 34; x <= 45; x++) B.set(x, y, x === 34 || x === 45 || y === by - 24 ? at('BARK', 0) : at('HEART', 0));
  for (let i = 0; i < 12; i++) { B.set(47 + i * 0.4, by - i * 1.9, at('DEAD', 1)); B.set(48 + i * 0.4, by - i * 1.9, at('DEAD', 2)); }
  // window with a cross bar
  for (let y = by - 27; y <= by - 17; y++) for (let x = 58; x <= 69; x++) {
    const frame = x === 58 || x === 69 || y === by - 27 || y === by - 17, bar = x === 63 || y === by - 22;
    B.set(x, y, frame ? at('BARK', 1) : bar ? at('DEAD', 0) : at('HEART', 0));
  }
  // sagging roof of shingles, mossy, with a hole
  const peakX = 47, peakY = by - 64, eave = wallTop + 2;
  for (let x = 2; x <= 92; x++) {
    const t = Math.abs(x - peakX) / 45, sag = Math.sin((1 - t) * PI) * 2.5;
    const top = Math.round(peakY + (eave - peakY) * t + sag);
    for (let y = top; y <= top + 5 + (1 - t) * 2; y++) {
      if (y > eave + 2) continue;
      let v = 0.55 + (x < peakX ? 0.15 : -0.1) - ((y - top) % 3 === 2 ? 0.22 : 0);
      let m = lv('DEAD', clamp(v, 0, 0.99));
      if (vnoise(x, y, seed + 9, 5) > 0.58) m = lv('MOSS', clamp(v, 0, 0.99));
      if (x > 60 && x < 70 && y > top + 1 && Math.hypot(x - 65, y - top - 3) < 3.6) m = at('HEART', 0);
      B.set(x, y, m);
    }
    // gable: shingles cover the triangle, the gable wall shows below
    for (let y = top + 6; y < wallTop; y++) if (x > x0 && x < x1) B.set(x, y, lv('BARK', clamp(0.38 + (hash(x >> 2, y >> 1, seed) - 0.5) * 0.2, 0, 0.99)));
  }
  // stone chimney
  for (let y = peakY + 2; y <= peakY + 22; y++) for (let x = 70; x <= 76; x++) B.under(x, y, lv('ROCK', clamp(0.55 - (x - 70) * 0.06 + ((y + (x >> 1)) % 4 === 0 ? -0.25 : 0), 0, 0.99)));
  // moss creeping up the base, ferns, tufts
  for (let x = x0; x <= x1; x++) for (let y = by - Math.round(vnoise(x, 0, seed, 6) * 6); y <= by; y++) if (B.get(x, y) && !(x > 34 && x < 45)) B.set(x, y, at('MOSS', y === by ? 0 : 1));
  baseTufts(B, 0, 95, by, seed, 0.45);
  return fin(B, 47);
}

// ---------------------------------------------------------------- standing stones
function menhir(B, cx, by, w, h, seed, runeY) {
  const tilt = (hash(cx, 1, seed) - 0.5) * 0.18;
  for (let y = by - h; y <= by; y++) {
    const t = (by - y) / h, hw = (w / 2) * (0.6 + 0.4 * Math.sqrt(1 - t)) * (t > 0.86 ? 1 - (t - 0.86) * 3.4 : 1), c = cx + tilt * (by - y);
    for (let x = Math.round(c - hw); x <= Math.round(c + hw); x++) {
      const u = (x - c) / Math.max(1, hw);
      const v = 0.72 - u * 0.45 + (hash(x >> 1, y >> 1, seed) - 0.5) * 0.12;
      B.set(x, y, vnoise(x, y, seed + 7, 4) < 0.2 + (1 - t) * 0.35 ? lv('MOSS', clamp(v, 0, 0.99)) : lv('ROCK', clamp(v, 0, 0.99)));
    }
  }
  const ry = by - runeY, rx = Math.round(cx + tilt * runeY);
  for (let i = -2; i <= 2; i++) B.set(rx, ry + i, at('RUNE', 0));
  B.set(rx - 1, ry - 1, at('RUNE', 0)); B.set(rx + 1, ry + 1, at('RUNE', 0));
  return { x: rx, y: ry };
}
function stones(seed) {
  const r = mulberry32(seed), B = new IBuf(110, 40), by = 39, marks = [];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const cx = 10 + (i / (n - 1)) * 90 + (r() - 0.5) * 6, far = i % 2 === 1;
    const h = (far ? 18 : 24) + Math.round(r() * 12), w = 8 + Math.round(r() * 5);
    const m = menhir(B, cx, by - (far ? 1 : 0), w, h, seed + i * 13, Math.round(h * 0.55));
    marks.push({ t: 'rune', ...m });
  }
  // a fallen stone across the middle
  for (let x = 44; x <= 66; x++) for (let y = by - 4; y <= by; y++) B.under(x, y, lv('ROCK', clamp(0.6 - (y - by + 4) * 0.12, 0, 0.99)));
  baseTufts(B, 0, 109, by, seed, 0.55);
  return fin(B, 55, marks);
}

// ---------------------------------------------------------------- shrine
function shrine(seed) {
  const B = new IBuf(34, 40), by = 39;
  // plinth
  for (let y = by - 8; y <= by; y++) for (let x = 5; x <= 28; x++) B.set(x, y, lv('ROCK', clamp(0.66 - (x - 5) * 0.015 - (y === by - 8 ? -0.2 : 0) + ((x + y * 3) % 7 === 0 ? -0.3 : 0), 0, 0.99)));
  // niche walls and little gabled roof
  for (let y = by - 26; y < by - 8; y++) { B.set(8, y, at('BARK', 2)); B.set(9, y, at('BARK', 1)); B.set(24, y, at('BARK', 1)); B.set(25, y, at('BARK', 0)); }
  for (let y = by - 25; y < by - 8; y++) for (let x = 10; x <= 23; x++) B.set(x, y, at('HEART', 0));
  for (let i = 0; i <= 14; i++) for (let k = 0; k < 3; k++) { B.set(3 + i, by - 27 - i * 0.55 + k, lv('DEAD', 0.6 - k * 0.2)); B.set(31 - i, by - 27 - i * 0.55 + k, lv('DEAD', 0.4 - k * 0.15)); }
  for (let x = 4; x <= 30; x++) if (hash(x, 9, seed) < 0.5) B.set(x, by - 35 + Math.abs(x - 17) * 0.55, at('MOSS', 1));
  // small carved figure inside and candles
  for (let y = by - 21; y <= by - 9; y++) { const hw = y < by - 17 ? 1.6 : 2.6; for (let x = Math.round(16.5 - hw); x <= Math.round(16.5 + hw); x++) B.set(x, y, lv('GREY', clamp(0.6 - (x - 14) * 0.08, 0, 0.99))); }
  for (const cx of [12, 21]) { B.set(cx, by - 10, at('FLOWER', 2)); B.set(cx, by - 11, at('FLOWER', 2)); B.set(cx, by - 12, at('FUNGUS', 0)); }
  baseTufts(B, 0, 33, by, seed, 0.6);
  return fin(B, 17, [{ t: 'candle', x: 12, y: by - 12 }, { t: 'candle', x: 21, y: by - 12 }]);
}

// ---------------------------------------------------------------- broken cart
function cart(seed) {
  const r = mulberry32(seed), B = new IBuf(70, 30), by = 29;
  // tilted bed
  for (let i = 0; i < 40; i++) for (let k = 0; k < 5; k++) { const x = 14 + i, y = by - 10 - i * 0.22 + k; B.set(x, y, lv('BARK', clamp(0.7 - k * 0.12 - (i % 8 === 0 ? 0.3 : 0), 0, 0.99))); }
  for (let i = 0; i < 6; i++) B.set(14 + i * 8, by - 14 - i * 1.7, at('DEAD', 1));
  // upright wheel with spokes
  const wx = 46, wy = by - 9, R = 8;
  for (let a = 0; a < 2 * PI; a += 0.05) { B.set(wx + Math.cos(a) * R, wy + Math.sin(a) * R, at('BARK', 1)); B.set(wx + Math.cos(a) * (R - 1), wy + Math.sin(a) * (R - 1), at('DEAD', 1)); }
  for (let s = 0; s < 6; s++) { const a = s * PI / 3 + 0.3; for (let k = 1; k < R - 1; k++) B.set(wx + Math.cos(a) * k, wy + Math.sin(a) * k, at('DEAD', 0)); }
  B.set(wx, wy, at('BARK', 0));
  // the other wheel lying flat, shafts on the ground
  for (let x = 2; x <= 16; x++) { B.set(x, by - 1, at('DEAD', 1)); B.set(x, by, at('BARK', 1)); }
  limb(B, 54, by - 9, 60, by - 4, 68, by - 1, 2, 1.4, 'DEAD', 0.1);
  limb(B, 52, by - 6, 58, by - 2, 66, by, 2, 1.4, 'DEAD', -0.1);
  for (let x = 14; x < 56; x++) if (hash(x, 1, seed) < 0.4) for (let y = 0; y < 1 + r() * 3; y++) B.set(x, by - y, at('GRASS', y ? 2 : 1));
  return fin(B, 35);
}

// ---------------------------------------------------------------- mossy statue
function statue(seed) {
  const B = new IBuf(30, 62), by = 61;
  for (let y = by - 9; y <= by; y++) for (let x = 3; x <= 26; x++) B.set(x, y, lv('GREY', clamp(0.6 - (x - 3) * 0.015 + (y === by - 9 ? 0.2 : 0) + ((x * 3 + y) % 9 === 0 ? -0.3 : 0), 0, 0.99)));
  // hooded robed figure, head bowed, one arm broken off
  for (let y = by - 48; y < by - 9; y++) {
    const t = (y - (by - 48)) / 39, hw = t < 0.22 ? 4.2 : 4 + t * 4.5, c = 15 + (t < 0.22 ? 1 : 0);
    for (let x = Math.round(c - hw); x <= Math.round(c + hw); x++) {
      const u = (x - c) / hw;
      let v = 0.74 - u * 0.5 - (Math.abs(Math.sin(x * 0.9 + t * 3)) > 0.9 && t > 0.3 ? 0.2 : 0);
      B.set(x, y, vnoise(x, y, seed + 3, 4) < 0.16 + t * 0.3 ? lv('MOSS', clamp(v, 0, 0.99)) : lv('GREY', clamp(v, 0, 0.99)));
    }
  }
  for (let y = by - 45; y <= by - 41; y++) for (let x = 16; x <= 18; x++) B.set(x, y, at('HEART', 0));    // shadowed face in the hood
  limb(B, 18, by - 34, 22, by - 30, 23, by - 26, 2.4, 2, 'GREY', 0.1);                                    // folded arm
  B.set(8, by - 36, at('GREY', 0)); B.set(7, by - 35, at('GREY', 0));                                       // broken stump
  for (let y = by - 30; y <= by - 10; y += 1) if (hash(y, 2, seed) < 0.4) strand(B, 8 + Math.round(hash(y, 3, seed) * 14), by - 40, 4 + Math.round(hash(y, 4, seed) * 8), 'MOSS');
  baseTufts(B, 0, 29, by, seed, 0.5);
  return fin(B, 15);
}

// ---------------------------------------------------------------- well
function well(seed) {
  const B = new IBuf(40, 46), by = 45;
  for (let y = by - 12; y <= by; y++) for (let x = 6; x <= 33; x++) {
    const course = Math.floor((by - y) / 3), brick = ((x + course * 3) % 7 === 0) || (by - y) % 3 === 0;
    B.set(x, y, lv('ROCK', clamp(0.68 - Math.abs(x - 19.5) * 0.02 - (brick ? 0.25 : 0) + (y === by - 12 ? 0.2 : 0), 0, 0.99)));
  }
  for (let x = 8; x <= 31; x++) B.set(x, by - 13, at('HEART', 0));
  for (const px of [8, 31]) for (let y = by - 34; y < by - 12; y++) B.set(px, y, at('BARK', px === 8 ? 2 : 1));
  for (let i = 0; i <= 18; i++) for (let k = 0; k < 2; k++) { B.set(3 + i, by - 34 - i * 0.5 + k, lv('DEAD', 0.6 - k * 0.2)); B.set(36 - i, by - 34 - i * 0.5 + k, lv('DEAD', 0.35 - k * 0.15)); }
  for (let x = 9; x <= 30; x++) B.set(x, by - 29, at('BARK', 1));
  for (let y = by - 28; y <= by - 20; y++) B.set(20, y, at('DEAD', 2));
  for (let y = by - 20; y <= by - 16; y++) for (let x = 18; x <= 23; x++) B.set(x, y, lv('BARK', clamp(0.6 - (x - 18) * 0.08, 0, 0.99)));
  baseTufts(B, 0, 39, by, seed, 0.6);
  return fin(B, 20);
}

// ---------------------------------------------------------------- waystone with lantern
function waystone(seed) {
  const B = new IBuf(26, 46), by = 45;
  menhir(B, 9, by, 9, 26, seed, 14);
  for (let y = by - 40; y <= by; y++) { B.set(19, y, at('BARK', 2)); B.set(20, y, at('BARK', 1)); }
  for (let x = 17; x <= 24; x++) B.set(x, by - 40, at('BARK', 1));
  B.set(23, by - 39, at('GREY', 1));
  for (let y = by - 37; y <= by - 33; y++) for (let x = 22; x <= 25; x++) B.set(x, y, x === 22 || x === 25 || y === by - 37 || y === by - 33 ? at('GREY', 0) : at('FLOWER', 0));
  baseTufts(B, 0, 25, by, seed, 0.6);
  return fin(B, 13, [{ t: 'lamp', x: 23.5, y: by - 35 }]);
}

// ---------------------------------------------------------------- giant fallen log
function bigLog(seed) {
  const r = mulberry32(seed), L = 150, R = 12, B = new IBuf(L + 16, R * 2 + 14), by = B.h - 1, cy = by - R;
  for (let x = 6; x < L; x++) {
    const rr = R + Math.round(vnoise(x, 0, seed, 13) * 2 - 1);
    for (let y = cy - rr; y <= by; y++) {
      const u = clamp((y - cy) / rr, -1, 1);
      let v = 0.7 - u * 0.55;
      if (Math.abs(Math.sin(x * 0.11 + Math.sin(y * 0.6) * 0.8 + seed)) > 0.94) v -= 0.3;
      let m = lv('BARK', clamp(v, 0, 0.99));
      if (u < -0.2 && vnoise(x, y, seed + 2, 5) < 0.7) m = lv('MOSS', clamp(v, 0, 0.99));
      B.set(x, y, m);
    }
  }
  // splintered end and hollow
  for (let y = -R; y <= R; y++) for (let x = -3; x <= 3; x++) {
    if ((x * x) / 9 + (y * y) / (R * R) > 1) continue;
    const d = Math.hypot(x / 3, y / R);
    B.set(L + x, cy + y, d < 0.55 ? at('HEART', 0) : d > 0.85 ? at('BARK', 1) : at('DEAD', d > 0.7 ? 1 : 2));
  }
  for (let i = 0; i < 6; i++) { const x = L + 2 + Math.round(r() * 5), y = cy - R + Math.round(r() * 2 * R); B.set(x, y, at('DEAD', 2)); B.set(x + 1, y - 1, at('DEAD', 1)); }
  // shelf fungi, a sapling growing from the trunk, moss strands
  for (let i = 0; i < 5; i++) { const fx = 20 + Math.round(r() * (L - 40)), fy = cy + Math.round(r() * 6); for (let k = -2; k <= 2; k++) B.set(fx + k, fy, at('FUNGUS', Math.abs(k) > 1 ? 0 : 1)); }
  const sap = buildTree('sapling', 26, seed + 5, 3); blit(B, sap, 40 - sap.ax, cy - R - sap.h + 2);
  for (let i = 0; i < 9; i++) strand(B, 10 + Math.round(r() * (L - 20)), cy + 2, 3 + Math.round(r() * 5), 'MOSS');
  baseTufts(B, 0, L + 15, by, seed, 0.5);
  return fin(B, (L + 16) >> 1);
}

// ---------------------------------------------------------------- glowing fungi
function fungi(seed) {
  const r = mulberry32(seed), B = new IBuf(26, 16), by = 15, marks = [];
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const x = 3 + Math.round(r() * 19), h = 2 + Math.round(r() * 6), cw = 1 + Math.round(r() * 2);
    for (let y = 0; y < h; y++) B.set(x, by - y, at('FLOWER', 2));
    for (let k = -cw; k <= cw; k++) { B.set(x + k, by - h, at('RUNE', 0)); if (Math.abs(k) < cw) B.set(x + k, by - h - 1, at('FLOWER', 2)); }
    marks.push({ t: 'fungus', x, y: by - h });
  }
  for (let x = 1; x < 25; x++) if (r() < 0.7) B.set(x, by, at('MOSS', r() < 0.5 ? 0 : 1));
  return fin(B, 13, marks);
}

// ---------------------------------------------------------------- footbridge over a stream
export function buildBridge(span, seed) {
  const w = span + 16, B = new IBuf(w, 22), by = 21;
  // deck of planks along the walking line, slightly arched
  for (let x = 0; x < w; x++) {
    const arch = Math.round(Math.sin((x / (w - 1)) * PI) * 3), y0 = by - 4 - arch;
    for (let y = y0; y <= y0 + 2; y++) B.set(x, y, lv('BARK', clamp(0.72 - (y - y0) * 0.22 - (x % 6 === 0 ? 0.3 : 0), 0, 0.99)));
    if (x % 6 === 3 && hash(x, 1, seed) < 0.2) B.set(x, y0, at('MOSS', 1));
  }
  // posts and a handrail
  for (const px of [3, Math.round(w / 2), w - 4]) {
    const arch = Math.round(Math.sin((px / (w - 1)) * PI) * 3);
    for (let y = by - 16 - arch; y <= by - 2 - arch + (px === 3 || px === w - 4 ? 6 : 0); y++) { B.set(px, y, at('BARK', 2)); B.set(px + 1, y, at('BARK', 1)); }
  }
  for (let x = 3; x < w - 3; x++) { const arch = Math.sin((x / (w - 1)) * PI) * 3; B.set(x, by - 15 - arch, at('DEAD', 1)); }
  return fin(B, w >> 1);
}

// ---------------------------------------------------------------- natural rock
/**
 * Rock face shading: irregular ledges (a lit, mossy lip over a dark shadow line), vertical joints,
 * blotchy weathering and damp streaks. light: -1..1 overall brightness bias for the face.
 */
function makeRock(seed, H) {
  const ledges = [];
  for (let y = 6 + hash(1, 2, seed) * 8; y < H; y += 9 + hash(y | 0, 3, seed) * 16) ledges.push({ y, amp: 3 + hash(y | 0, 4, seed) * 7, sc: 18 + hash(y | 0, 5, seed) * 30, k: ledges.length });
  return (x, y, d, light) => {
    let v = 0.5 + light * 0.25 + (vnoise(x, y, seed, 5) - 0.5) * 0.24 + (vnoise(x * 0.5, y * 0.25, seed + 1, 9) - 0.5) * 0.3 - d * 0.0012;
    let moss = 0;
    for (const L of ledges) {
      const ly = L.y + (vnoise(x, L.k, seed + 2, L.sc) - 0.5) * L.amp * 2, dy = y - ly;
      if (dy > -0.5 && dy < 1.5 && vnoise(x, L.k, seed + 3, 11) > 0.25) { v -= 0.32; break; }      // shadow under the ledge
      if (dy > -3.5 && dy <= -0.5) { v += 0.12; if (vnoise(x, y + L.k * 7, seed + 4, 4) > 0.45) moss = 1; break; }   // lit lip, mossy
    }
    if (vnoise(x * 1.3, y * 0.2, seed + 5, 9) > 0.88) v -= 0.22;                            // vertical joints
    if (vnoise(x * 3, y * 0.05, seed + 6, 4) > 0.9) v -= 0.1;                                // damp streaks
    if (vnoise(x, y, seed + 7, 7) > 0.74 && d > 8) moss = 1;                                 // lichen and moss patches
    v = clamp(v, 0.02, 0.97);
    return moss ? lv('MOSS', clamp(v + 0.05, 0, 0.99)) : lv(vnoise(x, y, seed + 8, 13) > 0.62 ? 'GREY' : 'ROCK', v);
  };
}

// ---------------------------------------------------------------- waterfall cliff (background)
/** A rocky outcrop with a notch the stream pours over; drawn on the back layer's palette. */
export function buildFallCliff(size, seed) {
  const r = mulberry32(seed), W = Math.round(170 + size * 70), H = Math.round(120 + size * 70), B = new IBuf(W, H), by = H - 1, cx = W / 2;
  const fallW = 6 + size * 5, notchY = Math.round(H * 0.12);
  // an uneven, stepped silhouette (higher on one side), never a smooth dome
  const tilt = hash(seed, 9, 1) < 0.5 ? -1 : 1;
  const top = (x) => {
    const u = (x - cx) / (W / 2);
    // a broken plateau with steep, stepped flanks
    const edge = 0.5 + vnoise(0, 0, seed, 3) * 0.15, au = Math.abs(u);
    let y = notchY + u * tilt * H * 0.08 + vnoise(x, 0, seed, 19) * 14 + vnoise(x, 0, seed + 1, 6) * 5;
    if (au > edge) y += Math.pow((au - edge) / (1 - edge), 0.8) * H * 0.78 + Math.floor(vnoise(x, 0, seed + 2, 13) * 3) * 7;
    if (Math.abs(x - cx) < fallW + 2) y = Math.min(y, notchY + 10);
    return y;
  };
  const rock = makeRock(seed, H);
  for (let x = 0; x < W; x++) {
    const ty = Math.round(top(x));
    for (let y = ty; y <= by; y++) {
      const u = (x - cx) / (W / 2), d = y - ty;
      // the sides bulge in and out: some rows recede (skip) to form irregular buttresses
      if (Math.abs(u) > 0.75 && vnoise(x, y, seed + 11, 14) > 0.7 - (1 - Math.abs(u)) * 1.2) continue;
      B.set(x, y, d < 2 + vnoise(x, 0, seed + 6, 6) * 4 ? lv('MOSS', clamp(0.6 - d * 0.08, 0, 0.99)) : rock(x, y, d, -u * 0.5));
    }
  }
  const lipY = Math.round(top(cx)) + 1;
  // shrubs and young conifers crowning the outcrop, ferns on ledges
  for (let i = 0; i < 9; i++) {
    const x = 8 + r() * (W - 16); if (Math.abs(x - cx) < fallW + 8) continue;
    const ty = top(x);
    if (r() < 0.45) { const t = buildTree(r() < 0.5 ? 'firYoung' : 'sapling', 20 + r() * 26, seed + i * 7, 3); blit(B, t, Math.round(x - t.ax), Math.round(ty - t.h + 3)); }
    else cluster(B, r, x, ty - 2, 6 + r() * 8, 3 + r() * 3, r() < 0.5 ? 'LEAFE' : 'LEAFY', { d: 3, seed: seed + i, bias: 0.05, flat: 0.5 });
  }
  for (let i = 0; i < 7; i++) strand(B, Math.round(8 + r() * (W - 16)), Math.round(H * 0.3 + r() * H * 0.4), 4 + Math.round(r() * 9), 'LEAFE');
  // the channel the water falls down is darkened (wet rock behind the fall)
  for (let y = lipY; y <= by; y++) for (let x = Math.round(cx - fallW - 1); x <= Math.round(cx + fallW + 1); x++) if (B.get(x, y)) B.set(x, y, at('ROCK', 0));
  return { ...fin(B, Math.round(cx)), fall: { x0: Math.round(cx - fallW), x1: Math.round(cx + fallW), y0: lipY, y1: by } };
}

// ---------------------------------------------------------------- the rock wall and the cave
/**
 * The end of the world on the right side (mirrored for the left): a towering cliff whose inner face
 * holds a cave mouth at ground level. h = sprite height (the cliff top stays inside the screen).
 */
export function buildCliffEnd(h, seed) {
  const r = mulberry32(seed), W = 420, B = new IBuf(W, h), by = h - 1;
  const caveX = 118, caveW = 46, caveH = 72;
  const top = (x) => {
    const rise = clamp(x / 150, 0, 1), base = by - 30 - (by - 52) * Math.pow(rise, 0.7);
    return base + vnoise(x, 0, seed, 23) * 26 * rise + vnoise(x, 0, seed + 1, 6) * 6 * rise;
  };
  const rock = makeRock(seed, h);
  // the inner face juts in and out in buttresses and overhangs rather than one straight slope
  const faceX = (y) => 4 + vnoise(0, y, seed + 3, 26) * 34 + vnoise(0, y, seed + 13, 7) * 8;
  for (let x = 0; x < W; x++) {
    const ty = Math.round(top(x));
    for (let y = ty; y <= by; y++) {
      if (x < faceX(y) && y < by - 14) continue;
      const d = y - ty, lit = clamp(1 - (x - faceX(y)) / 46, 0, 1);
      B.set(x, y, d < 2 + vnoise(x, 0, seed + 6, 7) * 5 ? lv('MOSS', clamp(0.55 + lit * 0.3 - d * 0.05, 0, 0.99)) : rock(x, y, d, lit * 1.1 - 0.35));
    }
  }
  // the cave mouth: an uneven arch, darkness inside, a rim of shadowed rock, teeth of stone above
  const archY = (x) => { const u = (x - caveX) / caveW; return by - caveH * Math.sqrt(Math.max(0, 1 - u * u)) * (0.92 + 0.12 * vnoise(x, 0, seed + 12, 6)); };
  for (let x = Math.floor(caveX - caveW - 4); x <= caveX + caveW + 4; x++) {
    const ay = archY(x);
    for (let y = Math.floor(ay) - 3; y <= by; y++) {
      if (!B.get(x, y)) continue;
      const inside = Math.abs(x - caveX) < caveW && y >= ay;
      if (inside) { const dd = Math.min(y - ay, caveW - Math.abs(x - caveX)); B.set(x, y, dd < 2 ? at('ROCK', 0) : at('HEART', 0)); }
      else if (y >= ay - 3) B.set(x, y, at('ROCK', 0));
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = caveX - caveW + 8 + i * ((caveW * 2 - 16) / 8) + (r() - 0.5) * 3, ay = archY(x), L = 3 + Math.round(r() * 7);
    for (let k = 0; k < L; k++) { const w = Math.max(0, Math.round((1 - k / L) * 1.6)); for (let o = -w; o <= w; o++) B.set(x + o, ay + k, lv('ROCK', clamp(0.4 - k * 0.03, 0, 0.99))); }
  }
  // rubble and boulders at the mouth
  for (let i = 0; i < 7; i++) {
    const bx = caveX + (r() - 0.5) * caveW * 2.6, br = 2 + r() * 5;
    if (Math.abs(bx - caveX) < caveW * 0.5) continue;
    for (let y = -br; y <= 0; y++) for (let x = -br * 1.4; x <= br * 1.4; x++) if ((x * x) / (br * br * 2) + (y * y) / (br * br) <= 1) B.set(bx + x, by + y, lv('ROCK', clamp(0.55 - y / br * -0.3 - x / br * 0.08, 0, 0.99)));
  }
  // vines and roots hanging over the face, ferns at the foot, young trees on the clifftop
  for (let i = 0; i < 26; i++) { const x = 10 + r() * (W - 20), ty = top(x); strand(B, Math.round(x), Math.round(ty + 2), 6 + Math.round(r() * 26), r() < 0.5 ? 'LEAFE' : 'MOSS'); }
  for (let i = 0; i < 10; i++) {
    const x = 60 + r() * (W - 70), ty = top(x);
    if (r() < 0.55) { const t = buildTree(r() < 0.6 ? 'firYoung' : 'sapling', 18 + r() * 22, seed + i * 11, 3); if (ty - t.h + 3 > 2) blit(B, t, Math.round(x - t.ax), Math.round(ty - t.h + 3)); }
    else cluster(B, r, x, ty - 1, 6 + r() * 9, 3 + r() * 3, 'LEAFE', { d: 3, seed: seed + i, bias: 0, flat: 0.55 });
  }
  baseTufts(B, 0, W - 1, by, seed, 0.35);
  return fin(B, 0, [{ t: 'cave', x: caveX, y: by - caveH * 0.45, w: caveW, h: caveH }]);
}

export function buildLandmark(kind, v, seed) {
  switch (kind) {
    case 'cabin': return cabin(seed);
    case 'stones': return stones(seed);
    case 'shrine': return shrine(seed);
    case 'cart': return cart(seed);
    case 'statue': return statue(seed);
    case 'well': return well(seed);
    case 'waystone': return waystone(seed);
    case 'bigLog': return bigLog(seed);
    case 'fungi': return fungi(seed);
  }
  return shrine(seed);
}
/** Half-widths used to keep trees and props from crowding a landmark. */
export { LANDMARK_HALF } from "../../world/ForestGenerator.js";
