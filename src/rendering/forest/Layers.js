// Background depth layers (mountains, very distant forest, distant woodland, middle distance, back row).
// Each layer is composed in chunks: trees from a per-layer sprite pool are blitted into one material
// map per chunk, then the map is recoloured with that layer's palette for the current keyframes and
// cached. Drawing a layer is a couple of drawImage calls per visible chunk, crossfaded between keyframes.
import { CFG } from '../../config.js';
import { buildTree, IBuf, hash, vnoise, cluster } from './TreeArt.js';
import { recolor, LRU } from './SpriteBank.js';
import { L_BACK, L_MID, L_DIST, L_FAR, L_MOUNT, lv, at } from './Materials.js';
import { TREE_KINDS, PARALLAX } from '../../world/ForestGenerator.js';
import { fitTree } from './ForestRenderer.js';
import { mulberry32 } from '../../core/util.js';

const W = CFG.view.w, GY = CFG.view.groundY;
const CW = 256;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const LAYER_SPEC = {
  mount: { id: L_MOUNT, p: PARALLAX.mount, top: GY - 190, bot: GY - 20 },
  far: { id: L_FAR, p: PARALLAX.far, top: GY - 120, bot: GY + 4, base: GY - 46, scale: 0.13, d: 0, ridge: 9, under: 0.7 },
  dist: { id: L_DIST, p: PARALLAX.dist, top: GY - 170, bot: GY + 4, base: GY - 30, scale: 0.25, d: 1, ridge: 5, under: 0.8 },
  mid: { id: L_MID, p: PARALLAX.mid, top: 0, bot: GY + 4, base: GY - 14, scale: 0.45, d: 2, ridge: 2, under: 1 },
  back: { id: L_BACK, p: PARALLAX.back, top: 0, bot: GY + 4, base: GY - 3, scale: 0.68, d: 3, ridge: 0, under: 1 },
};

export class Layers {
  constructor(forest) {
    this.forest = forest;
    this.pool = new Map();          // layer:kind:v -> material sprite
    this.maps = new LRU(160);       // layer:chunk -> material map
    this.canv = new LRU(260);       // layer:chunk:kf -> canvas
  }

  sprite(name, kind, v) {
    const key = name + ':' + kind + ':' + v;
    let s = this.pool.get(key);
    if (!s) {
      const S = LAYER_SPEC[name], K = TREE_KINDS[kind];
      const h = Math.max(5, (K.hr[0] + (K.hr[1] - K.hr[0]) * (v / 3 + 0.12)) * S.scale);
      // never taller than the room between this layer's ridge and the top of its chunk buffer
      s = fitTree(kind, h, 7000 + v * 131 + name.length * 977 + kind.length * 31, S.d, Math.round(S.base - S.ridge * 1.4 - S.top) - 2);
      this.pool.set(key, s);
    }
    return s;
  }

  ridgeY(name, u) {
    const S = LAYER_SPEC[name];
    if (!S.ridge) return S.base;
    return S.base - S.ridge * (0.5 + 0.35 * Math.sin(u * 0.011 + name.length) + 0.25 * Math.sin(u * 0.037 + 2.1) + 0.12 * Math.sin(u * 0.09));
  }

  /** Material map for one chunk of one layer. */
  chunkMap(name, k) {
    const key = name + ':' + k;
    let B = this.maps.get(key);
    if (B) return B;
    const S = LAYER_SPEC[name], H = S.bot - S.top;
    B = new IBuf(CW, H);
    const u0 = k * CW;
    if (name === 'mount') { this.paintMountains(B, u0, S); this.maps.set(key, B); return B; }
    const list = this.forest.layers[name];
    const reach = 160 * S.scale + 40;
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].u < u0 - reach) lo = m + 1; else hi = m; }
    const items = [];
    for (let i = lo; i < list.length && list[i].u < u0 + CW + reach; i++) items.push({ e: list[i], s: this.sprite(name, list[i].kind, list[i].v) });
    items.sort((a, b) => b.s.h - a.s.h || a.e.u - b.e.u);           // tall trees further back
    for (const { e, s } of items) {
      const bx = e.u - u0 - s.ax, by = Math.round(this.ridgeY(name, e.u)) - S.top - s.h + 1;
      blit(B, s, bx, by);
    }
    this.paintFloor(B, name, u0, S);
    this.maps.set(key, B);
    return B;
  }

  /** The layer's forest floor: undergrowth silhouettes over the tree bases, then solid ground. */
  paintFloor(B, name, u0, S) {
    const seed = name.length * 101;
    for (let x = 0; x < CW; x++) {
      const u = u0 + x, base = Math.round(this.ridgeY(name, u)) - S.top;
      const bump = Math.round((S.under * (2 + 4 * vnoise(u, 0, seed, 7) + 3 * vnoise(u, 0, seed + 1, 2.5))) * (name === 'far' ? 0.6 : 1));
      for (let y = base - bump; y < B.h; y++) {
        const dd = y - (base - bump);
        const m = dd === 0 ? at('FLOOR', 2) : dd < 3 ? at('FLOOR', 1) : at('FLOOR', 0);
        B.m[y * CW + x] = m;
      }
    }
    // a few shrub masses along the floor line for the nearer layers
    if (S.d >= 2) {
      const r = mulberry32(u0 * 7 + seed);
      for (let i = 0; i < 5; i++) {
        const x = r() * CW, base = this.ridgeY(name, u0 + x) - S.top, rr = 3 + r() * 5 * S.scale * 2;
        cluster(B, r, x, base - rr * 0.4, rr * 1.6, rr, r() < 0.5 ? 'LEAFE' : 'NEEDLE', { d: S.d, seed: u0 + i, bias: -0.2, flat: 0.5 });
      }
    }
  }

  paintMountains(B, u0, S) {
    const ridges = [
      { base: 92, amp: [46, 22, 10, 4], f: [0.0042, 0.011, 0.031, 0.08], ph: 1.3, lvl: 0 },
      { base: 128, amp: [26, 14, 6, 3], f: [0.006, 0.017, 0.044, 0.11], ph: 4.1, lvl: 1 },
    ];
    for (const R of ridges) {
      const yAt = (u) => R.base - R.amp.reduce((s, a, i) => s + a * (0.5 + 0.5 * Math.sin(u * R.f[i] + R.ph * (i + 1))), 0) + 30;
      for (let x = 0; x < CW; x++) {
        const u = u0 + x, y0 = Math.round(yAt(u)), slope = yAt(u + 2) - yAt(u - 2);
        const peak = y0 < R.base - 18;
        for (let y = Math.max(0, y0); y < B.h; y++) {
          const dd = y - y0;
          let v = 0.55 - slope * 0.09 - dd * 0.004 - R.lvl * 0.1;
          if (hash(x >> 2, y >> 3, R.lvl) < 0.08) v -= 0.15;
          let m = lv('MOUNT', clamp(v, 0.02, 0.74));
          if (peak && R.lvl === 0 && dd < 2 + (R.base - 18 - y0) * 0.35 && slope < 1.2) m = at('MOUNT', 3);
          B.m[y * CW + x] = m;
        }
      }
    }
  }

  canvas(name, k, kf) {
    const key = name + ':' + k + ':' + kf;
    let c = this.canv.get(key);
    if (!c) { const B = this.chunkMap(name, k); c = recolor({ w: B.w, h: B.h, m: B.m }, LAYER_SPEC[name].id, kf); this.canv.set(key, c); }
    return c;
  }

  /** Chunk indices of a layer visible from camera x. */
  range(name, camX) {
    const off = camX * LAYER_SPEC[name].p - W / 2;
    return [Math.floor(off / CW), Math.floor((off + W + 2) / CW)];
  }

  /** Loader steps: every chunk map the camera can ever reach. */
  *preloadMaps() {
    const lim = CFG.world.halfWidth - W / 2 + 20;
    for (const name of Object.keys(LAYER_SPEC)) {
      const [a] = this.range(name, -lim), [, b] = this.range(name, lim);
      for (let k = a; k <= b; k++) { this.chunkMap(name, k); yield; }
    }
  }
  /** Loader steps: palette canvases for one keyframe around a camera position. */
  *preloadView(camX, kf) {
    for (const name of Object.keys(LAYER_SPEC)) {
      const [a, b] = this.range(name, camX);
      for (let k = a - 1; k <= b + 1; k++) { this.canvas(name, k, kf); yield; }
    }
  }
  /** Runtime warm-up of the chunks about to scroll in and of the next keyframe. */
  prewarm(camX, kfs, over) {
    for (const kf of kfs) for (const name of Object.keys(LAYER_SPEC)) {
      const [a, b] = this.range(name, camX);
      for (let k = a - 1; k <= b + 1; k++) {
        if (this.canv.has(name + ':' + k + ':' + kf)) continue;
        this.canvas(name, k, kf);
        if (over()) return;
      }
    }
  }

  /** camX may be fractional: on the high-resolution display the layer then glides by sub-pixel steps. */
  draw(ctx, name, camX, atm) {
    const S = LAYER_SPEC[name];
    const off = camX * S.p - W / 2;
    const k0 = Math.floor(off / CW), k1 = Math.floor((off + W + 2) / CW);
    for (let k = k0; k <= k1; k++) {
      const x = k * CW - off;
      ctx.drawImage(this.canvas(name, k, atm.kA), x, S.top);
      if (atm.kB !== atm.kA && atm.t > 0.01) { ctx.globalAlpha = atm.t; ctx.drawImage(this.canvas(name, k, atm.kB), x, S.top); ctx.globalAlpha = 1; }
    }
  }
}

/** Copy a material sprite into a material buffer (non-zero pixels only). */
export function blit(B, s, bx, by) {
  const W2 = B.w, H2 = B.h;
  for (let y = 0; y < s.h; y++) {
    const yy = by + y; if (yy < 0 || yy >= H2) continue;
    const row = y * s.w, drow = yy * W2;
    for (let x = 0; x < s.w; x++) {
      const v = s.m[row + x]; if (!v) continue;
      const xx = bx + x; if (xx < 0 || xx >= W2) continue;
      B.m[drow + xx] = v;
    }
  }
}
