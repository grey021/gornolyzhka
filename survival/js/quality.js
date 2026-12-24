// Настройки графики: качество (применяется при перезапуске) и разрешение (сразу)
export const QUALS = [
  { id: 'low', n: 'Лёгкая', shadow: 1024, grass: 80, treeR: 750, cap: 70000, pr: 1 },
  { id: 'mid', n: 'Средняя', shadow: 1536, grass: 110, treeR: 1000, cap: 100000, pr: 1.25 },
  { id: 'high', n: 'Высокая', shadow: 2048, grass: 140, treeR: 1300, cap: 130000, pr: 1.5 },
  { id: 'ultra', n: 'Высочайшая', shadow: 3072, grass: 190, treeR: 1900, cap: 260000, pr: 2 },
];
export const RESS = [{ id: 'auto', n: 'Авто' }, { id: .5, n: '50%' }, { id: .75, n: '75%' }, { id: 1, n: '100%' }, { id: 1.25, n: '125%' }];
// iPhone и iPad: браузеру дают мало памяти, вкладка падает от больших теней и кадра
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const MAXPX = IOS ? 2.4e6 : 8.4e6; // предел пикселей кадра (на iPhone примерно экран в родном разрешении)
const KEY = 'glush-gfx', BOOT = 'glush-boot', ls = window.localStorage;
let saved = {}; try { saved = JSON.parse(ls.getItem(KEY) || '{}'); } catch (e) { }
if (/[?&]reset\b/.test(location.search)) { saved = {}; try { ls.removeItem(KEY); ls.removeItem(BOOT); } catch (e) { } } // адрес с ?reset возвращает обычные настройки
export const GFX = { q: QUALS.some(q => q.id === saved.q) ? saved.q : 'high', res: RESS.some(r => r.id === saved.res) ? saved.res : 'auto', recovered: false };
export const saveGfx = () => { try { ls.setItem(KEY, JSON.stringify({ q: GFX.q, res: GFX.res })); } catch (e) { } };
// прошлый запуск не дожил до игры (вкладка упала) — снижаем настройки, чтобы игра снова открылась
try {
  if (ls.getItem(BOOT)) { const i = QUALS.findIndex(q => q.id === GFX.q);
    if (GFX.res !== 'auto') { GFX.res = 'auto'; if (i === 3) GFX.q = 'high'; GFX.recovered = true; }
    else if (i > 1) { GFX.q = QUALS[i - 1].id; GFX.recovered = true; }
    if (GFX.recovered) saveGfx(); }
  ls.setItem(BOOT, '1'); addEventListener('pagehide', () => ls.removeItem(BOOT));
} catch (e) { }
export const bootOk = () => { try { ls.removeItem(BOOT); } catch (e) { } };
const q0 = QUALS.find(q => q.id === GFX.q);
export const Q = IOS ? { ...q0, shadow: Math.min(q0.shadow, 2048), treeR: Math.min(q0.treeR, 1600), cap: Math.min(q0.cap, 170000) } : q0;
