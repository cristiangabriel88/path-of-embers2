import { CFG } from '../config.js';

const SAVE_KEY = 'thelastflame.save.v1';
const SET_KEY = 'thelastflame.settings.v1';
const store = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } };

export const SaveSystem = {
  has() { const s = store(); return !!(s && s.getItem(SAVE_KEY)); },
  save(data) {
    const s = store(); if (!s) return false;
    try { s.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
  },
  load() {
    const s = store(); if (!s) return null;
    try {
      const d = JSON.parse(s.getItem(SAVE_KEY));
      return d && d.v === 1 ? d : null;
    } catch (e) { return null; }
  },
  clear() { const s = store(); if (s) s.removeItem(SAVE_KEY); },
  loadSettings() {
    const s = store();
    const def = { ...CFG.audio };
    if (!s) return def;
    try { return { ...def, ...JSON.parse(s.getItem(SET_KEY)) }; } catch (e) { return def; }
  },
  saveSettings(v) { const s = store(); if (s) try { s.setItem(SET_KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};
