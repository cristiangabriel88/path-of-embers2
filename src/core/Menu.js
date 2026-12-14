import { clamp } from './util.js';

export const LAYOUT = {
  title: { y0: 212, dy: 22, w: 170 },
  pause: { y0: 150, dy: 24, w: 170 },
  settings: { y0: 112, dy: 24, w: 250 },
  gameover: { y0: 262, dy: 22, w: 170 },
};

/** Menu state + input handling for title / pause / settings / game over. Rendering lives in UI.js. */
export class Menu {
  constructor() { this.screen = 'title'; this.index = 0; this.from = null; }

  open(screen) { this.screen = screen; this.index = this.firstEnabled(this.itemsFor(screen, this.ctxCache)); }
  close() { this.screen = null; }

  itemsFor(screen, c) {
    const s = (c && c.settings) || {};
    switch (screen) {
      case 'title': return [{ id: 'continue', label: 'CONTINUE', enabled: !!(c && c.hasSave) }, { id: 'new', label: 'NEW GAME', enabled: true }, { id: 'settings', label: 'SETTINGS', enabled: true }];
      case 'pause': return [{ id: 'resume', label: 'RESUME', enabled: true }, { id: 'settings', label: 'SETTINGS', enabled: true }, { id: 'title', label: 'QUIT TO TITLE', enabled: true }];
      case 'settings': return [
        { id: 'master', label: 'MASTER', value: s.master, enabled: true }, { id: 'music', label: 'MUSIC', value: s.music, enabled: true },
        { id: 'sfx', label: 'EFFECTS', value: s.sfx, enabled: true }, { id: 'ambience', label: 'AMBIENCE', value: s.ambience, enabled: true },
        { id: 'mute', label: 'MUTE', toggle: !!s.mute, enabled: true }, { id: 'back', label: 'BACK', enabled: true }];
      case 'gameover': return [{ id: 'restart', label: 'NEW GAME', enabled: true }, { id: 'title', label: 'TITLE', enabled: true }];
    }
    return [];
  }
  firstEnabled(items) { const i = (items || []).findIndex((x) => x.enabled); return i < 0 ? 0 : i; }

  rect(screen, i) {
    const L = LAYOUT[screen];
    return { x: 320 - L.w / 2, y: L.y0 + i * L.dy - 5, w: L.w, h: 18 };
  }

  /** Returns an action id for the host to execute, or null. */
  handle(input, c) {
    if (!this.screen) return null;
    this.ctxCache = c;
    const items = this.itemsFor(this.screen, c);
    const n = items.length;
    const step = (d) => { let i = this.index; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (items[i].enabled) { this.index = i; return; } } };
    if (input.pressed('up')) step(-1);
    if (input.pressed('down')) step(1);
    const m = input.mouse;
    if (m.moved) for (let i = 0; i < n; i++) { const r = this.rect(this.screen, i); if (items[i].enabled && m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h) this.index = i; }
    const it = items[this.index];
    let act = null;
    if (it) {
      if (it.value !== undefined) {
        const d = (input.pressed('right') ? 0.1 : 0) - (input.pressed('left') ? 0.1 : 0);
        if (d) { c.setSetting(it.id, clamp(Math.round((it.value + d) * 10) / 10, 0, 1)); }
        if (m.clicked) { const r = this.rect(this.screen, this.index); if (m.x > r.x + r.w * 0.45) c.setSetting(it.id, clamp(Math.round(((m.x - (r.x + r.w * 0.45)) / (r.w * 0.5)) * 10) / 10, 0, 1)); }
      } else if (input.pressed('confirm') || input.pressed('act') || (m.clicked && this.hit(items))) act = it.id;
      if (it.toggle !== undefined && (input.pressed('left') || input.pressed('right'))) act = it.id;
    }
    if (input.pressed('pause')) act = this.screen === 'settings' ? 'back' : this.screen === 'pause' ? 'resume' : null;
    if (act === 'settings') { this.from = this.screen; this.screen = 'settings'; this.index = 0; return 'ui'; }
    if (act === 'back') { this.screen = this.from || 'title'; this.index = 0; return 'ui'; }
    if (act === 'mute') { c.setSetting('mute', !c.settings.mute); return 'ui'; }
    return act;
  }
  hit(items) {
    const m = this.ctxCache && this.ctxCache.mouse;
    if (!m) return true;
    const r = this.rect(this.screen, this.index);
    return m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
  }
}
