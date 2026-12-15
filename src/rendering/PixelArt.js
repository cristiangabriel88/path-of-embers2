// Procedural pixel-art toolkit + character sprites (fox, humans, shadows, animals) + bitmap font.
import { mulberry32 } from '../core/util.js';

export const cv = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
};
export const cx = (c) => c.getContext('2d');
export const px = (g, col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };

export function disc(g, col, cx0, cy0, r) {
  g.fillStyle = col;
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) {
    for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) if (x * x + y * y <= r * r + 0.3) g.fillRect(Math.round(cx0 + x), Math.round(cy0 + y), 1, 1);
  }
}
export function ellipse(g, col, cx0, cy0, rx, ry) {
  g.fillStyle = col;
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.05) g.fillRect(Math.round(cx0 + x), Math.round(cy0 + y), 1, 1);
  }
}
export function line(g, col, x0, y0, x1, y1, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  g.fillStyle = col;
  for (let n = 0; n < 400; n++) {
    g.fillRect(x0, y0, w, w);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
export function flipX(c) {
  const o = cv(c.width, c.height), g = cx(o);
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0);
  return o;
}
export function flipY(c) {
  const o = cv(c.width, c.height), g = cx(o);
  g.translate(0, c.height); g.scale(1, -1); g.drawImage(c, 0, 0);
  return o;
}
/** Recolour edge pixels (pixels with an empty neighbour in dir) to give silhouettes a rim light. */
export function rim(c, col, dir = 1) {
  const g = cx(c), w = c.width, h = c.height;
  const d = g.getImageData(0, 0, w, h), a = d.data;
  const out = new Uint8ClampedArray(a);
  const [r, gg, b] = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (a[i + 3] < 128) continue;
    const nx = x + dir, ni = (y * w + nx) * 4;
    const edge = nx < 0 || nx >= w || a[ni + 3] < 128;
    const ty = y - 1, ti = (ty * w + x) * 4;
    const top = ty < 0 || a[ti + 3] < 128;
    if (edge || top) { out[i] = r; out[i + 1] = gg; out[i + 2] = b; }
  }
  d.data.set(out); g.putImageData(d, 0, 0);
  return c;
}
export const rng = (seed) => mulberry32(seed);

// ------------------------------------------------------------------ bitmap font (3x5)
const GLYPHS = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  '.': '000000000000010', ',': '000000000010100', '-': '000000111000000', ':': '000010000010000', '/': '001001010100100', '!': '010010010000010',
  '?': '110001010000010', '+': '000010111010000', "'": '010010000000000', '%': '101001010100101', '<': '001010100010001', '>': '100010001010100', ' ': '000000000000000',
};
export function textWidth(s, scale = 1) { return s.length * 4 * scale - scale; }
export function drawText(g, s, x, y, scale = 1, col = '#fff', shadow = null) {
  s = String(s).toUpperCase();
  const pass = (ox, oy, c) => {
    g.fillStyle = c;
    for (let i = 0; i < s.length; i++) {
      const gl = GLYPHS[s[i]] || GLYPHS['?'];
      for (let k = 0; k < 15; k++) if (gl[k] === '1') g.fillRect(x + ox + (i * 4 + (k % 3)) * scale, y + oy + Math.floor(k / 3) * scale, scale, scale);
    }
  };
  if (shadow) pass(scale, scale, shadow);
  pass(0, 0, col);
}
export function drawTextC(g, s, cxp, y, scale, col, shadow) { drawText(g, s, Math.round(cxp - textWidth(s, scale) / 2), y, scale, col, shadow); }

// ------------------------------------------------------------------ FOX
const FOX = { body: '#d8601f', hi: '#f08a3a', lo: '#a8431a', belly: '#f2b878', white: '#fbf1dc', dark: '#3a2118', ear: '#2a1810', pink: '#e8a090', eye: '#1a0e0a', tail: '#e06a24', tailHi: '#f59a48', tailLo: '#b04a1c' };

function foxTail(g, p, bx, by, pts) {
  // bushy tail drawn as overlapping discs along a curve; returns tip
  let tip = { x: bx, y: by };
  const n = 14;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const [x, y] = pts(u);
      const r = (1.6 + 2.9 * Math.sin(Math.PI * (0.12 + 0.72 * u))) * (pass === 0 ? 1 : pass === 1 ? 0.72 : 0.4);
      const col = pass === 0 ? FOX.tailLo : pass === 1 ? FOX.tail : FOX.tailHi;
      disc(g, col, x, y, r);
      if (pass === 0 && i === n) tip = { x, y };
    }
  }
  const [tx, ty] = pts(1);
  disc(g, FOX.white, tx, ty, 1.5); // pale glowing tip
  px(g, '#fff6c8', tx, ty, 1, 1);
  return { x: tx, y: ty };
}

/** Two-segment limb (thigh + shin) with a dark foot/hoof. */
export function limb(g, col, hx, hy, fx, fy, knee, w1, w2, hoof, hoofH = 2) {
  const kx = Math.round((hx + fx) / 2 + knee), ky = Math.round((hy + fy) / 2);
  line(g, col, hx, hy, kx, ky, w1);
  line(g, col, kx, ky, fx, fy - 1, w2);
  if (hoof) px(g, hoof, fx - (w2 > 1 ? 0 : 0), fy - hoofH, Math.max(2, w2), hoofH);
}
function foxLeg(g, hx, hipY, a, stride, lift, col, hind) {
  const fx = hx + Math.round(Math.sin(a) * stride);
  const fy = 25 - Math.round(Math.max(0, Math.cos(a)) * lift);
  limb(g, col, hx, hipY, fx, fy, hind ? -1.6 : 1.2, 2, 2, FOX.dark, 2);
}

export function drawFox(g, p) {
  const bob = p.bob || 0;
  const sit = !!p.sit, lay = !!p.lay;
  const ts = p.tailT || 0;
  let tip;
  if (lay) {
    tip = foxTail(g, p, 12, 21, (u) => [10 - u * 11 + 2, 21 + Math.sin(u * 3) * 1.5]);
    ellipse(g, FOX.lo, 22, 21, 9, 3.6); ellipse(g, FOX.body, 22, 20, 9, 3.2); ellipse(g, FOX.belly, 22, 22, 7, 1.2);
    ellipse(g, FOX.body, 31, 21, 4, 3); px(g, FOX.dark, 35, 22, 2, 1);
    px(g, FOX.eye, 32, 20, 2, 1);
    px(g, FOX.ear, 29, 17, 2, 2); px(g, FOX.ear, 32, 17, 2, 2);
    px(g, FOX.dark, 16, 24, 2, 1); px(g, FOX.dark, 24, 24, 2, 1);
    return tip;
  }
  if (sit) {
    tip = foxTail(g, p, 9, 23, (u) => [10 + u * 17, 24 - Math.sin(u * Math.PI) * 3 + Math.sin(ts + u * 4) * (u > 0.7 ? 1.2 : 0)]);
    ellipse(g, FOX.lo, 15, 21, 6, 4.5); ellipse(g, FOX.body, 15, 20, 6, 4.5); ellipse(g, FOX.hi, 14, 18, 3, 2);
    ellipse(g, FOX.body, 20, 15 + bob, 4.2, 6.5); ellipse(g, FOX.white, 23, 16 + bob, 1.8, 4.5);
    px(g, FOX.body, 21, 19, 2, 5); px(g, FOX.dark, 21, 23, 2, 2); px(g, FOX.dark, 25, 24, 2, 1);
    px(g, FOX.dark, 11, 24, 6, 1);
    const hy = 8 + bob;
    ellipse(g, FOX.body, 22, hy, 4.4, 3.8); ellipse(g, FOX.hi, 21, hy - 2, 2.4, 1.2);
    ellipse(g, FOX.white, 24, hy + 2, 2.5, 1.4);
    px(g, FOX.body, 26, hy, 4, 3); px(g, FOX.white, 26, hy + 2, 4, 1); px(g, FOX.dark, 30, hy, 1, 2);
    px(g, FOX.eye, 25, hy - 2, 1, 2);
    px(g, FOX.ear, 18, hy - 7, 2, 4); px(g, FOX.ear, 20, hy - 8, 2, 5); px(g, FOX.pink, 20, hy - 6, 1, 2);
    px(g, FOX.ear, 23, hy - 8, 2, 5); px(g, FOX.pink, 23, hy - 6, 1, 2);
    return tip;
  }
  // standing / walking / running
  const st = p.stretch || 0;
  const wave = p.tailWave || 0;
  tip = foxTail(g, p, 11, 15 + bob, (u) => [11 - u * 9 - st * 2, 15 + bob - Math.sin(u * Math.PI * 0.95) * (7 + (p.tailUp || 0)) + Math.sin(wave + u * 3) * 1.4 * u + u * 2 + st * u * 3]);
  const bx = 19 + st, by = 15.5 + bob, hipY = Math.round(by + 2);
  const L = p.leg || { ph: 0, stride: 0, lift: 0, gallop: false };
  const ph = L.ph;
  // order: hindNear, hindFar, frontNear, frontFar
  const A = L.gallop ? [ph, ph + 0.45, ph + 2.55, ph + 3.0] : [ph, ph + Math.PI, ph + Math.PI, ph];
  foxLeg(g, 12 + st, hipY, A[1], L.stride, L.lift, FOX.lo, true);
  foxLeg(g, 24 + st, hipY, A[3], L.stride, L.lift, FOX.lo, false);
  ellipse(g, FOX.lo, bx, by + 1, 8.5 + st, 4.5); ellipse(g, FOX.body, bx, by, 8.5 + st, 4.2);
  ellipse(g, FOX.hi, bx - 1, by - 2, 5.5 + st, 1.6); ellipse(g, FOX.belly, bx + 1, by + 3, 6 + st, 1.1);
  ellipse(g, FOX.white, bx + 7 + st, by + 1.5, 2, 3);
  foxLeg(g, 15 + st, hipY, A[0], L.stride, L.lift, FOX.body, true);
  foxLeg(g, 26 + st, hipY, A[2], L.stride, L.lift, FOX.body, false);
  const hd = (p.headDip || 0), hx = 27 + st * 2, hy = 10 + bob + hd;
  ellipse(g, FOX.body, hx, hy, 4.6, 4); ellipse(g, FOX.hi, hx - 1, hy - 2, 2.6, 1.2);
  ellipse(g, FOX.white, hx + 1, hy + 2.5, 3.2, 1.4);
  px(g, FOX.body, hx + 3, hy - 1, 4, 3); px(g, FOX.white, hx + 3, hy + 1, 4, 1.5); px(g, FOX.dark, hx + 7, hy - 1, 1, 2);
  if (p.hurt) { px(g, FOX.eye, hx + 1, hy - 2, 2, 1); px(g, FOX.eye, hx + 1, hy - 1, 1, 1); } else px(g, FOX.eye, hx + 1, hy - 2, 1, 2);
  const ex = p.earBack ? -1 : 0;
  px(g, FOX.ear, hx - 3 + ex, hy - 8, 2, 5); px(g, FOX.pink, hx - 3 + ex, hy - 6, 1, 2);
  px(g, FOX.ear, hx + ex, hy - 9, 2, 6); px(g, FOX.pink, hx + ex, hy - 7, 1, 2);
  return tip;
}

function foxPose(state, f, n) {
  const ph = (f / n) * Math.PI * 2;
  switch (state) {
    case 'idle': return { bob: f % 2 === 0 ? 0 : -0.6, headDip: f % 2, tailWave: f * 2 };
    case 'walk': return { bob: -Math.abs(Math.sin(ph)) * 0.9, tailWave: ph, leg: { ph, stride: 3.4, lift: 2.6 } };
    case 'run': return { stretch: 1, bob: -(0.5 + 0.5 * Math.sin(ph * 2 + 0.6)) * 1.7, tailWave: ph * 2, tailUp: -2, earBack: true, headDip: 1, leg: { ph, stride: 6.8, lift: 5.6, gallop: true } };
    case 'sit': return { sit: true, bob: f % 2 ? -0.5 : 0, tailT: f * 1.5 };
    case 'throw': return f === 0 ? { bob: 1, headDip: 2, tailUp: 4 } : { bob: -1, headDip: -1, tailUp: 6, stretch: 1 };
    case 'hurt': return { bob: 2, headDip: 3, hurt: true, earBack: true, tailUp: -3 };
    case 'collect': return { bob: f ? -0.5 : 0, headDip: 2, tailUp: 5 + f, tailWave: f * 3 };
    case 'faint': return { lay: true };
  }
  return {};
}

export function buildFox() {
  const defs = { idle: 2, walk: 8, run: 8, sit: 2, throw: 2, hurt: 1, collect: 2, faint: 1 };
  const out = {};
  for (const [st, n] of Object.entries(defs)) {
    out[st] = [];
    for (let f = 0; f < n; f++) {
      const c = cv(44, 28), g = cx(c);
      const tip = drawFox(g, foxPose(st, f, n));
      out[st].push({ r: c, l: flipX(c), tip: { x: tip.x, y: tip.y }, w: 44 });
    }
  }
  return out;
}

// ------------------------------------------------------------------ HUMANS (citizens / hollows)
// ------------------------------------------------------------------ HUMANS
// Skeletal figures: hips, knees, ankles, shoulders, elbows and hands are posed with joint angles and the
// figure is painted limb by limb (far side darker), then outlined. A pose's lowest ankle is planted on
// the ground, so the walk's bob and the stance foot come out of the leg angles naturally.
// Frame: 24 x 30, facing right, soles on row 29, body centre x = 12. About 26 px tall.
export const HUMAN = { w: 24, h: 30, ax: 12, head: 6, chest: 13 };
const SKIN = [['#e8b98f', '#c48f68'], ['#c98e62', '#9e6a44'], ['#8d5a3b', '#6a4029'], ['#f0c9a4', '#cfa07a']];
const HAIR = ['#3a2618', '#6a4426', '#1c1612', '#a87a4a', '#b8b0a2', '#7a3a22'];
// tunic [base, dark, light], trousers, boots
const OUTFIT = [
  [['#6a5a9a', '#4a3e72', '#9a86c8'], '#3e3a4a', '#2a1d16'], [['#9a6a3a', '#6e4826', '#c8905a'], '#4a4036', '#2a1d16'],
  [['#4f8a62', '#35603f', '#7ab88a'], '#4a3a2c', '#241a12'], [['#a04848', '#6e2e2e', '#d07a70'], '#3a3434', '#2a1d16'],
  [['#5a7a96', '#3e566e', '#88a8c4'], '#4c4232', '#241a12'], [['#8a7a4a', '#625632', '#b8a670'], '#3c3a40', '#2a1d16'],
  [['#7a4a6e', '#56324c', '#a8709a'], '#40382e', '#241a12'], [['#b08a5a', '#86643c', '#d8b484'], '#46403a', '#2a1d16'],
];
const HOLLOW_LOOK = { skin: ['#8a8c96', '#6a6c78'], hair: '#3c3e48', tunic: ['#51535e', '#3a3c46', '#6a6c78'], legs: '#2e3038', boots: '#1e1f26' };

const dir = (a) => [Math.sin(a), Math.cos(a)];   // angle 0 = straight down, +pi/2 = forward
function seg(g, col, x0, y0, x1, y1, w) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  g.fillStyle = col;
  for (let i = 0; i <= n; i++) { const t = i / n; g.fillRect(Math.round(x0 + (x1 - x0) * t - (w - 1) / 2), Math.round(y0 + (y1 - y0) * t - (w - 1) / 2), w, w); }
}
function outline(c, col) {
  const g = cx(c), w = c.width, h = c.height, img = g.getImageData(0, 0, w, h), d = img.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 40;
  const add = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) add.push(x, y);
  g.fillStyle = col;
  for (let i = 0; i < add.length; i += 2) g.fillRect(add[i], add[i + 1], 1, 1);
}

/**
 * p: { legs:[[thigh, knee],[thigh, knee]] (near, far), arms:[[upper, elbow],[upper, elbow]] (near, far),
 *      lean, headTilt, crouch, tool, draw, slack }
 */
export function drawHuman(g, p, look, hollow) {
  const L1 = 5.5, L2 = 5.5, U1 = 3.8, U2 = 3.6, TORSO = 7.5;
  const hip0 = [12 - (p.lean || 0) * 2, 17];
  // leg chains and grounding
  const leg = (th, kn) => { const [ax, ay] = dir(th), k = [hip0[0] + ax * L1, hip0[1] + ay * L1]; const [bx, by] = dir(th - kn); return [k, [k[0] + bx * L2, k[1] + by * L2]]; };
  const legs = p.legs.map(([t, k]) => leg(t, k));
  const drop = 28 - Math.max(legs[0][1][1], legs[1][1][1]);
  const sh = (pt) => [pt[0], pt[1] + drop];
  const hip = sh(hip0);
  const lean = p.lean || 0, [lx, ly] = dir(Math.PI - lean);
  const neck = [hip[0] + lx * TORSO, hip[1] + ly * TORSO];
  const shoulder = [neck[0] - 0.5, neck[1] + 1];
  const skin = look.skin, tun = look.tunic;
  const dk = (c) => c; // far limbs use the palette's dark tones below
  const drawLeg = (i, far) => {
    const [k, a] = legs[i].map(sh);
    const col = far ? shade(look.legs, -0.28) : look.legs, boot = far ? shade(look.boots, -0.2) : look.boots;
    seg(g, col, hip[0], hip[1], k[0], k[1], 2);
    seg(g, col, k[0], k[1], a[0], a[1], 2);
    // boot: ankle down to the sole, toe forward
    const ax = Math.round(a[0]), ay = Math.round(a[1]);
    g.fillStyle = boot; g.fillRect(ax - 1, ay - 1, 2, 2); g.fillRect(ax - 1, ay + 1 - 0, 4, 1);
  };
  const arm = (i) => {
    const [ua, eb] = p.arms[i], [ax, ay] = dir(ua), e = [shoulder[0] + ax * U1, shoulder[1] + ay * U1];
    const [bx, by] = dir(ua + eb); return [e, [e[0] + bx * U2, e[1] + by * U2]];
  };
  const drawArm = (i, far) => {
    const [e, h] = arm(i);
    // sleeves a shade darker than the tunic so the arm reads in front of the body
    const sl = far ? shade(tun[1], -0.3) : tun[1];
    seg(g, sl, shoulder[0], shoulder[1], e[0], e[1], 2);
    seg(g, sl, e[0], e[1], h[0], h[1], 2);
    if (!far) { g.fillStyle = shade(tun[0], 0.05); g.fillRect(Math.round(shoulder[0]), Math.round(shoulder[1]) - 1, 2, 1); }
    g.fillStyle = far ? skin[1] : skin[0]; g.fillRect(Math.round(h[0]) - 0.5 | 0, Math.round(h[1]) | 0, 2, 2);
    return h;
  };
  // ---- back: slung bow and quiver
  if (!hollow && p.tool !== 'bow') {
    seg(g, '#7a5832', neck[0] - 3, neck[1] + 1, neck[0] + 2, hip[1] + 1, 1);
    g.fillStyle = '#5a3d24'; g.fillRect(Math.round(neck[0] - 4), Math.round(neck[1] + 1), 2, 6);
    g.fillStyle = '#d8c090'; g.fillRect(Math.round(neck[0] - 4), Math.round(neck[1]), 1, 1); g.fillRect(Math.round(neck[0] - 3), Math.round(neck[1] - 1), 1, 2);
  }
  // ---- far limbs
  drawLeg(1, true);
  const farHand = drawArm(1, true);
  // ---- torso: shoulders taper to the waist, tunic flares over the hips
  const top = Math.round(neck[1]), bot = Math.round(hip[1] + 3);
  for (let y = top; y <= bot; y++) {
    const t = (y - neck[1]) / (hip[1] - neck[1]);
    const cx0 = neck[0] + (hip[0] - neck[0]) * Math.min(1, t);
    const hw = t < 0.15 ? 1.8 : t < 0.75 ? 2.3 - (t - 0.15) * 0.6 : t <= 1 ? 2 : 2 + (t - 1) * 2.6;
    const x0 = Math.round(cx0 - hw), x1 = Math.round(cx0 + hw);
    g.fillStyle = tun[0]; g.fillRect(x0, y, x1 - x0 + 1, 1);
    g.fillStyle = tun[1]; g.fillRect(x0, y, 1, 1);
    if (t > 0.1 && t < 0.95) { g.fillStyle = tun[2]; g.fillRect(x1, y, 1, 1); }
  }
  const beltY = Math.round(hip[1] - 1);
  g.fillStyle = hollow ? '#2a2c34' : '#4a3020';
  const bc = Math.round(hip[0] + (neck[0] - hip[0]) * 0.1);
  g.fillRect(bc - 2, beltY, 5, 1);
  if (!hollow) { g.fillStyle = '#c8a060'; g.fillRect(bc + 1, beltY, 1, 1); }
  // ---- head
  const tilt = p.headTilt || 0;
  const hc = [neck[0] + 1 + tilt, neck[1] - 3 + Math.abs(tilt) * 0.5];
  const hx = Math.round(hc[0]), hy = Math.round(hc[1]);
  g.fillStyle = skin[1]; g.fillRect(Math.round(neck[0]), Math.round(neck[1]) - 1, 2, 1); // neck
  const hair = look.hair, style = look.style;
  // round head: hair cap over the crown and back, face toward the front, one eye, a small nose
  if (style === 2) disc(g, tun[1], hx - 0.3, hy - 0.2, 2.8);                 // hood
  else disc(g, hair, hx - 0.4, hy - 0.5, 2.4);
  g.fillStyle = skin[0];                                                     // rounded face, no pointy tip
  g.fillRect(hx - 1, hy - 1, 3, 1); g.fillRect(hx - 1, hy, 4, 2); g.fillRect(hx - 1, hy + 2, 3, 1);
  g.fillStyle = skin[1]; g.fillRect(hx - 1, hy + 2, 3, 1);                   // jaw / chin shadow
  if (style !== 2) { g.fillStyle = hair; g.fillRect(hx - 1, hy - 2, 3, 1); g.fillRect(hx - 2, hy - 1, 1, 2); }
  else { g.fillStyle = shade(tun[1], -0.2); g.fillRect(hx - 2, hy - 1, 1, 3); }
  if (style === 1) { g.fillStyle = hair; g.fillRect(hx - 3, hy, 2, 4); }    // long hair
  if (style === 3) disc(g, hair, hx - 2.6, hy - 1.8, 1.1);                  // bun
  if (style === 4) { g.fillStyle = hair; g.fillRect(hx, hy + 2, 3, 1); g.fillRect(hx + 1, hy + 3, 1, 1); } // beard
  if (hollow) { g.fillStyle = '#121216'; g.fillRect(hx + 1, hy, 1, 1); g.fillRect(hx, hy + 1, 2, 1); }
  else { g.fillStyle = '#20140e'; g.fillRect(hx + 1, hy, 1, 1); }
  // ---- near limbs on top
  drawLeg(0, false);
  const hand = drawArm(0, false);
  // ---- tools
  if (p.tool === 'hammer') {
    const [ua, eb] = p.arms[0], [fx, fy] = dir(ua + eb), [nx, ny] = [fy, -fx];
    const tip = [hand[0] + fx * 3, hand[1] + fy * 3];
    seg(g, '#6a4a2a', hand[0], hand[1], tip[0], tip[1], 1);
    seg(g, '#8a8a92', tip[0] - nx * 2, tip[1] - ny * 2, tip[0] + nx * 1.5, tip[1] + ny * 1.5, 2);
  } else if (p.tool === 'bow') {
    const bx = Math.round(hand[0]) + 1, by = Math.round(hand[1]);
    for (let i = 0; i <= 10; i++) { const yy = by - 5 + i, xx = bx + Math.round(Math.sin((i / 10) * Math.PI) * 2); g.fillStyle = '#7a5832'; g.fillRect(xx, yy, 1, 1); }
    const sx = Math.round(farHand[0]);
    seg(g, '#e8dcc0', bx, by - 5, sx, by, 1); seg(g, '#e8dcc0', sx, by, bx, by + 5, 1);
    if (p.draw) { seg(g, '#b0905a', sx, by, bx + 3, by, 1); g.fillStyle = '#ffd070'; g.fillRect(bx + 3, by, 1, 1); }
  }
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Joint angles for each animation frame. */
function humanPose(kind, f, n, hollow) {
  const ph = (f / n) * Math.PI * 2, s = Math.sin, c = Math.cos;
  const gait = (amp, fwd, kneeLift, kneeBase, armAmp, elbow, lean) => ({
    legs: [[fwd + amp * s(ph), kneeBase + kneeLift * Math.max(0, c(ph))], [fwd + amp * s(ph + Math.PI), kneeBase + kneeLift * Math.max(0, c(ph + Math.PI))]],
    arms: [[-armAmp * s(ph) + lean * 0.5, elbow], [armAmp * s(ph) + lean * 0.5, elbow]], lean,
  });
  if (hollow) {
    if (kind === 'walk') return { ...gait(0.26, 0.04, 0.55, 0.12, 0.12, 0.15, 0.32), headTilt: 1 };
    return { legs: [[0.06, 0.18], [-0.08, 0.14]], arms: [[0.18 + 0.05 * s(ph), 0.1], [0.1, 0.1]], lean: 0.3 + 0.03 * s(ph), headTilt: 1 };
  }
  switch (kind) {
    case 'idle': return { legs: [[0.05, 0.05], [-0.07, 0.03]], arms: [[0.06 + 0.03 * s(ph), 0.12], [-0.04, 0.12]], lean: 0.02 * s(ph) };
    case 'walk': return gait(0.42, 0.02, 0.85, 0.08, 0.38, 0.3, 0.05);
    case 'run': return gait(0.72, 0.12, 1.4, 0.2, 0.75, 1.5, 0.2);
    case 'build': {
      const up = [2.6, 2.9, 1.2, 0.7][f];
      return { legs: [[0.25, 0.5], [-0.15, 0.35]], arms: [[up, f < 2 ? 0.9 : 0.2], [0.5, 0.6]], lean: f >= 2 ? 0.25 : 0.1, tool: 'hammer' };
    }
    case 'aim': return { legs: [[0.3, 0.1], [-0.28, 0.08]], arms: [[1.57, 0], [1.4, f ? 1.9 : 1.2]], lean: -0.04, tool: 'bow', draw: f ? 1 : 0 };
    case 'shoot': return { legs: [[0.3, 0.1], [-0.28, 0.08]], arms: [[1.57, 0], [1.2, 0.6]], lean: -0.08, tool: 'bow', draw: 0 };
    case 'hurt': return { legs: [[0.2, 0.6], [-0.2, 0.5]], arms: [[-0.3, 0.6], [-0.2, 0.5]], lean: -0.22, headTilt: -1 };
    case 'collapse': return { legs: [[1.3, 2.4], [0.9, 2.3]], arms: [[0.2, 0.1], [0.1, 0.1]], lean: 0.6, headTilt: 1 };
    case 'reach': return { legs: [[0.15, 0.15], [-0.1, 0.1]], arms: [[2.2, 0.3], [0.2, 0.2]], lean: 0.06 };
  }
  return humanPose('idle', 0, 1);
}

function humanFrame(kind, f, n, look, hollow) {
  const c = cv(HUMAN.w, HUMAN.h), g = cx(c);
  drawHuman(g, humanPose(kind, f, n, hollow), look, hollow);
  outline(c, hollow ? 'rgba(14,14,20,0.9)' : 'rgba(22,14,12,0.85)');
  return { r: c, l: flipX(c) };
}

export const HUMAN_VARIANTS = 8;
export function buildHumans() {
  const defs = { idle: 4, walk: 8, run: 8, build: 4, aim: 2, shoot: 1, hurt: 1, collapse: 1, reach: 1 };
  const out = { citizen: [], hollow: null };
  for (let v = 0; v < HUMAN_VARIANTS; v++) {
    const o = OUTFIT[v % OUTFIT.length];
    const look = { skin: SKIN[(v * 3 + 1) % SKIN.length], hair: HAIR[(v * 5) % HAIR.length], style: [0, 1, 4, 3, 2, 0, 1, 4][v], tunic: o[0], legs: o[1], boots: o[2] };
    const set = {};
    for (const [k, n] of Object.entries(defs)) set[k] = Array.from({ length: n }, (_, f) => humanFrame(k, f, n, look, false));
    out.citizen.push(set);
  }
  const H2 = { skin: HOLLOW_LOOK.skin, hair: HOLLOW_LOOK.hair, style: 1, tunic: HOLLOW_LOOK.tunic, legs: HOLLOW_LOOK.legs, boots: HOLLOW_LOOK.boots };
  out.hollow = { idle: [0, 1].map((f) => humanFrame('idle', f, 2, H2, true)), walk: Array.from({ length: 8 }, (_, f) => humanFrame('walk', f, 8, H2, true)) };
  return out;
}

// ------------------------------------------------------------------ SHADOW creatures
function drawShadow(g, p) {
  const r = mulberry32(p.seed);
  const J = () => (r() < 0.25 ? (r() < 0.5 ? -1 : 1) : 0);
  const cx0 = 14, lean = p.lean || 0;
  const body = '#0b0716', body2 = '#150e26';
  // wispy legs
  const sw = p.sw || 0;
  line(g, body, cx0 - 2, 24, cx0 - 2 + sw - 1, 33, 2); line(g, body, cx0 + 2, 24, cx0 + 2 - sw + 1, 33, 2);
  px(g, body, cx0 - 4 + sw, 33, 3, 1); px(g, body, cx0 + 1 - sw, 33, 3, 1);
  // torso rows
  for (let y = 11; y <= 26; y++) {
    const t = (y - 11) / 15;
    const hw = Math.round(4.6 - t * 1.2 + (t > 0.8 ? 1.5 : 0)) + J();
    const off = Math.round(lean * (1 - t));
    px(g, y % 3 === 0 ? body2 : body, cx0 - hw + off, y, hw * 2 + 1, 1);
  }
  // ragged hem
  for (let i = -5; i <= 5; i++) { const l = 2 + Math.floor(r() * 4); px(g, body, cx0 + i, 25, 1, l); }
  // arms
  const up = p.armsUp || 0;
  const hy = 12;
  const lx = cx0 - 5 + lean, rx = cx0 + 5 + lean;
  if (up) {
    line(g, body, lx, hy, lx + 5, hy - 4 + (p.swing || 0) * 2, 2); line(g, body, rx, hy, rx + 6, hy - 2 + (p.swing || 0) * 3, 2);
    px(g, body, lx + 5, hy - 6, 1, 3); px(g, body, rx + 6, hy - 4, 1, 3); px(g, body, rx + 7, hy - 3, 1, 3);
  } else {
    line(g, body, lx, hy, lx - 1 - sw, 25, 2); line(g, body, rx, hy, rx + 1 + sw, 26, 2);
    px(g, body, lx - 2 - sw, 26, 1, 3); px(g, body, lx - 1 - sw, 27, 1, 3); px(g, body, rx + 1 + sw, 27, 1, 3); px(g, body, rx + 2 + sw, 26, 1, 3);
  }
  // head (slightly too large, tilted)
  const hx = cx0 + lean + 1;
  disc(g, body, hx, 7, 4.3); px(g, body, hx - 3, 10, 6, 2);
  px(g, body2, hx - 2, 4, 3, 1);
  // tendrils from head
  for (let i = 0; i < 3; i++) px(g, body, hx - 5 - i, 4 + i + J(), 2, 1);
  // eyes position is returned; the pale pixels are painted here
  px(g, '#eaf6ff', hx, 7, 2, 1); px(g, '#eaf6ff', hx + 3, 7, 1, 1);
  return { ex: hx, ey: 7 };
}

export function buildShadows() {
  const out = { walk: [], attack: [], eyes: [] };
  for (let f = 0; f < 6; f++) {
    const c = cv(30, 38), g = cx(c); const ph = (f / 6) * Math.PI * 2;
    const e = drawShadow(g, { seed: 100 + f * 7, sw: Math.round(Math.sin(ph) * 3), lean: Math.round(Math.sin(ph) * 1) + 1 });
    rim(c, '#2e2352', 1);
    out.walk.push({ r: c, l: flipX(c), eye: e });
  }
  for (let f = 0; f < 3; f++) {
    const c = cv(34, 38), g = cx(c);
    const e = drawShadow(g, { seed: 300 + f * 5, armsUp: 1, swing: f - 1, lean: 2 });
    rim(c, '#2e2352', 1);
    out.attack.push({ r: c, l: flipX(c), eye: e });
  }
  return out;
}

// ------------------------------------------------------------------ ANIMALS
export function buildAnimals() {
  const out = { rabbit: {}, deer: {} };
  // rabbit 16x12
  const rab = (pose) => {
    const c = cv(16, 12), g = cx(c);
    const fur = '#9a8068', lo = '#6e5846', hi = '#b89c80', wh = '#f2ecdc';
    const ext = pose === 'hop';
    ellipse(g, lo, ext ? 7 : 6, 8, ext ? 5 : 4, 2.8); ellipse(g, fur, ext ? 7 : 6, 7, ext ? 5 : 4, 2.6); ellipse(g, hi, 6, 5.5, 3, 1);
    ellipse(g, fur, ext ? 12 : 10, ext ? 5 : 6, 2.4, 2.2);
    px(g, wh, ext ? 14 : 12, ext ? 5 : 6, 1, 1);
    px(g, '#241810', ext ? 13 : 11, ext ? 4 : 5, 1, 1);
    px(g, fur, ext ? 10 : 9, ext ? 0 : 1, 1, 4); px(g, '#d8a898', ext ? 10 : 9, ext ? 1 : 2, 1, 2); px(g, fur, ext ? 12 : 11, ext ? 1 : 2, 1, 3);
    px(g, wh, 1, 7, 2, 2); // tail
    px(g, lo, ext ? 2 : 5, 10, ext ? 4 : 3, 1); px(g, lo, ext ? 11 : 9, ext ? 8 : 10, ext ? 3 : 2, 1);
    return { r: c, l: flipX(c) };
  };
  out.rabbit.sit = [rab('sit')]; out.rabbit.hop = [rab('hop')];
  // deer 46x40: two-segment legs driven by a gait phase (calm walk / graceful gallop / graze)
  const deer = (mode, f, n) => {
    const c = cv(46, 40), g = cx(c);
    const fur = '#a8764a', lo = '#7a5232', hi = '#c8945c', wh = '#f0e4cc', dk = '#2a1c14';
    const ph = (f / n) * Math.PI * 2;
    const run = mode === 'run', graze = mode === 'graze';
    const stride = run ? 8.5 : 4.4, lift = run ? 7.5 : 3.8;
    const bob = mode === 'walk' ? -Math.abs(Math.sin(ph)) * 0.6 : run ? -(0.5 + 0.5 * Math.sin(ph * 2 + 0.5)) * 2.4 : 0;
    const GYd = 38, hipY = Math.round(21 + bob);
    const A = run ? [ph, ph + 0.5, ph + 2.7, ph + 3.2] : mode === 'walk' ? [ph, ph + Math.PI, ph + Math.PI / 2, ph + Math.PI * 1.5] : [0, 0, 0, 0];
    const dl = (hx, a, col, hind) => {
      const fx = hx + Math.round(Math.sin(a) * stride);
      const fy = GYd - Math.round(Math.max(0, Math.cos(a)) * lift);
      limb(g, col, hx, hipY, fx, fy, hind ? -2.4 : 1.4, 2, 1, dk, 2);
    };
    // far legs, body, near legs
    dl(14, A[1], lo, true); dl(29, A[3], lo, false);
    const bx = 21 + (run ? 1 : 0), by = 19 + bob;
    ellipse(g, lo, bx, by + 1, 11.5, 5.2); ellipse(g, fur, bx, by, 11.5, 5); ellipse(g, hi, bx - 1, by - 3, 8.5, 1.8); ellipse(g, wh, bx + 1, by + 4, 8.5, 1.1);
    for (const [sx, sy] of [[13, 16], [17, 19], [22, 15], [26, 18], [16, 14], [20, 20]]) px(g, wh, sx + (run ? 1 : 0), sy + Math.round(bob));
    ellipse(g, wh, bx - 11, by - 1, 1.8, 2.6); // rump
    dl(17, A[0], fur, true); dl(32, A[2], fur, false);
    // neck + head
    if (graze) {
      line(g, fur, 30, 15, 37, 27, 4); ellipse(g, fur, 38, 30, 3.4, 2.6); px(g, dk, 41, 31, 1, 1); px(g, '#241810', 38, 29, 1, 1); px(g, fur, 34, 27, 2, 3); px(g, '#d8a898', 34, 28, 1, 1);
    } else if (run) {
      const hy = by - 4;
      line(g, fur, bx + 7, by - 2, bx + 16, hy - 1, 4); ellipse(g, fur, bx + 18, hy - 1, 3.4, 2.5); px(g, fur, bx + 20, hy, 3, 2); px(g, dk, bx + 23, hy, 1, 2); px(g, '#241810', bx + 18, hy - 2, 1, 1);
      px(g, fur, bx + 14, hy - 5, 2, 3); px(g, '#d8a898', bx + 14, hy - 4, 1, 1);
      line(g, '#5a4028', bx + 16, hy - 4, bx + 13, hy - 8, 1); line(g, '#5a4028', bx + 18, hy - 4, bx + 18, hy - 9, 1);
    } else {
      const sway = mode === 'walk' ? Math.round(Math.sin(ph) * 0.6) : 0;
      line(g, fur, 29, 15 + bob, 34, 7 + bob, 4); ellipse(g, fur, 36, 6 + bob + sway, 3.4, 2.6); px(g, fur, 38, 7 + bob + sway, 3, 2); px(g, dk, 41, 7 + bob + sway, 1, 2); px(g, '#241810', 36, 5 + bob + sway, 1, 1);
      px(g, fur, 33, 2 + bob + sway, 2, 3); px(g, '#d8a898', 33, 3 + bob + sway, 1, 1);
      line(g, '#5a4028', 35, 2 + bob + sway, 34, -1, 1); line(g, '#5a4028', 37, 2 + bob + sway, 39, 0, 1); px(g, '#5a4028', 34, 0, 1, 1); px(g, '#5a4028', 39, 0, 1, 1);
    }
    return { r: c, l: flipX(c) };
  };
  out.deer.walk = Array.from({ length: 8 }, (_, f) => deer('walk', f, 8));
  out.deer.run = Array.from({ length: 8 }, (_, f) => deer('run', f, 8));
  out.deer.stand = [deer('stand', 0, 1)];
  out.deer.graze = [deer('graze', 0, 1)];
  return out;
}

// ------------------------------------------------------------------ light sprites
export function lightSprite(rgbArr, size = 128, power = 1.6) {
  const c = cv(size, size), g = cx(c);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const [r, gg, b] = rgbArr;
  for (let i = 0; i <= 10; i++) { const t = i / 10; gr.addColorStop(t, `rgba(${r},${gg},${b},${Math.pow(1 - t, power).toFixed(3)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
