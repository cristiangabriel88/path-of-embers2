import { CFG } from '../config.js';
import { RNG, clamp } from '../core/util.js';
import { Forest } from './ForestGenerator.js';

/**
 * Seeded world: a central clearing with forests, hunting grounds, ruins and camps to both sides.
 * Pure data (no canvas) so it can run headless. Decor depth: 0 = behind actors, 2 = foreground.
 */
export class World {
  constructor(seed) {
    this.seed = seed;
    this.decor = [];
    this.zones = [];
    this.camps = [];
    this.spots = [];
    this.clearDefs = [];
    this.ruins = [];
    this.streams = [];
    this.caves = [];
    this.cleared = [];
    this.generate();
  }

  generate() {
    const rng = new RNG(this.seed);
    const W = CFG.world, H = W.halfWidth;
    let zid = 0, cid = 0;

    // ---- zones (hunting grounds / forests), mirrored with jitter
    for (const side of [-1, 1]) {
      for (const z of W.zones) {
        const a = z.a + rng.range(-25, 25), b = z.b + rng.range(-25, 25);
        this.zones.push({ id: zid++, kind: z.kind, side, a: Math.min(side * a, side * b), b: Math.max(side * a, side * b), cap: z.cap, respawn: z.respawn, timer: rng.range(2, z.respawn), biome: z.biome || null });
      }
      for (const c of W.camps) {
        this.camps.push({ id: cid++, side, x: side * (c.x + rng.range(-20, 20)), max: c.max, total: c.total, initial: c.initial, spawned: 0, timer: rng.range(W.campRespawn[0], W.campRespawn[1]), variant: rng.int(0, 2) });
      }
    }

    // ---- streams crossing the path (some fed by a waterfall), and the caves at the ends of the world
    for (const side of [-1, 1]) {
      for (const st of W.streams) this.streams.push({ x: side * Math.round(st.x + rng.range(-30, 30)), w: st.w, fall: st.fall, seed: rng.int(1, 1e6) });
      this.caves.push({ side, x: side * (H - W.caveMouth) });
    }
    this.streams.sort((a, b) => a.x - b.x);
    const nearStream = (x, pad) => this.streams.some((st) => Math.abs(x - st.x) < st.w + pad);

    const slotAbs = W.wallSlots;
    const zoneAt = (x) => this.zones.find((z) => x >= z.a - 20 && x <= z.b + 20);
    const keepClear = (x, pad = 0) => {
      if (Math.abs(x) < 120 + pad) return true;
      for (const s of slotAbs) if (Math.abs(Math.abs(x) - s) < 26 + pad) return true;
      for (const c of this.camps) if (Math.abs(x - c.x) < 46 + pad) return true;
      if (nearStream(x, 30 + pad)) return true;
      return false;
    };

    // ---- clearable trees: blockers for far wall slots + extras
    slotAbs.forEach((sx, i) => {
      if (i < W.blockedFrom) return;
      for (const side of [-1, 1]) this.clearDefs.push({ x: side * (sx - 30), v: rng.int(0, 1), slot: i, side });
    });
    for (const side of [-1, 1]) {
      let n = 0, tries = 0;
      while (n < W.extraTrees && tries++ < 200) {
        const x = side * rng.range(280, 1800);
        if (keepClear(x, 14) || this.clearDefs.some((c) => Math.abs(c.x - x) < 300)) continue;
        this.clearDefs.push({ x, v: rng.int(0, 1), slot: -1, side }); n++;
      }
    }
    this.clearDefs.sort((a, b) => a.x - b.x);

    // ---- ruins (handcrafted compositions)
    const ruinSpots = [560, 1010, 1590, 1920, 2960, 3880];
    ruinSpots.forEach((rx, i) => {
      for (const side of [-1, 1]) {
        let x = side * (rx + rng.range(-40, 40));
        if (nearStream(x, 80)) x += side * 120;
        const v = (i * 2 + (side > 0 ? 1 : 0) + rng.int(0, 1)) % 5;
        this.ruins.push({ x, v });
        this.decor.push({ t: 'ruin', x, v, d: 0 });
        this.spots.push({ kind: 'fragment', x: x + rng.range(-26, 26), ready: true, timer: 0, regrow: W.fragmentRegrow });
      }
    });

    // ---- camps: tents + dead fire pit
    for (const c of this.camps) this.decor.push({ t: 'camp', x: c.x, v: c.variant, d: 0, camp: c.id });

    // ---- the forest itself: regions, every depth layer, canopy, light shafts, woodland floor
    this.forest = new Forest(this.seed, { zones: this.zones, camps: this.camps, clearDefs: this.clearDefs, ruins: this.ruins, streams: this.streams, wallSlots: slotAbs, halfWidth: H });
    // clearable trees get decor of their own
    for (const c of this.clearDefs) this.decor.push({ t: 'ancient', x: c.x, v: c.v, d: 0 });

    // puddles
    for (let x = -H + 400; x < H - 400; x += rng.range(280, 520)) {
      if (Math.abs(x) < 90 || keepClear(x, 20) || nearStream(x, 40)) continue;
      this.decor.push({ t: 'puddle', x, w: rng.int(26, 52), d: 0 });
    }
    // glowing plants
    for (const side of [-1, 1]) {
      for (let k = 0; k < 16; k++) {
        // glowing plants are commonest in the deep dark woods, where their light matters most
        let x = side * rng.range(200, H - 380);
        if (k >= 8) { const dz = this.zones.filter((z) => z.side === side && z.biome === 'dark'); const z = dz[k % dz.length]; if (z) x = rng.range(z.a + 20, z.b - 20); }
        if (keepClear(x, 8) || nearStream(x, 24)) continue;
        this.decor.push({ t: 'glow', x, v: rng.int(0, 1), d: 0 });
        this.spots.push({ kind: 'plant', x, ready: true, timer: 0, regrow: W.plantRegrow });
      }
    }
    this.decor.sort((a, b) => a.x - b.x);
    this.spots.sort((a, b) => a.x - b.x);
  }

  /** Forest depth map: 0 = open clearing, 1 = under a closed canopy. */
  darkAt(x) { return this.forest.darkAt(x); }

  /** Cut down decor trees around x (a ClearTree was removed). */
  thinAround(x, r) {
    this.cleared.push(x);
    this.forest.thinAround(x, r);
  }
}
