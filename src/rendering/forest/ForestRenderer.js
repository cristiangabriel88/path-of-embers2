// The gameplay plane of the forest: individually drawn trees with restrained wind sway, the marked
// ancient trees, woodland-floor props, overhead canopy, the ground strip with roots in the soil, and
// the sparse foreground silhouettes. Sprites are built lazily from material maps and cached per keyframe.
import { CFG } from '../../config.js';
import { buildTree, IBuf, hash, vnoise, limb } from './TreeArt.js';
import { buildProp, buildDrape, buildFg } from './PropArt.js';
import { recolor, LRU, makeCanvas } from './SpriteBank.js';
import { L_GP, L_FG, at, lv, palette, MAT } from './Materials.js';
import { PARALLAX } from '../../world/ForestGenerator.js';

const W = CFG.view.w, H = CFG.view.h, GY = CFG.view.groundY;
const GCW = 256, GTOP = 6, GH = H - GY + GTOP + 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class ForestRenderer {
  constructor(forest, clearDefs) {
    this.forest = forest;
    this.clearDefs = clearDefs;
    this.spr = new Map();
    this.cv = new LRU(700);
    this.ground = new LRU(40);
    this.groundMaps = new LRU(24);
  }

  /** Material sprite by key, built on first use. */
  sprite(key, make) { let s = this.spr.get(key); if (!s) { s = make(); this.spr.set(key, s); } return s; }
  canvas(key, s, layer, kf) { const k = key + '|' + kf + '|' + layer; let c = this.cv.get(k); if (!c) { c = recolor(s, layer, kf); this.cv.set(k, c); } return c; }
  treeSprite(t) { return this.sprite('t' + t.seed, () => buildTree(t.kind, t.h, t.seed, 3)); }

  /** Build sprites for trees approaching the view a few per frame so walking never hitches. */
  prewarm(camX, budgetMs = 4) {
    const t0 = performance.now();
    for (const t of this.forest.trees) {
      if (t.hidden || Math.abs(t.x - camX) > W / 2 + 520 || this.spr.has('t' + t.seed)) continue;
      this.treeSprite(t);
      if (performance.now() - t0 > budgetMs) return;
    }
  }

  /** Draw a sprite with its upper part displaced by wind, in horizontal bands (trunk stays planted). */
  swayDraw(ctx, c, s, x, y, amp) {
    const sw = s.sway;
    if (!amp || sw <= 2) { ctx.drawImage(c, x, y); return; }
    let y0 = 0;
    while (y0 < sw) {
      const off = Math.round(amp * Math.pow((sw - y0) / sw, 1.6));
      let y1 = y0 + 4;
      while (y1 < sw && Math.round(amp * Math.pow((sw - y1) / sw, 1.6)) === off) y1 += 4;
      y1 = Math.min(y1, sw);
      ctx.drawImage(c, 0, y0, s.w, y1 - y0, x + off, y + y0, s.w, y1 - y0);
      y0 = y1;
    }
    ctx.drawImage(c, 0, sw, s.w, s.h - sw, x, y + sw, s.w, s.h - sw);
  }

  drawTrees(ctx, camX, atm, wind, time) {
    for (const t of this.forest.trees) {
      if (t.hidden) continue;
      const sx = Math.round(t.x - camX + W / 2);
      if (sx < -260 || sx > W + 260) continue;
      const s = this.treeSprite(t), x = sx - s.ax;
      if (x > W || x + s.w < 0) continue;
      const y = GY + 2 - s.h;
      const k = t.flex * clamp(s.h / 260, 0.3, 1.4);
      const amp = clamp((wind.at(t.x) - 0.45) * 2.2 * k + Math.sin(time * 0.7 + t.ph) * 0.55 * k, -2.6, 2.6);
      const key = 't' + t.seed;
      this.swayDraw(ctx, this.canvas(key, s, L_GP, atm.kA), s, x, y, amp);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; this.swayDraw(ctx, this.canvas(key, s, L_GP, atm.kB), s, x, y, amp); ctx.globalAlpha = 1; }
    }
  }

  /** Marked ancient tree; returns the rune's screen position. */
  drawRuneTree(ctx, t, x, atm, rot = 0, alpha = 1, shake = 0) {
    const seed = (Math.abs(t.x) * 7 + (t.x < 0 ? 3 : 0)) | 0;
    const key = 'rune' + seed;
    const s = this.sprite(key, () => buildTree('runeOak', 200 + (seed % 5) * 14, seed, 3));
    ctx.save();
    ctx.translate(x + shake, GY + 2); if (rot) ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.canvas(key, s, L_GP, atm.kA), -s.ax, -s.h);
    if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = alpha * atm.t; ctx.drawImage(this.canvas(key, s, L_GP, atm.kB), -s.ax, -s.h); }
    ctx.restore();
    return { x: x - s.ax + s.mark.x + shake, y: GY + 2 - s.h + s.mark.y };
  }

  drawProps(ctx, camX, atm, wind, time, fox) {
    const pal = palette(L_GP, atm.kA);
    const gcol = [1, 2, 3].map((i) => { const p = pal[MAT.GRASS + Math.min(2, i - 1)]; return `rgb(${p & 255},${(p >> 8) & 255},${(p >> 16) & 255})`; });
    for (const p of this.forest.props) {
      if (p.hidden) continue;
      const sx = Math.round(p.x - camX + W / 2);
      if (sx < -50 || sx > W + 50) continue;
      if (p.k === 'grass') { this.grassTuft(ctx, p, sx, wind, time, fox, gcol); continue; }
      const key = 'p' + p.k + (p.v % 6);
      const s = this.sprite(key, () => buildProp(p.k, p.v % 6, 900 + (p.v % 6) * 53 + p.k.length * 7));
      const x = sx - s.ax, y = GY + (p.k === 'rock' || p.k === 'stone' ? 3 : 2) - s.h;
      const sway = p.k === 'fern' || p.k === 'flower' || p.k === 'sapling' ? Math.round((wind.at(p.x) - 0.4) * 1.4 + Math.sin(time * 1.3 + p.ph) * 0.5) : 0;
      const s2 = sway ? { ...s, sway: Math.round(s.h * 0.6) } : s;
      this.swayDraw(ctx, this.canvas(key, s, L_GP, atm.kA), s2, x, y, sway);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; this.swayDraw(ctx, this.canvas(key, s, L_GP, atm.kB), s2, x, y, sway); ctx.globalAlpha = 1; }
    }
  }

  grassTuft(ctx, p, x, wind, time, fox, cols) {
    const fx = fox ? fox.x - p.x : 99;
    const bend = Math.abs(fx) < 14 ? -Math.sign(fx) * (14 - Math.abs(fx)) * 0.25 : 0;
    const w = (wind.at(p.x) - 0.3) * 2.2 + Math.sin(time * 1.4 + p.ph) * 0.8;
    const h = Math.round(5 + 4 * p.h);
    for (let i = 0; i < 4; i++) {
      const bx = x + (i - 1.5) * 2 | 0, bh = h - (i % 3 === 0 ? 2 : 0) - (i === 3 ? 1 : 0), sw = Math.round((w + bend) * (0.6 + (i % 2) * 0.4));
      ctx.fillStyle = cols[i % 2]; ctx.fillRect(bx, GY + 1 - Math.floor(bh / 2), 1, Math.ceil(bh / 2));
      ctx.fillRect(bx + Math.round(sw / 2), GY + 1 - bh, 1, Math.ceil(bh / 2));
      ctx.fillStyle = cols[2]; ctx.fillRect(bx + sw, GY - bh, 1, 1);
    }
  }

  drawDrapes(ctx, camX, atm) {
    for (const d of this.forest.drapes) {
      const key = 'd' + d.v, s = this.sprite(key, () => buildDrape(d.v, 600 + d.v * 37));
      const x = Math.round(d.x - camX + W / 2 - s.ax);
      if (x > W || x + s.w < 0) continue;
      const vis = s.h * (0.3 + 0.7 * clamp((d.drop - 0.4) / 0.6, 0, 1));
      const y = Math.round(vis - s.h);
      ctx.drawImage(this.canvas(key, s, L_GP, atm.kA), x, y);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; ctx.drawImage(this.canvas(key, s, L_GP, atm.kB), x, y); ctx.globalAlpha = 1; }
    }
  }

  // ---------------------------------------------------------------- ground
  groundMap(k) {
    let B = this.groundMaps.get(k);
    if (B) return B;
    B = new IBuf(GCW, GH);
    const F = this.forest, x0 = k * GCW, seed = 77;
    for (let x = 0; x < GCW; x++) {
      const wx = x0 + x, grass = F.param('grass', wx), litter = F.param('litter', wx);
      const h1 = hash(wx, 1, seed), h2 = hash(wx, 2, seed);
      // short static blades and moss above the surface line
      const bl = grass > 0.35 && h1 < grass * 0.8 ? Math.round(h2 * 3 * grass) : (h1 < 0.15 ? 1 : 0);
      for (let y = GTOP - bl; y < GTOP; y++) B.m[y * GCW + x] = grass > 0.35 ? at('GRASS', y === GTOP - bl ? 2 : 1) : at('MOSS', 1);
      // surface
      let top;
      if (h1 < grass) top = at('GRASS', h2 < 0.3 ? 2 : 1);
      else if (h2 < litter * 0.55) top = at('LITTER', hash(wx, 3, seed) < 0.5 ? 0 : 1);
      else top = h2 < 0.75 ? at('MOSS', 0) : at('FLOOR', 2);
      B.m[GTOP * GCW + x] = top;
      B.m[(GTOP + 1) * GCW + x] = h1 < grass * 0.7 ? at('GRASS', 0) : (hash(wx, 4, seed) < litter * 0.4 ? at('LITTER', 0) : at('SOIL', 3));
      for (let y = GTOP + 2; y < GH; y++) {
        const d = y - GTOP - 2;
        const n = vnoise(wx, y * 2.2, seed, 9);
        let lvl = d < 5 ? 3 : d < 16 ? 2 : d < 36 ? 1 : 0;
        // dithered transitions between soil bands
        if ((d === 4 || d === 15 || d === 35) && ((x + y) & 1)) lvl = Math.max(0, lvl - 1);
        if ((d === 5 || d === 16 || d === 36) && ((x + y) & 1)) lvl = Math.min(3, lvl + 1);
        if (n > 0.78 && d > 3) lvl = Math.max(0, lvl - 1);
        if (d < 3 && hash(wx, y, seed + 5) < litter * 0.12) { B.m[y * GCW + x] = at('LITTER', 0); continue; }
        B.m[y * GCW + x] = at('SOIL', lvl);
      }
    }
    // pebbles and buried stones
    for (let i = 0; i < 9; i++) {
      const sx = hash(k, i, 11) * GCW, sy = GTOP + 6 + hash(k, i, 12) * (GH - 14), rx = 1 + hash(k, i, 13) * 3, ry = 1 + hash(k, i, 14) * 1.5;
      for (let y = Math.floor(sy - ry); y <= sy + ry; y++) for (let x = Math.floor(sx - rx); x <= sx + rx; x++) {
        const dx = (x - sx) / rx, dy = (y - sy) / ry; if (dx * dx + dy * dy > 1 || x < 0 || x >= GCW || y < 0 || y >= GH) continue;
        B.m[y * GCW + x] = at('ROCK', dy < -0.3 ? 2 : dy > 0.4 ? 0 : 1);
      }
    }
    // roots of the trees above, reaching down into the soil
    const roots = (cx, tw, s) => {
      const n = 2 + Math.min(4, Math.round(tw / 5));
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, sx = cx + side * tw * (0.15 + hash(s, i, 1) * 0.3) - x0;
        const ex = sx + side * (tw * 0.5 + hash(s, i, 2) * (12 + tw * 1.4)), ey = GTOP + 8 + hash(s, i, 3) * (10 + tw * 1.3);
        limb(B, sx, GTOP + 1, sx + side * tw * 0.4, GTOP + 4 + (ey - GTOP) * 0.3, ex, ey, Math.max(1, tw * 0.26), 1, 'BARK', -0.32);
        if (hash(s, i, 4) < 0.6) { const fx = ex + side * (3 + hash(s, i, 5) * 6), fy = ey + 2 + hash(s, i, 6) * 6; limb(B, ex, ey, (ex + fx) / 2, ey + 1, fx, fy, 1, 1, 'BARK', -0.3); }
      }
    };
    for (const t of this.forest.trees) if (!t.hidden && t.x > x0 - 140 && t.x < x0 + GCW + 140) roots(t.x, t.tw, t.seed);
    for (const c of this.clearDefs) if (c.x > x0 - 140 && c.x < x0 + GCW + 140) roots(c.x, 18, (c.x * 13) | 0);
    this.groundMaps.set(k, B);
    return B;
  }

  invalidateGround() { this.ground.clear(); this.groundMaps.clear(); }

  drawGround(ctx, camX, atm) {
    const off = Math.round(camX) - W / 2, k0 = Math.floor(off / GCW), k1 = Math.floor((off + W) / GCW);
    for (let k = k0; k <= k1; k++) {
      const x = k * GCW - off;
      for (const [kf, a] of [[atm.kA, 1], [atm.kB, atm.t]]) {
        if (a <= 0.01 || (a < 1 && kf === atm.kA)) continue;
        let c = this.ground.get(k + ':' + kf);
        if (!c) { const B = this.groundMap(k); c = recolor({ w: B.w, h: B.h, m: B.m }, L_GP, kf); this.ground.set(k + ':' + kf, c); }
        ctx.globalAlpha = a; ctx.drawImage(c, x, GY - GTOP); ctx.globalAlpha = 1;
      }
    }
  }

  // ---------------------------------------------------------------- foreground
  drawForeground(ctx, camX, atm, wind, time) {
    const p = PARALLAX.fg;
    for (const f of this.forest.fg) {
      const sx = Math.round((f.x - camX) * p + W / 2);
      if (sx < -160 || sx > W + 160) continue;
      if (f.kind === 'grass') { this.fgGrass(ctx, f, sx, atm, wind, time); continue; }
      const key = 'fg' + f.kind + f.v, s = this.sprite(key, () => buildFg(f.kind, f.v, f.seed % 1000 + f.v * 31, H + 60));
      let x = sx - s.ax, y;
      if (f.kind === 'trunk') y = H + 30 - s.h;
      else if (f.kind === 'branch') { y = -6; x = f.v % 2 ? sx : sx - s.w; }
      else y = H + 8 - s.h;
      if (x > W || x + s.w < 0) continue;
      const amp = f.kind === 'trunk' ? 0 : Math.round((wind.at(f.x) - 0.4) * 2 + Math.sin(time * 0.9 + f.v) * 0.8);
      const s2 = f.kind === 'branch' ? { ...s, sway: s.h } : f.kind === 'fern' ? { ...s, sway: Math.round(s.h * 0.7) } : s;
      this.swayDraw(ctx, this.canvas(key, s, L_FG, atm.kA), s2, x, y, amp);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; this.swayDraw(ctx, this.canvas(key, s, L_FG, atm.kB), s2, x, y, amp); ctx.globalAlpha = 1; }
    }
  }

  fgGrass(ctx, f, x, atm, wind, time) {
    const ink = palette(L_FG, atm.kA)[MAT.GRASS + 1];
    ctx.fillStyle = `rgb(${ink & 255},${(ink >> 8) & 255},${(ink >> 16) & 255})`;
    const n = 7 + (f.v % 3) * 3;
    for (let i = 0; i < n; i++) {
      const bx = x + (i - n / 2) * 3 + (hash(i, f.v, 3) * 3 | 0), hh = 18 + hash(i, f.v, 4) * 30 | 0;
      const sw = (wind.at(f.x) - 0.3) * 4 + Math.sin(time * 1.2 + i * 0.7 + f.v) * 1.6;
      for (let s = 0; s < 4; s++) { const t = s / 4; ctx.fillRect(Math.round(bx + sw * t * t), H - hh * (t + 0.25), i % 3 ? 1 : 2, Math.ceil(hh / 4) + 1); }
    }
  }
}
