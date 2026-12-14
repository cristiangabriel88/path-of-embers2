// Material-index colour model. Sprites store *what* a pixel is (bark at light level 3, needle at level 1,
// moss, rock...) instead of a colour; palettes resolve materials per depth layer and per time keyframe.
// Pure module (no DOM).
import { KF } from './Atmosphere.js';

const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

// [name, count, albedo colours (noon look on the gameplay plane), light levels 0..1]
const FAMILIES = [
  ['BARK', ['#1b1512', '#2a211b', '#3b2f26', '#514034', '#6b5646'], [0, 0.2, 0.45, 0.75, 1]],
  ['GREY', ['#22262a', '#373c3e', '#4f5554', '#6a6f6a', '#868a82'], [0, 0.2, 0.45, 0.75, 1]],
  ['BIRCH', ['#8b8a82', '#b0aea3', '#d0ccbe'], [0.25, 0.55, 0.9]],
  ['BMARK', ['#2a2826'], [0.1]],
  ['DEAD', ['#3a3734', '#5a554e', '#7c766b'], [0.2, 0.5, 0.85]],
  ['LEAFE', ['#11201c', '#1a2f27', '#264230', '#385838', '#536e47'], [0, 0.2, 0.45, 0.75, 1]],
  ['LEAFO', ['#171e16', '#252e1f', '#364129', '#4d5632', '#6a7040'], [0, 0.2, 0.45, 0.75, 1]],
  ['LEAFY', ['#19271e', '#273a27', '#3a5331', '#556e3d', '#788a51'], [0, 0.2, 0.45, 0.75, 1]],
  ['NEEDLE', ['#0e1b1b', '#152725', '#1e3731', '#2c493a', '#415c46'], [0, 0.2, 0.45, 0.75, 1]],
  ['MOSS', ['#283820', '#3b4f27', '#566932'], [0.2, 0.5, 0.85]],
  ['FLOOR', ['#121c18', '#1c2921', '#2a392b'], [0.1, 0.3, 0.55]],
  ['ROCK', ['#282c31', '#3f4449', '#5a5f63', '#787c7c'], [0.15, 0.4, 0.7, 0.95]],
  ['SOIL', ['#130e0c', '#1d1713', '#2a211a', '#392c22'], [0, 0.1, 0.2, 0.32]],
  ['LITTER', ['#553823', '#6f5b30'], [0.5, 0.6]],
  ['FUNGUS', ['#86483a', '#b4a68e'], [0.6, 0.7]],
  ['FLOWER', ['#c4b464', '#9688aa', '#cbc7b8'], [0.8, 0.8, 0.8]],
  ['CLOUD', ['#000000', '#000000', '#000000'], [0.15, 0.55, 1]],
  ['MOUNT', ['#465263', '#5a6677', '#778395', '#b6bfca'], [0.2, 0.5, 0.85, 1]],
  ['RUNE', ['#3a585a'], [0.3]],
  ['GRASS', ['#24341e', '#364826', '#4f612e'], [0.2, 0.5, 0.85]],
  ['HEART', ['#0b0807'], [0]],
];

export const MAT = {};       // MAT.BARK = first index of the family
export const FAM_N = {};     // levels per family
const ALBEDO = [[0, 0, 0]], LEVEL = [0], FAMOF = [''];
for (const [name, cols, lv] of FAMILIES) {
  MAT[name] = ALBEDO.length; FAM_N[name] = cols.length;
  cols.forEach((c, i) => { ALBEDO.push(hex(c)); LEVEL.push(lv[i]); FAMOF.push(name); });
}
export const MAT_COUNT = ALBEDO.length;

/** Material index for family `fam` at light value v in [0,1]. */
export function lv(fam, v) {
  const n = FAM_N[fam];
  return MAT[fam] + Math.max(0, Math.min(n - 1, Math.floor(v * n)));
}
/** Material index for family `fam`, level k (clamped). */
export const at = (fam, k) => MAT[fam] + Math.max(0, Math.min(FAM_N[fam] - 1, k));
export const famOf = (m) => FAMOF[m];
export const levelOf = (m) => m - MAT[FAMOF[m]];

// layer ids
export const L_GP = 0, L_BACK = 1, L_MID = 2, L_DIST = 3, L_FAR = 4, L_MOUNT = 5, L_FG = 6, L_SKY = 7;

const pack = (r, g, b) => ((255 << 24) | (Math.max(0, Math.min(255, Math.round(b))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(r)))) >>> 0;
const lerp = (a, b, t) => a + (b - a) * t;

/** Resolve one material to RGB for a layer at a keyframe. */
export function resolve(m, layer, k) {
  const K = KF[k], c = ALBEDO[m], l = LEVEL[m], fam = FAMOF[m];
  if (fam === 'CLOUD') return [0, 1, 2].map((i) => lerp(K.cloudShade[i], K.cloudLight[i], l));
  if (layer === L_GP) {
    const mul = [0, 1, 2].map((i) => lerp(K.gpShadow[i], K.gpLight[i], l));
    return [c[0] * mul[0], c[1] * mul[1], c[2] * mul[2]];
  }
  const mul = [0, 1, 2].map((i) => lerp(K.shadow[i], K.light[i], l));
  let r = c[0] * mul[0], g = c[1] * mul[1], b = c[2] * mul[2];
  const y = r * 0.3 + g * 0.55 + b * 0.15;
  r = lerp(y, r, K.sat); g = lerp(y, g, K.sat); b = lerp(y, b, K.sat);
  if (layer === L_FG) {
    // near silhouettes: rich dark ink with a faint memory of the material's value
    const ink = K.fgInk, k2 = 0.12 + l * 0.26;
    return [lerp(ink[0], r, k2), lerp(ink[1], g, k2), lerp(ink[2], b, k2)];
  }
  const h = K.hz[layer] ?? 0.5;
  return [lerp(r, K.haze[0], h), lerp(g, K.haze[1], h), lerp(b, K.haze[2], h)];
}

const cache = new Map();
/** Packed RGBA palette (Uint32, little-endian ImageData order) for a layer and keyframe. */
export function palette(layer, k) {
  const key = layer * 16 + k;
  let p = cache.get(key);
  if (!p) {
    p = new Uint32Array(MAT_COUNT);
    for (let m = 1; m < MAT_COUNT; m++) { const c = resolve(m, layer, k); p[m] = pack(c[0], c[1], c[2]); }
    cache.set(key, p);
  }
  return p;
}
