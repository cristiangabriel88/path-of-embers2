import { CFG } from './config.js';
import { Game } from './core/Game.js';
import { Input } from './core/Input.js';
import { Menu } from './core/Menu.js';
import { SaveSystem } from './core/SaveSystem.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { Renderer } from './rendering/Renderer.js';

const canvas = document.getElementById('game');
const fatal = (e) => { const f = document.getElementById('fatal'); f.hidden = false; f.textContent = 'The Last Flame crashed:\n' + (e && e.stack || e); console.error(e); };
window.addEventListener('error', (e) => fatal(e.error || e.message));

try {
  const input = new Input(canvas);
  const audio = new AudioSystem();
  const settings = SaveSystem.loadSettings();
  audio.setSettings(settings);
  input.onGesture = () => audio.init();
  const game = new Game({ input, audio });
  const renderer = new Renderer(canvas);
  const menu = new Menu();
  game.startDemo();
  menu.open('title');
  window.__game = game; window.__renderer = renderer; window.__menu = menu; // handy for debugging

  const ctxFor = () => ({
    game, hasSave: SaveSystem.has(), settings, mouse: input.mouse,
    setSetting: (k, v) => { settings[k] = v; audio.setSettings(settings); SaveSystem.saveSettings(settings); audio.init(); audio.sfx('ui'); },
  });

  const startPlaying = () => { menu.close(); audio.init(); audio.sfx('select'); };
  const act = (a) => {
    if (!a) return;
    if (a === 'ui') { audio.sfx('ui'); return; }
    if (a === 'continue') { if (game.loadGame()) startPlaying(); }
    else if (a === 'new' || a === 'restart') { game.newGame(); startPlaying(); }
    else if (a === 'resume') { game.mode = 'playing'; menu.close(); }
    else if (a === 'title') { game.save(); game.startDemo(); menu.open('title'); }
  };

  // debug helpers: ?play&phase=night&tier=3&fast=1
  const q = new URLSearchParams(location.search);
  if (q.has('play')) {
    game.newGame(q.has('seed') ? +q.get('seed') : 4242); menu.close();
    if (q.get('phase')) game.time.reset(q.get('phase'), +(q.get('u') || 0.5), +(q.get('cycle') || 1));
    if (q.get('tier')) { game.flame.tier = +q.get('tier'); game.flame.hp = game.flame.maxHp; game.fox.light = 20; }
    if (q.get('x')) { game.fox.x = +q.get('x'); game.camera.snap(game.fox.x); }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    try {
      if (game.mode === 'playing') {
        if (menu.screen === 'settings') act(menu.handle(input, ctxFor()));
        else if (input.pressed('pause')) { game.save(); game.mode = 'paused'; menu.open('pause'); }
        else game.update(dt);
      } else {
        if (game.mode === 'gameover' && menu.screen !== 'gameover' && game.gameOverT > 3) menu.open('gameover');
        game.update(dt);
        if (game.mode !== 'gameover' || game.gameOverT > 3) act(menu.handle(input, ctxFor()));
      }
      audio.update(dt, game);
      const ui = { screen: menu.screen, index: menu.index, items: menu.screen ? menu.itemsFor(menu.screen, ctxFor()) : [] };
      renderer.render(game, dt, ui);
    } catch (e) { fatal(e); return; }
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener('beforeunload', () => game.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
} catch (e) { fatal(e); }
