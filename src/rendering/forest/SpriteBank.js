// Turns material maps into canvases for a (layer, keyframe) palette, with small LRU caches.
import { palette } from './Materials.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  return c;
}

/** Paint a material map into a new canvas using the palette for layer/keyframe. */
export function recolor(spr, layer, k, out) {
  const pal = palette(layer, k);
  const c = out || makeCanvas(spr.w, spr.h);
  const g = c.getContext('2d');
  const img = g.createImageData(spr.w, spr.h);
  const d32 = new Uint32Array(img.data.buffer), m = spr.m;
  for (let i = 0; i < m.length; i++) { const v = m[i]; if (v) d32[i] = pal[v]; }
  g.putImageData(img, 0, 0);
  return c;
}

/** Simple LRU map of canvases. */
export class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) { const v = this.map.get(k); if (v !== undefined) { this.map.delete(k); this.map.set(k, v); } return v; }
  set(k, v) { this.map.set(k, v); if (this.map.size > this.max) this.map.delete(this.map.keys().next().value); }
  has(k) { return this.map.has(k); }
  clear() { this.map.clear(); }
}
