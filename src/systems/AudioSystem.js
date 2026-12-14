// Fully synthesized audio (WebAudio): ambience, drones, birds, crickets, fire and all effects. No asset files needed.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.s = { master: 0.8, music: 0.55, sfx: 0.75, ambience: 0.7, mute: false };
    this.last = {};
    this.timers = { bird: 2, crackle: 0.2, night: 8, owl: 12 };
    this.ready = false;
  }

  setSettings(s) { Object.assign(this.s, s); this.apply(); }

  init() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.sfxBus = ctx.createGain(); this.ambBus = ctx.createGain();
    for (const b of [this.musicBus, this.sfxBus, this.ambBus]) b.connect(this.master);
    // gentle reverb-ish feedback delay for the sfx bus
    const dly = ctx.createDelay(); dly.delayTime.value = 0.23; const fb = ctx.createGain(); fb.gain.value = 0.28;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    this.sfxBus.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(this.master);
    // shared noise buffer
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    this.noiseBuf = buf;
    this.buildAmbience();
    this.apply();
    if (ctx.state === 'suspended') ctx.resume();
    this.ready = true;
  }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.s;
    this.master.gain.setTargetAtTime(s.mute ? 0 : s.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(s.ambience, t, 0.1);
  }

  loopNoise(dest, type, f, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(fl); fl.connect(g); g.connect(dest); src.start(0, Math.random() * 2);
    return { src, fl, g };
  }

  osc(type, f, dest, v = 1) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const g = this.ctx.createGain(); g.gain.value = v; o.connect(g); g.connect(dest); o.start();
    return { o, g };
  }

  buildAmbience() {
    const ctx = this.ctx;
    this.wind = this.loopNoise(this.ambBus, 'bandpass', 380, 0.5);
    this.wind2 = this.loopNoise(this.ambBus, 'bandpass', 900, 0.9);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 160;
    lfo.connect(lg); lg.connect(this.wind.fl.frequency); lfo.start();
    this.fireRoar = this.loopNoise(this.ambBus, 'lowpass', 340, 0.7);
    // crickets: two high tones gated by fast LFOs
    this.crick = ctx.createGain(); this.crick.gain.value = 0; this.crick.connect(this.ambBus);
    for (const [f, rate] of [[4300, 13], [4750, 9.3], [3900, 11.1]]) {
      const o = ctx.createOscillator(); o.frequency.value = f;
      const gate = ctx.createGain(); gate.gain.value = 0.5;
      const l = ctx.createOscillator(); l.type = 'square'; l.frequency.value = rate;
      const lgn = ctx.createGain(); lgn.gain.value = 0.5; l.connect(lgn); lgn.connect(gate.gain);
      o.connect(gate); gate.connect(this.crick); o.start(); l.start();
    }
    // drones: warm major-ish pad for day, dissonant low pad for night
    this.dayPad = ctx.createGain(); this.dayPad.gain.value = 0; this.dayPad.connect(this.musicBus);
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 700; dlp.connect(this.dayPad);
    for (const [t, f, v] of [['sine', 110, 0.5], ['triangle', 164.8, 0.3], ['sine', 220.6, 0.25], ['sine', 277.2, 0.12], ['triangle', 329.8, 0.08]]) this.osc(t, f, dlp, v);
    this.nightPad = ctx.createGain(); this.nightPad.gain.value = 0; this.nightPad.connect(this.musicBus);
    const nlp = ctx.createBiquadFilter(); nlp.type = 'lowpass'; nlp.frequency.value = 260; nlp.connect(this.nightPad);
    const nl = ctx.createOscillator(); nl.frequency.value = 0.07; const nlg = ctx.createGain(); nlg.gain.value = 120; nl.connect(nlg); nlg.connect(nlp.frequency); nl.start();
    for (const [t, f, v] of [['sawtooth', 55, 0.35], ['sine', 58.3, 0.5], ['triangle', 82.4, 0.3], ['sine', 87.3, 0.2], ['sawtooth', 110.7, 0.08]]) this.osc(t, f, nlp, v);
    // tension layer for dusk
    this.tens = ctx.createGain(); this.tens.gain.value = 0; this.tens.connect(this.musicBus);
    const tlp = ctx.createBiquadFilter(); tlp.type = 'lowpass'; tlp.frequency.value = 900; tlp.connect(this.tens);
    for (const [t, f, v] of [['sine', 146.8, 0.4], ['sine', 155.6, 0.4], ['triangle', 220, 0.2]]) this.osc(t, f, tlp, v);
  }

  // ---- synth helpers
  env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  tone(f, d, type = 'sine', v = 0.15, slide = null, delay = 0, bus = null, a = 0.008) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    const g = ctx.createGain(); this.env(g, t, a, d, v);
    o.connect(g); g.connect(bus || this.sfxBus); o.start(t); o.stop(t + d + a + 0.05);
  }
  noise(d, type, f, q, v, slide = null, delay = 0, bus = null, a = 0.004) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (slide) fl.frequency.exponentialRampToValueAtTime(slide, t + d);
    const g = ctx.createGain(); this.env(g, t, a, d, v);
    src.connect(fl); fl.connect(g); g.connect(bus || this.sfxBus); src.start(t, Math.random() * 2, d + a + 0.05);
  }

  sfx(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const gap = { step: 0.1, hammer: 0.12, chop: 0.12, impact: 0.04, bow: 0.05, collect: 0.05, spend: 0.07, wallhit: 0.08, hurt: 0.1 }[name] ?? 0.02;
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    const soft = o.soft ? 0.55 : 1;
    switch (name) {
      case 'step': this.noise(0.05, 'bandpass', o.run ? 700 : 500, 1.2, (o.run ? 0.05 : 0.035) * (0.7 + Math.random() * 0.6)); break;
      case 'collect': { const f = PENTA[(Math.random() * 5) | 0]; this.tone(f, 0.35, 'sine', 0.07 * soft); this.tone(f * 1.5, 0.3, 'triangle', 0.03 * soft, null, 0.05); break; }
      case 'spend': { const f = PENTA[(Math.random() * 4) | 0] * 0.5; this.tone(f * 2, 0.25, 'sine', 0.05, f); this.tone(f * 3, 0.2, 'triangle', 0.02, null, 0.03); break; }
      case 'throw': this.noise(0.18, 'bandpass', 600, 1, 0.06, 2400); this.tone(520, 0.2, 'sine', 0.05, 1100); break;
      case 'dry': this.tone(180, 0.1, 'triangle', 0.04, 110); break;
      case 'restore': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 1.6, 'sine', 0.07, null, i * 0.12)); this.noise(1.2, 'bandpass', 2400, 2, 0.02, 600); break;
      case 'join': [392, 523.25, 659.25].forEach((f, i) => this.tone(f, 0.9, 'triangle', 0.05, null, i * 0.09)); break;
      case 'bow': this.noise(0.07, 'bandpass', 1500, 1.4, 0.05 * soft, 700); this.tone(210, 0.08, 'triangle', 0.04, 120); break;
      case 'impact': this.noise(0.08, 'lowpass', 900, 0.8, 0.07, 200); this.tone(140, 0.12, 'sine', 0.06, 60); this.noise(0.1, 'highpass', 3000, 1, 0.02); break;
      case 'wallhit': this.noise(0.14, 'lowpass', 500, 0.8, 0.12, 120); this.tone(90, 0.16, 'sine', 0.1, 50); break;
      case 'wallbreak': this.noise(0.6, 'lowpass', 700, 0.7, 0.2, 80); this.tone(70, 0.5, 'sawtooth', 0.08, 35); break;
      case 'hammer': this.tone(220, 0.09, 'square', 0.05 * soft, 110); this.noise(0.05, 'bandpass', 1800, 2, 0.05 * soft); break;
      case 'chop': this.noise(0.08, 'bandpass', 900, 1.2, 0.07); this.tone(150, 0.1, 'triangle', 0.06, 80); break;
      case 'treefall': this.noise(1.2, 'lowpass', 600, 0.6, 0.18, 90); this.tone(60, 1, 'sine', 0.1, 30); break;
      case 'funded': [440, 554.4, 659.25].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.05, null, i * 0.07)); break;
      case 'built': [329.6, 415.3, 493.9, 659.25].forEach((f, i) => this.tone(f, 0.9, 'triangle', 0.06, null, i * 0.1)); this.noise(0.2, 'lowpass', 600, 1, 0.08); break;
      case 'flameup': this.noise(2.5, 'bandpass', 300, 0.6, 0.1, 1400); this.tone(110, 2.5, 'sawtooth', 0.04, 220); break;
      case 'flamedone': [220, 329.6, 440, 659.25, 880].forEach((f, i) => this.tone(f, 2.2, 'sine', 0.07, null, i * 0.14)); break;
      case 'flamehit': this.tone(70, 0.5, 'sawtooth', 0.12, 38); this.noise(0.4, 'lowpass', 400, 0.8, 0.14, 100); break;
      case 'flameout': this.noise(3, 'lowpass', 900, 0.8, 0.2, 60); this.tone(110, 3, 'sawtooth', 0.12, 30); break;
      case 'hurt': this.tone(300, 0.25, 'sawtooth', 0.07 * soft, 110); this.noise(0.2, 'lowpass', 700, 1, 0.06 * soft); break;
      case 'faint': this.tone(400, 0.8, 'sine', 0.08, 80); break;
      case 'hollowed': this.tone(330, 1.2, 'sine', 0.06, 70); this.noise(0.8, 'bandpass', 500, 0.8, 0.05, 150); break;
      case 'shadowdie': this.noise(0.9, 'bandpass', 1800, 0.9, 0.07, 200); this.tone(260, 0.8, 'sawtooth', 0.04, 60); break;
      case 'spawn': this.tone(48 + Math.random() * 14, 1.4, 'sawtooth', 0.04, 30); break;
      case 'animal': this.tone(1200, 0.1, 'sine', 0.03, 1800); break;
      case 'dawn': [261.6, 329.6, 392, 523.25, 659.25].forEach((f, i) => this.tone(f, 3.2, 'sine', 0.06, null, i * 0.3)); break;
      case 'ui': this.tone(660, 0.06, 'triangle', 0.05); break;
      case 'select': this.tone(880, 0.12, 'triangle', 0.06); this.tone(1320, 0.18, 'sine', 0.04, null, 0.05); break;
    }
  }

  bird() {
    const n = 2 + ((Math.random() * 4) | 0), base = 2200 + Math.random() * 1800;
    for (let i = 0; i < n; i++) this.tone(base * (1 + (Math.random() - 0.5) * 0.3), 0.07, 'sine', 0.02, base * (1.2 + Math.random() * 0.5), i * 0.11, this.ambBus);
  }
  night() {
    const r = Math.random();
    if (r < 0.5) { this.tone(95 + Math.random() * 30, 2.4, 'sawtooth', 0.03, 40 + Math.random() * 20, 0, this.ambBus, 0.4); this.noise(2, 'bandpass', 300, 1.5, 0.02, 120, 0, this.ambBus, 0.5); }
    else if (r < 0.8) { this.tone(700, 2.2, 'sine', 0.012, 420, 0, this.ambBus, 0.6); this.tone(703, 2.2, 'sine', 0.012, 424, 0, this.ambBus, 0.6); }
    else this.noise(0.5, 'bandpass', 1200, 3, 0.02, 400, 0, this.ambBus, 0.2);
  }

  /** Called every frame. */
  update(dt, game) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const day = game.time.light;                  // 0 night .. 1 day
    const ph = game.time.phase;
    const fire = Math.pow(clamp(1 - Math.abs(game.fox.x - game.flame.x) / 520, 0, 1), 1.4);
    const alive = game.flame.alive ? 1 : 0.1;
    this.wind.g.gain.setTargetAtTime((0.045 + 0.03 * (1 - day)) * alive, t, 0.5);
    this.wind2.g.gain.setTargetAtTime((0.012 + 0.014 * (1 - day)) * alive, t, 0.5);
    this.fireRoar.g.gain.setTargetAtTime(0.1 * fire * alive, t, 0.2);
    this.crick.gain.setTargetAtTime(clamp((0.8 - day) * 1.4, 0, 1) * 0.03 * (ph === 'night' && game.shadows.length > 3 ? 0.3 : 1), t, 0.8);
    this.dayPad.gain.setTargetAtTime(Math.pow(day, 1.5) * 0.09 * alive, t, 1.2);
    const dusk = ph === 'dusk' ? game.time.u : ph === 'night' ? 1 : 0;
    this.nightPad.gain.setTargetAtTime((1 - day) * 0.11 * alive, t, 1.2);
    this.tens.gain.setTargetAtTime((dusk * (ph === 'night' ? 0.8 : 1)) * 0.05 * alive, t, 1.5);
    // crackle
    this.timers.crackle -= dt;
    if (this.timers.crackle <= 0 && fire > 0.03) {
      this.timers.crackle = 0.04 + Math.random() * 0.32;
      this.noise(0.02 + Math.random() * 0.04, 'highpass', 1800 + Math.random() * 3000, 1, 0.1 * fire * alive, null, 0, this.ambBus, 0.002);
    }
    // birds
    this.timers.bird -= dt;
    if (this.timers.bird <= 0) { this.timers.bird = 1 + Math.random() * 3.5; if ((ph === 'dawn' || ph === 'day') && day > 0.55) this.bird(); }
    // unsettling night noises
    this.timers.night -= dt;
    if (this.timers.night <= 0) { this.timers.night = 5 + Math.random() * 9; if (ph === 'night' || (ph === 'dusk' && game.time.u > 0.6)) this.night(); }
  }
}
