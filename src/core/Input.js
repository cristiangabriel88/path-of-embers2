import { CFG } from '../config.js';

const MAP = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  act: ['Space'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter'],
};

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressedSet = new Set();
    this.releasedSet = new Set();
    this.mouse = { x: -1, y: -1, clicked: false, moved: false };
    this.firstGesture = false;
    this.onGesture = null;
    this.canvas = canvas;
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressedSet.add(e.code);
      this.keys.add(e.code);
      this._gesture();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.releasedSet.add(e.code);
    });
    window.addEventListener('blur', () => { this.keys.clear(); });
    const upd = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * CFG.view.w;
      this.mouse.y = ((e.clientY - r.top) / r.height) * CFG.view.h;
    };
    canvas.addEventListener('mousemove', (e) => { upd(e); this.mouse.moved = true; });
    canvas.addEventListener('mousedown', (e) => { upd(e); this.mouse.clicked = true; this._gesture(); });
  }
  _gesture() {
    if (!this.firstGesture) { this.firstGesture = true; if (this.onGesture) this.onGesture(); }
  }
  down(a) { return MAP[a].some((k) => this.keys.has(k)); }
  pressed(a) { return MAP[a].some((k) => this.pressedSet.has(k)); }
  released(a) { return MAP[a].some((k) => this.releasedSet.has(k)); }
  endFrame() { this.pressedSet.clear(); this.releasedSet.clear(); this.mouse.clicked = false; this.mouse.moved = false; }
}

/** Scriptable input for headless tests / bots. */
export class FakeInput {
  constructor() { this.held = new Set(); this.p = new Set(); this.r = new Set(); this.mouse = { x: -1, y: -1, clicked: false, moved: false }; }
  down(a) { return this.held.has(a); }
  pressed(a) { return this.p.has(a); }
  released(a) { return this.r.has(a); }
  press(a) { if (!this.held.has(a)) this.p.add(a); this.held.add(a); }
  release(a) { if (this.held.delete(a)) this.r.add(a); }
  endFrame() { this.p.clear(); this.r.clear(); }
}
