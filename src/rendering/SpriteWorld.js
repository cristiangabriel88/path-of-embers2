// Procedural pixel-art for the world: trees, undergrowth, structures, ruins, backdrops.
import { cv, cx, px, disc, ellipse, line, flipX, flipY, rim } from './PixelArt.js';
import { mulberry32 } from '../core/util.js';

// ------------------------------------------------------------------ undergrowth & small decor
export function makeStump() {
  const c = cv(16, 12), g = cx(c);
  px(g, '#2c1c12', 2, 4, 12, 8); px(g, '#4a3220', 3, 4, 8, 8); px(g, '#1c110a', 1, 10, 3, 2); px(g, '#1c110a', 12, 10, 3, 2);
  ellipse(g, '#8a6a46', 8, 4, 6, 2.4); ellipse(g, '#a88458', 8, 4, 4, 1.6); ellipse(g, '#8a6a46', 8, 4, 2, 0.8);
  px(g, '#46684a', 3, 3, 3, 1);
  return c;
}
export function makeGlowPlant(v) {
  const c = cv(16, 18), g = cx(c);
  line(g, '#1f5a4c', 8, 17, 5, 6); line(g, '#1f5a4c', 8, 17, 11, 4); line(g, '#1f5a4c', 8, 17, 8, 9);
  px(g, '#2a7a64', 2, 15, 3, 1); px(g, '#2a7a64', 11, 15, 3, 1);
  for (const [x, y] of [[5, 5], [11, 3], [8, 8]]) { disc(g, '#5ad8c8', x, y, 1.6); px(g, '#d8fff8', x, y, 1, 1); }
  return c;
}

// ------------------------------------------------------------------ flame
export const FLAME_SIZE = [{ w: 10, h: 17 }, { w: 14, h: 23 }, { w: 20, h: 34 }, { w: 26, h: 42 }];
export function buildFlames() {
  return FLAME_SIZE.map(({ w, h }, si) => {
    const frames = [];
    for (let f = 0; f < 6; f++) {
      const c = cv(w + 8, h + 4), g = cx(c);
      const layers = [['#c8390f', 1], ['#ff7a1a', 0.86], ['#ffb62e', 0.64], ['#fff0a0', 0.38]];
      for (const [col, s] of layers) {
        for (let y = 0; y < h; y++) {
          const u = y / h;                        // 0 top .. 1 bottom
          const flick = Math.sin(u * 9 + f * 1.9) * 0.12 + Math.sin(u * 17 - f * 2.7) * 0.06;
          let hw = (w / 2) * s * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)), 0.55) * (0.55 + 0.45 * u) * (1 + flick);
          if (u < 0.12) hw *= u / 0.12;
          const off = Math.sin(u * 4.2 - f * 1.3) * (1 - u) * w * 0.16 + (f % 3 - 1) * (1 - u) * 0.6;
          const x0 = Math.round((w + 8) / 2 + off - hw), x1 = Math.round((w + 8) / 2 + off + hw);
          if (x1 > x0) px(g, col, x0, y + 2 - (s < 1 ? 0 : 0), x1 - x0, 1);
        }
      }
      frames.push(c);
    }
    return frames;
  });
}

// ------------------------------------------------------------------ structures
const WOOD = ['#2e1f14', '#4a3320', '#6e4c2e', '#8f6a40'];
const STONE = ['#2c303c', '#434858', '#5c6274', '#7e869a'];

function stake(g, x, top, bot, wd, r) {
  for (let y = top; y < bot; y++) {
    const tip = y - top < 3 ? (3 - (y - top)) : 0;
    const w = Math.max(1, wd - tip);
    const x0 = x + Math.floor(tip / 2);
    px(g, WOOD[1], x0, y, w, 1); px(g, WOOD[2], x0, y, Math.max(1, Math.floor(w / 2)), 1);
    if (w > 2) px(g, WOOD[0], x0 + w - 1, y, 1, 1);
    if (r() < 0.06) px(g, WOOD[3], x0, y, 1, 1);
  }
}

function carve(g, w, h, level, seed, fromTop = true) {
  if (!level) return;
  const r = mulberry32(seed);
  const n = level * 3;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * (w - 3)), y = Math.floor(r() * (h * 0.45)), ww = 2 + Math.floor(r() * 4), hh = 2 + Math.floor(r() * (level * 3));
    g.clearRect(x, y, ww, hh);
  }
  g.fillStyle = 'rgba(10,6,4,0.45)';
  for (let i = 0; i < level * 6; i++) g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 2 + Math.floor(r() * 3));
}

export function makeWall(tier, dmg = 0) {
  const r = mulberry32(tier * 31 + dmg * 7 + 3);
  const W = 24;
  const H = [22, 30, 34, 38][tier - 1];
  const c = cv(W, H), g = cx(c);
  if (tier === 1) {
    const hs = [17, 21, 19, 22, 16];
    for (let i = 0; i < 5; i++) stake(g, 1 + i * 4.4, H - hs[i], H, 3, r);
    px(g, '#c8b080', 1, H - 9, 21, 1); px(g, '#8a7450', 1, H - 8, 21, 1);
    px(g, '#3a2a1a', 0, H - 2, 24, 2);
  } else if (tier === 2) {
    for (let i = 0; i < 6; i++) stake(g, i * 4, H - (27 + ((i * 7) % 4)), H, 4, r);
    px(g, WOOD[0], 0, 9, 24, 3); px(g, WOOD[2], 0, 9, 24, 1); px(g, WOOD[0], 0, 20, 24, 3); px(g, WOOD[2], 0, 20, 24, 1);
    for (let i = 0; i < 6; i++) { px(g, '#a0a4b0', 1 + i * 4, 10, 1, 1); px(g, '#a0a4b0', 1 + i * 4, 21, 1, 1); }
    px(g, '#2a1a10', 0, H - 2, 24, 2);
  } else {
    // stone
    const rows = Math.floor((H - 4) / 5);
    for (let ry = 0; ry < rows; ry++) {
      const y = H - 4 - (ry + 1) * 5 + 1;
      let x = ry % 2 ? -3 : 0;
      while (x < W) {
        const bw = 6 + Math.floor(r() * 3);
        const k = 1 + Math.floor(r() * 3);
        px(g, STONE[0], Math.max(0, x), y, Math.min(bw, W - Math.max(0, x)), 5);
        px(g, STONE[k], Math.max(0, x + 1), y + 1, Math.max(1, Math.min(bw - 1, W - x - 1)), 3);
        px(g, STONE[3], Math.max(0, x + 1), y + 1, Math.max(1, Math.min(bw - 2, W - x - 2)), 1);
        x += bw;
      }
    }
    // crenellations
    const top = H - 4 - rows * 5 + 1;
    for (const mx of [1, 9, 17]) { px(g, STONE[0], mx, top - 4, 6, 5); px(g, STONE[2], mx + 1, top - 3, 4, 4); px(g, STONE[3], mx + 1, top - 3, 4, 1); }
    px(g, STONE[0], 0, H - 4, 24, 4); px(g, STONE[1], 0, H - 4, 24, 1);
    for (let i = 0; i < 6; i++) px(g, '#46684a', r() * 22, H - 5 - r() * 12, 2, 1);
    if (tier === 4) {
      // gold trim + dim runes (bright ones are drawn additively by the renderer)
      px(g, '#d8a84a', 0, top - 4, 24, 1); px(g, '#8a6428', 0, H - 5, 24, 1);
      for (const [rx, ry] of [[4, 0], [11, 0], [18, 0]]) { px(g, '#b88a3a', rx, H - 20 + ry, 1, 6); px(g, '#b88a3a', rx - 1, H - 18 + ry, 3, 1); px(g, '#b88a3a', rx, H - 14 + ry, 2, 1); }
    }
  }
  carve(g, W, H, dmg, tier * 13 + dmg);
  return c;
}
export function makeWallRunes() {
  const c = cv(24, 38), g = cx(c), H = 38;
  for (const rx of [4, 11, 18]) { px(g, '#fff0b0', rx, H - 20, 1, 6); px(g, '#fff0b0', rx - 1, H - 18, 3, 1); px(g, '#fff0b0', rx, H - 14, 2, 1); px(g, '#fff0b0', rx + 1, H - 16, 1, 1); }
  px(g, '#ffd878', 0, H - 38 + 9, 24, 1);
  return c;
}

export function makeTower() {
  const W = 40, H = 98, plat = 54;
  const back = cv(W, H), front = cv(W, H);
  const b = cx(back), f = cx(front);
  const py = H - plat;
  // legs + braces
  for (const x of [5, 30]) { px(b, WOOD[0], x, py, 5, plat); px(b, WOOD[2], x + 1, py, 2, plat); px(b, WOOD[1], x + 3, py, 1, plat); }
  line(b, WOOD[1], 9, py + 6, 30, H - 8, 2); line(b, WOOD[1], 30, py + 6, 9, H - 8, 2);
  px(b, WOOD[0], 4, py + 26, 32, 3); px(b, WOOD[2], 4, py + 26, 32, 1);
  // ladder on the left
  px(b, WOOD[1], 0, py + 4, 1, plat - 4); px(b, WOOD[1], 3, py + 4, 1, plat - 4);
  for (let y = py + 8; y < H - 2; y += 5) px(b, WOOD[2], 0, y, 4, 1);
  // platform
  px(b, WOOD[0], 1, py, 38, 4); px(b, WOOD[2], 1, py, 38, 1); px(b, WOOD[1], 1, py + 1, 38, 2);
  for (let x = 4; x < 38; x += 6) px(b, WOOD[0], x, py + 1, 1, 3);
  px(b, '#2e1f14', 0, H - 2, W, 2);
  // roof posts
  for (const x of [4, 33]) { px(b, WOOD[0], x, 14, 4, py - 14); px(b, WOOD[2], x + 1, 14, 2, py - 14); }
  // front: rail + roof
  px(f, WOOD[0], 2, py - 10, 36, 2); px(f, WOOD[2], 2, py - 10, 36, 1); px(f, WOOD[1], 2, py - 5, 36, 2);
  for (const x of [3, 18, 35]) px(f, WOOD[1], x, py - 10, 2, 10);
  // pitched roof with shingles
  for (let y = 0; y < 15; y++) {
    const hw = 8 + y * 1.3;
    px(f, '#3a2418', W / 2 - hw, y, hw * 2, 1);
    if (y % 3 === 0) px(f, '#5a3a28', W / 2 - hw + 1, y, hw * 2 - 2, 1); else px(f, '#4a2e20', W / 2 - hw + 1, y, hw * 2 - 2, 1);
    for (let x = 0; x < hw * 2; x += 4) px(f, '#2a180e', W / 2 - hw + x, y, 1, 1);
  }
  px(f, '#2a180e', W / 2 - 3, 0, 6, 1);
  // hanging lantern
  px(f, '#5a5a62', 20, 15, 1, 4); px(f, '#3a3a42', 18, 19, 5, 1); px(f, '#ffc060', 19, 20, 3, 3); px(f, '#3a3a42', 18, 23, 5, 1);
  return { back, front, W, H, plat, lamp: { x: 20.5, y: 21.5 } };
}

export function makeSite(kind) {
  const r = mulberry32(kind === 'tower' ? 91 : 17);
  const c = cv(30, 14), g = cx(c);
  ellipse(g, '#2a1f17', 15, 11, 13, 3.2); ellipse(g, '#4a3a2c', 15, 10, 12, 3); ellipse(g, '#5e4a38', 14, 8.5, 8, 2.2);
  for (let i = 0; i < 18; i++) px(g, r() < 0.5 ? '#3a2c20' : '#6e5a44', 4 + r() * 22, 6 + r() * 6, 1, 1);
  if (kind === 'tower') {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; px(g, '#6a7080', 15 + Math.cos(a) * 10, 9 + Math.sin(a) * 2.4, 3, 2); px(g, '#8a90a0', 15 + Math.cos(a) * 10, 9 + Math.sin(a) * 2.4, 2, 1); }
    stake(g, 14, 0, 11, 3, r);
  } else {
    stake(g, 6, 3, 11, 2, r); stake(g, 12, 1, 11, 3, r); stake(g, 22, 4, 11, 2, r);
    px(g, '#8a90a0', 17, 7, 4, 3); px(g, '#6a7080', 17, 9, 4, 1);
  }
  return c;
}

// flame bases, per tier. fx/fy = where the bottom-centre of the flame sprite sits within the canvas
export function buildFlameBases() {
  const out = [];
  // Tier 1 - the Last Ember: a few stones and logs
  {
    const c = cv(40, 16), g = cx(c); const r = mulberry32(5);
    ellipse(g, '#2a2420', 20, 12, 16, 3.4);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; const x = 20 + Math.cos(a) * 14, y = 11 + Math.sin(a) * 3; ellipse(g, STONE[1], x, y, 2.8, 2.2); ellipse(g, STONE[2], x - 0.5, y - 0.8, 2, 1.4); px(g, STONE[3], x - 1, y - 1.5, 2, 1); }
    line(g, '#3a2418', 11, 13, 25, 7, 3); line(g, '#4a3020', 30, 13, 15, 7, 3); px(g, '#1a1210', 14, 9, 3, 2); px(g, '#1a1210', 22, 9, 3, 2);
    ellipse(g, '#d8581a', 20, 10, 6, 1.5);
    out.push({ c, fx: 20, fy: 10, lamp: 0 });
  }
  // Tier 2 - the Hearth: mortared stone ring, benches come from decor
  {
    const c = cv(52, 22), g = cx(c); const r = mulberry32(9);
    ellipse(g, '#201b18', 26, 16, 22, 4.5);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + row * 0.2; const x = 26 + Math.cos(a) * (19 - row), y = 15 - row * 4 + Math.sin(a) * (4 - row * 0.6);
      if (row === 1 && Math.sin(a) < -0.2) continue;
      ellipse(g, STONE[0], x, y, 3.6, 2.8); ellipse(g, STONE[row ? 2 : 1], x, y - 0.4, 3, 2.2); px(g, STONE[3], x - 1.5, y - 1.8, 3, 1);
    }
    ellipse(g, '#241812', 26, 13, 14, 2.5);
    line(g, '#4a3020', 14, 16, 36, 9, 4); line(g, '#3a2418', 38, 16, 16, 9, 4); px(g, '#b8480f', 24, 12, 4, 2);
    out.push({ c, fx: 26, fy: 12, lamp: 0 });
  }
  // Tier 3 - the Beacon: a ceremonial wooden brazier tower
  {
    const c = cv(64, 70), g = cx(c);
    const cxm = 32;
    for (const [x, lean] of [[18, 3], [44, -3]]) { line(g, WOOD[0], x, 69, x + lean, 22, 5); line(g, WOOD[2], x + 1, 69, x + lean + 1, 22, 2); }
    line(g, WOOD[1], 20, 50, 46, 42, 3); line(g, WOOD[1], 46, 50, 20, 42, 3); px(g, WOOD[0], 16, 56, 34, 3); px(g, WOOD[2], 16, 56, 34, 1);
    px(g, WOOD[0], 12, 66, 42, 4); px(g, WOOD[1], 12, 66, 42, 1); px(g, '#2a1a10', 10, 68, 46, 2);
    // carved posts
    for (const x of [14, 49]) { px(g, WOOD[0], x, 28, 4, 38); px(g, WOOD[3], x + 1, 30, 1, 34); for (let y = 32; y < 62; y += 6) px(g, '#c89a50', x + 1, y, 2, 1); disc(g, WOOD[2], x + 2, 26, 3); px(g, '#c89a50', x + 1, 25, 2, 2); }
    // bowl
    for (let y = 0; y < 9; y++) { const hw = 14 - y * 0.9; px(g, WOOD[0], cxm - hw, 22 + y, hw * 2, 1); px(g, WOOD[2], cxm - hw + 1, 22 + y, hw * 2 - 3, 1); }
    px(g, '#d8a84a', cxm - 14, 22, 28, 1); px(g, '#8a6428', cxm - 12, 30, 24, 1);
    ellipse(g, '#2a1a10', cxm, 22, 13, 2);
    // banners
    px(g, '#8a2e2a', 18, 36, 6, 16); px(g, '#c85a38', 19, 36, 2, 16); px(g, '#8a2e2a', 20, 52, 2, 3);
    px(g, '#8a2e2a', 40, 36, 6, 16); px(g, '#c85a38', 41, 36, 2, 16); px(g, '#8a2e2a', 42, 52, 2, 3);
    px(g, '#e8c06a', 20, 40, 2, 2); px(g, '#e8c06a', 42, 40, 2, 2);
    // ropes
    line(g, '#c8b080', 16, 40, 48, 40, 1);
    out.push({ c, fx: cxm, fy: 22, lamp: 0 });
  }
  // Tier 4 - the Sanctuary: ancient stone shrine holding the flame
  {
    const c = cv(96, 92), g = cx(c);
    const m = 48;
    // steps
    for (let i = 0; i < 3; i++) { const hw = 42 - i * 6; px(g, STONE[0], m - hw, 88 - i * 4, hw * 2, 4); px(g, STONE[2 - (i === 2 ? 0 : 1)], m - hw, 88 - i * 4, hw * 2, 1); px(g, STONE[1], m - hw + 1, 89 - i * 4, hw * 2 - 2, 2); }
    // pillars
    for (const x of [18, 68]) {
      px(g, STONE[0], x, 28, 10, 56); px(g, STONE[2], x + 1, 28, 6, 56); px(g, STONE[3], x + 1, 28, 2, 56); px(g, STONE[1], x + 7, 28, 2, 56);
      px(g, STONE[0], x - 2, 24, 14, 5); px(g, STONE[3], x - 2, 24, 14, 1); px(g, STONE[0], x - 2, 82, 14, 4); px(g, STONE[3], x - 2, 82, 14, 1);
      for (let y = 36; y < 80; y += 11) px(g, '#b88a3a', x + 3, y, 4, 1);
    }
    // arch
    for (let i = 0; i <= 60; i++) { const t = i / 60, x = 18 + t * 60, y = 26 - Math.sin(t * Math.PI) * 18; px(g, STONE[0], x, y, 2, 7); px(g, STONE[2], x, y, 2, 3); px(g, STONE[3], x, y, 1, 1); }
    px(g, '#d8a84a', m - 3, 6, 6, 3);
    // basin / pedestal
    px(g, STONE[0], m - 10, 60, 20, 24); px(g, STONE[2], m - 9, 60, 18, 24); px(g, STONE[3], m - 9, 60, 3, 24); px(g, STONE[1], m + 5, 60, 4, 24);
    for (let y = 0; y < 7; y++) { const hw = 15 - y; px(g, STONE[0], m - hw, 56 + y, hw * 2, 1); px(g, STONE[3 - (y > 3 ? 1 : 0)], m - hw + 1, 56 + y, hw * 2 - 3, 1); }
    ellipse(g, '#241810', m, 56, 14, 2.4);
    for (let i = 0; i < 5; i++) px(g, '#b88a3a', m - 6 + i * 3, 68 + (i % 2) * 4, 2, 2);
    // moss
    const r = mulberry32(4);
    for (let i = 0; i < 30; i++) px(g, '#46684a', 6 + r() * 84, 40 + r() * 46, 2, 1);
    out.push({ c, fx: m, fy: 56, lamp: 0 });
  }
  return out;
}
export function makeSanctuaryRunes() {
  const c = cv(96, 92), g = cx(c); const m = 48;
  for (const x of [18, 68]) for (let y = 36; y < 80; y += 11) { px(g, '#ffe9a0', x + 3, y, 4, 1); px(g, '#ffe9a0', x + 4, y - 3, 1, 3); px(g, '#ffe9a0', x + 6, y + 2, 1, 3); }
  for (let i = 0; i < 5; i++) px(g, '#ffe9a0', m - 6 + i * 3, 68 + (i % 2) * 4, 2, 2);
  px(g, '#fff4c0', m - 3, 6, 6, 3);
  for (let i = 0; i <= 60; i += 6) { const t = i / 60, x = 18 + t * 60, y = 29 - Math.sin(t * Math.PI) * 18; px(g, '#ffe9a0', x, y, 2, 1); }
  return c;
}

// ---- settlement decor (shown as the flame grows)
export function makeTent(v) {
  const r = mulberry32(40 + v);
  const w = v ? 34 : 44, h = v ? 22 : 28, c = cv(w, h), g = cx(c);
  const cl = v ? ['#6a4a3a', '#8a6a52', '#a88868'] : ['#4a5a70', '#6a7e98', '#8a9eb8'];
  for (let y = 0; y < h; y++) {
    const t = y / h, hw = Math.max(1, t * (w / 2 - 1));
    px(g, cl[0], w / 2 - hw, y, hw * 2, 1); px(g, cl[1], w / 2 - hw + 1, y, hw - 1, 1); px(g, cl[2], w / 2 - hw * 0.4, y, hw * 0.8, 1);
  }
  px(g, '#1a1410', w / 2 - 4, h - 12, 8, 12); px(g, '#2a2018', w / 2 - 3, h - 11, 6, 11);
  line(g, '#c8b080', w / 2, 0, 1, h - 1); line(g, '#c8b080', w / 2, 0, w - 2, h - 1);
  px(g, '#3a2418', w / 2 - 1, -1 + 1, 2, 2);
  for (let i = 0; i < 6; i++) px(g, cl[0], r() * w, h - 4 - r() * 6, 2, 1);
  px(g, '#2a1a10', 0, h - 1, w, 1);
  return c;
}
export function makeCrates() {
  const c = cv(26, 22), g = cx(c);
  const box = (x, y, w, h) => { px(g, WOOD[0], x, y, w, h); px(g, WOOD[2], x + 1, y + 1, w - 2, h - 2); px(g, WOOD[1], x + 1, y + h / 2, w - 2, 1); px(g, WOOD[3], x + 1, y + 1, w - 2, 1); px(g, WOOD[0], x + w / 2, y, 1, h); };
  box(1, 10, 12, 12); box(13, 12, 11, 10); box(5, 1, 11, 10);
  return c;
}
export function makeBarrel() {
  const c = cv(12, 16), g = cx(c);
  ellipse(g, WOOD[0], 6, 8, 5.4, 7.4); ellipse(g, WOOD[2], 5.5, 8, 4.4, 7); px(g, '#7a7e8a', 1, 4, 10, 1); px(g, '#7a7e8a', 1, 11, 10, 1); px(g, WOOD[3], 3, 3, 2, 10);
  return c;
}
export function makeBench() {
  const c = cv(30, 10), g = cx(c);
  px(g, WOOD[0], 1, 3, 28, 3); px(g, WOOD[3], 2, 3, 26, 1); px(g, WOOD[2], 2, 4, 26, 2); px(g, WOOD[0], 3, 6, 3, 4); px(g, WOOD[0], 24, 6, 3, 4);
  return c;
}
export function makeRack() {
  const c = cv(34, 28), g = cx(c);
  line(g, WOOD[1], 3, 27, 10, 2, 2); line(g, WOOD[1], 30, 27, 23, 2, 2); px(g, WOOD[2], 9, 2, 16, 2);
  px(g, '#8a6a4a', 11, 4, 6, 12); px(g, '#6a4a30', 11, 14, 6, 3); px(g, '#a88868', 19, 4, 4, 9); px(g, '#6a4a30', 19, 11, 4, 2);
  return c;
}
export function makeLanternPole() {
  const c = cv(16, 52), g = cx(c);
  px(g, WOOD[0], 7, 8, 3, 44); px(g, WOOD[2], 8, 8, 1, 44); px(g, WOOD[0], 3, 6, 11, 2); px(g, WOOD[1], 3, 6, 11, 1);
  px(g, '#3a3a42', 6, 8, 5, 1); px(g, '#ffc060', 7, 9, 3, 4); px(g, '#fff0b0', 8, 10, 1, 2); px(g, '#3a3a42', 6, 13, 5, 1); px(g, '#3a3a42', 8, 5, 1, 2);
  px(g, '#2a1a10', 4, 50, 9, 2);
  return { c, lamp: { x: 8.5, y: 11 } };
}
export function makeHut() {
  const c = cv(56, 48), g = cx(c); const r = mulberry32(77);
  px(g, '#3a2c22', 6, 22, 44, 26); px(g, '#5a4636', 7, 22, 42, 24); px(g, '#6e5846', 7, 22, 42, 2);
  for (let y = 26; y < 46; y += 5) px(g, '#3a2c22', 7, y, 42, 1);
  for (let x = 12; x < 48; x += 8) px(g, '#4a382a', x, 24, 1, 22);
  for (let y = 0; y < 24; y++) { const hw = 6 + y * 1.1; px(g, '#6e5a2c', 28 - hw, y, hw * 2, 1); px(g, y % 2 ? '#8a7438' : '#9a8444', 28 - hw + 1, y, hw * 2 - 2, 1); if (r() < 0.5) px(g, '#c8b064', 28 - hw + r() * hw * 2, y, 2, 1); }
  px(g, '#3a2c10', 28 - 7, 23, 14 + 14, 1);
  px(g, '#1e1610', 36, 30, 8, 18); px(g, '#2c2018', 37, 31, 6, 17);
  px(g, '#c88a3a', 14, 30, 8, 7); px(g, '#fff0b0', 15, 31, 6, 5); px(g, '#6a4a2a', 18, 30, 1, 7); px(g, '#6a4a2a', 14, 33, 8, 1);
  px(g, '#4a4a54', 40, 0, 5, 8); px(g, '#6a6a76', 41, 0, 2, 8);
  return { c, window: { x: 18, y: 34 } };
}
export function makeObelisk() {
  const c = cv(14, 40), g = cx(c);
  px(g, STONE[0], 2, 4, 10, 36); px(g, STONE[2], 3, 4, 7, 36); px(g, STONE[3], 3, 4, 2, 36); px(g, STONE[1], 10, 4, 2, 36);
  px(g, STONE[0], 4, 1, 6, 3); px(g, STONE[2], 5, 0, 4, 3); px(g, STONE[0], 0, 36, 14, 4); px(g, STONE[2], 0, 36, 14, 1);
  return c;
}
export function makeObeliskRunes() {
  const c = cv(14, 40), g = cx(c);
  for (let y = 9; y < 32; y += 6) { px(g, '#ffe9a0', 5, y, 4, 1); px(g, '#ffe9a0', 6, y + 1, 1, 3); }
  return c;
}
export function makeBannerPole(v) {
  const c = cv(18, 54), g = cx(c);
  px(g, WOOD[0], 2, 0, 3, 54); px(g, WOOD[2], 3, 0, 1, 54); disc(g, '#c89a50', 3.5, 1, 2);
  const col = v ? ['#2a4a6a', '#3e6a96'] : ['#8a2e2a', '#c85a38'];
  for (let y = 4; y < 30; y++) { const w = 12 - Math.max(0, y - 22) * 1.4; px(g, col[0], 5, y, w, 1); px(g, col[1], 5, y, Math.max(1, w - 4), 1); }
  px(g, '#e8c06a', 8, 12, 3, 3); px(g, '#e8c06a', 9, 10, 1, 7);
  return c;
}

// ------------------------------------------------------------------ ruins & camps
export function makeRuin(v) {
  const r = mulberry32(200 + v);
  const w = 110, h = 90, c = cv(w, h), g = cx(c);
  const S = ['#2a2e38', '#3f4452', '#585e70', '#747c90'];
  const block = (x, y, bw, bh) => { px(g, S[0], x, y, bw, bh); px(g, S[1 + (r() * 2 | 0)], x + 1, y + 1, bw - 2, bh - 2); px(g, S[3], x + 1, y + 1, bw - 2, 1); };
  const moss = (x, y, ww) => { for (let i = 0; i < ww; i++) if (r() < 0.65) px(g, r() < 0.5 ? '#3e6a44' : '#2e5236', x + i, y - (r() * 2 | 0), 1, 1 + (r() * 2 | 0)); };
  if (v === 0 || v === 3) { // broken arch
    block(14, 30, 12, 60); block(80, 52, 12, 38);
    for (let i = 0; i < 14; i++) { const t = i / 14, x = 20 + t * 24, y = 30 - Math.sin(t * Math.PI * 0.55) * 14; block(x, y, 8, 9); }
    block(34, 12, 12, 8); block(52, 76, 14, 14); block(68, 82, 10, 8);
    moss(14, 32, 12); moss(80, 54, 12); moss(52, 77, 14);
    for (let i = 0; i < 5; i++) line(g, '#2f5a3a', 20 + i * 2, 34, 18 + i * 3, 52 + r() * 12);
  } else if (v === 1) { // fallen pillars and wall remnant
    block(4, 70, 40, 14); block(8, 62, 14, 8); block(44, 74, 30, 12); block(78, 60, 22, 26);
    block(80, 44, 18, 16); block(86, 32, 10, 12); block(20, 84, 16, 6);
    moss(4, 72, 40); moss(78, 62, 22);
  } else if (v === 2) { // obelisk with a stepped base
    block(30, 80, 50, 10); block(38, 72, 34, 8); block(46, 14, 18, 58);
    for (let i = 0; i < 4; i++) block(48 + i * 3, 8 - i * 2 + 4, 14 - i * 5, 6);
    for (let y = 22; y < 66; y += 9) { px(g, '#7c8aa0', 52, y, 6, 1); px(g, '#7c8aa0', 54, y + 1, 1, 4); }
    moss(30, 82, 50);
  } else { // standing stones circle
    for (const [x, hh] of [[8, 46], [30, 58], [52, 62], [74, 50], [94, 38]]) { block(x, 90 - hh, 12, hh); px(g, S[0], x + 2, 90 - hh - 2, 8, 2); moss(x, 92 - hh, 12); }
    block(24, 40, 40, 8);
  }
  return c;
}
export function ruinRuneGlow(v) { return v === 2 ? { x: 55, y: 50 } : null; }

export function makeCamp(v) {
  const r = mulberry32(300 + v);
  const c = cv(96, 40), g = cx(c);
  const cloth = [['#3c3a44', '#54525e', '#6c6a78'], ['#4a3c34', '#665246', '#826c5c'], ['#34404a', '#4a5866', '#627486']][v];
  // torn tent, leaning
  for (let y = 0; y < 30; y++) { const t = y / 30, hw = Math.max(1, t * 17); px(g, cloth[0], 22 - hw + (30 - y) * 0.15, 8 + y, hw * 2, 1); px(g, cloth[1], 23 - hw + (30 - y) * 0.15, 8 + y, hw * 2 - 3, 1); }
  px(g, '#14121a', 19, 26, 7, 12);
  for (let i = 0; i < 5; i++) { px(g, '#14121a', 10 + r() * 24, 16 + r() * 14, 2, 3); }
  line(g, '#6a4a2a', 22, 6, 22, 12, 2); line(g, '#8a8070', 22, 8, 2, 38); line(g, '#8a8070', 22, 8, 42, 38);
  // dead fire pit
  ellipse(g, '#1a1612', 64, 36, 14, 3); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; ellipse(g, '#4a4e5a', 64 + Math.cos(a) * 11, 36 + Math.sin(a) * 2.4, 2.2, 1.6); }
  line(g, '#2a1c14', 56, 37, 70, 32, 3); line(g, '#241810', 72, 37, 58, 31, 3); ellipse(g, '#3a3632', 64, 35, 6, 1.4);
  // crate + sack
  px(g, WOOD[0], 82, 26, 12, 12); px(g, WOOD[1], 83, 27, 10, 10); px(g, WOOD[0], 87, 27, 1, 10);
  ellipse(g, '#6a5a44', 78, 34, 4, 4); px(g, '#4a3c2c', 77, 30, 2, 2);
  return c;
}

