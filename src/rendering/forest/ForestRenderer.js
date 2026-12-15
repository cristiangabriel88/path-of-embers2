// The gameplay plane of the forest: individually drawn trees with restrained wind sway, the marked
// ancient trees, woodland-floor props, overhead canopy, the ground strip with roots in the soil, and
// the sparse foreground silhouettes. Sprites are built lazily from material maps and cached per keyframe.
import { CFG } from '../../config.js';
import { buildTree, IBuf, hash, vnoise, limb } from './TreeArt.js';
import { buildProp, buildDrape, buildFg } from './PropArt.js';
import { buildLandmark, buildBridge, buildCliffEnd, buildFallCliff } from './LandmarkArt.js';
import { recolor, LRU, makeCanvas } from './SpriteBank.js';
import { L_GP, L_FG, L_BACK, at, lv, palette, MAT } from './Materials.js';
export { PZ as GROUND_PZ };
import { PARALLAX } from '../../world/ForestGenerator.js';

const W = CFG.view.w, H = CFG.view.h, GY = CFG.view.groundY;
// Perspective ground: GTOP rows of blades stand on the walking line (parallax 1); below it GD rows of
// grassy floor recede toward the viewer, each row scrolling a little faster (up to 1 + PZ at the bottom).
const GCW = 256, GTOP = 6, GD = H - GY + 6, GH = GTOP + GD, PZ = 0.38;
const rowP = (r) => (r < GTOP ? 1 : 1 + PZ * ((r - GTOP + 0.5) / GD));
const rowW = (r) => Math.ceil(GCW * rowP(r)) + 1;
const GMW = rowW(GH - 1);
const NEXT_KF = [1, 2, 3, 4, 5, 0];

/** Build a tree whose whole sprite (crown included) is at most maxH tall, shrinking it if needed. */
export function fitTree(kind, h, seed, d, maxH) {
  let s = buildTree(kind, h, seed, d);
  for (let i = 0; i < 4 && s.h > maxH; i++) { h = Math.max(6, h * (maxH - 2) / s.h); s = buildTree(kind, h, seed, d); }
  return s;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class ForestRenderer {
  constructor(forest, clearDefs, world) {
    this.forest = forest;
    this.clearDefs = clearDefs;
    this.world = world;
    this.spr = new Map();
    this.cv = new LRU(1400);
    this.ground = new LRU(200);
    this.groundMaps = new LRU(80);
  }

  /** Material sprite by key, built on first use. */
  sprite(key, make) { let s = this.spr.get(key); if (!s) { s = make(); this.spr.set(key, s); } return s; }
  canvas(key, s, layer, kf) { const k = key + '|' + kf + '|' + layer; let c = this.cv.get(k); if (!c) { c = recolor(s, layer, kf); this.cv.set(k, c); } return c; }
  treeSprite(t) { return this.sprite('t' + t.seed, () => fitTree(t.kind, t.h, t.seed, 3, GY - 8)); }
  propKey(p) { return 'p' + p.k + (p.v % 6); }
  propSprite(p) { return this.sprite(this.propKey(p), () => buildProp(p.k, p.v % 6, 900 + (p.v % 6) * 53 + p.k.length * 7)); }
  drapeSprite(d) { return this.sprite('d' + d.v, () => buildDrape(d.v, 600 + d.v * 37)); }
  fgKey(f) { return 'fg' + f.kind + f.v; }
  fgSprite(f) { return this.sprite(this.fgKey(f), () => buildFg(f.kind, f.v, f.seed % 1000 + f.v * 31, H + 60)); }
  runeKey(x) { return 'rune' + ((Math.abs(x) * 7 + (x < 0 ? 3 : 0)) | 0); }
  runeSprite(x) { const seed = (Math.abs(x) * 7 + (x < 0 ? 3 : 0)) | 0; return this.sprite('rune' + seed, () => fitTree('runeOak', 200 + (seed % 5) * 14, seed, 3, GY - 8)); }
  groundRange(x0, x1) { return [Math.floor(x0 / GCW), Math.floor(x1 / GCW)]; }
  lmKey(l) { return 'lm' + l.k + (l.v % 3); }
  lmSprite(l) { return this.sprite(this.lmKey(l), () => buildLandmark(l.k, l.v % 3, 5000 + (l.v % 3) * 71 + l.k.length * 13)); }
  bridgeKey(st) { return 'br' + st.w; }
  bridgeSprite(st) { return this.sprite(this.bridgeKey(st), () => buildBridge(st.w * 2 + 8, 300 + st.w)); }
  cliffSprite(side) {
    return this.sprite('cliff' + side, () => {
      const s = buildCliffEnd(GY + 2, 4100);
      if (side > 0) return s;
      const m = new Uint8Array(s.m.length);               // mirrored for the left end of the world
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) m[y * s.w + x] = s.m[y * s.w + (s.w - 1 - x)];
      return { ...s, m, ax: s.w - 1, marks: s.marks.map((k) => ({ ...k, x: s.w - 1 - k.x })) };
    });
  }
  fallKey(st) { return 'fall' + Math.round(st.fall * 10) + ':' + (st.seed % 3); }
  fallSprite(st) { return this.sprite(this.fallKey(st), () => buildFallCliff(st.fall, 800 + (st.seed % 3) * 17)); }
  /** Background waterfall cliff canvas (back-layer palette, so it sits in the haze with the far trees). */
  fallCanvas(st, kf) { return this.canvas(this.fallKey(st), this.fallSprite(st), L_BACK, kf); }

  /** Everything this world can show, as small steps (material sprites and ground maps). Used by the loader. */
  *preloadMaterials(clearDefs) {
    for (const t of this.forest.trees) { this.treeSprite(t); yield; }
    for (const c of clearDefs) { this.runeSprite(c.x); yield; }
    for (const p of this.forest.props) if (p.k !== 'grass') this.propSprite(p);
    yield;
    for (const d of this.forest.drapes) this.drapeSprite(d);
    for (const f of this.forest.fg) if (f.kind !== 'grass') this.fgSprite(f);
    yield;
    for (const l of this.forest.landmarks) this.lmSprite(l);
    yield;
    for (const st of this.world.streams) { this.bridgeSprite(st); if (st.fall) this.fallSprite(st); }
    yield;
    this.cliffSprite(1); this.cliffSprite(-1);
    yield;
    const lim = CFG.world.halfWidth + W;
    for (let k = Math.floor(-lim / GCW); k <= Math.floor(lim / GCW); k++) { this.groundMap(k); yield; }
  }

  /** Palette canvases for one keyframe around a camera position (steps). */
  *preloadView(camX, kf, reach = W / 2 + 320) {
    for (const t of this.forest.trees) if (!t.hidden && Math.abs(t.x - camX) < reach) { this.canvas('t' + t.seed, this.treeSprite(t), L_GP, kf); yield; }
    for (const c of this.clearDefs) if (Math.abs(c.x - camX) < reach) { this.canvas(this.runeKey(c.x), this.runeSprite(c.x), L_GP, kf); yield; }
    for (const p of this.forest.props) if (p.k !== 'grass' && Math.abs(p.x - camX) < reach) this.canvas(this.propKey(p), this.propSprite(p), L_GP, kf);
    for (const d of this.forest.drapes) if (Math.abs(d.x - camX) < reach) this.canvas('d' + d.v, this.drapeSprite(d), L_GP, kf);
    yield;
    for (const f of this.forest.fg) if (f.kind !== 'grass' && Math.abs(f.x - camX) < reach * 1.4) this.canvas(this.fgKey(f), this.fgSprite(f), L_FG, kf);
    for (const l of this.forest.landmarks) if (Math.abs(l.x - camX) < reach) this.canvas(this.lmKey(l), this.lmSprite(l), L_GP, kf);
    for (const st of this.world.streams) if (Math.abs(st.x - camX) < reach * 1.6) { this.canvas(this.bridgeKey(st), this.bridgeSprite(st), L_GP, kf); if (st.fall) this.fallCanvas(st, kf); }
    const [k0, k1] = this.groundRange(camX - reach, camX + reach);
    for (let k = k0; k <= k1; k++) { this.groundCanvas(k, kf); yield; }
  }

  /**
   * Runtime warm-up, a little each frame: material sprites for trees coming into view, and palette canvases
   * for the current keyframes plus the next one, so neither walking nor a change of light ever hitches.
   */
  prewarm(camX, atm, budgetMs = 3) {
    const t0 = performance.now(), over = () => performance.now() - t0 > budgetMs;
    for (const t of this.forest.trees) {
      if (t.hidden || Math.abs(t.x - camX) > W / 2 + 520 || this.spr.has('t' + t.seed)) continue;
      this.treeSprite(t);
      if (over()) return;
    }
    const kfs = [atm.kA, atm.kB];
    if (atm.t > 0.25 || atm.kA === atm.kB) kfs.push(NEXT_KF[atm.kB]);
    const reach = W / 2 + 260;
    for (const kf of kfs) {
      for (const t of this.forest.trees) {
        if (t.hidden || Math.abs(t.x - camX) > reach || this.cv.has('t' + t.seed + '|' + kf + '|' + L_GP)) continue;
        this.canvas('t' + t.seed, this.treeSprite(t), L_GP, kf);
        if (over()) return;
      }
      for (const l of this.forest.landmarks) {
        if (Math.abs(l.x - camX) > reach || this.cv.has(this.lmKey(l) + '|' + kf + '|' + L_GP)) continue;
        this.canvas(this.lmKey(l), this.lmSprite(l), L_GP, kf);
        if (over()) return;
      }
      for (const st of this.world.streams) {
        if (Math.abs(st.x - camX) > reach * 1.6) continue;
        if (!this.cv.has(this.bridgeKey(st) + '|' + kf + '|' + L_GP)) { this.canvas(this.bridgeKey(st), this.bridgeSprite(st), L_GP, kf); if (over()) return; }
        if (st.fall && !this.cv.has(this.fallKey(st) + '|' + kf + '|' + L_BACK)) { this.fallCanvas(st, kf); if (over()) return; }
      }
      for (const side of [-1, 1]) {
        const c = this.world.caves.find((k) => k.side === side);
        if (c && Math.abs(c.x - camX) < reach + 500 && !this.cv.has('cliff' + side + '|' + kf + '|' + L_GP)) { this.canvas('cliff' + side, this.cliffSprite(side), L_GP, kf); if (over()) return; }
      }
      for (const p of this.forest.props) {
        if (p.k === 'grass' || p.hidden || Math.abs(p.x - camX) > reach) continue;
        const key = this.propKey(p);
        if (this.cv.has(key + '|' + kf + '|' + L_GP)) continue;
        this.canvas(key, this.propSprite(p), L_GP, kf);
        if (over()) return;
      }
      const [k0, k1] = this.groundRange(camX - reach, camX + reach);
      for (let k = k0; k <= k1; k++) if (!this.ground.has(k + ':' + kf)) { this.groundCanvas(k, kf); if (over()) return; }
    }
  }

  /** Draw a sprite with its upper part displaced by wind, in horizontal bands (trunk stays planted). */
  swayDraw(ctx, c, s, x, y, amp) {
    const sw = s.sway;
    if (!amp || sw <= 2) { ctx.drawImage(c, x, y); return; }
    let y0 = 0;
    while (y0 < sw) {
      const off = Math.round(amp * Math.pow((sw - y0) / sw, 1.6));
      let y1 = y0 + 2;
      while (y1 < sw && Math.round(amp * Math.pow((sw - y1) / sw, 1.6)) === off) y1 += 2;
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
      if (sx < -260 || sx > W + 262) continue;
      const s = this.treeSprite(t), x = sx - s.ax;
      if (x > W + 2 || x + s.w < 0) continue;
      const y = GY + 2 - s.h;
      const key = 't' + t.seed;
      ctx.drawImage(this.canvas(key, s, L_GP, atm.kA), x, y);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; ctx.drawImage(this.canvas(key, s, L_GP, atm.kB), x, y); ctx.globalAlpha = 1; }
    }
  }

  /** Marked ancient tree; returns the rune's screen position. */
  drawRuneTree(ctx, t, x, atm, rot = 0, alpha = 1, shake = 0) {
    const key = this.runeKey(t.x), s = this.runeSprite(t.x);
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
      const key = this.propKey(p), s = this.propSprite(p);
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
      const key = 'd' + d.v, s = this.drapeSprite(d);
      const x = Math.round(d.x - camX + W / 2 - s.ax);
      if (x > W || x + s.w < 0) continue;
      const vis = s.h * (0.3 + 0.7 * clamp((d.drop - 0.4) / 0.6, 0, 1));
      const y = Math.round(vis - s.h);
      ctx.drawImage(this.canvas(key, s, L_GP, atm.kA), x, y);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; ctx.drawImage(this.canvas(key, s, L_GP, atm.kB), x, y); ctx.globalAlpha = 1; }
    }
  }

  /** Draw a material sprite with the keyframe crossfade. */
  blitKf(ctx, key, s, layer, atm, x, y) {
    ctx.drawImage(this.canvas(key, s, layer, atm.kA), x, y);
    if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; ctx.drawImage(this.canvas(key, s, layer, atm.kB), x, y); ctx.globalAlpha = 1; }
  }

  /** The rock walls at both ends of the world, with the caves the shadows pour out of. */
  drawCliffs(ctx, camX, atm, emit) {
    for (const c of this.world.caves) {
      const s = this.cliffSprite(c.side), mouth = s.marks[0];
      const sxm = Math.round(c.x - camX + W / 2), x = sxm - mouth.x, y = GY + 2 - s.h;
      if (x > W + 2 || x + s.w < 0) continue;
      this.blitKf(ctx, 'cliff' + c.side, s, L_GP, atm, x, y);
      emit.push({ t: 'cave', x: sxm, y: y + mouth.y, w: mouth.w, h: mouth.h, side: c.side });
    }
  }

  /** Cabins, stone circles, shrines, statues...; their candles, lanterns, runes and fungi become lights. */
  drawLandmarks(ctx, camX, atm, emit) {
    for (const l of this.forest.landmarks) {
      const sx = Math.round(l.x - camX + W / 2);
      if (sx < -120 || sx > W + 122) continue;
      const s = this.lmSprite(l), x = sx - s.ax, y = GY + 2 - s.h;
      if (x > W + 2 || x + s.w < 0) continue;
      this.blitKf(ctx, this.lmKey(l), s, L_GP, atm, x, y);
      for (const m of s.marks) emit.push({ t: m.t === 'candle' ? 'lamp' : m.t === 'fungus' ? 'fung' : m.t, x: x + m.x, y: y + m.y, small: true, ph: l.x + m.x });
    }
  }

  /**
   * Streams crossing the path: each ground row gets its strip of water (wider toward the viewer, so the
   * stream runs out of the scene at you), with ripples flowing downstream and muddy, reedy banks.
   */
  drawStreams(ctx, camX, atm, time) {
    const hor = atm.hor, top = atm.top, rgbs = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    for (const st of this.world.streams) {
      const c0 = (st.x - camX) * 1 + W / 2;
      if (c0 < -st.w * 3 - 20 || c0 > W + st.w * 3 + 20) continue;
      for (let r = GTOP; r < GH; r++) {
        const p = rowP(r), z = (r - GTOP + 0.5) / GD, y = GY - GTOP + r;
        const cx = (st.x - camX) * p + W / 2, hw = st.w * p * (1 + z * 0.75) + Math.sin(r * 0.9 + st.seed) * 0.8;
        const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
        // sky reflected at the far end, deep green-blue toward the viewer
        const k = 0.55 - z * 0.45;
        const col = [28 + (hor[0] - 28) * k, 58 + (hor[1] - 58) * k, 66 + (hor[2] - 66) * k];
        ctx.fillStyle = rgbs(col); ctx.fillRect(x0, y, x1 - x0, 1);
        ctx.fillStyle = 'rgb(46,38,28)'; ctx.fillRect(x0 - 1, y, 1, 1); ctx.fillRect(x1, y, 1, 1);
        if (hash(r, 1, st.seed) < 0.4) { ctx.fillStyle = 'rgb(58,72,40)'; ctx.fillRect(x0 - 2, y, 1, 1); }
        // ripples drifting downstream (toward the viewer)
        const band = Math.floor(r - time * (6 + st.w * 0.3));
        const n = Math.max(1, Math.round(hw / 3));
        ctx.fillStyle = `rgba(${Math.min(255, top[0] + 120) | 0},${Math.min(255, top[1] + 120) | 0},${Math.min(255, top[2] + 110) | 0},0.55)`;
        for (let i = 0; i < n; i++) {
          if (hash(i, band, st.seed) > 0.3) continue;
          const hx = x0 + 1 + Math.floor(hash(i, band + 7919, st.seed) * Math.max(1, x1 - x0 - 3));
          ctx.fillRect(hx, y, 1 + Math.round(z * 3 * hash(i, band, st.seed + 3)), 1);
        }
      }
      // footbridge on the walking line
      const b = this.bridgeSprite(st), bx = Math.round(c0) - b.ax;
      this.blitKf(ctx, this.bridgeKey(st), b, L_GP, atm, bx, GY + 3 - b.h);
    }
  }

  // ---------------------------------------------------------------- ground
  /**
   * Material map for one chunk of the perspective ground. Row r holds the strip of floor at that depth;
   * its pixels are sampled in world x at the row's own scale, so content stays fixed to the world while
   * nearer rows scroll faster - which is what makes the floor read as receding into the scene.
   */
  groundMap(k) {
    let B = this.groundMaps.get(k);
    if (B) return B;
    B = new IBuf(GMW, GH);
    const F = this.forest, x0 = k * GCW, seed = 77;
    const put = (i, r, m) => { if (i >= 0 && i < GMW && r >= 0 && r < GH) B.m[r * GMW + i] = m; };
    for (let r = 0; r < GH; r++) {
      const p = rowP(r), wr = rowW(r), z = r < GTOP ? 0 : (r - GTOP + 0.5) / GD;
      for (let i = 0; i < wr; i++) {
        const wx = x0 + i / p, ix = Math.floor(wx);
        const grass = F.param('grass', wx), litter = F.param('litter', wx);
        const h1 = hash(ix, 1, seed), h2 = hash(ix, 2, seed);
        if (r < GTOP) {
          // short blades and moss standing on the walking line
          const bl = grass > 0.35 && h1 < grass * 0.8 ? Math.round(h2 * 3 * grass) : (h1 < 0.15 ? 1 : 0);
          if (r >= GTOP - bl) B.m[r * GMW + i] = grass > 0.35 ? at('GRASS', r === GTOP - bl ? 2 : 1) : at('MOSS', 1);
          continue;
        }
        // floor: far rows catch the light, near rows sink into shade; dithered value noise breaks it up
        const n = vnoise(wx, r * 3.1, seed, 7) * 0.6 + vnoise(wx, r * 1.3, seed + 3, 23) * 0.4;
        const dith = ((ix + r) & 1) * 0.06;
        let v = 0.95 - z * 0.75 + (n - 0.5) * 0.7 + dith;
        if (r === GTOP) v += 0.25;
        const lush = grass > 0.35 ? 1 : grass > 0.18 && hash(ix, r, seed + 9) < (grass - 0.18) * 6 ? 1 : 0;
        let m;
        if (lush) m = lv('GRASS', clamp(v, 0, 0.99));
        else {
          const h3 = hash(ix, r, seed + 4);
          if (h3 < litter * 0.22 * (0.4 + z)) m = at('LITTER', h3 < litter * 0.08 ? 1 : 0);
          else if (n > 0.55) m = lv('MOSS', clamp(v, 0, 0.99));
          else m = lv('FLOOR', clamp(v + 0.1, 0, 0.99));
        }
        B.m[r * GMW + i] = m;
      }
    }
    // grass blades on a global grid (identical in every chunk that reaches them, so seams never show);
    // they grow taller and bolder toward the viewer
    const NB = 7;
    for (let c = Math.floor((x0 - 12) / 3); c <= Math.ceil((x0 + GCW + 12) / 3); c++) {
      for (let b = 0; b < NB; b++) {
        const hb = hash(c, b, seed + 21);
        const bx = c * 3 + hash(c, b, seed + 22) * 3;
        const grass = F.param('grass', bx);
        if (hb > 0.08 + grass * 0.55) continue;
        const r0 = GTOP + Math.floor(((b + hash(c, b, seed + 23)) / NB) * GD);
        const z = (r0 - GTOP + 0.5) / GD;
        const len = 1 + Math.round(z * (2 + 5 * hash(c, b, seed + 24)) * (0.5 + grass * 0.7));
        const lean = (hash(c, b, seed + 25) - 0.5) * 1.6;
        const fern = grass < 0.3;
        for (let j = 0; j <= len; j++) {
          const r = r0 - j; if (r < GTOP - 1) break;
          const p = rowP(Math.max(r, GTOP)), i = Math.round((bx - x0) * p + lean * j);
          const tip = j === len, m = fern ? at('MOSS', tip ? 2 : 1) : at('GRASS', tip ? 2 : j > len / 2 ? 1 : 0);
          put(i, r, m);
          if (z > 0.6 && j < len * 0.5) put(i + 1, r, at(fern ? 'MOSS' : 'GRASS', 0));
        }
      }
    }
    // a few stones half sunk into the floor
    for (let i = 0; i < 3; i++) {
      if (hash(k, i, 31) > 0.5) continue;
      const wx = x0 + hash(k, i, 32) * GCW, r0 = GTOP + 3 + Math.floor(hash(k, i, 33) * (GD - 6)), z = (r0 - GTOP) / GD;
      const rx = 1.5 + z * 4 * hash(k, i, 34), ry = 0.8 + z * 1.6, p = rowP(r0), cx = (wx - x0) * p;
      for (let y = Math.floor(r0 - ry); y <= r0 + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x - cx) / rx, dy = (y - r0) / ry; if (dx * dx + dy * dy > 1) continue;
        put(x, y, at('ROCK', dy < -0.3 ? 2 : dy > 0.4 ? 0 : 1));
      }
    }
    this.groundMaps.set(k, B);
    return B;
  }

  groundCanvas(k, kf) {
    let c = this.ground.get(k + ':' + kf);
    if (!c) { const B = this.groundMap(k); c = recolor({ w: B.w, h: B.h, m: B.m }, L_GP, kf); this.ground.set(k + ':' + kf, c); }
    return c;
  }

  invalidateGround() { /* the floor no longer depends on which trees stand */ }

  drawGround(ctx, camX, atm) {
    for (const [kf, a] of [[atm.kA, 1], [atm.kB, atm.t]]) {
      if (a <= 0.01 || (a < 1 && kf === atm.kA)) continue;
      ctx.globalAlpha = a;
      for (let r = 0; r < GH; r++) {
        const p = rowP(r), wr = rowW(r), y = GY - GTOP + r;
        const k0 = Math.floor((camX - (W / 2 + 4) / p) / GCW), k1 = Math.floor((camX + (W / 2 + 6) / p) / GCW);
        for (let k = k0; k <= k1; k++) {
          const sx = Math.round((k * GCW - camX) * p + W / 2);
          ctx.drawImage(this.groundCanvas(k, kf), 0, r, wr, 1, sx, y, wr, 1);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- foreground
  drawForeground(ctx, camX, atm, wind, time) {
    const p = PARALLAX.fg;
    for (const f of this.forest.fg) {
      const sx = Math.round((f.x - camX) * p + W / 2);
      if (sx < -160 || sx > W + 160) continue;
      if (f.kind === 'grass') { this.fgGrass(ctx, f, sx, atm, wind, time); continue; }
      if (f.kind === 'branch' || f.kind === 'trunk') continue;   // nothing may hang in from (or be cut by) the top edge
      const key = this.fgKey(f), s = this.fgSprite(f);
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
