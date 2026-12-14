import { mix } from '../core/util.js';

const ORDER = ['dawn', 'day', 'dusk', 'night'];

// Colour keys: amb = ambient multiply colour (0..1), top/mid/hor = sky gradient, star, mist
const K = {
  preDawn: { amb: [0.3, 0.34, 0.58], top: [12, 16, 40], mid: [30, 38, 82], hor: [70, 72, 120], star: 0.7, mist: 0.55 },
  roseGold: { amb: [1.0, 0.8, 0.72], top: [92, 108, 172], mid: [232, 150, 132], hor: [255, 208, 132], star: 0.0, mist: 1.0 },
  morning: { amb: [1.0, 0.96, 0.88], top: [96, 146, 206], mid: [158, 196, 228], hor: [236, 228, 200], star: 0, mist: 0.55 },
  noon: { amb: [1, 1, 0.98], top: [74, 130, 200], mid: [130, 180, 226], hor: [205, 224, 232], star: 0, mist: 0.12 },
  late: { amb: [1.0, 0.9, 0.76], top: [92, 130, 188], mid: [214, 178, 146], hor: [255, 202, 124], star: 0, mist: 0.12 },
  sunset: { amb: [1.0, 0.64, 0.5], top: [62, 54, 120], mid: [214, 98, 100], hor: [255, 150, 70], star: 0.15, mist: 0.2 },
  purple: { amb: [0.62, 0.42, 0.6], top: [28, 28, 82], mid: [112, 58, 112], hor: [220, 96, 92], star: 0.55, mist: 0.3 },
  nightStart: { amb: [0.34, 0.33, 0.6], top: [10, 12, 38], mid: [28, 30, 74], hor: [52, 48, 98], star: 0.95, mist: 0.4 },
  nightDeep: { amb: [0.2, 0.25, 0.48], top: [6, 8, 26], mid: [16, 22, 56], hor: [30, 38, 80], star: 1, mist: 0.45 },
};
const STOPS = {
  dawn: [[0, K.preDawn], [0.5, K.roseGold], [1, K.morning]],
  day: [[0, K.morning], [0.2, K.noon], [0.65, K.noon], [1, K.late]],
  dusk: [[0, K.late], [0.35, K.sunset], [0.75, K.purple], [1, K.nightStart]],
  night: [[0, K.nightStart], [0.3, K.nightDeep], [0.78, K.nightDeep], [1, K.preDawn]],
};
const KEYS = ['amb', 'top', 'mid', 'hor'];

function lerpKey(a, b, t) {
  const o = {};
  for (const k of KEYS) o[k] = mix(a[k], b[k], t);
  o.star = a.star + (b.star - a.star) * t;
  o.mist = a.mist + (b.mist - a.mist) * t;
  return o;
}

export class DayNightCycle {
  constructor(cfg) {
    this.cfg = cfg;
    this.cycle = 1;
    this.phase = 'dawn';
    this.t = 0;
    this.reset();
  }
  reset(phase = 'dawn', u = 0.35, cycle = 1) {
    this.cycle = cycle;
    this.phase = phase;
    this.t = u * this.duration(phase);
  }
  duration(phase = this.phase) {
    return phase === 'day' ? this.cfg.day + (this.cycle === 1 ? this.cfg.firstDayBonus : 0) : this.cfg[phase];
  }
  get u() { return Math.min(1, this.t / this.duration()); }
  get isNight() { return this.phase === 'night'; }
  get isDusk() { return this.phase === 'dusk'; }
  /** 0 = deep night, 1 = full day */
  get light() {
    const k = this.state().amb;
    return Math.min(1, (k[0] + k[1] + k[2]) / 3);
  }

  /** Advance time; returns list of phase names entered. */
  update(dt) {
    const events = [];
    this.t += dt;
    let guard = 4;
    while (this.t >= this.duration() && guard--) {
      this.t -= this.duration();
      const i = ORDER.indexOf(this.phase);
      const next = ORDER[(i + 1) % 4];
      if (next === 'dawn') this.cycle++;
      this.phase = next;
      events.push(next);
    }
    return events;
  }

  state() {
    const u = this.u;
    const list = STOPS[this.phase];
    let a = list[0], b = list[list.length - 1], t = 0;
    for (let i = 1; i < list.length; i++) {
      if (u <= list[i][0]) { a = list[i - 1]; b = list[i]; t = (u - a[0]) / (b[0] - a[0]); break; }
    }
    t = t * t * (3 - 2 * t);
    const k = lerpKey(a[1], b[1], t);
    // sun progress across the whole day arc (dawn start -> dusk end); moon across the night
    const c = this.cfg, dayLen = this.duration('day');
    const total = c.dawn + dayLen + c.dusk;
    const el = this.phase === 'dawn' ? this.t : this.phase === 'day' ? c.dawn + this.t : this.phase === 'dusk' ? c.dawn + dayLen + this.t : total;
    k.sunP = this.phase === 'night' ? -1 : el / total;
    k.moonP = this.phase === 'night' ? this.u : -1;
    k.phase = this.phase; k.u = u; k.cycle = this.cycle;
    return k;
  }

  serialize() { return { cycle: this.cycle, phase: this.phase, t: this.t }; }
  restore(d) { this.cycle = d.cycle; this.phase = d.phase; this.t = d.t; }
}
