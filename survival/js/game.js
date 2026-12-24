// Правила выживания без графики: предметы, рецепты, инвентарь, показатели, сохранение. Проверяется в node
export const ITEMS = {
  wood: { n: 'Бревно', i: '🪵', st: 40 }, stick: { n: 'Палка', i: '🥢', st: 60 }, stone: { n: 'Камень', i: '🪨', st: 60 }, fiber: { n: 'Волокно', i: '🌾', st: 60 },
  berries: { n: 'Ягоды', i: '🫐', st: 30, eat: { food: 9, water: 4 } }, mushroom: { n: 'Гриб', i: '🍄', st: 20, eat: { food: 12, hp: -2 } },
  meat: { n: 'Сырое мясо', i: '🥩', st: 20, eat: { food: 10, hp: -6 }, cook: 'steak' }, steak: { n: 'Жареное мясо', i: '🍖', st: 20, eat: { food: 38, hp: 6 } },
  hide: { n: 'Шкура', i: '🟫', st: 20 }, bone: { n: 'Кость', i: '🦴', st: 30 }, core: { n: 'Сердцевина лешака', i: '💠', st: 10 },
  bandage: { n: 'Повязка', i: '🩹', st: 10, eat: { hp: 30 } }, arrow: { n: 'Стрела', i: '➶', st: 60 },
  axe: { n: 'Каменный топор', i: '🪓', tool: 'axe', dur: 150, dmg: 14, reach: 2.4, spd: .55 }, pick: { n: 'Каменная кирка', i: '⛏', tool: 'pick', dur: 150, dmg: 12, reach: 2.4, spd: .65 },
  spear: { n: 'Копьё', i: '🔱', tool: 'spear', dur: 120, dmg: 26, reach: 3.3, spd: .6 }, club: { n: 'Дубина', i: '🏏', tool: 'club', dur: 100, dmg: 20, reach: 2.4, spd: .7 },
  bonesword: { n: 'Костяной тесак', i: '🗡', tool: 'blade', dur: 220, dmg: 34, reach: 2.6, spd: .45 }, bow: { n: 'Лук', i: '🏹', tool: 'bow', dur: 200, dmg: 30, reach: 60, spd: .8 },
  torch: { n: 'Факел', i: '🔥', tool: 'torch', dur: 300, dmg: 8, reach: 2.2, spd: .5 },
  campfire: { n: 'Костёр', i: '🔥', place: 'campfire' }, foundation: { n: 'Настил', i: '⬛', place: 'foundation', st: 20 }, wall: { n: 'Стена', i: '▮', place: 'wall', st: 20 },
  doorway: { n: 'Стена с проёмом', i: '◫', place: 'doorway', st: 20 }, window: { n: 'Стена с окном', i: '⊡', place: 'window', st: 20 }, door: { n: 'Дверь', i: '🚪', place: 'door', st: 10 },
  floor: { n: 'Перекрытие', i: '▭', place: 'floor', st: 20 }, roof: { n: 'Крыша', i: '⌂', place: 'roof', st: 20 }, stairs: { n: 'Лестница', i: '𝄙', place: 'stairs', st: 10 },
  chest: { n: 'Сундук', i: '📦', place: 'chest', st: 5 }, bed: { n: 'Лежанка', i: '🛏', place: 'bed', st: 5 }, stakes: { n: 'Частокол', i: '⩚', place: 'stakes', st: 20 },
};
export const RECIPES = [
  { o: 'axe', need: { stick: 2, stone: 2, fiber: 2 } }, { o: 'pick', need: { stick: 2, stone: 3, fiber: 2 } }, { o: 'club', need: { wood: 1, fiber: 1 } },
  { o: 'spear', need: { stick: 3, stone: 1, fiber: 2 } }, { o: 'bow', need: { stick: 3, fiber: 5 } }, { o: 'arrow', n: 5, need: { stick: 2, stone: 1, fiber: 1 } },
  { o: 'torch', need: { stick: 1, fiber: 2 } }, { o: 'bandage', need: { fiber: 4 } }, { o: 'bonesword', need: { bone: 3, hide: 1, stick: 1 } },
  { o: 'campfire', need: { stone: 6, stick: 4 } }, { o: 'foundation', need: { wood: 5 } }, { o: 'wall', need: { wood: 4 } }, { o: 'doorway', need: { wood: 3 } },
  { o: 'window', need: { wood: 3 } }, { o: 'door', need: { wood: 2, fiber: 2 } }, { o: 'floor', need: { wood: 4 } }, { o: 'roof', need: { wood: 4, fiber: 3 } },
  { o: 'stairs', need: { wood: 4 } }, { o: 'chest', need: { wood: 6 } }, { o: 'bed', need: { wood: 3, fiber: 6, hide: 1 } }, { o: 'stakes', need: { wood: 3, stick: 4 } },
];
export const SLOTS = 32, HOT = 8;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function newState() { return { p: [0, 0, 0], yaw: 0, pitch: 0, hp: 100, food: 82, water: 78, stam: 100, warm: 100, tod: .12, dayN: 1, inv: Array(SLOTS).fill(null), sel: 0, day: 0, t: 0, builds: [], cut: [], taken: {}, chests: {}, spawn: null, kills: 0, seen: {} }; }
const stackOf = id => ITEMS[id].tool ? 1 : ITEMS[id].st || 1;
export function count(S, id) { return S.inv.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0); }
// положить n штук; вернуть сколько не влезло
export function add(S, id, n = 1) { const st = stackOf(id); for (const s of S.inv) if (n > 0 && s && s.id === id && s.n < st) { const k = Math.min(n, st - s.n); s.n += k; n -= k; }
  for (let i = 0; i < SLOTS && n > 0; i++) if (!S.inv[i]) { const k = Math.min(n, st); S.inv[i] = { id, n: k }; if (ITEMS[id].dur) S.inv[i].d = ITEMS[id].dur; n -= k; } return n; }
export function take(S, id, n = 1) { if (count(S, id) < n) return false; for (let i = SLOTS - 1; i >= 0 && n > 0; i--) { const s = S.inv[i]; if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) S.inv[i] = null; } } return true; }
export const canCraft = (S, r) => Object.entries(r.need).every(([k, v]) => count(S, k) >= v);
export function craft(S, r) { if (!canCraft(S, r)) return false; const left = add({ inv: S.inv.map(s => s && { ...s }) }, r.o, r.n || 1); if (left > 0) { const free = S.inv.filter(s => !s).length; if (!free) return false; } for (const [k, v] of Object.entries(r.need)) take(S, k, v); add(S, r.o, r.n || 1); return true; }
export const held = S => S.inv[S.sel];
export function eat(S, slot) { const s = S.inv[slot]; if (!s) return null; const e = ITEMS[s.id].eat; if (!e) return null; S.food = clamp(S.food + (e.food || 0), 0, 100); S.water = clamp(S.water + (e.water || 0), 0, 100); S.hp = clamp(S.hp + (e.hp || 0), 0, 100); s.n--; if (!s.n) S.inv[slot] = null; return e; }
// износ: вернуть true, если инструмент сломался
export function wear(S, k = 1) { const s = S.inv[S.sel]; if (!s || !s.d) return false; s.d -= k; if (s.d <= 0) { S.inv[S.sel] = null; return true; } return false; }

// показатели за шаг: env — { cold: 0..1 холод вокруг, fire: у костра, swim, run, rest }
export function tick(S, dt, env = {}) {
  const run = env.run ? 1 : 0; S.t += dt;
  S.food = clamp(S.food - dt * (100 / 1500) * (1 + run * .6), 0, 100);           // ~25 мин до голода
  S.water = clamp(S.water - dt * (100 / 1000) * (1 + run * .8 + (env.fire ? .3 : 0)), 0, 100); // ~16 мин до жажды
  if (env.run || env.swim) S.stam = clamp(S.stam - dt * (env.swim ? 6 : 14), 0, 100); else S.stam = clamp(S.stam + dt * (S.food > 10 ? 18 : 6), 0, 100);
  const cold = (env.cold || 0) + (env.swim ? .5 : 0);
  if (env.fire) S.warm = clamp(S.warm + dt * 12, 0, 100); else if (cold > .05) S.warm = clamp(S.warm - dt * cold * 2.4 * (env.torch ? .4 : 1), 0, 100); else S.warm = clamp(S.warm + dt * 3, 0, 100);
  let dmg = 0; if (S.food <= 0) dmg += 1.2; if (S.water <= 0) dmg += 1.8; if (S.warm <= 0) dmg += 2.2; S.hp = clamp(S.hp - dmg * dt, 0, 100);
  if (!dmg && S.food > 45 && S.water > 45 && S.warm > 30) S.hp = clamp(S.hp + dt * (env.rest ? 2 : .45), 0, 100);
  return S.hp <= 0;
}
export function save(S, extra = {}) { try { localStorage.setItem('vyzh-1', JSON.stringify({ ...S, ...extra, v: 1 })); return true; } catch (e) { return false; } }
export function load() { try { const s = JSON.parse(localStorage.getItem('vyzh-1') || 'null'); if (!s || s.v !== 1) return null; const d = newState(); return { ...d, ...s, inv: Array.from({ length: SLOTS }, (_, i) => s.inv?.[i] || null) }; } catch (e) { return null; } }
export const wipe = () => { try { localStorage.removeItem('vyzh-1'); } catch (e) { } };
