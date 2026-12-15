import { CFG } from '../config.js';

/**
 * Smooth ambient lighting layered over the pixel art: a half-resolution light map is filled with the
 * ambient colour, light sprites are added onto it, then the whole thing is multiplied over the scene.
 */
export class LightingSystem {
  constructor() {
    this.w = (CFG.view.w + 3) >> 1; this.h = CFG.view.h >> 1;     // two spare columns for sub-pixel scrolling
    this.c = document.createElement('canvas'); this.c.width = this.w; this.c.height = this.h;
    this.g = this.c.getContext('2d');
  }

  apply(ctx, lights, amb, gameOver, sprites, camX, shade) {
    const g = this.g;
    const k = 1 - gameOver * 0.85;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = `rgb(${(amb[0] * 255 * k) | 0},${(amb[1] * 255 * k) | 0},${(amb[2] * 255 * k) | 0})`;
    g.fillRect(0, 0, this.w, this.h);
    // forest shade goes into the light map, so lights (the fox's tail) cut through the darkness
    if (shade) { g.save(); g.scale(0.5, 0.5); shade(g); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    g.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      if (l.i <= 0.01) continue;
      const x = l.x / 2, y = l.y / 2, r = l.r / 2;
      if (x + r < 0 || x - r > this.w) continue;
      g.globalAlpha = Math.min(1, l.i);
      g.drawImage(sprites[l.col], x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.c, 0, 0, this.w * 2, CFG.view.h);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
  }
}
