import { CFG } from '../config.js';

export class Camera {
  constructor() { this.x = 0; this.shakeT = 0; this.shakeAmp = 0; this.ox = 0; this.oy = 0; this.look = 0; }
  snap(x) { this.x = x; }
  shake(amp, t = 0.25) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = Math.max(this.shakeT, t); }
  follow(target, facing, speed, dt) {
    this.look += ((facing * 34) - this.look) * (1 - Math.exp(-1.6 * dt));
    const want = target + this.look;
    this.x += (want - this.x) * (1 - Math.exp(-4.2 * dt));
    const lim = CFG.world.halfWidth - CFG.view.w / 2 + 20;
    this.x = Math.max(-lim, Math.min(lim, this.x));
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      this.ox = (Math.random() - 0.5) * this.shakeAmp * 2;
      this.oy = (Math.random() - 0.5) * this.shakeAmp * 2;
      if (this.shakeT <= 0) { this.shakeAmp = 0; this.ox = this.oy = 0; }
    }
  }
  /** world x -> screen x (integer pixel snapped) */
  sx(x, parallax = 1) { return Math.round((x - this.x) * parallax + CFG.view.w / 2 + this.ox); }
}
