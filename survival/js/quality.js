// Настройки графики: качество (применяется при перезапуске) и разрешение (сразу)
export const QUALS = [
  { id: 'low', n: 'Лёгкая', shadow: 1024, grass: 80, treeR: 750, cap: 70000, pr: 1, mobs: 1 },
  { id: 'mid', n: 'Средняя', shadow: 1536, grass: 110, treeR: 1000, cap: 100000, pr: 1.25, mobs: 1 },
  { id: 'high', n: 'Высокая', shadow: 2048, grass: 140, treeR: 1300, cap: 130000, pr: 1.5, mobs: 1 },
  { id: 'ultra', n: 'Высочайшая', shadow: 3072, grass: 190, treeR: 1900, cap: 260000, pr: 2, mobs: 1 },
];
export const RESS = [{ id: 'auto', n: 'Авто' }, { id: .5, n: '50%' }, { id: .75, n: '75%' }, { id: 1, n: '100%' }, { id: 1.25, n: '125%' }];
const KEY = 'glush-gfx';
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { }
export const Q = QUALS.find(q => q.id === saved.q) || QUALS[2];
export const GFX = { q: Q.id, res: RESS.some(r => r.id === saved.res) ? saved.res : 'auto' };
export const saveGfx = () => { try { localStorage.setItem(KEY, JSON.stringify(GFX)); } catch (e) { } };
