// Seeded forest composition, pure data (runs headless). The world is divided into regions with
// distinct characters — meadows, glades, birch stands, pine stands, dense and dark woods, ancient
// groves, deadwood — whose parameters blend smoothly across borders. Every depth layer, the canopy,
// light shafts, fog and the woodland floor are placed from those parameters.
import { RNG, clamp } from '../core/util.js';
import { CFG } from '../config.js';

// Gameplay-plane trees must always fit on screen, crown included (a tree sprite is h + 6 px tall and
// stands 2 px below the walking line). Tall kinds are compressed smoothly toward this ceiling.
const MAXH = CFG.view.groundY - 12;
export function fitHeight(h) {
  const knee = MAXH * 0.8;
  if (h <= knee) return Math.round(h);
  return Math.round(knee + (MAXH - knee) * (1 - Math.exp(-(h - knee) / (MAXH - knee))));
}

/** Gameplay-plane size ranges (px), trunk width as a fraction of height, wind flexibility. */
export const TREE_KINDS = {
  oakAncient: { hr: [200, 270], tw: 0.078, flex: 0.45 },
  rootGiant: { hr: [340, 420], tw: 0.072, flex: 0.3 },
  beechTall: { hr: [220, 300], tw: 0.04, flex: 0.8 },
  ashSparse: { hr: [190, 260], tw: 0.034, flex: 1 },
  birch: { hr: [160, 235], tw: 0.026, flex: 1.2 },
  birchTwin: { hr: [170, 235], tw: 0.044, flex: 1.2 },
  sapling: { hr: [34, 78], tw: 0.03, flex: 1.6 },
  youngOak: { hr: [90, 150], tw: 0.058, flex: 0.9 },
  elmVase: { hr: [210, 280], tw: 0.052, flex: 0.7 },
  leaner: { hr: [150, 215], tw: 0.04, flex: 1 },
  halfBare: { hr: [170, 235], tw: 0.05, flex: 0.8 },
  coppice: { hr: [120, 185], tw: 0.07, flex: 1.1 },
  deadSnag: { hr: [130, 225], tw: 0.034, flex: 0.25 },
  brokenTrunk: { hr: [50, 105], tw: 0.17, flex: 0 },
  spruce: { hr: [170, 290], tw: 0.03, flex: 0.6 },
  spruceOld: { hr: [240, 340], tw: 0.036, flex: 0.5 },
  firYoung: { hr: [45, 105], tw: 0.04, flex: 1 },
  pineTall: { hr: [240, 340], tw: 0.028, flex: 0.7 },
  pineLean: { hr: [180, 265], tw: 0.028, flex: 0.8 },
};

// gp/back/mid/dist/far: density per depth layer; canopy: overhead closure; fog; rays: chance of light shafts
export const REGION_TYPES = {
  clearing: { gp: 0, back: 0.12, mid: 0.38, dist: 0.6, far: 0.85, canopy: 0, fog: 0.35, rays: 0, floor: 'clear', grass: 1, litter: 0.1, mix: { youngOak: 1, birch: 1, beechTall: 1, spruce: 1 } },
  meadow: { gp: 0.03, back: 0.12, mid: 0.3, dist: 0.55, far: 0.85, canopy: 0, fog: 0.6, rays: 0, floor: 'meadow', grass: 1, litter: 0, mix: { oakAncient: 1, birch: 1, sapling: 1, youngOak: 1.2, deadSnag: 0.4, firYoung: 0.6 } },
  glade: { gp: 0.13, back: 0.32, mid: 0.55, dist: 0.8, far: 0.9, canopy: 0.12, fog: 0.62, rays: 0.6, floor: 'glade', grass: 0.8, litter: 0.2, mix: { birch: 2, sapling: 2, youngOak: 2, beechTall: 1, firYoung: 1, ashSparse: 1 } },
  sparse: { gp: 0.3, back: 0.45, mid: 0.7, dist: 0.9, far: 1, canopy: 0.35, fog: 0.45, rays: 0.8, floor: 'forest', grass: 0.4, litter: 0.6, mix: { pineTall: 3, beechTall: 2, ashSparse: 2, spruce: 1, sapling: 1 } },
  mixed: { gp: 0.5, back: 0.75, mid: 0.85, dist: 1, far: 1, canopy: 0.5, fog: 0.4, rays: 0.6, floor: 'forest', grass: 0.3, litter: 0.7, mix: { beechTall: 2, oakAncient: 0.6, elmVase: 1.5, spruce: 1.5, ashSparse: 1, youngOak: 1, leaner: 0.8, halfBare: 0.6, coppice: 1, sapling: 1, deadSnag: 0.3 } },
  dense: { deep: 0.45, gp: 0.9, back: 1, mid: 1, dist: 1, far: 1, canopy: 0.85, fog: 0.35, rays: 0.4, floor: 'deep', grass: 0.1, litter: 0.9, mix: { spruce: 2, spruceOld: 1.5, beechTall: 1.5, elmVase: 1, oakAncient: 0.6, firYoung: 1, coppice: 0.6, brokenTrunk: 0.4 } },
  dark: { deep: 1, gp: 1.05, back: 1, mid: 1, dist: 1, far: 1, canopy: 1, fog: 0.75, rays: 0.15, floor: 'dark', grass: 0, litter: 1, mix: { spruceOld: 2, rootGiant: 0.5, oakAncient: 1, deadSnag: 0.8, brokenTrunk: 0.8, spruce: 1, halfBare: 0.6 } },
  ancient: { deep: 0.35, gp: 0.42, back: 0.7, mid: 0.9, dist: 1, far: 1, canopy: 0.75, fog: 0.6, rays: 0.75, floor: 'ancient', grass: 0.1, litter: 0.8, mix: { rootGiant: 1.2, oakAncient: 2, elmVase: 0.8, brokenTrunk: 0.6, sapling: 0.6 } },
  pines: { gp: 0.55, back: 0.85, mid: 0.95, dist: 1, far: 1, canopy: 0.45, fog: 0.5, rays: 0.7, floor: 'needle', grass: 0.2, litter: 0.6, mix: { pineTall: 3, spruce: 2, spruceOld: 1, pineLean: 0.8, firYoung: 1.2, deadSnag: 0.3 } },
  birches: { gp: 0.5, back: 0.6, mid: 0.7, dist: 0.9, far: 1, canopy: 0.3, fog: 0.3, rays: 0.5, floor: 'glade', grass: 0.6, litter: 0.4, mix: { birch: 3, birchTwin: 1.5, sapling: 1, ashSparse: 0.8, youngOak: 0.5 } },
  saplings: { gp: 0.8, back: 0.5, mid: 0.7, dist: 0.9, far: 1, canopy: 0.2, fog: 0.35, rays: 0.4, floor: 'glade', grass: 0.6, litter: 0.3, mix: { sapling: 3, firYoung: 2, youngOak: 1.5, birch: 0.8, beechTall: 0.4 } },
  // the foot of the rock wall at the end of the world: scree, a few gnarled survivors, heavy mist
  rockfoot: { gp: 0.14, back: 0.35, mid: 0.6, dist: 0.85, far: 1, canopy: 0, fog: 0.85, rays: 0, floor: 'rocky', grass: 0.15, litter: 0.3, mix: { deadSnag: 2, pineLean: 1.5, spruceOld: 1, brokenTrunk: 1 } },
  deadwood: { gp: 0.4, back: 0.55, mid: 0.7, dist: 0.9, far: 1, canopy: 0.2, fog: 0.85, rays: 0.2, floor: 'dead', grass: 0.4, litter: 0.6, mix: { deadSnag: 3, brokenTrunk: 2, halfBare: 1.5, leaner: 1, spruceOld: 0.6, sapling: 0.4 } },
};

const FLOOR_PROPS = {
  clear: { grass: 4, flower: 1.2, rock: 0.4 },
  meadow: { grass: 5, flower: 3, rock: 0.6, shrub: 0.5, stone: 0.15 },
  glade: { grass: 3, flower: 2, fern: 2, shrub: 1, mush: 0.5, rock: 0.5, sapling: 0.6 },
  forest: { fern: 3, mush: 1, branch: 1.2, rock: 1, shrub: 1.2, grass: 1, log: 0.3, stub: 0.4, sapling: 0.6 },
  deep: { fern: 3, mush: 1.2, rock: 1.2, log: 0.5, branch: 1, stub: 0.6, stone: 0.2 },
  dark: { fern: 2.5, mush: 1.5, rock: 1.2, log: 0.6, stone: 0.4, branch: 1, stub: 0.6 },
  ancient: { stone: 1.2, rock: 1.5, fern: 2, mush: 1.2, log: 0.5, stub: 0.5 },
  needle: { fern: 1, rock: 1.2, branch: 1.5, mush: 0.8, sapling: 1, grass: 0.5 },
  dead: { branch: 2.5, log: 1, stub: 1.2, mush: 1.5, grass: 1, rock: 0.6 },
  rocky: { rock: 4, stone: 0.6, branch: 0.6, grass: 1, stub: 0.4 },
};

// which landmarks each kind of floor may hold (weights)
const LANDMARKS = {
  meadow: { stones: 1, well: 0.6, cart: 0.8, shrine: 0.8, waystone: 1 },
  glade: { shrine: 1, waystone: 0.8, cart: 0.5, stones: 0.6, well: 0.4 },
  forest: { cabin: 1, cart: 0.6, waystone: 0.8, shrine: 0.6, bigLog: 0.8 },
  deep: { bigLog: 1, statue: 0.8, cabin: 0.5, shrine: 0.4 },
  dark: { bigLog: 1, statue: 1, shrine: 0.3 },
  ancient: { statue: 1, stones: 1.2, bigLog: 0.5 },
  needle: { cabin: 1, waystone: 0.6, bigLog: 0.6 },
  dead: { cart: 1, bigLog: 1, statue: 0.5 },
};
/** Half-widths used to keep trees and props from crowding a landmark. */
export const LANDMARK_HALF = { cabin: 50, stones: 56, shrine: 18, cart: 34, statue: 16, well: 20, waystone: 14, bigLog: 82, fungi: 6 };

// parallax of each depth layer (gameplay = 1)
export const PARALLAX = { mount: 0.04, far: 0.1, dist: 0.22, mid: 0.42, back: 0.7, gp: 1, fg: 1.38 };

const PKEYS = ['gp', 'back', 'mid', 'dist', 'far', 'canopy', 'fog', 'rays', 'grass', 'litter', 'deep'];
const STEP = 8, XR = 6400;

function weighted(rng, w) {
  let tot = 0; for (const k in w) tot += w[k];
  let r = rng.next() * tot;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return Object.keys(w)[0];
}

export class Forest {
  constructor(seed, ctx) {
    this.seed = seed;
    const rng = new RNG((seed ^ 0x5f3759df) >>> 0);
    this.rng = rng;
    this.buildRegions(rng, ctx);
    this.buildParams();
    this.place(rng, ctx);
  }

  // ---------------------------------------------------------------- regions
  buildRegions(rng, ctx) {
    const R = [{ a: -140, b: 140, type: 'clearing' }];
    const forestPick = (d, prev) => {
      const w = d < 700 ? { mixed: 3, sparse: 2, birches: 2, pines: 1.5, saplings: 1 }
        : d < 1300 ? { mixed: 2, dense: 2, pines: 2, ancient: 1.2, sparse: 1, deadwood: 0.6 }
          : { dense: 2, dark: 2.5, ancient: 2, deadwood: 1.2, pines: 1 };
      if (prev) delete w[prev];
      return weighted(rng, w);
    };
    for (const side of [-1, 1]) {
      const zs = ctx.zones.filter((z) => z.side === side).map((z) => ({ a: Math.min(Math.abs(z.a), Math.abs(z.b)), b: Math.max(Math.abs(z.a), Math.abs(z.b)), kind: z.kind, biome: z.biome })).sort((p, q) => p.a - q.a);
      const out = [];
      const add = (a, b, type) => { if (b - a > 4) out.push({ a, b, type }); };
      let d = 140, prev = null;
      for (const z of zs) {
        if (z.a > d) { const t = d < 300 ? (rng.chance(0.5) ? 'saplings' : 'glade') : forestPick(d, prev); add(d, z.a, t); prev = t; }
        const a = Math.max(d, z.a);
        if (z.biome) {
          // a set piece: deep dark woods fade in through a dense fringe
          if (z.biome === 'dark' && z.b - a > 220) { add(a, a + 70, 'dense'); add(a + 70, z.b - 50, 'dark'); add(z.b - 50, z.b, 'dense'); }
          else add(a, z.b, z.biome);
          prev = z.biome;
        } else if (z.kind === 'rabbit') {
          const t = rng.chance(0.55) ? 'meadow' : 'glade';
          if (z.b - a > 170 && rng.chance(0.6)) {
            const edge = rng.range(60, 90), atStart = rng.chance(0.5), e = rng.chance(0.5) ? 'birches' : 'saplings';
            if (atStart) { add(a, a + edge, e); add(a + edge, z.b, t); } else { add(a, z.b - edge, t); add(z.b - edge, z.b, e); }
          } else add(a, z.b, t);
          prev = t;
        } else {
          if (z.b - a > 200 && rng.chance(0.65)) {
            const m = a + (z.b - a) * rng.range(0.35, 0.65);
            const t1 = forestPick(a, prev), t2 = forestPick(m, t1);
            add(a, m, t1); add(m, z.b, t2); prev = t2;
          } else { const t = forestPick(a, prev); add(a, z.b, t); prev = t; }
        }
        d = Math.max(d, z.b);
      }
      const foot = ctx.halfWidth - 340;
      while (d < foot) { const len = Math.min(foot - d, rng.range(220, 420)), t = forestPick(d, prev); add(d, d + len, t); prev = t; d += len; }
      add(foot, XR, 'rockfoot');
      for (const r of out) R.push(side > 0 ? r : { a: -r.b, b: -r.a, type: r.type });
    }
    R.sort((p, q) => p.a - q.a);
    this.regions = R;
  }

  regionAt(x) {
    const R = this.regions;
    let lo = 0, hi = R.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (R[m].a <= x) lo = m; else hi = m - 1; }
    return R[lo];
  }

  buildParams() {
    const n = Math.ceil((2 * XR) / STEP) + 1;
    this.P = {};
    for (const k of PKEYS) {
      let a = new Float32Array(n);
      for (let i = 0; i < n; i++) a[i] = REGION_TYPES[this.regionAt(-XR + i * STEP).type][k] ?? 0;
      for (let pass = 0; pass < 2; pass++) {       // gradual transitions (~±70px)
        const b = new Float32Array(n);
        let s = 0, c = 0; const rad = 9;
        for (let i = -rad; i <= rad; i++) if (i >= 0 && i < n) { s += a[i]; c++; }
        for (let i = 0; i < n; i++) {
          b[i] = s / c;
          const out = i - rad, inn = i + rad + 1;
          if (out >= 0) { s -= a[out]; c--; }
          if (inn < n) { s += a[inn]; c++; }
        }
        a = b;
      }
      this.P[k] = a;
    }
  }

  param(k, x) {
    const a = this.P[k], f = (x + XR) / STEP;
    const i = clamp(Math.floor(f), 0, a.length - 2), t = clamp(f - i, 0, 1);
    return a[i] * (1 - t) + a[i + 1] * t;
  }
  /** Average of a parameter over a span (smoother variation for far layers). */
  paramAvg(k, x, span) { let s = 0; for (let i = -2; i <= 2; i++) s += this.param(k, x + (i * span) / 4); return s / 5; }
  mixAt(x) { return REGION_TYPES[this.regionAt(x).type].mix; }
  floorAt(x) { return REGION_TYPES[this.regionAt(x).type].floor; }
  /** 0 open .. 1 under a closed canopy; drives daytime shade on the gameplay plane. */
  darkAt(x) { return clamp(this.param('canopy', x) * 0.85, 0, 1) * clamp((Math.abs(x) - 150) / 220, 0, 1); }

  // ---------------------------------------------------------------- placement
  place(rng, ctx) {
    const H = ctx.halfWidth;
    const blocked = (x, pad = 0) => {
      if (Math.abs(x) < 132 + pad) return true;
      for (const s of ctx.wallSlots) if (Math.abs(Math.abs(x) - s) < 22 + pad) return true;
      for (const c of ctx.camps) if (Math.abs(x - c.x) < 52 + pad) return true;
      for (const c of ctx.clearDefs) if (Math.abs(x - c.x) < 44 + pad) return true;
      for (const r of ctx.ruins) if (Math.abs(x - r.x) < 64 + pad) return true;
      for (const st of ctx.streams) if (Math.abs(x - st.x) < st.w + 26 + pad) return true;
      if (Math.abs(x) > H - 300) return true;                     // the rock wall
      for (const l of this.landmarks || []) if (l.k !== 'fungi' && Math.abs(x - l.x) < LANDMARK_HALF[l.k] + 6 + pad) return true;
      return false;
    };
    // --- landmarks: structures and decor to discover, chosen by the character of the floor
    this.landmarks = [];
    for (const side of [-1, 1]) {
      let last = '';
      for (let d = 300; d < H - 380;) {
        d += rng.range(110, 230);
        const x = side * d, opts = LANDMARKS[this.floorAt(x)];
        if (!opts) continue;
        const k = weighted(rng, opts), half = LANDMARK_HALF[k];
        if (k === last || blocked(x, half + 4)) continue;
        this.landmarks.push({ x: Math.round(x), k, v: rng.int(0, 5), seed: rng.int(1, 1e6) }); last = k;
      }
      // glowing fungi carpet the deep woods
      for (let d = 260; d < H - 330;) {
        d += rng.range(40, 120);
        const x = side * d;
        if (this.param('deep', x) < 0.5 || blocked(x, 4)) continue;
        this.landmarks.push({ x: Math.round(x), k: 'fungi', v: rng.int(0, 5), seed: rng.int(1, 1e6) });
      }
    }
    this.landmarks.sort((a, b) => a.x - b.x);
    // --- gameplay plane: individually recognisable, spaced for readability
    const trees = [];
    const kindAt = (x) => weighted(rng, this.mixAt(x));
    const addTree = (x, kind, hk = rng.next()) => {
      const K = TREE_KINDS[kind], h = fitHeight(K.hr[0] + (K.hr[1] - K.hr[0]) * hk);
      const prev = trees[trees.length - 1];
      const deep = this.param('deep', x);   // trunks crowd together in the deep woods
      if (prev && Math.abs(prev.x - x) < (prev.tw + K.tw * h) * (1.4 - deep * 0.75) + 12 - deep * 8) return false;
      trees.push({ x: Math.round(x), kind, h: Math.round(h), tw: K.tw * h, seed: rng.int(1, 1e6), flex: K.flex, ph: rng.next() * 6.28, hidden: false });
      return true;
    };
    for (let x = -H - 420; x < H + 420;) {
      const g = this.param('gp', x);
      x += Math.min(900, (28 / Math.max(0.03, g)) * rng.range(0.5, 1.45));
      if (blocked(x)) continue;
      addTree(x, kindAt(x));
    }
    // isolated monumental trees in the first open region of each side, and framing trees at the clearing
    for (const side of [-1, 1]) {
      const open = this.regions.filter((r) => (r.type === 'meadow' || r.type === 'glade') && Math.sign(r.a + r.b) === side).sort((p, q) => Math.abs(p.a + p.b) - Math.abs(q.a + q.b))[0];
      if (open) {
        let x = (open.a + open.b) / 2;
        for (let k = 0; k < 8 && blocked(x, 10); k++) x += rng.range(-40, 40);
        if (!blocked(x, 10)) { trees.push({ x: Math.round(x), kind: rng.chance(0.5) ? 'rootGiant' : 'oakAncient', h: fitHeight(rng.chance(0.5) ? 380 : 260), tw: 26, seed: rng.int(1, 1e6), flex: 0.35, ph: rng.next() * 6.28, hidden: false }); }
      }
      const fx = side * rng.range(212, 262);
      if (!blocked(fx)) trees.push({ x: Math.round(fx), kind: rng.chance(0.5) ? 'pineTall' : 'beechTall', h: fitHeight(rng.int(270, 320)), tw: 10, seed: rng.int(1, 1e6), flex: 0.7, ph: rng.next() * 6.28, hidden: false });
    }
    trees.sort((p, q) => p.x - q.x);
    // drop any monument/framing tree that crowds a neighbour
    this.trees = trees.filter((t, i) => { const n = trees[i + 1]; return !n || Math.abs(n.x - t.x) > (t.tw + n.tw) * (1.2 - this.param('deep', t.x) * 0.7) + 10 - this.param('deep', t.x) * 6 || t.h >= n.h; });

    // --- background layers (u = x * parallax), pooled sprites chosen per region
    const layer = (key, p, spacing, maxV) => {
      const out = [];
      const span = 140 / p;
      for (let u = -XR * p * 0.98; u < XR * p * 0.98;) {
        const x = u / p, dens = Math.max(0.04, key === 'far' || key === 'dist' ? this.paramAvg(key, x, span) : this.param(key, x));
        u += (spacing / dens) * rng.range(0.55, 1.45);
        if (key === 'back' && Math.abs(x) < 90) continue;
        out.push({ u: Math.round(u), kind: kindAt(x), v: rng.int(0, maxV - 1) });
      }
      return out;
    };
    this.layers = {
      back: layer('back', PARALLAX.back, 24, 3),
      mid: layer('mid', PARALLAX.mid, 12, 3),
      dist: layer('dist', PARALLAX.dist, 7, 3),
      far: layer('far', PARALLAX.far, 4.2, 4),
    };

    // --- light shafts through canopy openings, and the canopy itself
    this.rays = [];
    for (let x = -H - 300; x < H + 300;) {
      x += rng.range(110, 280);
      const c = this.param('canopy', x), p = this.param('rays', x) * (c > 0.18 && c < 0.95 ? 1 : 0.25);
      if (Math.abs(x) < 150 || !rng.chance(p)) continue;
      this.rays.push({ x: Math.round(x), w: rng.range(7, 22), k: rng.range(0.55, 1), ph: rng.next() * 100 });
    }
    this.drapes = [];
    for (let x = -H - 400; x < H + 400;) {
      const c = this.param('canopy', x);
      x += rng.range(80, 150) * (1.55 - Math.min(1, c));
      if (c < 0.4 || this.rays.some((r) => Math.abs(r.x - x) < 26)) continue;
      this.drapes.push({ x: Math.round(x), v: rng.int(0, 7), drop: c });
    }

    // --- foreground: sparse, never at the settlement
    this.fg = [];
    for (let x = -H - 300; x < H + 300;) {
      x += rng.range(900, 1800);
      // (foreground trunks were dropped: their crowns would always be cut off by the top of the screen)
      rng.int(0, 3); rng.int(1, 1e6);
    }
    for (let x = -H - 300; x < H + 300;) {
      x += rng.range(90, 230);
      const fl = this.floorAt(x), open = fl === 'meadow' || fl === 'clear' || fl === 'glade';
      if (Math.abs(x) < 120) continue;
      if (open) { if (rng.chance(0.55)) this.fg.push({ x: Math.round(x), kind: 'grass', v: rng.int(0, 2), seed: rng.int(1, 1e6) }); }
      else if (rng.chance(0.45)) this.fg.push({ x: Math.round(x), kind: 'fern', v: rng.int(0, 3), seed: rng.int(1, 1e6) });
      if (this.param('canopy', x) > 0.6 && rng.chance(0.12)) this.fg.push({ x: Math.round(x), kind: 'branch', v: rng.int(0, 3), seed: rng.int(1, 1e6) });
    }
    this.fg.sort((p, q) => p.x - q.x);

    // --- woodland floor: props in natural clusters
    this.props = [];
    const propBlocked = (x) => {
      if (Math.abs(x) < 56) return true;
      for (const s of ctx.wallSlots) if (Math.abs(Math.abs(x) - s) < 16) return true;
      for (const c of ctx.camps) if (Math.abs(x - c.x) < 44) return true;
      for (const st of ctx.streams) if (Math.abs(x - st.x) < st.w + 7) return true;
      if (Math.abs(x) > H - 240) return Math.abs(x) > H - 160 || (x * 7) % 3 > 1;   // only scree right below the wall
      for (const l of this.landmarks) if ((l.k === 'cabin' || l.k === 'well' || l.k === 'shrine') && Math.abs(x - l.x) < LANDMARK_HALF[l.k] * 0.7) return true;
      return false;
    };
    for (let x = -H + 10; x < H - 10;) {
      const fl = this.floorAt(x), rich = fl === 'clear' ? 0.5 : fl === 'meadow' ? 1 : 0.85;
      x += rng.range(34, 120) / rich;
      if (Math.abs(x) < 100 && !rng.chance(0.4)) continue;
      const kind = weighted(rng, FLOOR_PROPS[fl]);
      const n = kind === 'grass' ? rng.int(3, 9) : kind === 'flower' ? rng.int(1, 3) : kind === 'fern' ? rng.int(1, 4) : kind === 'mush' ? rng.int(1, 2) : 1;
      const spread = kind === 'grass' ? 16 : kind === 'fern' ? 14 : 8;
      for (let i = 0; i < n; i++) {
        const px = Math.round(x + (rng.next() + rng.next() - 1) * spread);
        if (propBlocked(px)) continue;
        this.props.push({ x: px, k: kind, v: rng.int(0, 5), seed: rng.int(1, 1e6), h: rng.range(0.7, 1.4), ph: rng.next() * 6.28, hidden: false });
        if (kind === 'fern' && rng.chance(0.3)) this.props.push({ x: px + rng.int(-8, 8), k: 'mush', v: rng.int(0, 5), seed: rng.int(1, 1e6), h: 1, ph: 0, hidden: false });
      }
    }
    // reeds and stones along the stream banks
    for (const st of ctx.streams) for (const s2 of [-1, 1]) for (let i = 0; i < 3; i++) {
      this.props.push({ x: Math.round(st.x + s2 * (st.w + 6 + rng.range(0, 14))), k: i === 2 ? 'rock' : 'grass', v: rng.int(0, 5), seed: rng.int(1, 1e6), h: rng.range(1, 1.5), ph: rng.next() * 6.28, hidden: false });
    }
    // stones around ruins
    for (const r of ctx.ruins) for (let k = 0; k < 4; k++) this.props.push({ x: Math.round(r.x + rng.range(-70, 70)), k: rng.chance(0.4) ? 'stone' : 'rock', v: rng.int(0, 5), seed: rng.int(1, 1e6), h: 1, ph: 0, hidden: false });
    this.props.sort((p, q) => p.x - q.x);
  }

  /** A cleared ancient tree thins the woods around it. */
  thinAround(x, r) {
    for (const t of this.trees) if (Math.abs(t.x - x) < r) t.hidden = true;
    for (const p of this.props) if (Math.abs(p.x - x) < r && (p.k === 'fern' || p.k === 'shrub' || p.k === 'sapling')) p.hidden = true;
  }
}
