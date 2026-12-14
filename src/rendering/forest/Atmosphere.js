// Time-of-day art direction. Six hand-tuned keyframes; every visual system (palettes, sky, fog, rays,
// ambient light) reads the same blend (kA -> kB by t) so transitions stay coherent across layers.
import { CFG } from '../../config.js';

const W = CFG.view.w, GY = CFG.view.groundY;
export const KF_NIGHT = 0, KF_DAWN = 1, KF_MORNING = 2, KF_NOON = 3, KF_GOLDEN = 4, KF_DUSK = 5;

// shadow / light: colour multipliers for the darkest / brightest material levels on pre-lit layers.
// gpShadow / gpLight: the same for the gameplay plane (it is additionally multiplied by `amb`).
// hz: haze mix per layer [gp, back, mid, dist, far, mount]; haze: air colour; fgInk: foreground silhouette ink.
export const KF = [
  { // NIGHT — deep blue and teal, barely visible silhouettes
    name: 'night', shadow: [0.34, 0.42, 0.58], light: [0.42, 0.52, 0.68], sat: 0.55,
    gpShadow: [0.86, 0.92, 1.04], gpLight: [0.92, 0.98, 1.06], haze: [24, 38, 54], hz: [0, 0.3, 0.46, 0.6, 0.72, 0.8],
    fgInk: [6, 11, 15], top: [7, 11, 22], mid: [13, 24, 40], hor: [26, 42, 58],
    amb: [0.15, 0.2, 0.31], fog: 0.5, fogCol: [44, 62, 82], fogSun: [44, 62, 82], rays: 0.22, rayCol: [150, 180, 220],
    star: 1, cloudShade: [14, 22, 36], cloudLight: [44, 58, 80], cloudA: 0.55, sunCol: [0, 0, 0], pollen: 0, flies: 1, dust: 0.25,
  },
  { // DAWN — slate lavender with a rose-gold horizon
    name: 'dawn', shadow: [0.5, 0.52, 0.7], light: [0.86, 0.72, 0.74], sat: 0.65,
    gpShadow: [0.86, 0.88, 1.02], gpLight: [1.02, 0.9, 0.9], haze: [104, 108, 140], hz: [0, 0.32, 0.52, 0.67, 0.78, 0.86],
    fgInk: [12, 15, 24], top: [30, 40, 76], mid: [92, 94, 134], hor: [212, 164, 146],
    amb: [0.5, 0.5, 0.64], fog: 0.95, fogCol: [134, 140, 170], fogSun: [226, 176, 150], rays: 0.45, rayCol: [255, 196, 160],
    star: 0.35, cloudShade: [84, 80, 118], cloudLight: [236, 170, 150], cloudA: 0.8, sunCol: [255, 176, 120], pollen: 0.1, flies: 0.3, dust: 0.6,
  },
  { // MORNING — cool blue shadows, pale golden light, low fog
    name: 'morning', shadow: [0.62, 0.72, 0.9], light: [1.14, 1.06, 0.88], sat: 0.78,
    gpShadow: [0.84, 0.92, 1.06], gpLight: [1.1, 1.05, 0.9], haze: [170, 188, 202], hz: [0, 0.3, 0.52, 0.68, 0.8, 0.87],
    fgInk: [12, 20, 24], top: [86, 124, 166], mid: [150, 178, 198], hor: [226, 218, 194],
    amb: [0.9, 0.93, 1.0], fog: 1, fogCol: [196, 210, 222], fogSun: [244, 226, 182], rays: 1, rayCol: [255, 236, 186],
    star: 0, cloudShade: [150, 166, 188], cloudLight: [250, 244, 230], cloudA: 0.85, sunCol: [255, 232, 170], pollen: 0.6, flies: 0, dust: 1,
  },
  { // NOON — muted natural greens, clear air
    name: 'noon', shadow: [0.78, 0.83, 0.9], light: [1.07, 1.06, 1.0], sat: 0.85,
    gpShadow: [0.94, 0.97, 1.02], gpLight: [1.04, 1.04, 1.0], haze: [156, 178, 190], hz: [0, 0.22, 0.42, 0.6, 0.74, 0.83],
    fgInk: [11, 19, 20], top: [74, 118, 166], mid: [126, 164, 194], hor: [198, 212, 212],
    amb: [1, 1, 1], fog: 0.22, fogCol: [206, 218, 224], fogSun: [232, 230, 210], rays: 0.38, rayCol: [255, 246, 214],
    star: 0, cloudShade: [160, 176, 196], cloudLight: [252, 252, 246], cloudA: 0.9, sunCol: [255, 248, 220], pollen: 1, flies: 0, dust: 0.6,
  },
  { // GOLDEN HOUR — warm trunks against cool distance
    name: 'golden', shadow: [0.6, 0.62, 0.8], light: [1.36, 1.08, 0.7], sat: 0.9,
    gpShadow: [0.84, 0.86, 1.02], gpLight: [1.32, 1.06, 0.72], haze: [136, 146, 170], hz: [0, 0.2, 0.4, 0.58, 0.72, 0.82],
    fgInk: [16, 16, 20], top: [70, 98, 146], mid: [176, 160, 152], hor: [240, 190, 122],
    amb: [1, 0.9, 0.78], fog: 0.42, fogCol: [176, 170, 176], fogSun: [252, 206, 140], rays: 0.95, rayCol: [255, 200, 120],
    star: 0, cloudShade: [140, 126, 140], cloudLight: [255, 210, 150], cloudA: 0.85, sunCol: [255, 190, 110], pollen: 0.8, flies: 0.1, dust: 1,
  },
  { // DUSK — lavender, muted purple, deep blue; direct sun disappearing
    name: 'dusk', shadow: [0.42, 0.42, 0.62], light: [0.74, 0.58, 0.68], sat: 0.62,
    gpShadow: [0.82, 0.8, 0.98], gpLight: [0.98, 0.84, 0.86], haze: [92, 86, 126], hz: [0, 0.28, 0.47, 0.62, 0.74, 0.8],
    fgInk: [10, 10, 20], top: [24, 28, 62], mid: [84, 70, 116], hor: [194, 124, 120],
    amb: [0.46, 0.42, 0.58], fog: 0.65, fogCol: [104, 100, 140], fogSun: [190, 130, 130], rays: 0.18, rayCol: [255, 160, 140],
    star: 0.35, cloudShade: [56, 50, 86], cloudLight: [214, 136, 130], cloudA: 0.8, sunCol: [255, 140, 100], pollen: 0.2, flies: 0.8, dust: 0.4,
  },
];

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Where we are between keyframes for a given day phase. */
export function keyframeAt(phase, u) {
  let a, b, t;
  if (phase === 'dawn') { if (u < 0.5) { a = KF_NIGHT; b = KF_DAWN; t = u / 0.5; } else { a = KF_DAWN; b = KF_MORNING; t = (u - 0.5) / 0.5; } }
  else if (phase === 'day') {
    if (u < 0.28) { a = KF_MORNING; b = KF_NOON; t = u / 0.28; }
    else if (u < 0.58) { a = KF_NOON; b = KF_NOON; t = 0; }
    else { a = KF_NOON; b = KF_GOLDEN; t = (u - 0.58) / 0.42; }
  } else if (phase === 'dusk') { if (u < 0.45) { a = KF_GOLDEN; b = KF_DUSK; t = u / 0.45; } else { a = KF_DUSK; b = KF_NIGHT; t = (u - 0.45) / 0.55; } }
  else { a = KF_NIGHT; b = KF_NIGHT; t = 0; }
  return { kA: a, kB: b, t: smooth(Math.max(0, Math.min(1, t))) };
}

/** Per-frame atmosphere: blended colours, sun & moon placement, strengths for fog / rays / particles. */
export function atmosphere(dayState) {
  const { kA, kB, t } = keyframeAt(dayState.phase, dayState.u);
  const A = KF[kA], B = KF[kB];
  const o = { kA, kB, t };
  for (const k of ['top', 'mid', 'hor', 'amb', 'fogCol', 'fogSun', 'rayCol', 'cloudShade', 'cloudLight', 'sunCol', 'haze']) o[k] = mix3(A[k], B[k], t);
  for (const k of ['fog', 'rays', 'star', 'cloudA', 'pollen', 'flies', 'dust']) o[k] = lerp(A[k], B[k], t);
  o.dark = 1 - Math.min(1, (o.amb[0] + o.amb[1] + o.amb[2]) / 3);
  // sun: low on the left in the morning, high at noon, low on the right in the evening
  o.sun = null; o.moon = null;
  if (dayState.sunP >= 0) {
    const p = dayState.sunP, el = Math.sin(p * Math.PI);
    o.sun = { x: W * 0.06 + p * W * 0.88, y: GY - 34 - el * (GY - 70), el, a: Math.min(1, el * 3.2) };
  }
  if (dayState.moonP >= 0) {
    const p = dayState.moonP, el = Math.sin(p * Math.PI);
    o.moon = { x: W * 0.12 + p * W * 0.76, y: GY - 60 - el * (GY - 130), el, a: Math.min(1, el * 4) };
  }
  // light direction for rays: sun on the left -> rays fall down and to the right
  const src = o.sun && o.sun.a > 0.05 ? o.sun : o.moon;
  o.tilt = src ? Math.max(-0.75, Math.min(0.75, ((W / 2 - src.x) / (W / 2)) * 0.62 * (1.25 - (src.el || 0) * 0.55))) : 0.2;
  o.moonlit = !o.sun || o.sun.a < 0.05;
  return o;
}
