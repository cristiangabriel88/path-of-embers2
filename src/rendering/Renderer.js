import { CFG } from '../config.js';
import { cv, cx, px, disc, flipX, lightSprite, buildFox, buildHumans, buildShadows, buildAnimals, HUMAN, HUMAN_VARIANTS } from './PixelArt.js';
import * as SW from './SpriteWorld.js';
import { clamp, rgb } from '../core/util.js';
import { LightingSystem } from '../systems/LightingSystem.js';
import { drawHUD } from './UI.js';
import { atmosphere } from './forest/Atmosphere.js';
import { Layers } from './forest/Layers.js';
import { Fog } from './forest/Fog.js';
import { LightRays } from './forest/LightRays.js';
import { Sky } from './forest/Sky.js';
import { Wind, AmbientFX } from './forest/AmbientFX.js';
import { ForestRenderer } from './forest/ForestRenderer.js';
import { hash } from './forest/TreeArt.js';
import { L_BACK } from './forest/Materials.js';

const W = CFG.view.w, H = CFG.view.h, GY = CFG.view.groundY;

/** Draws the world. Reads game state, never mutates gameplay. */
export class Renderer {
  constructor(canvas) {
    // Pixel art is authored at the logical resolution, but drawn onto a display canvas `scale` times larger.
    // Each depth layer is placed with sub-pixel precision (in 1/scale steps) for its own parallax, and the
    // gameplay plane is shifted by the camera's fractional part, so scrolling glides instead of stepping
    // a whole chunky pixel at a time. The HUD is drawn into its own low-res buffer and scaled up.
    this.canvas = canvas;
    this.dctx = canvas.getContext('2d');
    this.ctx = this.dctx;
    this.hud = cv(W, H); this.hctx = this.hud.getContext('2d'); this.hctx.imageSmoothingEnabled = false;
    this.frac = 0;
    this.sets = new Map();
    this.resize();
    if (typeof window !== 'undefined') window.addEventListener('resize', () => this.resize());
    this.time = 0;
    this.lighting = new LightingSystem();
    this.banner = { text: '', t: 0 };
    this.lastPhase = null;
    this.build();
  }

  build() {
    const S = this.S = {};
    S.fox = buildFox(); S.hum = buildHumans(); S.shadow = buildShadows(); S.animals = buildAnimals();
    S.stump = SW.makeStump();
    S.glow = [0, 1].map((i) => SW.makeGlowPlant(i));
    S.wall = [null]; for (let t = 1; t <= 4; t++) S.wall.push([0, 1, 2].map((d) => SW.makeWall(t, d)));
    S.runes = SW.makeWallRunes();
    S.tower = SW.makeTower();
    S.siteWall = SW.makeSite('wall'); S.siteTower = SW.makeSite('tower');
    S.flames = SW.buildFlames(); S.flameBase = SW.buildFlameBases(); S.sanctRunes = SW.makeSanctuaryRunes();
    S.tent = [SW.makeTent(0), SW.makeTent(1)]; S.crates = SW.makeCrates(); S.barrel = SW.makeBarrel(); S.bench = SW.makeBench();
    S.rack = SW.makeRack(); S.lantern = SW.makeLanternPole(); S.hut = SW.makeHut(); S.obelisk = SW.makeObelisk(); S.obRunes = SW.makeObeliskRunes();
    S.banner = [SW.makeBannerPole(0), SW.makeBannerPole(1)];
    S.ruin = [0, 1, 2, 3, 4].map((i) => SW.makeRuin(i)); S.camp = [0, 1, 2].map((i) => SW.makeCamp(i));
    // lights
    S.light = {
      warm: lightSprite([255, 168, 78], 128, 1.7), gold: lightSprite([255, 214, 120], 128, 1.9), cool: lightSprite([140, 180, 255], 128, 1.8),
      cyan: lightSprite([120, 240, 255], 128, 1.9), white: lightSprite([255, 255, 255], 128, 1.8), rose: lightSprite([255, 140, 120], 128, 1.6),
      violet: lightSprite([150, 80, 230], 128, 1.5), teal: lightSprite([110, 255, 210], 128, 2.1),
    };
    // lit gameplay plane (multiplied by the light map) and its alpha mask
    this.P = cv(W + 2, H); this.M = cv(W + 2, H);
    this.sky = new Sky(); this.wind = new Wind(); this.amb = new AmbientFX();
        // small orb icon
    S.orb = cv(7, 7); { const g = cx(S.orb); disc(g, '#b8741a', 3, 3, 3); disc(g, '#f2b030', 3, 3, 2.3); px(g, '#fff6c8', 2, 2, 2, 2); }
    this.dirtyWorld = null;
  }

  // ------------------------------------------------------------------ forest systems (rebuilt per world)
  /**
   * Renderers + caches for a world, kept per seed: a world rebuilt from the same seed (title screen ->
   * new game, or a save) reuses every sprite already built for it.
   */
  forestSet(world) {
    let s = this.sets.get(world.seed);
    if (!s) {
      const F = world.forest;
      s = { world, layers: new Layers(F), fog: new Fog(F), rays: new LightRays(F), forestR: new ForestRenderer(F, world.clearDefs, world) };
      this.sets.set(world.seed, s);
      for (const k of this.sets.keys()) if (this.sets.size > 3 && k !== world.seed && (!this.worldRef || k !== this.worldRef.seed)) this.sets.delete(k);
    } else if (s.world !== world) {
      const F = world.forest;
      s.world = world; s.layers.forest = F; s.fog.forest = F; s.rays.forest = F;
      s.forestR.forest = F; s.forestR.clearDefs = world.clearDefs; s.forestR.world = world;
    }
    return s;
  }

  ensureForest(g) {
    if (this.worldRef === g.world) return;
    this.worldRef = g.world;
    const s = this.forestSet(g.world);
    this.layers = s.layers; this.fog = s.fog; this.rays = s.rays; this.forestR = s.forestR;
    this.clearedN = g.world.cleared.length;
  }

  /**
   * Loader job (a generator of small steps): builds every sprite, chunk and ground map of each world, plus
   * the palette canvases for the views the game opens on. views: [{ world, x, kfs }].
   */
  *preload(views) {
    for (const v of views) {
      const s = this.forestSet(v.world);
      yield* s.forestR.preloadMaterials(v.world.clearDefs);
      yield* s.layers.preloadMaps();
    }
    for (const v of views) {
      const s = this.forestSet(v.world);
      for (const kf of v.kfs) {
        yield* s.layers.preloadView(v.x, kf);
        yield* s.forestR.preloadView(v.x, kf);
        for (let i = 0; i < this.sky.clouds.length; i++) this.sky.cloud(i, kf);
        yield;
      }
    }
  }

  /** How many steps preload(views) will take (for the progress bar). */
  preloadSteps(views) {
    let n = 0;
    const lim = CFG.world.halfWidth - W / 2 + 20, glim = CFG.world.halfWidth + W, reach = W / 2 + 320;
    for (const v of views) {
      const F = v.world.forest, L = this.forestSet(v.world).layers;
      n += F.trees.length + v.world.clearDefs.length + 2 + (Math.floor(glim / 256) - Math.floor(-glim / 256) + 1);
      for (const name of ['mount', 'far', 'dist', 'mid', 'back']) n += L.range(name, lim)[1] - L.range(name, -lim)[0] + 1;
    }
    for (const v of views) {
      const F = v.world.forest, L = this.forestSet(v.world).layers;
      let per = 2 + Math.floor((v.x + reach) / 256) - Math.floor((v.x - reach) / 256) + 1;
      for (const name of ['mount', 'far', 'dist', 'mid', 'back']) { const [a, b] = L.range(name, v.x); per += b - a + 3; }
      per += F.trees.filter((t) => !t.hidden && Math.abs(t.x - v.x) < reach).length + v.world.clearDefs.filter((c) => Math.abs(c.x - v.x) < reach).length;
      n += per * v.kfs.length;
    }
    return Math.max(1, n);
  }

  /** A quiet loading screen drawn straight to the display. */
  renderLoading(progress, dt) {
    this.time += dt;
    const d = this.dctx, s = this.scale;
    d.setTransform(s, 0, 0, s, 0, 0); d.globalAlpha = 1; d.globalCompositeOperation = 'source-over';
    d.fillStyle = '#05030a'; d.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 8, pulse = 0.75 + 0.25 * Math.sin(this.time * 3);
    d.globalCompositeOperation = 'lighter';
    d.globalAlpha = 0.5 * pulse; d.drawImage(this.S.light.warm, cx - 40, cy - 40, 80, 80);
    d.globalAlpha = 0.8; d.drawImage(this.S.light.gold, cx - 12, cy - 12, 24, 24);
    d.globalCompositeOperation = 'source-over'; d.globalAlpha = 1;
    const bw = 120, by = cy + 34;
    d.fillStyle = '#1c1624'; d.fillRect(cx - bw / 2, by, bw, 3);
    d.fillStyle = '#ffd070'; d.fillRect(cx - bw / 2, by, Math.round(bw * clamp(progress, 0, 1)), 3);
  }

  resize() {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const ih = (typeof window !== 'undefined' && window.innerHeight) || H;
    this.scale = Math.max(2, Math.min(8, Math.ceil(ih * dpr / H)));
    this.canvas.width = W * this.scale; this.canvas.height = H * this.scale;
    this.dctx.imageSmoothingEnabled = false;
  }

  // ------------------------------------------------------------------ main
  render(g, dt, ui) {
    this.time += dt; this.dt = dt; this.frameId = (this.frameId || 0) + 1;
    this.ensureForest(g);
    if (g.world.cleared.length !== this.clearedN) { this.clearedN = g.world.cleared.length; this.forestR.invalidateGround(); }
    const d = this.dctx, S = this.scale, cam = g.camera;
    d.setTransform(S, 0, 0, S, 0, 0); d.globalAlpha = 1; d.globalCompositeOperation = 'source-over'; d.imageSmoothingEnabled = false;
    const ctx = this.ctx = d;
    const st = g.time.state();
    const atm = this.atm = atmosphere(st);
    // game over darkens the ambience as the flame dies
    const go = g.mode === 'gameover' ? Math.min(1, g.gameOverT / 5) : 0;
    // Render camera: within half a pixel of the real one, but while the fox runs it shares the fox's
    // sub-pixel phase, so the fox holds perfectly still on screen while the world glides past.
    const lock = clamp(Math.abs(g.fox.vx || 0) / 50, 0, 1);
    const rc = cam.x + lock * ((g.fox.x - Math.round(g.fox.x - cam.x)) - cam.x);
    this.camX = Math.floor(rc);
    const fq = this.frac = Math.round((rc - this.camX) * S) / S;     // fraction, in display-pixel steps
    const camF = this.camX + fq;
    this.ox = Math.round((cam.ox || 0) * S) / S; this.oy = Math.round((cam.oy || 0) * S) / S;
    this.g = g; this.st = st;
    if (g.mode !== 'title' && this.lastPhase !== st.phase) this.phaseBanner(g, st);
    this.lastPhase = st.phase;
    this.banner.t = Math.max(0, this.banner.t - dt);
    this.lights = [];
    this.emit = [];
    this.dark = atm.dark;
    this.wind.update(dt); this.fog.update(dt, this.wind.base);
    this.amb.update(dt, this.camX, g.world.forest, this.wind, atm);
    this.prewarm(camF, atm);
    const camX = this.camX, FR = this.forestR;

    // ---- pre-lit depth: sky, mountains, ever nearer woodland, each with its own palette and mist,
    // each placed with sub-pixel precision for its own parallax
    ctx.save();
    ctx.translate(this.ox, this.oy);
    this.sky.draw(ctx, atm, camF, this.time, this.S.light);
    this.sky.drawBirds(ctx, atm, dt, this.time);
    this.layers.draw(ctx, 'mount', camF, atm);
    this.fog.draw(ctx, 'far', camF, atm);
    this.layers.draw(ctx, 'far', camF, atm);
    this.fog.draw(ctx, 'dist', camF, atm);
    this.layers.draw(ctx, 'dist', camF, atm);
    this.fog.draw(ctx, 'mid', camF, atm);
    this.layers.draw(ctx, 'mid', camF, atm);
    this.canopyShade(ctx, g, 0.42, 0.5);
    this.fog.draw(ctx, 'back', camF, atm);
    this.layers.draw(ctx, 'back', camF, atm);
    this.drawWaterfalls(ctx, g, camF, atm);
    this.canopyShade(ctx, g, 0.7, 0.4);
    const rays = this.rays.active(camX, atm, this.time);
    ctx.translate(-fq, 0);
    this.rays.draw(ctx, rays, atm, 1);
    ctx.restore();

    // ---- the lit gameplay plane (two spare columns so the sub-pixel shift never shows an edge)
    const P = this.P, pg = P.getContext('2d');
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalAlpha = 1; pg.globalCompositeOperation = 'source-over';
    pg.clearRect(0, 0, W + 2, H);
    pg.translate(Math.round(this.ox), Math.round(this.oy));
    this.ctx = pg;
    FR.drawCliffs(pg, camX, atm, this.emit);
    FR.drawTrees(pg, camX, atm, this.wind, this.time);
    FR.drawLandmarks(pg, camX, atm, this.emit);
    FR.drawGround(pg, camX, atm);
    FR.drawStreams(pg, camX, atm, this.time);
    this.drawGround(g, atm);
    this.drawSites(g);
    FR.drawProps(pg, camX, atm, this.wind, this.time, g.fox.fainted ? null : g.fox);
    this.drawDecor(g);
    this.drawStructures(g);
    this.drawActors(g);
    this.drawTowerFronts(g);
    this.drawProjectiles(g);
    this.drawWisps(g);
    this.drawParticles(g, false);
    // (no hanging canopy drapes: leaf masses entering from the top edge read as trees cut off flat)
    pg.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx = ctx;

    this.collectLights(g, st, go);
    const M = this.M, mg = M.getContext('2d');
    mg.globalCompositeOperation = 'copy'; mg.drawImage(P, 0, 0); mg.globalCompositeOperation = 'source-over';
    this.lighting.apply(pg, this.lights, atm.amb, go, this.S.light, camX, (lg) => this.drawForestShade(g, lg));
    pg.globalCompositeOperation = 'destination-in'; pg.drawImage(M, 0, 0); pg.globalCompositeOperation = 'source-over';
    ctx.drawImage(P, -fq, 0);

    // ---- atmosphere in front: ground mist (warmed by fire and fox at night), light, foreground
    ctx.save();
    ctx.translate(this.ox - fq, this.oy);
    this.fog.draw(ctx, 'front', camX, atm, this.warmFogLights(g, atm, go));
    this.rays.draw(ctx, rays, atm, 0.28);
    this.rays.drawFloorAndDust(ctx, rays, atm, this.time, this.S.light.gold);
    this.amb.draw(ctx, camX, atm);
    FR.drawForeground(ctx, camX, atm, this.wind, this.time);
    ctx.restore();
    ctx.save(); ctx.translate(-fq, 0);
    this.foxBloom(g, go);
    ctx.translate(this.ox, this.oy);
    this.drawEmissive(g, st, go);
    ctx.restore();
    ctx.save(); ctx.translate(-fq, 0);
    this.drawAtmosphereGlow(g, st, go);
    ctx.restore();

    // ---- HUD: its own low-res buffer, scaled up unshifted
    const hc = this.ctx = this.hctx;
    hc.setTransform(1, 0, 0, 1, 0, 0); hc.globalAlpha = 1; hc.globalCompositeOperation = 'source-over';
    hc.clearRect(0, 0, W, H);
    drawHUD(hc, g, this, ui);
    if (go > 0) this.drawGameOverDark(g, go);
    if (g.fox.fainted) { hc.fillStyle = `rgba(0,0,0,${clamp(Math.min(g.fox.faintT, CFG.fox.faintTime - g.fox.faintT) * 0.9, 0, 0.85)})`; hc.fillRect(0, 0, W, H); }
    this.ctx = ctx;
    ctx.drawImage(this.hud, 0, 0);
  }

  /** A few milliseconds per frame of building what is about to be needed (new areas, next light). */
  prewarm(camX, atm) {
    const t0 = performance.now(), over = () => performance.now() - t0 > 3;
    const kfs = [atm.kA, atm.kB];
    if (atm.t > 0.25 || atm.kA === atm.kB) kfs.push([1, 2, 3, 4, 5, 0][atm.kB]);
    this.layers.prewarm(camX, kfs, over);
    if (!over()) this.forestR.prewarm(camX, atm, 3 - (performance.now() - t0));
  }

  sx(x, par = 1) { return Math.round((x - this.camX) * par + W / 2); }

  /**
   * Waterfalls behind the streams: a hazy cliff on the back-layer palette with an animated sheet of
   * falling water, a churning foam pool and drifting spray, at parallax 0.8 with sub-pixel placement.
   */
  drawWaterfalls(ctx, g, camF, atm) {
    const P = 0.8, FR = this.forestR, t = this.time;
    const lum = 1 - atm.dark * 0.72;
    for (const st of g.world.streams) {
      if (!st.fall) continue;
      const s = FR.fallSprite(st), sx = (st.x - camF) * P + W / 2;
      const x = sx - s.ax, y = GY - 2 - s.h;
      if (x > W + 2 || x + s.w < 0) continue;
      FR.blitKf(ctx, FR.fallKey(st), s, L_BACK, atm, x, y);
      const f = s.fall, fx0 = x + f.x0, fw = f.x1 - f.x0 + 1, fy0 = y + f.y0, fh = f.y1 - f.y0;
      const base = atm.fogCol, sky = atm.hor;
      const wc = (k, a) => `rgba(${((base[0] * 0.5 + sky[0] * 0.3 + 60 * k) * lum) | 0},${((base[1] * 0.5 + sky[1] * 0.3 + 70 * k) * lum) | 0},${((base[2] * 0.5 + sky[2] * 0.3 + 80 * k) * lum) | 0},${a})`;
      ctx.fillStyle = wc(0.2, 0.85); ctx.fillRect(fx0, fy0, fw, fh);                 // the sheet of water
      ctx.fillStyle = wc(1, 0.8);                                                     // streaks racing down
      for (let c = 0; c < fw; c++) {
        const sp = 70 + hash(c, 1, st.seed) * 50;
        for (let k = 0; k < 3; k++) {
          const len = 4 + hash(c, k + 3, st.seed) * 9, off = (t * sp + hash(c, k, st.seed) * fh) % (fh + len) - len;
          const y0 = Math.max(0, off), hgt = Math.min(len + Math.min(0, off), fh - y0);
          if (hgt > 0) ctx.fillRect(fx0 + c, fy0 + y0, 1, hgt);
        }
      }
      ctx.fillStyle = wc(1.3, 0.9); ctx.fillRect(fx0, fy0 - 1, fw, 2);              // lip of the fall
      const py = y + s.h - 3, pw = fw * 2.6 + 10;                                     // pool and foam
      ctx.fillStyle = wc(0.25, 0.9); ctx.beginPath(); ctx.ellipse(fx0 + fw / 2, py, pw / 2, 3.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = wc(1.4, 0.85);
      for (let i = 0; i < fw + 6; i++) { const ph = t * 5 + i * 1.7; ctx.fillRect(fx0 - 3 + i, py - 2 - Math.max(0, Math.sin(ph)) * 2.5, 1, 2); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';                         // rising spray
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.35 + i / 4) % 1, mr = 10 + fw * 0.8 + ph * 18;
        ctx.globalAlpha = 0.16 * (1 - ph) * lum; ctx.drawImage(this.S.light.white, fx0 + fw / 2 - mr + Math.sin(i * 2 + t) * 4, py - 6 - ph * 20 - mr / 2, mr * 2, mr);
      }
      ctx.restore();
    }
  }

  /** Shadows racing from the cave toward the settlement as formless wisps of darkness. */
  drawWisps(g) {
    const ctx = this.ctx;
    for (const w of g.wisps || []) {
      const x = this.sx(w.x); if (x < -40 || x > W + 40) continue;
      const y = GY - 16 + Math.sin(this.time * 7 + w.ph) * 2, d = w.dir;
      ctx.fillStyle = 'rgba(10,6,20,0.75)';
      for (let i = 0; i < 5; i++) { const r = 6 - i; ctx.beginPath(); ctx.ellipse(x - d * i * 5, y + i * 0.6, r + 1.5, r * 0.75, 0, 0, 7); ctx.fill(); }
      this.emit.push({ t: 'eyes', x: x + d * 2, y: y - 2, k: 1, a: 0.9 });
    }
  }

  phaseBanner(g, st) {
    const n = g.time.cycle;
    const t = { dawn: 'THE LIGHT RETURNS', day: 'DAY ' + n, dusk: 'DUSK FALLS - RETURN TO THE FLAME', night: 'NIGHT ' + n }[st.phase];
    this.banner = { text: t, t: 4, max: 4 };
  }

  /** Under closed canopy the deeper layers sink into shadow, column by column. */
  canopyShade(ctx, g, par, k) {
    const F = g.world.forest, h = this.atm.haze;
    const col = `rgb(${(h[0] * 0.16) | 0},${(h[1] * 0.2) | 0},${(h[2] * 0.22) | 0})`;
    const gr = ctx.createLinearGradient(0, 0, 0, GY);
    gr.addColorStop(0, col); gr.addColorStop(0.55, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    for (let sx = 0; sx < W; sx += 8) {
      const c = F.param('canopy', this.camX + (sx + 4 - W / 2) / par);
      if (c < 0.3) continue;
      ctx.globalAlpha = clamp((c - 0.3) * k, 0, 0.5);
      ctx.fillRect(sx, 0, 8, GY);
    }
    ctx.globalAlpha = 1;
  }

  /** Warm light sources that tint the ground mist after dark. */
  warmFogLights(g, atm, go) {
    if (atm.dark < 0.25) return null;
    const k = clamp((atm.dark - 0.25) * 1.6, 0, 1) * (1 - go), out = [];
    if (g.flame.alive) out.push({ img: this.S.light.warm, x: this.sx(g.flame.x), y: GY - 14, r: [90, 120, 160, 210][g.flame.tier - 1], a: 0.85 * k });
    if (!g.fox.fainted) out.push({ img: this.S.light.gold, x: this.sx(g.fox.tip.x), y: g.fox.tip.y, r: 46, a: 0.6 * k });
    return out;
  }

  // ------------------------------------------------------------------ ground & decor
  drawGround(g, atm) {
    const ctx = this.ctx;
    // trodden earth around the settlement, wider with the flame
    const t = g.flame.tier, sx = this.sx(0);
    ctx.fillStyle = 'rgba(70,54,40,0.6)';
    for (let i = 0; i < 3; i++) ctx.fillRect(sx - (46 + t * 22 - i * 8), GY + i, (46 + t * 22 - i * 8) * 2, 1);
    if (t >= 4) { ctx.fillStyle = '#4a4e5a'; for (let i = -5; i <= 5; i++) { ctx.fillRect(sx + i * 9 - 3, GY, 6, 2); ctx.fillStyle = i % 2 ? '#5a5f6e' : '#4a4e5a'; } }
    for (const d of g.world.decor) {
      if (d.t !== 'puddle') continue;
      const x = this.sx(d.x);
      if (x < -60 || x > W + 60) continue;
      this.drawPuddle(g, atm, d, x);
    }
  }

  drawPuddle(g, atm, d, x) {
    const ctx = this.ctx, w = d.w, y = GY + 5;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, w / 2, 3.4, 0, 0, 7); ctx.clip();
    const gr = ctx.createLinearGradient(0, y - 4, 0, y + 4);
    gr.addColorStop(0, rgb(atm.hor)); gr.addColorStop(1, rgb(atm.mid));
    ctx.fillStyle = gr; ctx.fillRect(x - w / 2, y - 4, w, 8);
    // mirrored actors standing near the puddle
    ctx.globalAlpha = 0.5;
    ctx.translate(0, 2 * (GY + 1)); ctx.scale(1, -1);
    if (Math.abs(g.fox.x - d.x) < w / 2 + 14 && !g.fox.fainted) this.drawFox(g.fox);
    for (const c of g.citizens) if (Math.abs(c.x - d.x) < w / 2 + 10 && !c.tower) this.drawCitizen(c);
    for (const h of g.hollows) if (Math.abs(h.x - d.x) < w / 2 + 10) this.drawHollow(h);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    const k = Math.floor(this.time * 2 + d.x) % 3;
    ctx.fillRect(x - w / 4 + k * 6, y - 1, 3, 1);
  }

  lowIdx(arr, x) { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m].x < x) a = m + 1; else b = m; } return a; }

  drawDecor(g) {
    const ctx = this.ctx, S = this.S, cx0 = this.camX;
    const spotMap = this.spotMap(g);
    for (const d of g.world.decor) {
      if (d.hidden) continue;
      const dx = d.x - cx0;
      if (dx < -W / 2 - 110 || dx > W / 2 + 110) continue;
      const x = this.sx(d.x);
      switch (d.t) {
        case 'glow': {
          const sp = spotMap.get(d.x);
          ctx.globalAlpha = sp && !sp.ready ? 0.45 : 1; ctx.drawImage(S.glow[d.v % 2], x - 8, GY - 17); ctx.globalAlpha = 1;
          if (!sp || sp.ready) this.emit.push({ t: 'glow', x, y: GY - 14, ph: d.x });
          break;
        }
        case 'ruin': { const img = S.ruin[d.v % 5]; ctx.drawImage(img, x - 55, GY - img.height + 2); if (d.v % 5 === 2) this.emit.push({ t: 'rune', img: null, x, y: GY - 40, ph: d.x }); break; }
        case 'camp': { ctx.drawImage(S.camp[d.v % 3], x - 48, GY - 38); break; }
      }
    }
  }

  spotMap(g) {
    if (this._spotsFor !== g.spots) { this._spotsFor = g.spots; this._spotMap = new Map(g.spots.map((s) => [s.x, s])); }
    return this._spotMap;
  }

  /** Daytime shade under closed canopy goes into the light map, so the fox's light still cuts through. */
  drawForestShade(g, target) {
    const ctx = target, w = g.world;
    ctx.fillStyle = 'rgb(18,30,36)';
    for (let sx = 0; sx < W + 2; sx += 8) {
      const wx = this.camX + sx + 4 - W / 2, d = w.darkAt(wx), deep = w.forest.param('deep', wx);
      if (d < 0.05 && deep < 0.05) continue;
      // the deep woods stay dim even at noon; lights (fox, fungi, flame) still cut through
      ctx.globalAlpha = Math.min(0.55 + deep * 0.3, d * 0.6 + deep * 0.3);
      ctx.fillRect(sx, 0, 8, H);
    }
    ctx.globalAlpha = 1;
  }

  /** Warm additive bounce from the tail light: lifts colour on nearby trunks, foliage, ground. */
  foxBloom(g, go) {
    const fx = g.fox;
    if (fx.fainted || go > 0) return;
    const gl = clamp(fx.glow / Math.max(1, fx.visCap), 0, 1);
    const flick = 0.96 + 0.04 * Math.sin(this.time * 2.6);
    const dark = this.dark || 0;
    const k = (0.35 + gl * 0.65) * (0.35 + 0.65 * dark) * flick;
    const x = this.sx(fx.tip.x) + this.ox, y = fx.tip.y + this.oy, ctx = this.ctx;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const r1 = 70 + gl * 110, r2 = 26 + gl * 40;
    ctx.globalAlpha = 0.16 * k; ctx.drawImage(this.S.light.warm, x - r1, y - r1, r1 * 2, r1 * 2);
    ctx.globalAlpha = 0.2 * k; ctx.drawImage(this.S.light.gold, x - r2, y - r2, r2 * 2, r2 * 2);
    ctx.restore();
  }

  // ------------------------------------------------------------------ structures
  drawSites(g) {
    const ctx = this.ctx, S = this.S;
    for (const w of g.walls) {
      const x = this.sx(w.x);
      if (x < -60 || x > W + 60) continue;
      if (w.tier === 0) {
        if (w.unlocked || w.funded || w.progress > 0) {
          if (w.progress > 0 && w.funded) { this.drawBuilding(w, x, w.target, w.progress); }
          else ctx.drawImage(S.siteWall, x - 15, GY - 12);
        }
      } else if (w.funded && w.progress > 0 && w.target > w.tier) {
        // upgrade overlay grows up from the base over the standing wall
        this.drawWall(w, x);
        const img = S.wall[w.target][0], hh = Math.floor(img.height * w.progress);
        ctx.drawImage(img, 0, img.height - hh, img.width, hh, x - 12, GY - img.height + 2 + (img.height - hh), img.width, hh);
      }
    }
    for (const t of g.towers) {
      const x = this.sx(t.x);
      if (x < -60 || x > W + 60) continue;
      if (!t.built) {
        if (t.funded && t.progress > 0) this.drawTowerBuilding(t, x);
        else if (t.unlocked) ctx.drawImage(S.siteTower, x - 15, GY - 12);
      }
    }
    for (const t of g.trees) {
      const x = this.sx(t.x);
      if (x < -160 || x > W + 160) continue;
      if (!t.cleared) {
        const shake = t.funded && t.progress > 0 ? Math.round(Math.sin(this.time * 40) * (0.6 + t.progress)) : 0;
        const m = this.forestR.drawRuneTree(ctx, t, x, this.atm, 0, 1, shake);
        this.emit.push({ t: 'tree', x: m.x, y: m.y, dim: !(t.canInvest() || t.funded) });
      } else if (t.fallT > 0) {
        const k = 1 - t.fallT / 1.4;
        this.forestR.drawRuneTree(ctx, t, x, this.atm, (t.x > 0 ? 1 : -1) * Math.pow(k, 2) * 1.45, clamp(t.fallT / 0.5, 0, 1));
      } else ctx.drawImage(S.stump, x - 8, GY - 9);
    }
  }

  drawBuilding(w, x, tier, prog) {
    const ctx = this.ctx, img = this.S.wall[tier][0], hh = Math.max(1, Math.floor(img.height * prog));
    ctx.drawImage(this.S.siteWall, x - 15, GY - 12);
    ctx.fillStyle = '#6a4a2c'; ctx.fillRect(x - 13, GY - img.height + 2, 2, img.height - 2); ctx.fillRect(x + 11, GY - img.height + 2, 2, img.height - 2);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(x - 13, GY - Math.floor(img.height * prog) - 2, 26, 2);
    ctx.drawImage(img, 0, img.height - hh, img.width, hh, x - 12, GY - hh + 2, img.width, hh);
  }

  drawTowerBuilding(t, x) {
    const ctx = this.ctx, T = this.S.tower, hh = Math.max(1, Math.floor(T.H * t.progress));
    ctx.drawImage(this.S.siteTower, x - 15, GY - 12);
    ctx.drawImage(T.back, 0, T.H - hh, T.W, hh, x - 20, GY - hh + 2, T.W, hh);
    if (t.progress > 0.9) ctx.drawImage(T.front, 0, T.H - hh, T.W, hh, x - 20, GY - hh + 2, T.W, hh);
  }

  drawWall(w, x) {
    const ctx = this.ctx;
    const f = w.hpFrac, lvl = f > 0.66 ? 0 : f > 0.33 ? 1 : 2;
    const img = this.S.wall[w.tier][lvl];
    const jit = w.hitFlash > 0 ? Math.round(Math.sin(this.time * 80)) : 0;
    ctx.drawImage(img, x - 12 + jit, GY - img.height + 2);
    if (w.tier === 4 && w.hp > 0) this.emit.push({ t: 'wallrune', x: x - 12, y: GY - 38 + 2, a: 0.55 + 0.35 * Math.sin(this.time * 2 + w.x) });
  }

  drawStructures(g) {
    const ctx = this.ctx, S = this.S, t = g.flame.tier;
    // settlement decorations grow with the flame
    const fx = this.sx(0);
    const D = (img, x, yOff = 0, flip = false) => {
      if (flip) { ctx.save(); ctx.translate(fx + x, 0); ctx.scale(-1, 1); ctx.drawImage(img, -(img.width >> 1), GY - img.height + 2 + yOff); ctx.restore(); }
      else ctx.drawImage(img, fx + x - (img.width >> 1), GY - img.height + 2 + yOff);
    };
    if (t >= 2) {
      D(S.tent[0], -88); D(S.bench, -46, 1); D(S.crates, 56); D(S.barrel, 76); D(S.tent[1], 104, 0, true); D(S.rack, 138);
    }
    if (t >= 3) {
      D(S.hut.c, -140);
      D(S.lantern.c, -66); D(S.lantern.c, 158);
      D(S.banner[0], -26 - 20); D(S.banner[1], 30 + 20);
      this.emit.push({ t: 'lamp', x: fx - 66 - 8 + S.lantern.lamp.x, y: GY - S.lantern.c.height + 2 + S.lantern.lamp.y });
      this.emit.push({ t: 'lamp', x: fx + 158 - 8 + S.lantern.lamp.x, y: GY - S.lantern.c.height + 2 + S.lantern.lamp.y });
      this.emit.push({ t: 'lamp', x: fx - 140 - 28 + S.hut.window.x + 4, y: GY - S.hut.c.height + 2 + S.hut.window.y, small: true });
    }
    if (t >= 4) { D(S.obelisk, -74); D(S.obelisk, 74); this.emit.push({ t: 'obrune', x: fx - 74 - 7, y: GY - 38 }); this.emit.push({ t: 'obrune', x: fx + 74 - 7, y: GY - 38 }); }
    // the flame's body
    const b = S.flameBase[t - 1];
    ctx.drawImage(b.c, fx - b.fx, GY - b.c.height + 2);
    if (t === 4) this.emit.push({ t: 'sanct', x: fx - 48, y: GY - 92 + 2 });
    // walls & towers
    for (const w of g.walls) { if (w.tier > 0) { const x = this.sx(w.x); if (x > -40 && x < W + 40) this.drawWall(w, x); } }
    for (const tw of g.towers) {
      if (!tw.built) continue;
      const x = this.sx(tw.x); if (x < -50 || x > W + 50) continue;
      const T = S.tower, jit = tw.hitFlash > 0 ? Math.round(Math.sin(this.time * 80)) : 0;
      ctx.drawImage(T.back, x - 20 + jit, GY - T.H + 2);
      this.emit.push({ t: 'lamp', x: x - 20 + T.lamp.x, y: GY - T.H + 2 + T.lamp.y, small: true });
    }
  }

  drawTowerFronts(g) {
    const ctx = this.ctx, T = this.S.tower;
    for (const tw of g.towers) {
      if (!tw.built) continue;
      const x = this.sx(tw.x); if (x < -50 || x > W + 50) continue;
      ctx.drawImage(T.front, x - 20, GY - T.H + 2);
    }
  }

  // ------------------------------------------------------------------ actors
  drawActors(g) {
    for (const a of g.animals) this.drawAnimal(a);
    for (const h of g.hollows) this.drawHollow(h);
    for (const s of g.shadows) this.drawShadow(s);
    for (const c of g.citizens) this.drawCitizen(c);
    if (!(g.fox.fainted && false)) this.drawFox(g.fox);
    this.drawSpotsAndOrbs(g);
  }

  drawFox(f) {
    const ctx = this.ctx, set = this.S.fox;
    let key = f.state, frames = set[key] || set.idle, i = 0;
    const t = f.animT;
    switch (key) {
      case 'idle': i = Math.floor(t * 1.8) % 2; break;
      case 'walk': case 'run': i = Math.floor((f.gait % 1) * 8) % 8; break;
      case 'sit': i = Math.floor(t * 1.3) % 2; break;
      case 'throw': i = f.throwT > 0.14 ? 0 : 1; break;
      case 'collect': i = Math.floor(t * 6) % 2; break;
      default: i = 0;
    }
    const fr = frames[i % frames.length], dir = f.facing;
    const sxp = this.sx(f.x);
    const img = dir > 0 ? fr.r : fr.l;
    const dx = dir > 0 ? sxp - 20 : sxp - (43 - 20), dy = GY - 26 - Math.round(f.z);
    if (f.invuln > 0 && !f.fainted && Math.floor(this.time * 14) % 2 === 0) { /* blink */ } else this.ctx.drawImage(img, dx, dy);
    const tipx = dir > 0 ? fr.tip.x : 43 - fr.tip.x;
    f.tip.x = f.x + (dx + tipx - sxp);
    f.tip.y = dy + fr.tip.y;
    void ctx;
  }

  /**
   * Walk-cycle phase (0..1) advanced by distance travelled, so feet stay planted at any speed.
   * `cycle` is the ground covered by one full stride (two steps) at the animation's leg swing.
   */
  gait(a, cycle) {
    if (a._gf !== this.frameId) { a._gf = this.frameId; a._gait = ((a._gait || 0) + Math.abs(a.vx) * (this.dt || 0) / cycle) % 1; }
    return a._gait;
  }

  drawCitizen(c) {
    const ctx = this.ctx, set = this.S.hum.citizen[c.variant % HUMAN_VARIANTS];
    const x = this.sx(c.x); if (x < -30 || x > W + 30) return;
    let frames, i = 0;
    const sp = Math.abs(c.vx), t = c.animT;
    const ph = this.gait(c, sp > 45 ? 29 : 18);
    switch (c.state) {
      case 'constructing': case 'repairing': frames = set.build; i = [0, 1, 2, 3][Math.floor(t * 5) % 4]; break;
      case 'aiming': frames = set.aim; i = c.aimT > 0.22 ? 1 : 0; break;
      case 'shooting': frames = set.shoot; break;
      case 'injured': frames = set.hurt; break;
      case 'hollowed': frames = set.collapse; break;
      default:
        if (sp > 1) { frames = sp > 45 ? set.run : set.walk; i = Math.floor(ph * 8) % 8; }
        else { frames = set.idle; i = Math.floor(t * 2.2) % 4; }
    }
    const fr = frames[(((i | 0) % frames.length) + frames.length) % frames.length];
    const img = c.facing > 0 ? fr.r : fr.l;
    const yOff = c.tower ? CFG.towers.height + 0 : 0;
    const dy = GY - HUMAN.h - yOff + (c.tower ? 1 : 0);
    if (c.invuln > 0 && c.state !== 'hollowed' && Math.floor(this.time * 16) % 2 === 0) return;
    ctx.drawImage(img, x - HUMAN.ax, dy);
    if (c.state === 'hollowed') {
      const hf = this.S.hum.hollow.idle[0], a = clamp(1 - c.hollowT / 1.3, 0, 1);
      ctx.globalAlpha = a; ctx.drawImage(c.facing > 0 ? hf.r : hf.l, x - HUMAN.ax, dy); ctx.globalAlpha = 1;
    }
    // carried light bobbing above head
    if (c.carried > 0) for (let k = 0; k < c.carried; k++) this.emit.push({ t: 'orb', x: x + (k - (c.carried - 1) / 2) * 5, y: dy - 3 + Math.sin(this.time * 3 + k) * 1.2 });
    if (c.restoredFlash > 0) this.emit.push({ t: 'chest', x: x + c.facing * 1, y: dy + HUMAN.chest, a: clamp(c.restoredFlash, 0, 1), eyes: { x: x + c.facing * 3, y: dy + HUMAN.head } });
    if (c.state === 'defending' || c.state === 'aiming') c.drawn = true;
  }

  drawHollow(h) {
    const ctx = this.ctx, set = this.S.hum.hollow;
    const x = this.sx(h.x); if (x < -30 || x > W + 30) return;
    const moving = Math.abs(h.vx) > 1;
    const frames = moving ? set.walk : set.idle;
    const i = moving ? Math.floor(this.gait(h, 12) * 8) % 8 : Math.floor(h.animT * 1.2) % 2;
    const fr = frames[i], dy = GY - HUMAN.h, X = x - HUMAN.ax;
    const sway = Math.round(Math.sin(h.animT * 0.9) * 0.5);
    if (h.restoring) {
      const k = clamp(1 - h.restoreT / CFG.hollow.restoreTime, 0, 1);
      ctx.drawImage(h.facing > 0 ? fr.r : fr.l, X, dy);
      const cs = this.S.hum.citizen[h.variant % HUMAN_VARIANTS].idle[0];
      ctx.globalAlpha = k; ctx.drawImage(h.facing > 0 ? cs.r : cs.l, X, dy); ctx.globalAlpha = 1;
      this.emit.push({ t: 'chest', x: x + h.facing, y: dy + HUMAN.chest, a: clamp(Math.sin(k * Math.PI) * 1.4, 0, 1), eyes: { x: x + h.facing * 3, y: dy + HUMAN.head } });
    } else {
      ctx.drawImage(h.facing > 0 ? fr.r : fr.l, X + sway, dy);
    }
  }

  drawShadow(s) {
    const ctx = this.ctx, set = this.S.shadow;
    const x = this.sx(s.x); if (x < -60 || x > W + 60) return;
    let fr;
    if (s.attackT > 0) fr = set.attack[Math.min(2, Math.floor((1 - s.attackT / CFG.enemies.attackWindup) * 3))];
    else fr = set.walk[Math.floor(s.animT * (6 + s.speed / 12)) % 6];
    const k = s.scale, flip = s.facing < 0;
    const img = flip ? fr.l : fr.r;
    const w = img.width * k, h = img.height * k;
    const jx = Math.round(Math.sin(s.animT * 9 + s.id) * 0.8), jy = s.state === 'die' ? 0 : Math.round(Math.sin(s.animT * 13 + s.id * 2) * 0.7);
    let alpha = s.dying > 0 ? clamp(s.dying / 0.9, 0, 1) : 1;
    if (Math.sin(this.time * 31 + s.id) > 0.93) alpha *= 0.7; // subtle instability
    const dx = Math.round(x - 14 * k + jx), dy = Math.round(GY - 34 * k + jy - (s.dying > 0 ? (1 - alpha) * 6 : 0));
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, dx, dy, w, h * (s.dying > 0 ? 1 + (1 - alpha) * 0.3 : 1));
    ctx.globalAlpha = 1;
    const ex = flip ? img.width - 1 - fr.eye.ex - 1 : fr.eye.ex;
    this.emit.push({ t: 'eyes', x: dx + ex * k, y: dy + fr.eye.ey * k, k, a: alpha * (s.flash > 0 ? 1 : 0.9) });
  }

  drawAnimal(a) {
    const ctx = this.ctx, A = this.S.animals;
    const x = this.sx(a.x); if (x < -50 || x > W + 50) return;
    ctx.save();
    if (a.dying > 0) { ctx.globalAlpha = clamp(a.dying / 0.7, 0, 1); }
    if (a.kind === 'rabbit') {
      const fr = (a.z > 1.5 ? A.rabbit.hop : A.rabbit.sit)[0];
      ctx.drawImage(a.facing > 0 ? fr.r : fr.l, x - 8, GY - 11 - Math.round(a.z) + (a.dying > 0 ? 2 : 0));
    } else {
      let fr;
      if (Math.abs(a.vx) > 3) fr = (Math.abs(a.vx) > 55 ? A.deer.run : A.deer.walk)[Math.floor(((a.gait || 0) % 1) * 8) % 8];
      else fr = Math.floor(a.animT / 3) % 2 && !a.fleeing ? A.deer.graze[0] : A.deer.stand[0];
      ctx.drawImage(a.facing > 0 ? fr.r : fr.l, a.facing > 0 ? x - 21 : x - 24, GY - 39 + (a.dying > 0 ? 4 : 0));
    }
    ctx.restore();
  }

  drawSpotsAndOrbs(g) {
    for (const sp of g.spots) {
      if (sp.kind !== 'fragment' || !sp.ready) continue;
      const x = this.sx(sp.x); if (x < -20 || x > W + 20) continue;
      this.emit.push({ t: 'frag', x, y: GY - 12 + Math.sin(this.time * 1.8 + sp.x) * 2, ph: sp.x });
    }
    for (const o of g.orbs) {
      const x = this.sx(o.x); if (x < -20 || x > W + 20) continue;
      let a = 1; if (o.ttl && o.ttl - o.age < 3) a = Math.floor(this.time * 8) % 2 ? 0.35 : 1;
      this.emit.push({ t: 'orb', x, y: GY - o.h, a });
    }
  }

  drawProjectiles(g) {
    const ctx = this.ctx;
    for (const p of g.projectiles) {
      const x = this.sx(p.x); if (x < -20 || x > W + 20) continue;
      if (p.kind === 'arrow') {
        ctx.save(); ctx.translate(x, Math.round(p.y)); ctx.rotate(p.stuck ? p.angle : Math.atan2(p.vy, p.vx));
        ctx.globalAlpha = p.stuck ? clamp(1.4 - p.stuckT, 0, 1) : 1;
        ctx.fillStyle = '#c8a060'; ctx.fillRect(-8, 0, 8, 1);
        ctx.fillStyle = '#f4ecd0'; ctx.fillRect(-9, -1, 2, 1); ctx.fillRect(-9, 1, 2, 1);
        ctx.fillStyle = '#ffd870'; ctx.fillRect(0, -1, 2, 3); ctx.fillStyle = '#fff6c8'; ctx.fillRect(1, 0, 1, 1);
        ctx.restore();
        if (!p.stuck) this.emit.push({ t: 'tip', x, y: p.y });
      } else this.emit.push({ t: 'ball', x, y: p.y });
    }
  }

  drawParticles(g, additive) {
    const ctx = this.ctx;
    for (const p of g.fx.p) {
      if (p.add !== additive) continue;
      const x = this.sx(p.x), y = Math.round(p.y);
      if (x < -10 || x > W + 10) continue;
      const u = clamp(p.life / p.max, 0, 1);
      const s = Math.max(1, Math.round(p.size1 + (p.size - p.size1) * u));
      if (additive) ctx.globalAlpha = p.flicker ? clamp(u * 1.5, 0, 1) * (0.6 + 0.4 * Math.sin(this.time * 40 + p.ph)) : clamp(u * 1.6, 0, 1);
      else ctx.globalAlpha = clamp(u * 1.3, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ lights
  collectLights(g, st, go) {
    const L = this.lights, f = g.flame;
    const dark = this.atm.dark;
    const alive = f.alive ? 1 : 0;
    const R = [140, 200, 280, 380][f.tier - 1];
    const fl = f.flicker * (1 - go);
    if (alive) L.push({ x: this.sx(f.x), y: GY - 16 - f.tier * 3, r: R * (0.94 + 0.06 * f.flicker), col: 'warm', i: 1.0 * fl });
    if (alive && f.upgrading) L.push({ x: this.sx(f.x), y: GY - 30, r: 160 + Math.sin(this.time * 12) * 20, col: 'gold', i: 0.8 });
    if (alive && f.tier >= 4) L.push({ x: this.sx(f.x), y: GY - 50, r: 150, col: 'gold', i: 0.4 });
    const fx = g.fox, gl = clamp(fx.glow / Math.max(1, fx.visCap), 0, 1);
    if (!fx.fainted) L.push({ x: this.sx(fx.tip.x), y: fx.tip.y, r: 70 + gl * 120 + fx.light * 0.8, col: 'gold', i: 0.8 + gl * 0.2 });
    if (!fx.fainted) L.push({ x: this.sx(fx.tip.x), y: fx.tip.y - 6, r: 120 + gl * 150, col: 'warm', i: 0.45 + gl * 0.35 });
    for (const e of this.emit) {
      switch (e.t) {
        case 'lamp': L.push({ x: e.x, y: e.y, r: e.small ? 54 : 84, col: 'warm', i: 0.85 }); break;
        case 'obrune': L.push({ x: e.x + 7, y: e.y, r: 40, col: 'gold', i: 0.5 }); break;
        case 'glow': L.push({ x: e.x, y: e.y, r: 34, col: 'cyan', i: 0.6 }); break;
        case 'frag': L.push({ x: e.x, y: e.y, r: 40, col: 'cyan', i: 0.7 }); break;
        case 'orb': L.push({ x: e.x, y: e.y, r: 24, col: 'gold', i: 0.6 * (e.a ?? 1) }); break;
        case 'tip': L.push({ x: e.x, y: e.y, r: 20, col: 'gold', i: 0.7 }); break;
        case 'ball': L.push({ x: e.x, y: e.y, r: 54, col: 'gold', i: 0.9 }); break;
        case 'chest': L.push({ x: e.x, y: e.y, r: 46, col: 'gold', i: 0.9 * e.a }); break;
        case 'wallrune': L.push({ x: e.x + 12, y: e.y + 22, r: 38, col: 'gold', i: 0.35 * e.a }); break;
        case 'tree': if (!e.dim) L.push({ x: e.x, y: e.y, r: 34, col: 'cyan', i: 0.45 }); break;
        case 'fung': L.push({ x: e.x, y: e.y, r: 30, col: 'teal', i: 0.55 }); break;
        case 'rune': if (dark > 0.25) L.push({ x: e.x, y: e.y, r: 30, col: 'cyan', i: 0.5 * dark }); break;
        case 'cave': L.push({ x: e.x, y: e.y, r: e.w * 2.6, col: 'violet', i: 0.25 + 0.5 * clamp(dark * 1.4, 0, 1) }); break;
      }
    }
    for (const fl2 of g.fx.flies) L.push({ x: this.sx(fl2.x), y: fl2.y, r: 16, col: 'gold', i: 0.5 * fl2.a * clamp(dark * 2, 0, 1) });
    for (const c of g.citizens) if (c.state === 'constructing' && dark > 0.3) L.push({ x: this.sx(c.x), y: GY - 14, r: 14, col: 'warm', i: 0.1 });
    for (const sh of g.shadows) if (sh.dying > 0) L.push({ x: this.sx(sh.x), y: GY - 16, r: 40, col: 'gold', i: 0.5 * (sh.dying / 0.9) });
    // sun warm wash is part of the ambient; moon adds a cold glow near the camera at night
  }

  drawEmissive(g, st, go) {
    const ctx = this.ctx, S = this.S, f = g.flame;
    // flame
    const fx = this.sx(0), t = f.tier;
    if (f.alive) {
      const b = S.flameBase[t - 1], size = Math.min(3, t - 1);
      const frames = S.flames[size], fr = frames[Math.floor(this.time * 11 + (t * 3)) % 6];
      const scale = 1;
      ctx.drawImage(fr, fx - (fr.width >> 1), GY - b.c.height + 2 + b.fy - fr.height + 2, fr.width * scale, fr.height * scale);
      if (f.upgrading) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(this.time * 14); ctx.drawImage(fr, fx - (fr.width >> 1), GY - b.c.height + 2 + b.fy - fr.height - 4, fr.width, fr.height); ctx.globalAlpha = 1; }
      if (f.hitFlash > 0) { ctx.globalAlpha = f.hitFlash * 3; ctx.fillStyle = '#ffe0a0'; ctx.fillRect(fx - 8, GY - 36, 16, 24); ctx.globalAlpha = 1; }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.drawParticles(g, true);
    ctx.restore();
    // emissive things collected during the world pass
    for (const e of this.emit) this.drawEmit(e, g);
    // fox tail glow core
    const fox = g.fox;
    if (!fox.fainted || true) {
      const gl = clamp(fox.glow / Math.max(1, fox.visCap), 0, 1), tx = this.sx(fox.tip.x), ty = Math.round(fox.tip.y);
      const pulse = 0.85 + 0.15 * Math.sin(this.time * 5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const rr = 12 + gl * 22; ctx.globalAlpha = (0.35 + gl * 0.5) * pulse * (fox.fainted ? 0.3 : 1);
      ctx.drawImage(S.light.gold, tx - rr, ty - rr, rr * 2, rr * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff2b0'; ctx.fillRect(tx - 1, ty - 1, 3, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(tx, ty, 1, 1);
      ctx.restore();
    }
  }

  drawEmit(e, g) {
    const ctx = this.ctx, S = this.S;
    ctx.save();
    switch (e.t) {
      case 'orb': {
        ctx.globalAlpha = e.a ?? 1;
        ctx.drawImage(S.orb, Math.round(e.x) - 3, Math.round(e.y) - 3);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * (e.a ?? 1);
        ctx.drawImage(S.light.gold, e.x - 9, e.y - 9, 18, 18);
        break;
      }
      case 'eyes': {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = e.a * 0.8; ctx.drawImage(S.light.cool, e.x - 7, e.y - 7, 14, 14);
        ctx.globalAlpha = e.a; ctx.fillStyle = '#e8f6ff'; ctx.fillRect(Math.round(e.x), Math.round(e.y), Math.max(2, 2 * e.k), Math.max(1, e.k)); ctx.fillRect(Math.round(e.x + 3 * e.k), Math.round(e.y), Math.max(1, e.k), Math.max(1, e.k));
        break;
      }
      case 'tip': case 'ball': {
        ctx.globalCompositeOperation = 'lighter';
        const r = e.t === 'ball' ? 22 : 8;
        ctx.globalAlpha = 0.8; ctx.drawImage(S.light.gold, e.x - r, e.y - r, r * 2, r * 2);
        ctx.globalAlpha = 1; ctx.fillStyle = '#fff6c8';
        if (e.t === 'ball') { ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 2, 5, 5); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 3, 3); }
        else ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 2, 2);
        break;
      }
      case 'chest': {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = e.a;
        ctx.drawImage(S.light.gold, e.x - 12, e.y - 12, 24, 24);
        ctx.fillStyle = '#fff2b0'; ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 3, 3);
        if (e.eyes) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(e.eyes.x), Math.round(e.eyes.y), 2, 1); ctx.drawImage(S.light.gold, e.eyes.x - 5, e.eyes.y - 5, 10, 10); }
        break;
      }
      case 'glow': case 'frag': {
        ctx.globalCompositeOperation = 'lighter';
        const p = 0.6 + 0.4 * Math.sin(this.time * 2 + (e.ph ?? 0));
        ctx.globalAlpha = 0.6 * p; ctx.drawImage(S.light.cyan, e.x - 14, e.y - 14, 28, 28);
        ctx.globalAlpha = 1; ctx.fillStyle = '#d8fff8';
        if (e.t === 'frag') { ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 3, 3, 7); ctx.fillRect(Math.round(e.x) - 3, Math.round(e.y) - 1, 7, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(e.x), Math.round(e.y) - 1, 1, 3); }
        break;
      }
      case 'lamp': {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.65 + 0.15 * Math.sin(this.time * 9 + (e.ph ?? 0));
        ctx.drawImage(S.light.warm, e.x - 9, e.y - 9, 18, 18);
        break;
      }
      case 'wallrune': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = e.a; ctx.drawImage(S.runes, e.x, e.y); break; }
      case 'obrune': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(this.time * 2); ctx.drawImage(S.obRunes, e.x, e.y - 2); break; }
      case 'sanct': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.time * 1.7); ctx.drawImage(S.sanctRunes, e.x, e.y); break; }
      case 'tree': {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = e.dim ? 0.18 : 0.55 + 0.3 * Math.sin(this.time * 2.4);
        ctx.fillStyle = '#9ff0ff'; ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 4, 5, 1); ctx.fillRect(Math.round(e.x), Math.round(e.y) - 4, 1, 9);
        ctx.drawImage(S.light.cyan, e.x - 10, e.y - 10, 20, 20);
        break;
      }
      case 'fung': {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.35 + 0.45 * Math.max(this.dark, 0.35)) * (0.75 + 0.25 * Math.sin(this.time * 1.6 + (e.ph ?? 0)));
        ctx.drawImage(S.light.teal, e.x - 7, e.y - 7, 14, 14);
        ctx.globalAlpha = 1; ctx.fillStyle = '#c8fff0'; ctx.fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
        break;
      }
      case 'cave': {
        // inside the mouth: a violet murk, and pairs of eyes that open and close after dusk
        const a = clamp((this.dark - 0.15) * 1.6, 0, 1);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.12 + 0.3 * a; ctx.drawImage(S.light.violet, e.x - e.w * 1.1, e.y - e.h * 0.55, e.w * 2.2, e.h * 1.2);
        if (a > 0.05) for (let i = 0; i < 6; i++) {
          const cyc = (this.time * 0.23 + i * 0.37) % 1, open = cyc > 0.15 && cyc < 0.85 && !(cyc > 0.5 && cyc < 0.53);
          if (!open) continue;
          const ex = e.x + (((i * 37) % 11) / 11 - 0.5) * e.w * 1.2, ey = e.y + (((i * 53) % 7) / 7 - 0.3) * e.h * 0.55;
          ctx.globalAlpha = a * 0.9; ctx.fillStyle = '#e8d8ff'; ctx.fillRect(Math.round(ex), Math.round(ey), 2, 1); ctx.fillRect(Math.round(ex) + 4, Math.round(ey), 2, 1);
          ctx.globalAlpha = a * 0.4; ctx.drawImage(S.light.violet, ex - 4, ey - 4, 14, 9);
        }
        break;
      }
      case 'rune': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.25 * Math.sin(this.time * 1.3 + (e.ph ?? 0) * 0.01); ctx.drawImage(S.light.cyan, e.x - 12, e.y - 12, 24, 24); break; }
    }
    ctx.restore();
  }

  drawAtmosphereGlow(g, st, go) {
    // soft bloom haze around the flame at night
    const ctx = this.ctx, f = g.flame;
    if (!f.alive) return;
    const k = clamp(this.dark * 1.2, 0, 1) * (1 - go);
    if (k < 0.02) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.13 * k * f.flicker;
    const R = [70, 100, 140, 190][f.tier - 1] * 2;
    ctx.drawImage(this.S.light.warm, this.sx(f.x) - R / 2, GY - 22 - R / 2, R, R);
    const fox = g.fox;
    ctx.globalAlpha = 0.1 * k; ctx.drawImage(this.S.light.gold, this.sx(fox.tip.x) - 30, fox.tip.y - 30, 60, 60);
    ctx.restore();
  }

  drawGameOverDark(g, go) {
    const ctx = this.ctx, cxp = this.sx(g.flame.x), cyp = GY - 20;
    const r = (1 - go) * 520 + 6;
    const gr = ctx.createRadialGradient(cxp, cyp, r * 0.3, cxp, cyp, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.96)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${(go * go * 0.7).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
  }
}
