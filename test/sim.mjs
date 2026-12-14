// Headless simulation: a scripted fox plays several days; checks invariants.
import { Game } from '../src/core/Game.js';
import { FakeInput } from '../src/core/Input.js';
import { CFG } from '../src/config.js';

const DAYS = +(process.argv[2] || 4);
const SEED = +(process.argv[3] || 1234);
const input = new FakeInput();
const g = new Game({ input });
g.newGame(SEED);
const dt = 1 / 30;
let issues = [];
const note = (m) => { if (issues.length < 40) issues.push(`[${g.clock.toFixed(0)}s ${g.time.phase} c${g.time.cycle}] ${m}`); };

function botControl() {
  const f = g.fox; const ph = g.time.phase;
  const want = { left: false, right: false, sprint: false, act: false };
  const apply = () => { for (const k of Object.keys(want)) want[k] ? input.press(k) : input.release(k); };
  if (f.fainted) return apply();
  let goal = null, act = false;
  const flameX = 30;
  const pastDusk = ph === 'night' || (ph === 'dusk' && g.time.u > 0.5);
  const pop = g.population();
  if (pastDusk) goal = flameX;
  else {
    if (f.light < 4) {
      const cc = g.citizens.filter((c) => c.carried > 0).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      const orb = g.orbs.filter((o) => !o.dead).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      goal = cc ? cc.x : orb ? orb.x : flameX;
    }
    const sites = () => g.investables.filter((s) => s.canInvest() && s.cost <= f.light + (s.paid || 0)).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
    const tryBuild = () => { const s = sites()[0]; if (s) { goal = s.x; if (Math.abs(f.x - s.x) < 30) act = 'hold'; return true; } return false; };
    const tryRecruit = () => {
      const h = g.hollows.filter((h) => !h.restoring && !h.dead).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
      if (h && f.light >= 1 && Math.abs(h.x) < 1000) {
        const dx = h.x - f.x;
        const wantX = h.x - Math.sign(dx) * 70;
        if (Math.abs(dx) > 100 || Math.sign(dx) !== f.facing) goal = wantX; else { goal = f.x; act = 'tap'; }
        return true;
      }
      return false;
    };
    if (goal === null) {
      if (pop < 8) { if (!tryRecruit()) tryBuild(); } else { if (!tryBuild()) tryRecruit(); }
    }
    if (goal === null) goal = flameX;
  }
  const dx = goal - f.x;
  if (Math.abs(dx) > 6) { want[dx > 0 ? 'right' : 'left'] = true; if (Math.abs(dx) > 120) want.sprint = true; }
  if (act === 'hold') want.act = true;
  if (act === 'tap') { want.act = !botTap; botTap = !botTap; }
  apply();
}
let botTap = false;

// invariants
const track = { lastX: new Map(), still: new Map() };
let lastPhase = g.time.phase, nightsSeen = 0;
const maxT = DAYS * 180 + 60;
const log = (m) => console.log(`[${g.clock.toFixed(0).padStart(4)}s ${g.time.phase.padEnd(5)} c${g.time.cycle}] ${m}`);
let nextReport = 0;
while (g.clock < maxT && g.mode === 'playing') {
  botControl();
  g.update(dt);
  input.endFrame();
  // enemies must never be inside a standing wall's footprint on the outer side->inner side crossing
  for (const s of g.shadows) {
    if (s.dying > 0) continue;
    for (const w of g.walls) {
      if (!w.standing) continue;
      if (Math.sign(w.x) === Math.sign(s.x) && Math.abs(s.x) < Math.abs(w.x) - 1 && s.spawnAbs && s.spawnAbs > Math.abs(w.x)) note('shadow passed standing wall');
    }
    if (!s.spawnAbs) { s.spawnAbs = Math.abs(s.x); s.maxAbsSeen = Math.abs(s.x); }
  }
  // citizens stuck detection (states that should move)
  for (const c of g.citizens) {
    if (['walking', 'construct_move', 'collecting', 'hunting', 'retreating'].includes(c.state)) {
      const k = c.id; const t = (track.still.get(k) || 0);
      if (Math.abs(c.x - (track.lastX.get(k) ?? c.x)) < 0.01) track.still.set(k, t + dt); else track.still.set(k, 0);
      if (t > 4) note(`citizen ${c.id} stuck in ${c.state}`);
    } else track.still.set(c.id, 0);
    track.lastX.set(c.id, c.x);
    if (c.carried < 0 || c.carried > 3) note('bad carry');
  }
  if (g.fox.light < 0 || g.fox.light > g.fox.cap) note(`fox light ${g.fox.light}`);
  if (g.time.phase !== lastPhase) { lastPhase = g.time.phase; log(`-> ${g.time.phase}: pop=${g.population()} fox=${g.fox.light} walls=${g.walls.filter((w) => w.standing).map((w) => w.x + ':T' + w.tier + '/' + Math.round(w.hp)).join(' ')} flame T${g.flame.tier} hp${Math.round(g.flame.hp)} shadows=${g.shadows.length} hollows=${g.hollows.length} animals=${g.animals.length} orbs=${g.orbs.length}`); }
}
console.log('END mode=' + g.mode, 'clock', g.clock.toFixed(0), 'stats', JSON.stringify(g.stats), 'pop', g.population());
console.log('states:', JSON.stringify(g.citizens.reduce((a, c) => (a[c.state] = (a[c.state] || 0) + 1, a), {})));
console.log(issues.length ? 'ISSUES:\n' + issues.join('\n') : 'no invariant issues');

// save/load round trip
import('../src/core/SaveSystem.js').then(({ SaveSystem }) => {
  const data = JSON.parse(JSON.stringify(g.serialize()));
  const g2 = new Game({ input: new FakeInput() });
  globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
  SaveSystem.save(data);
  const ok = g2.loadGame();
  const d2 = JSON.parse(JSON.stringify(g2.serialize()));
  const keys = ['time', 'fox', 'flame', 'walls', 'towers', 'trees', 'citizens', 'stats'];
  let bad = [];
  for (const k of keys) if (JSON.stringify(data[k]) !== JSON.stringify(d2[k])) bad.push(k);
  console.log('save/load', ok ? 'loaded' : 'FAILED', bad.length ? 'MISMATCH ' + bad.join(',') : 'consistent');
  for (let i = 0; i < 300; i++) g2.update(dt);
  console.log('resumed 10s ok, pop', g2.population());
});
