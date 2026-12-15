import { CFG } from '../config.js';
import { Camera } from './Camera.js';
import { SaveSystem } from './SaveSystem.js';
import { DayNightCycle } from '../systems/DayNightCycle.js';
import { ParticleSystem } from '../systems/ParticleSystem.js';
import { WaveManager } from '../systems/WaveManager.js';
import { updateConstruction } from '../systems/ConstructionSystem.js';
import { updateCitizens, assignDefense } from '../systems/CitizenAI.js';
import { updateProjectiles } from '../systems/CombatSystem.js';
import { World } from '../world/WorldGenerator.js';
import { Fox } from '../entities/Fox.js';
import { Citizen } from '../entities/Citizen.js';
import { Hollow } from '../entities/Hollow.js';
import { Shadow } from '../entities/Shadow.js';
import { Animal } from '../entities/Animal.js';
import { LightOrb } from '../entities/LightOrb.js';
import { Flame } from '../structures/Flame.js';
import { Wall } from '../structures/Wall.js';
import { Tower } from '../structures/Tower.js';
import { ClearTree } from '../structures/ClearTree.js';

const NOAUDIO = new Proxy({}, { get: () => () => {} });

/** Owns the whole simulation state. Contains no rendering code so it can run headless. */
export class Game {
  constructor({ input, audio } = {}) {
    this.input = input;
    this.audio = audio || NOAUDIO;
    this.camera = new Camera();
    this.time = new DayNightCycle(CFG.time);
    this.fx = new ParticleSystem();
    this.groundY = CFG.view.groundY;
    this.mode = 'title';
    this.demo = false;
    this.idCounter = 0;
    this.autosaveT = 0;
    this.build(Math.floor(Math.random() * 1e9));
  }

  nextId() { return ++this.idCounter; }

  // ------------------------------------------------------------------ setup
  build(seed) {
    this.seed = seed;
    this.world = new World(seed);
    this.clock = 0;
    this.defenseT = 0;
    this.time.reset('dawn', 0.35, 1);
    this.fox = new Fox(46);
    this.fox.facing = -1;
    this.flame = new Flame();
    this.fx.clear();
    this.wisps = [];
    this.projectiles = []; this.citizens = []; this.hollows = []; this.shadows = []; this.animals = []; this.orbs = [];
    this.blockers = [];
    this.stats = { nights: 0, restored: 0, maxPop: 0, kills: 0, hunted: 0 };
    this.gameOverT = 0;
    this.hintT = 0;

    // structures
    this.walls = []; this.towers = []; this.trees = [];
    const slots = CFG.world.wallSlots;
    for (const def of this.world.clearDefs) {
      const t = new ClearTree(def.x, def.v);
      t.id = this.nextId(); t.slotIndex = def.slot; t.side = def.side;
      this.trees.push(t);
    }
    for (const side of [-1, 1]) {
      let prev = null;
      slots.forEach((sx, i) => {
        const w = new Wall(side, i, side * sx);
        w.id = this.nextId(); w.prev = prev; prev = w;
        if (i >= CFG.world.blockedFrom) { w.blockerTree = this.trees.find((t) => t.slotIndex === i && t.side === side) || null; if (w.blockerTree) w.blockerTree.slotWall = w; }
        this.walls.push(w);
        const tw = new Tower(w); tw.id = this.nextId();
        this.towers.push(tw);
      });
    }
    this.buildables = [...this.walls, ...this.towers, ...this.trees];
    this.investables = [this.flame, ...this.buildables];

    this.zones = this.world.zones; this.camps = this.world.camps; this.spots = this.world.spots;
    this.waves = new WaveManager(this);
    this.camera.snap(this.fox.x);
    this.settle = { left: 0, right: 0 };
  }

  /** A new game takes place in the world shown on the title screen, which the loader has already built. */
  newGame(seed = this.demoSeed ?? Math.floor(Math.random() * 1e9)) {
    this.build(seed);
    this.demo = false;
    this.mode = 'playing';
    // starting population of the wilds
    for (const z of this.zones) {
      const n = Math.max(1, Math.round(z.cap * 0.7));
      for (let i = 0; i < n; i++) this.spawnAnimal(z, true);
    }
    for (const c of this.camps) for (let i = 0; i < c.initial; i++) this.spawnCampHollow(c);
    this.dailyGift();
    this.autosaveT = 8;
  }

  /** Title screen: the real world, fox sitting beside a burning flame. */
  startDemo(seed = Math.floor(Math.random() * 1e9)) {
    this.demoSeed = seed;
    this.build(seed);
    this.demo = true; this.mode = 'title';
    this.flame.tier = 2; this.flame.hp = this.flame.maxHp;
    this.time.reset('dusk', 0.45, 1);
    this.fox.x = 42; this.fox.facing = -1; this.fox.idleT = 99;
    for (const x of [-52, 70, 96]) {
      const c = new Citizen(x, { joined: true }); c.id = this.nextId(); c.facing = x < 0 ? 1 : -1; this.citizens.push(c);
    }
    for (const z of this.zones) if (Math.abs(z.a) < 800) for (let i = 0; i < 2; i++) this.spawnAnimal(z, true);
    this.camera.snap(0);
  }

  // ------------------------------------------------------------------ helpers
  population() { let n = 0; for (const c of this.citizens) if (c.joined) n++; return n; }

  settlement() { return this.settle; }
  computeSettlement() {
    let l = 0, r = 0;
    for (const w of this.walls) if (w.standing) { if (w.side < 0) l = Math.min(l, w.x); else r = Math.max(r, w.x); }
    this.settle.left = l; this.settle.right = r;
  }

  spawnAnimal(z, anywhere = false) {
    let x = z.a + Math.random() * (z.b - z.a);
    if (!anywhere) for (let i = 0; i < 6 && Math.abs(x - this.camera.x) < 360; i++) x = z.a + Math.random() * (z.b - z.a);
    const a = new Animal(z.kind, x, z); a.id = this.nextId();
    this.animals.push(a);
    return a;
  }

  spawnCampHollow(c) {
    const h = new Hollow(c.x + (Math.random() - 0.5) * 70, c); h.id = this.nextId();
    this.hollows.push(h); c.spawned++;
    return h;
  }

  spawnRestoredCitizen(h) {
    const c = new Citizen(h.x, { joined: false, flash: 1.4 }); c.id = this.nextId();
    c.facing = h.facing;
    this.citizens.push(c);
    this.stats.restored++;
  }

  spawnHollowFrom(c) {
    const h = new Hollow(c.x, null); h.id = this.nextId(); h.fromCitizen = true; h.facing = c.facing;
    this.hollows.push(h);
  }

  onCitizenJoined(c) {
    this.stats.maxPop = Math.max(this.stats.maxPop, this.population());
    this.fx.burst(c.x, this.groundY - 16, 18, { speed: 50, color: ['#ffd878', '#fff2b0'], life: 1 });
    this.audio.sfx('join');
  }

  onStructureChanged(kind) {
    this.computeSettlement();
    this.assignSoon();
    this.save();
  }
  assignSoon() { this.defenseT = 0; }

  onFlameExtinguished() {
    this.mode = 'gameover'; this.gameOverT = 0;
    SaveSystem.clear();
    this.audio.sfx('flameout');
    for (const s of this.shadows) { s.state = 'walk'; }
  }

  dailyGift() {
    const n = this.flame.cfg.daily;
    for (let i = 0; i < n; i++) {
      this.orbs.push(new LightOrb(this.flame.x + (i - (n - 1) / 2) * 12, 34 + Math.random() * 10, 1, { vx: (i - (n - 1) / 2) * 14, vh: 70, owner: 'free' }));
    }
    this.fx.burst(this.flame.x, this.groundY - 30, 16, { speed: 40, color: ['#ffd878', '#fff2b0'], life: 1 });
  }

  handlePhase(ph) {
    const cyc = this.time.cycle;
    if (ph === 'dawn') {
      this.stats.nights = cyc - 1;
      this.waves.onDawn();
      if (this.flame.alive) this.dailyGift();
      this.audio.sfx('dawn');
      for (const c of this.citizens) { c.slotX = null; }
    } else if (ph === 'dusk') {
      this.waves.onDusk(cyc);
      assignDefense(this);
    } else if (ph === 'night') {
      this.waves.onNight(cyc);
      assignDefense(this);
    }
    if (this.mode === 'playing') this.save();
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    if (this.demo) return this.updateDemo(dt);
    if (this.mode === 'gameover') return this.updateGameOver(dt);
    if (this.mode !== 'playing') return;
    this.clock += dt;
    this.hintT += dt;
    for (const ph of this.time.update(dt)) this.handlePhase(ph);

    this.computeSettlement();
    updateConstruction(this, dt);
    this.fox.update(this, dt);
    this.flame.update(this, dt);
    updateCitizens(this, dt);
    for (const h of this.hollows) h.update(this, dt);
    for (const s of this.shadows) s.update(this, dt);
    for (const a of this.animals) a.update(this, dt);
    this.updateSpawners(dt);
    for (const o of this.orbs) o.update(this, dt);
    this.updateSpots(dt);
    updateProjectiles(this, dt);
    this.waves.update(dt);
    this.fx.update(dt);
    this.fx.updateFlies(dt, this.camera.x, this.flyStrength(), this.clock);

    this.hollows = this.hollows.filter((h) => !h.dead);
    this.shadows = this.shadows.filter((s) => !s.dead);
    this.animals = this.animals.filter((a) => !a.dead);
    this.orbs = this.orbs.filter((o) => !o.dead);

    this.stats.maxPop = Math.max(this.stats.maxPop, this.population());
    this.camera.follow(this.fox.x, this.fox.facing, this.fox.vx, dt);
    this.autosaveT -= dt;
    if (this.autosaveT <= 0) { this.autosaveT = 8; this.save(); }
  }

  flyStrength() { const l = this.time.light; return Math.max(0, Math.min(1, (0.9 - l) * 1.6)); }

  updateDemo(dt) {
    this.clock += dt;
    this.time.update(dt * 0.25);
    this.flame.update(this, dt);
    this.fox.animT += dt; this.fox.state = 'sit'; this.fox.idleT = 99;
    this.fox.tip.x = this.fox.x + 14; this.fox.tip.y = this.groundY - 16;
    this.fox.light = 12; this.fox.glow = 12;
    for (const c of this.citizens) { c.animT += dt; }
    for (const a of this.animals) a.update(this, dt);
    this.fx.update(dt);
    this.fx.updateFlies(dt, this.camera.x, this.flyStrength(), this.clock);
    this.camera.x += (0 - this.camera.x) * Math.min(1, dt * 2);
  }

  updateGameOver(dt) {
    this.gameOverT += dt;
    this.flame.update(this, dt);
    for (const s of this.shadows) s.animT += dt;
    for (const c of this.citizens) c.animT += dt;
    this.fx.update(dt);
    if (Math.random() < dt * 20) this.fx.smoke(this.flame.x + (Math.random() - 0.5) * 10, this.groundY - 14, { life: 3, size1: 9, rise: 18 });
  }

  updateSpawners(dt) {
    const T = this.time;
    // animal respawn (renewable but slow)
    for (const z of this.zones) {
      let n = 0;
      for (const a of this.animals) if (a.zone === z && !a.dead) n++;
      if (n < z.cap) { z.timer -= dt; if (z.timer <= 0) { this.spawnAnimal(z); z.timer = z.respawn * (0.8 + Math.random() * 0.4); } }
    }
    // camps: only outside the settlement, limited concurrent + lifetime spawns
    for (const c of this.camps) {
      const edge = c.side < 0 ? -this.settle.left : this.settle.right;
      if (Math.abs(c.x) < edge + 24) continue;
      if (c.spawned >= c.total) continue;
      let n = 0;
      for (const h of this.hollows) if (h.camp === c && !h.dead) n++;
      if (n < c.max) {
        c.timer -= dt;
        if (c.timer <= 0) { this.spawnCampHollow(c); c.timer = CFG.world.campRespawn[0] + Math.random() * (CFG.world.campRespawn[1] - CFG.world.campRespawn[0]); }
      }
    }
  }

  updateSpots(dt) {
    const f = this.fox;
    for (const s of this.spots) {
      if (!s.ready) { s.timer -= dt; if (s.timer <= 0) s.ready = true; continue; }
      if (!f.fainted && f.light < f.cap && Math.abs(s.x - f.x) < 20) {
        s.ready = false; s.timer = s.regrow;
        const o = new LightOrb(s.x, 14, 1, { owner: 'free' }); o.homing = true;
        this.orbs.push(o);
        this.fx.burst(s.x, this.groundY - 10, 8, { speed: 30, color: ['#9ff0ff', '#ffd878'], life: 0.7 });
      }
    }
  }

  // ------------------------------------------------------------------ save / load
  serialize() {
    return {
      v: 1, seed: this.seed, t: Date.now(),
      time: this.time.serialize(), fox: this.fox.serialize(), flame: this.flame.serialize(),
      walls: this.walls.map((w) => w.serialize()), towers: this.towers.map((w) => w.serialize()), trees: this.trees.map((w) => w.serialize()),
      citizens: this.citizens.map((c) => c.serialize()),
      hollows: this.hollows.filter((h) => !h.restoring).map((h) => ({ x: h.x, camp: h.camp ? h.camp.id : -1 })),
      shadows: this.shadows.filter((s) => s.dying <= 0).map((s) => s.serialize()),
      animals: this.animals.filter((a) => a.dying <= 0).map((a) => a.serialize()),
      orbs: this.orbs.map((o) => ({ x: o.x, h: o.h, value: o.value, owner: o.owner, ttl: o.ttl ? o.ttl - o.age : 0 })),
      camps: this.camps.map((c) => ({ spawned: c.spawned, timer: c.timer })),
      zones: this.zones.map((z) => ({ timer: z.timer })),
      spots: this.spots.map((s) => ({ ready: s.ready, timer: s.timer })),
      stats: this.stats, waves: this.waves.serialize(), hintT: this.hintT,
    };
  }

  save() { if (this.mode === 'playing' && !this.demo && this.flame.alive) SaveSystem.save(this.serialize()); }

  loadGame() {
    const d = SaveSystem.load();
    if (!d) return false;
    this.build(d.seed);
    this.demo = false;
    this.time.restore(d.time);
    this.fox.restore(d.fox);
    this.flame.restore(d.flame);
    d.walls.forEach((s, i) => this.walls[i] && this.walls[i].restore(s));
    d.towers.forEach((s, i) => this.towers[i] && this.towers[i].restore(s));
    d.trees.forEach((s, i) => { if (this.trees[i]) { this.trees[i].restore(s); if (s.cleared) this.world.thinAround(this.trees[i].x, CFG.trees.thinRadius); } });
    for (const s of d.citizens) {
      const c = new Citizen(s.x, { joined: s.joined }); c.id = this.nextId(); c.hp = s.hp; c.carried = s.carried; this.citizens.push(c);
    }
    for (const s of d.hollows) { const h = new Hollow(s.x, s.camp >= 0 ? this.camps[s.camp] : null); h.id = this.nextId(); this.hollows.push(h); }
    for (const s of d.shadows) {
      const sh = new Shadow(s.x, { hp: s.maxHp, speed: s.speed, wallDmg: s.wallDmg, big: s.big }); sh.hp = s.hp; sh.id = this.nextId(); this.shadows.push(sh);
    }
    for (const s of d.animals) { const a = new Animal(s.kind, s.x, this.zones[s.zone] || null); a.hp = s.hp; a.id = this.nextId(); this.animals.push(a); }
    for (const s of d.orbs) { const o = new LightOrb(s.x, s.h, s.value, { owner: s.owner, ttl: s.ttl }); this.orbs.push(o); }
    d.camps.forEach((s, i) => { if (this.camps[i]) Object.assign(this.camps[i], s); });
    d.zones.forEach((s, i) => { if (this.zones[i]) this.zones[i].timer = s.timer; });
    d.spots.forEach((s, i) => { if (this.spots[i]) Object.assign(this.spots[i], s); });
    this.stats = { ...this.stats, ...d.stats };
    this.waves.restore(d.waves);
    this.hintT = d.hintT || 999;
    this.computeSettlement();
    this.camera.snap(this.fox.x);
    this.mode = 'playing';
    this.autosaveT = 8;
    return true;
  }
}
