import { CFG } from '../config.js';

/** Critically damped spring toward a target (Unity-style SmoothDamp): no overshoot, no velocity jumps. */
function smoothDamp(cur, target, vel, smoothTime, dt) {
  const omega = 2 / smoothTime, x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel + omega * change) * dt;
  const v = (vel - omega * temp) * exp;
  return [target + (change + temp) * exp, v];
}

export class Camera {
  constructor() { this.x = 0; this.v = 0; this.shakeT = 0; this.shakeAmp = 0; this.ox = 0; this.oy = 0; this.look = 0; this.lookV = 0; }
  snap(x) { this.x = x; this.v = 0; }
  shake(amp, t = 0.25) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = Math.max(this.shakeT, t); }
  follow(target, facing, speed, dt) {
    if (dt <= 0) return;
    // look-ahead eases slowly so turning around swings the view gently instead of whipping it
    [this.look, this.lookV] = smoothDamp(this.look, facing * 34, this.lookV, 0.9, dt);
    [this.x, this.v] = smoothDamp(this.x, target + this.look, this.v, 0.32, dt);
    const lim = CFG.world.halfWidth - CFG.view.w / 2 + 20;
    if (this.x < -lim || this.x > lim) { this.x = Math.max(-lim, Math.min(lim, this.x)); this.v = 0; }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const k = Math.max(0, this.shakeT) / Math.max(0.01, this.shakeT + dt);
      this.ox = (Math.random() - 0.5) * this.shakeAmp * 2 * k;
      this.oy = (Math.random() - 0.5) * this.shakeAmp * 2 * k;
      if (this.shakeT <= 0) { this.shakeAmp = 0; this.ox = this.oy = 0; }
    }
  }
  /** world x -> screen x (integer pixel snapped) */
  sx(x, parallax = 1) { return Math.round((x - this.x) * parallax + CFG.view.w / 2 + this.ox); }
}
