import { CFG } from '../config.js';
import { drawText, drawTextC, textWidth } from './PixelArt.js';
import { nearbyInvestable } from '../systems/ConstructionSystem.js';
import { clamp } from '../core/util.js';

const W = CFG.view.w, H = CFG.view.h, GY = CFG.view.groundY;
const GOLD = '#ffd878', DIM = '#8a7a58', INK = '#0a0710';

// ---- tiny pixel icons
function ring(ctx, x, y, filled, col, a = 1) {
  ctx.globalAlpha = a;
  ctx.fillStyle = col;
  ctx.fillRect(x + 1, y, 3, 1); ctx.fillRect(x + 1, y + 4, 3, 1); ctx.fillRect(x, y + 1, 1, 3); ctx.fillRect(x + 4, y + 1, 1, 3);
  if (filled) { ctx.fillStyle = '#ffd070'; ctx.fillRect(x + 1, y + 1, 3, 3); ctx.fillStyle = '#fff6c8'; ctx.fillRect(x + 2, y + 1, 1, 1); }
  ctx.globalAlpha = 1;
}
function flameIcon(ctx, x, y, col = '#ff9a3c') {
  ctx.fillStyle = col; ctx.fillRect(x + 3, y, 1, 2); ctx.fillRect(x + 2, y + 2, 3, 2); ctx.fillRect(x + 1, y + 4, 5, 3); ctx.fillRect(x + 2, y + 7, 3, 1);
  ctx.fillStyle = '#fff0a0'; ctx.fillRect(x + 3, y + 5, 1, 2);
}
function sunIcon(ctx, x, y) {
  ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x + 2, y + 2, 5, 5); ctx.fillRect(x + 3, y + 1, 3, 7); ctx.fillRect(x + 1, y + 3, 7, 3);
  ctx.fillStyle = '#ffcc60'; ctx.fillRect(x + 4, y - 1, 1, 1); ctx.fillRect(x + 4, y + 9, 1, 1); ctx.fillRect(x - 1, y + 4, 1, 1); ctx.fillRect(x + 9, y + 4, 1, 1);
}
function moonIcon(ctx, x, y) {
  ctx.fillStyle = '#dfe7f8'; ctx.fillRect(x + 3, y, 4, 1); ctx.fillRect(x + 2, y + 1, 3, 7); ctx.fillRect(x + 3, y + 8, 4, 1); ctx.fillRect(x + 1, y + 3, 2, 3);
  ctx.fillStyle = '#9aa6c8'; ctx.fillRect(x + 5, y + 2, 1, 1);
}

export function drawCost(ctx, cxp, y, cost, paid, near = true) {
  const perRow = 8, rows = Math.ceil(cost / perRow);
  for (let r = 0; r < rows; r++) {
    const n = Math.min(perRow, cost - r * perRow), w = n * 7 - 2;
    for (let i = 0; i < n; i++) {
      const idx = r * perRow + i, filled = idx < paid;
      ring(ctx, Math.round(cxp - w / 2 + i * 7), y + r * 7, filled, filled ? '#c8923a' : (near ? '#d8c08a' : '#7a6a4a'), near ? 1 : 0.6);
    }
  }
}

function siteY(s) {
  switch (s.kind) {
    case 'wall': return GY - (s.tier ? s.height : 20) - 22;
    case 'tower': return GY - 38;
    case 'tree': return GY - 72;
    default: return GY - 84;
  }
}

export function drawHUD(ctx, g, r, ui) {
  if (g.mode === 'title') return drawTitle(ctx, g, r, ui);
  drawPlay(ctx, g, r);
  if (g.mode === 'paused') drawDim(ctx, 0.55);
  if (g.mode === 'paused' || (ui && ui.screen === 'settings' && g.mode === 'playing')) drawMenu(ctx, g, ui, g.mode === 'paused' ? 'PAUSED' : null);
  if (g.mode === 'gameover') drawGameOver(ctx, g, ui);
}

function drawDim(ctx, a) { ctx.fillStyle = `rgba(4,2,12,${a})`; ctx.fillRect(0, 0, W, H); }

function drawPlay(ctx, g, r) {
  const f = g.fox, T = g.time;
  // ---- day / night + light
  const night = T.phase === 'night';
  (night ? moonIcon : sunIcon)(ctx, 10, 9);
  drawText(ctx, (night ? 'NIGHT ' : 'DAY ') + T.cycle, 24, 10, 2, night ? '#cfd8f4' : '#fff0c8', INK);
  const ph = { dawn: 'DAWN', day: '', dusk: 'DUSK', night: '' }[T.phase];
  if (ph) drawText(ctx, ph, 24, 24, 1, '#c8a878', INK);
  // light: orb + count + capacity sliver
  r.ctx.drawImage(r.S.orb, 11, 37);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(r.S.light.gold, 4, 30, 21, 21); ctx.restore();
  drawText(ctx, String(f.light), 24, 37, 2, GOLD, INK);
  ctx.fillStyle = 'rgba(255,216,120,0.18)'; ctx.fillRect(10, 48, 40, 1);
  ctx.fillStyle = 'rgba(255,216,120,0.7)'; ctx.fillRect(10, 48, Math.round(40 * Math.min(1, f.light / f.visCap)), 1);

  // ---- flame health when threatened
  const fl = g.flame;
  if (fl.alive && (fl.hp < fl.maxHp - 0.5 || fl.threat > 0 || (night && g.shadows.some((s) => Math.abs(s.x) < 420)))) {
    const n = 14, filled = Math.ceil((fl.hp / fl.maxHp) * n), x0 = Math.round(W / 2 - n * 4);
    flameIcon(ctx, x0 - 12, 9, fl.hp / fl.maxHp < 0.35 ? '#ff5a3c' : '#ff9a3c');
    for (let i = 0; i < n; i++) { ctx.fillStyle = i < filled ? (fl.hp / fl.maxHp < 0.35 ? '#ff6a3c' : '#ffb040') : 'rgba(255,200,120,0.15)'; ctx.fillRect(x0 + i * 8, 12, 6, 3); }
  }

  // ---- contextual indicator near invest targets
  if (!f.fainted && g.mode === 'playing') {
    const s = nearbyInvestable(g, f.x, 52);
    if (s) {
      const x = r.sx(s.x), y = siteY(s);
      if (s.blocked || (s.kind === 'flame' && s.maxed)) {
        if (!(s.kind === 'wall' && s.tier === 4) && !(s.kind === 'flame' && s.maxed)) { ctx.globalAlpha = 0.55; flameIcon(ctx, x - 3, y, '#7a6a58'); ctx.globalAlpha = 1; }
      } else if (s.funded) {
        ctx.fillStyle = 'rgba(255,216,120,0.25)'; ctx.fillRect(x - 12, y + 2, 24, 2);
        ctx.fillStyle = '#ffd070'; ctx.fillRect(x - 12, y + 2, Math.round(24 * (s.kind === 'flame' ? 1 - s.upgradeT / CFG.flame.upgradeTime : s.progress)), 2);
      } else if (s.cost > 0) drawCost(ctx, x, y, s.cost, s.paid, true);
    }
    // damaged walls show a slim health sliver
    for (const w of g.walls) {
      if (w.standing && w.hp < w.maxHp - 0.5 && (w.hitFlash > -1) && (night || w.hitFlash > 0)) {
        const x = r.sx(w.x); if (x < 0 || x > W) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 8, GY - w.height - 6, 16, 2);
        ctx.fillStyle = w.hpFrac < 0.35 ? '#ff6a4a' : '#ffd070'; ctx.fillRect(x - 8, GY - w.height - 6, Math.round(16 * w.hpFrac), 2);
      }
    }
  }

  // ---- stamina (only when relevant)
  if (!f.fainted && (f.sprinting || f.stamina < CFG.fox.stamina - 1)) {
    const x = r.sx(f.x), y = GY - 38, w = 18, k = f.stamina / CFG.fox.stamina;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x - w / 2, y, w, 2);
    ctx.fillStyle = f.winded ? '#c8704a' : '#cfe8b0'; ctx.fillRect(x - w / 2, y, Math.round(w * k), 2);
  }

  // ---- banner
  if (r.banner.t > 0) {
    const a = clamp(Math.min(r.banner.t, (r.banner.max || 4) - r.banner.t) * 1.2, 0, 1);
    ctx.globalAlpha = a; drawTextC(ctx, r.banner.text, W / 2, 52, 2, '#ffe8b0', INK); ctx.globalAlpha = 1;
  }
  // ---- gentle first-run hints
  if (g.hintT < 34 && g.stats.nights === 0) {
    const t = g.hintT;
    const lines = t < 10 ? 'A D  OR  ARROWS  MOVE      SHIFT  RUN' : t < 20 ? 'TAP SPACE  THROW LIGHT AT THE HOLLOW' : t < 34 ? 'HOLD SPACE NEAR A SITE  GIVE LIGHT' : '';
    const a = t < 10 ? clamp(Math.min(t, 9.5 - t), 0, 1) : t < 20 ? clamp(Math.min(t - 10, 19.5 - t), 0, 1) : clamp(Math.min(t - 20, 33.5 - t), 0, 1);
    if (lines) { ctx.globalAlpha = a * 0.85; drawTextC(ctx, lines, W / 2, H - 22, 1, '#e8d8b0', INK); ctx.globalAlpha = 1; }
  }
}

function drawTitle(ctx, g, r, ui) {
  const gr = ctx.createLinearGradient(0, 0, 0, 170);
  gr.addColorStop(0, 'rgba(4,2,12,0.55)'); gr.addColorStop(1, 'rgba(4,2,12,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, 170);
  const gb = ctx.createLinearGradient(0, 190, 0, H);
  gb.addColorStop(0, 'rgba(4,2,12,0)'); gb.addColorStop(1, 'rgba(4,2,12,0.55)');
  ctx.fillStyle = gb; ctx.fillRect(0, 190, W, H - 190);
  if (ui.screen === 'title') {
    const t = r.time;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 + 0.06 * Math.sin(t * 3);
    ctx.drawImage(r.S.light.warm, W / 2 - 190, 10, 380, 150); ctx.restore();
    drawTextC(ctx, 'THE LAST', W / 2, 40, 5, '#ffe2a0', '#3a1c08');
    drawTextC(ctx, 'FLAME', W / 2, 78, 7, '#ffb852', '#4a1e08');
    drawTextC(ctx, 'CARRY THE LIGHT. RESTORE THE LOST.', W / 2, 136, 1, '#c8b890', INK);
  }
  drawMenu(ctx, g, ui, null);
  drawText(ctx, 'ESC PAUSE   A D MOVE   SHIFT RUN   SPACE LIGHT', 8, H - 10, 1, '#8a7c62');
}

export function drawMenu(ctx, g, ui, title) {
  if (!ui || !ui.screen) return;
  const items = ui.items;
  const L = { title: { y0: 212, dy: 22 }, pause: { y0: 150, dy: 24 }, settings: { y0: 112, dy: 24 }, gameover: { y0: 262, dy: 22 } }[ui.screen];
  if (ui.screen === 'settings') { drawDim(ctx, 0.5); drawTextC(ctx, 'SETTINGS', W / 2, 70, 3, '#ffe2a0', INK); }
  else if (title) drawTextC(ctx, title, W / 2, 100, 3, '#ffe2a0', INK);
  items.forEach((it, i) => {
    const y = L.y0 + i * L.dy, sel = i === ui.index;
    const col = !it.enabled ? '#4a4258' : sel ? '#fff0c0' : '#b8a888';
    if (ui.screen === 'settings') {
      drawText(ctx, it.label, 200, y, 2, col, INK);
      if (it.value !== undefined) {
        for (let k = 0; k < 10; k++) { ctx.fillStyle = k < Math.round(it.value * 10) ? (sel ? '#ffd070' : '#b8943a') : 'rgba(255,216,120,0.16)'; ctx.fillRect(330 + k * 10, y + 1, 8, 8); }
      } else if (it.toggle !== undefined) drawText(ctx, it.toggle ? 'ON' : 'OFF', 330, y, 2, it.toggle ? '#ff9a7a' : col, INK);
    } else drawTextC(ctx, it.label, W / 2, y, 2, col, INK);
    if (sel) { flameIcon(ctx, ui.screen === 'settings' ? 182 : Math.round(W / 2 - textWidth(it.label, 2) / 2 - 16), y - 1); }
  });
  if (ui.screen === 'settings') drawTextC(ctx, 'LEFT RIGHT ADJUST   ESC BACK', W / 2, 290, 1, '#8a7c62', INK);
}

function drawGameOver(ctx, g, ui) {
  const t = g.gameOverT;
  const a = clamp((t - 1.5) / 1.5, 0, 1);
  if (a <= 0) return;
  ctx.globalAlpha = a;
  drawTextC(ctx, 'THE FLAME HAS GONE OUT', W / 2, 54, 3, '#ffe2a0', INK);
  const rows = [['NIGHTS SURVIVED', g.stats.nights], ['PEOPLE RESTORED', g.stats.restored], ['LARGEST SETTLEMENT', g.stats.maxPop], ['SHADOWS DEFEATED', g.stats.kills]];
  rows.forEach(([k, v], i) => {
    const y = 108 + i * 24;
    drawText(ctx, k, 188, y, 2, '#c8b890', INK);
    drawText(ctx, String(v), 452 - textWidth(String(v), 2), y, 2, '#ffd878', INK);
  });
  ctx.globalAlpha = 1;
  if (t > 3) { drawMenu(ctx, g, ui, null); }
}
