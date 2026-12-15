import { CFG } from '../config.js';
import { makeArrow } from './CombatSystem.js';
import { Projectile } from '../entities/Projectile.js';

const C = CFG.citizens;
const GY = CFG.view.groundY;
const rnd = (a, b) => a + Math.random() * (b - a);

/*
 * Citizen AI: a finite-state machine per citizen plus a few shared coordinators.
 *  - Reservations (builders, hunters, repairers, orb claims, tower seats) are REBUILT every frame from the
 *    citizens' current states, so a reservation can never leak and cause a deadlock.
 *  - Day: build funded sites > repair > collect light > hunt > rest/wander.
 *  - Dusk/night: spread between the outermost standing walls (or the flame) and shoot over them.
 */

export function updateCitizens(g, dt) {
  rebuildReservations(g);
  const ph = g.time.phase;
  if (ph === 'dusk' || ph === 'night') {
    g.defenseT -= dt;
    if (g.defenseT <= 0) { g.defenseT = 0.35; assignDefense(g); }
  } else if (g.defenseT !== 0) g.defenseT = 0;

  for (const c of g.citizens) {
    c.animT += dt; c.stateT += dt; c.invuln = Math.max(0, c.invuln - dt);
    c.cd -= dt; c.restoredFlash = Math.max(0, c.restoredFlash - dt);
    c.thinkT -= dt;
    if (c.thinkT <= 0 && c.state !== 'hollowed') { c.thinkT = 0.28 + Math.random() * 0.12; think(g, c); }
    step(g, c, dt);
    transferLight(g, c, dt);
    if (c.hp < c.maxHp && ph !== 'night' && c.state !== 'hollowed') c.hp = Math.min(c.maxHp, c.hp + C.regen * dt);
  }
  for (let i = g.citizens.length - 1; i >= 0; i--) if (g.citizens[i].dead) g.citizens.splice(i, 1);
  if (g.time.t % 1 < dt) for (const c of g.citizens) for (const [k, v] of c.blacklist) if (v < g.clock) c.blacklist.delete(k);
}

function rebuildReservations(g) {
  for (const s of g.buildables) { s.builders.clear(); if (s.occupants) s.occupants.clear(); if ('repairer' in s) s.repairer = null; }
  for (const a of g.animals) a.hunter = null;
  for (const o of g.orbs) o.claim = null;
  for (const c of g.citizens) {
    const t = c.target;
    switch (c.state) {
      case 'construct_move': case 'constructing': if (t && t.builders) t.builders.add(c); break;
      case 'repairing': if (t) t.repairer = c; break;
      case 'hunting': if (t) t.hunter = c; break;
      case 'aiming': case 'shooting': if (t && c.after === 'hunting') t.hunter = c; break;
      case 'collecting': if (t) t.claim = c; break;
    }
    if (c.tower && c.tower.occupants) c.tower.occupants.add(c);
  }
}

// ---------------------------------------------------------------- defense assignment
function outerWall(g, side) {
  let best = null;
  for (const w of g.walls) if (w.side === side && w.standing && (!best || Math.abs(w.x) > Math.abs(best.x))) best = w;
  return best;
}

export function assignDefense(g) {
  const cits = g.citizens.filter((c) => c.joined && c.state !== 'hollowed');
  if (!cits.length) return;
  cits.sort((a, b) => a.x - b.x);
  const sides = g.waves.plan ? g.waves.plan.sides : [-1, 1];
  const wL = sides.length === 2 ? 0.5 : sides[0] < 0 ? 0.7 : 0.3;
  const nL = Math.round(cits.length * wL);
  const groups = { '-1': cits.slice(0, nL), '1': cits.slice(nL) };
  for (const side of [-1, 1]) {
    const list = groups[side];
    if (!list.length) continue;
    const anchor = outerWall(g, side);
    // furthest-out first so the closest to the wall take the front positions
    list.sort((a, b) => side * (b.x - a.x));
    const towers = g.towers.filter((t) => t.side === side && t.standing).sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
    let seats = [];
    for (const t of towers) for (let i = 0; i < CFG.towers.capacity; i++) seats.push(t);
    let k = 0;
    const base = anchor ? Math.abs(anchor.x) - C.defendInset : CFG.flame.reach + 14;
    const maxK = anchor ? Math.max(0, Math.floor((base - 44) / C.defendSpacing)) : 99;
    const posAt = (i) => {
      const kk = anchor ? i % (maxK + 1) : i;
      return side * (anchor ? base - kk * C.defendSpacing : base + kk * C.defendSpacing);
    };
    for (const c of list) {
      if (seats.length) { const t = seats.shift(); c.slotX = t.x; c.slotTower = t; }
      else { c.slotX = posAt(k++); c.slotTower = null; }
      c.defSide = side;
    }
  }
}

// ---------------------------------------------------------------- thinking (decides state)
function think(g, c) {
  if (c.state === 'injured' || c.state === 'hollowed') return;
  if (!c.joined) {
    if (c.state !== 'walking' || c.purpose !== 'join') {
      c.purpose = 'join'; c.goalX = g.flame.x + (Math.random() < 0.5 ? -1 : 1) * rnd(20, 44);
      c.setState('walking', null);
    }
    return;
  }
  const ph = g.time.phase;
  if (ph === 'dusk' || ph === 'night') defendThink(g, c, ph === 'night');
  else dayThink(g, c);
}

function defendThink(g, c, night) {
  const st = c.state;
  if (st === 'aiming' || st === 'shooting') return;
  if (c.slotX == null) assignDefense(g);
  if (c.slotX == null) return;
  // low on health with a shadow nearby and exposed: run for the flame
  if (night && c.hp <= 1 && !c.tower && st !== 'retreating') {
    const s = nearestShadow(g, c.x, 55);
    if (s) {
      c.purpose = 'flee'; c.goalX = g.flame.x + Math.sign(c.x - g.flame.x || 1) * 18;
      c.setState('retreating', null); return;
    }
  }
  if (c.purpose === 'flee' && st === 'retreating') { if (nearestShadow(g, c.x, 95)) return; c.purpose = ''; }
  const slot = c.slotX;
  if (Math.abs(c.x - slot) > 3) {
    if (c.tower && c.slotTower !== c.tower) c.tower = null;
    if (c.tower) c.tower = null;
    const inward = Math.abs(slot) < Math.abs(c.x);
    const want = night && inward ? 'retreating' : 'walking';
    if (c.state !== want || c.purpose !== 'position') { c.purpose = 'position'; c.setState(want, null); }
    c.goalX = slot;
  } else {
    c.x = slot;
    if (c.slotTower && c.slotTower.standing && !c.tower) { c.tower = c.slotTower; }
    const want = night ? 'defending' : 'idle';
    if (c.state !== want) c.setState(want, null);
  }
}

function dayThink(g, c) {
  const st = c.state;
  if (st === 'constructing' || st === 'repairing' || st === 'aiming' || st === 'shooting') return;
  c.tower = null;
  if (st === 'defending' || st === 'retreating' || (st === 'walking' && (c.purpose === 'position' || c.purpose === 'flee'))) { c.setState('idle', null); c.purpose = ''; }
  const sx = c.state;

  if (sx !== 'construct_move') {
    const s = findSite(g, c);
    if (s) { assignBuild(g, c, s); return; }
  } else return;
  if (sx === 'collecting' || sx === 'hunting') return;

  const w = findRepair(g, c);
  if (w) { c.setState('repairing', w); return; }

  if (c.carried < C.carryMax) {
    const o = findOrb(g, c);
    if (o) { o.claim = c; c.setState('collecting', o); return; }
    const a = findAnimal(g, c);
    if (a) { a.hunter = c; c.huntT = 0; c.setState('hunting', a); return; }
  }
  if (c.carried > 0) {
    const near = Math.abs(c.x - g.flame.x) < 90;
    if (!near && !(c.state === 'walking' && c.purpose === 'rest')) {
      c.purpose = 'rest'; c.goalX = g.flame.x + (Math.random() < 0.5 ? -1 : 1) * rnd(26, 70); c.setState('walking', null);
    }
    return;
  }
  if (c.state === 'idle' && c.stateT > rnd(1.5, 4.5)) {
    const s = g.settlement();
    const lo = Math.min(s.left, -130) - 40, hi = Math.max(s.right, 130) + 40;
    c.purpose = 'wander'; c.goalX = lo + Math.random() * (hi - lo);
    c.setState('walking', null);
  }
}

function blk(c, o) { const t = c.blacklist.get(o); return t !== undefined && t > g_clock; }
let g_clock = 0;

function findSite(g, c) {
  g_clock = g.clock;
  let best = null, bd = 1e9;
  for (const s of g.buildables) {
    if (!s.needsBuilder()) continue;
    if (c.state === 'construct_move' && c.target === s) continue;
    if (blk(c, s)) continue;
    const d = Math.abs(s.x - c.x);
    if (d < bd && d < 1200) { bd = d; best = s; }
  }
  return best;
}

function assignBuild(g, c, s) {
  const slot = s.builders.size;
  const half = (s.half || 6);
  c.workX = s.kind === 'tree' ? s.x + (slot ? 11 : -11) : s.x - (s.side || 0) * (half + 8 + slot * 12);
  if (s.kind === 'tree' || !s.side) c.workX = s.x + (slot ? 12 : -12);
  s.builders.add(c);
  c.huntT = 0;
  c.setState('construct_move', s);
}

function findRepair(g, c) {
  g_clock = g.clock;
  let best = null, bd = 1e9;
  const consider = (w) => {
    if (!w.standing || w.repairer || w.hp >= w.maxHp - 0.3 || blk(c, w)) return;
    const d = Math.abs(w.x - c.x);
    if (d < bd) { bd = d; best = w; }
  };
  for (const w of g.walls) consider(w);
  for (const t of g.towers) consider(t);
  return best;
}

function findOrb(g, c) {
  g_clock = g.clock;
  let best = null, bd = 190;
  for (const o of g.orbs) {
    if (o.owner !== 'hunt' || o.dead || o.claim || o.homing) continue;
    if (blk(c, o)) continue;
    const d = Math.abs(o.x - c.x);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function findAnimal(g, c) {
  g_clock = g.clock;
  let best = null, bd = 1e9;
  for (const a of g.animals) {
    if (a.dead || a.dying > 0 || a.hunter || blk(c, a)) continue;
    if (Math.abs(a.x) > C.huntRadius) continue;
    const d = Math.abs(a.x - c.x);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

function nearestShadow(g, x, range) {
  let best = null, bd = range;
  for (const s of g.shadows) { if (s.dying > 0) continue; const d = Math.abs(s.x - x); if (d < bd) { bd = d; best = s; } }
  return best;
}

// ---------------------------------------------------------------- acting
function giveUp(g, c, target, secs = 15) {
  if (target) c.blacklist.set(target, g.clock + secs);
  c.setState('idle', null); c.thinkT = 0;
}

function step(g, c, dt) {
  const ph = g.time.phase;
  const night = ph === 'night' || ph === 'dusk';
  switch (c.state) {
    case 'idle': case 'injured': {
      c.vx = 0;
      if (c.state === 'injured' && c.stateT > C.injuredTime) { c.setState('idle', null); c.thinkT = 0; }
      break;
    }
    case 'walking': {
      const sp = night ? C.run : C.walk;
      if (c.moveTo(c.goalX, sp, dt)) {
        if (c.purpose === 'join') {
          c.joined = true; g.onCitizenJoined(c);
        }
        c.setState('idle', null); c.thinkT = 0;
      }
      break;
    }
    case 'retreating': {
      if (c.moveTo(c.goalX, C.run, dt)) { c.setState('idle', null); c.thinkT = 0; }
      break;
    }
    case 'construct_move': {
      const s = c.target;
      if (!s || !s.needsBuilderOrMine && false) { /* noop */ }
      if (!s || !s.funded || (s.kind === 'tree' && s.cleared)) { giveUp(g, c, null); break; }
      if (c.stateT > 45) { giveUp(g, c, s, 20); break; }
      if (c.moveTo(c.workX, C.run, dt)) { c.setState('constructing', s); c.facing = Math.sign(s.x - c.x) || c.facing; }
      break;
    }
    case 'constructing': {
      const s = c.target;
      if (!s || !s.funded || (s.kind === 'tree' && s.cleared)) { giveUp(g, c, null); break; }
      c.vx = 0; c.facing = Math.sign(s.x - c.x) || c.facing;
      c.hammerT -= dt;
      if (c.hammerT <= 0) {
        c.hammerT = 0.6;
        if (g.audio) g.audio.sfx(s.kind === 'tree' ? 'chop' : 'hammer');
        g.fx.burst(s.x + (Math.random() - 0.5) * 12, GY - 8 - Math.random() * 12, 2, { speed: 28, color: ['#8a6a44', '#c8a06a'], add: false, life: 0.5, g: 140 });
      }
      s.work(g, dt);
      break;
    }
    case 'repairing': {
      const w = c.target;
      if (!w || !w.standing || w.hp >= w.maxHp - 0.2) { giveUp(g, c, null); break; }
      if (c.stateT > 60) { giveUp(g, c, w, 20); break; }
      const px = w.x - (w.side || 1) * 14;
      if (Math.abs(c.x - px) > 2) { c.moveTo(px, C.walk * 1.4, dt); break; }
      c.vx = 0; c.facing = Math.sign(w.x - c.x) || c.facing;
      w.hp = Math.min(w.maxHp, w.hp + CFG.walls.repairRate * dt);
      c.hammerT -= dt;
      if (c.hammerT <= 0) { c.hammerT = 0.7; if (g.audio) g.audio.sfx('hammer', { soft: true }); g.fx.burst(w.x, GY - 12 - Math.random() * 10, 2, { speed: 20, color: ['#ffd878'], life: 0.4 }); }
      break;
    }
    case 'hunting': {
      const a = c.target;
      c.huntT = (c.huntT || 0) + dt;
      if (!a || a.dead || a.dying > 0) { c.setState('idle', null); c.thinkT = 0; break; }
      if (c.huntT > C.huntGiveUp) { giveUp(g, c, a, 20); break; }
      if (night) { c.setState('idle', null); break; }
      const d = Math.abs(a.x - c.x);
      c.facing = Math.sign(a.x - c.x) || c.facing;
      if (d > C.huntRange * 0.8) c.moveTo(a.x, C.run, dt);
      else { c.vx = 0; c.after = 'hunting'; c.aimT = 0; c.aimTarget = a; c.setState('aiming', a); }
      break;
    }
    case 'aiming': {
      const t = c.target;
      c.vx = 0;
      const alive = t && !t.dead && t.dying <= 0;
      const range = c.after === 'hunting' ? C.huntRange : (c.tower ? C.towerRange : C.nightRange);
      if (!alive || Math.abs(t.x - c.x) > range * 1.15) { c.setState(c.after === 'hunting' ? 'hunting' : 'defending', c.after === 'hunting' && alive ? t : null); if (c.after !== 'hunting') c.thinkT = 0; break; }
      c.facing = Math.sign(t.x - c.x) || c.facing;
      c.aimT += dt;
      if (c.aimT >= C.aimTime) {
        const sy = c.tower ? GY - CFG.towers.height - 6 : GY - 14;
        const a = makeArrow(g, c.x + c.facing * 6, sy, t, c.after === 'hunting' ? 'hunt' : 'night');
        if (a) { g.projectiles.push(a); if (g.audio) g.audio.sfx('bow'); }
        c.cd = rnd(CFG.citizens.nightCooldown[0], CFG.citizens.nightCooldown[1]);
        c.setState('shooting', t);
      }
      break;
    }
    case 'shooting': {
      c.vx = 0;
      if (c.stateT >= C.shotRecover) {
        const t = c.target;
        if (c.after === 'hunting') { c.setState('hunting', t && !t.dead && t.dying <= 0 ? t : null); if (!c.target) { c.setState('idle', null); c.thinkT = 0; } }
        else c.setState('defending', null);
      }
      break;
    }
    case 'collecting': {
      const o = c.target;
      if (!o || o.dead || (o.claim && o.claim !== c) || c.carried >= C.carryMax) { giveUp(g, c, null); break; }
      if (c.stateT > 14) { giveUp(g, c, o, 15); break; }
      if (night) { c.setState('idle', null); break; }
      if (c.moveTo(o.x, C.run, dt)) {
        o.dead = true; c.carried++;
        g.fx.burst(c.x, GY - 16, 5, { speed: 24, color: ['#ffd878', '#fff2b0'], life: 0.5 });
        if (g.audio) g.audio.sfx('collect', { soft: true });
        c.setState('idle', null); c.thinkT = 0;
      }
      break;
    }
    case 'defending': {
      c.vx = 0;
      if (ph !== 'night') { c.setState('idle', null); break; }
      const range = c.tower ? C.towerRange : C.nightRange;
      // face nearest enemy
      const near = nearestShadow(g, c.x, range + 30);
      if (near) c.facing = Math.sign(near.x - c.x) || c.facing;
      if (c.cd <= 0 && near) {
        // choose a target that isn't already doomed by arrows in flight
        let best = null, bd = range;
        for (const s of g.shadows) {
          if (s.dying > 0) continue;
          const d = Math.abs(s.x - c.x);
          if (d > bd) continue;
          if ((s.pending || 0) >= Math.ceil(s.hp / C.arrowDamage) + 1) continue;
          bd = d; best = s;
        }
        if (best) { c.after = 'defending'; c.aimT = 0; c.setState('aiming', best); }
      }
      break;
    }
    case 'hollowed': {
      c.hollowT -= dt; c.vx = 0;
      if (c.hollowT <= 0) { c.dead = true; g.spawnHollowFrom(c); }
      break;
    }
  }
  // keep inside the world
  const lim = CFG.world.halfWidth - 200;
  if (c.x > lim) c.x = lim; else if (c.x < -lim) c.x = -lim;
}

/** Hand carried light to the fox when it comes close. */
function transferLight(g, c, dt) {
  if (c.carried <= 0 || c.state === 'hollowed') return;
  const f = g.fox;
  if (f.fainted || f.light >= f.cap) { c.giveT = 0.2; return; }
  if (Math.abs(f.x - c.x) > 34) { c.giveT = 0.15; return; }
  c.giveT = (c.giveT ?? 0.15) - dt;
  if (c.giveT > 0) return;
  c.giveT = 0.16;
  c.carried--;
  f.addLight(1);
  f.collectT = 0.3;
  g.fx.seek(c.x, GY - 22, () => f.tailTarget(), { speed: 170 });
  if (g.audio) g.audio.sfx('collect');
}

export { Projectile };
