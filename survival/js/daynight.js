// Сутки: 24 минуты игры (день ~16, ночь ~8). Свет — солнце днём, луна ночью; небо пересчитывается в фоне
import { SUN, SUN0, U, applySky } from './common.js?v=621d3891';
import { computeSky } from './sky.js?v=621d3891';
export const CYCLE = 24 * 60, DAY = .68;
const rad = d => d * Math.PI / 180, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const dirOf = (az, el) => [Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(az)) * Math.cos(rad(el))];
// t — доля суток 0..1 от рассвета
export function lightAt(t) { t = ((t % 1) + 1) % 1;
  if (t < DAY) { const f = t / DAY, az = -110 + 220 * f, el = 44 * Math.sin(Math.PI * f) - 5; if (el > -2) return { dir: dirOf(az, Math.max(el, 1.5)), scale: .0045 + (1 - .0045) * ss(-2, 9, el), day: ss(-2, 6, el), el }; }
  const g = t < DAY ? 0 : (t - DAY) / (1 - DAY), el = 8 + 30 * Math.sin(Math.PI * g); return { dir: dirOf(-100 + 200 * g + 180, el), scale: .0045, day: 0, el: -10, moon: 1 }; }
export const clock = t => { t = ((t % 1) + 1) % 1; const h = t < DAY ? 5 + 16 * t / DAY : (21 + 8 * (t - DAY) / (1 - DAY)) % 24; return `${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };
export function makeDayNight() {
  let worker = null, busy = false, last = null, id = 0, cur = null;
  try { worker = new Worker(new URL('./skyworker.js?v=621d3891', import.meta.url), { type: 'module' }); worker.onmessage = e => { busy = false; applySky(e.data); }; worker.onerror = () => { worker = null; busy = false; }; } catch (e) { worker = null; }
  const request = L => { if (busy) return; last = L; if (worker) { busy = true; worker.postMessage({ dir: L.dir, scale: L.scale, id: ++id }); } else applySky(computeSky(...L.dir, L.scale)); };
  return { get cur() { return cur; },
    // каждый кадр: направление света сразу, небо — когда сдвинулось заметно
    update(t, force) { const L = lightAt(t); cur = L; SUN.set(...L.dir); U.uBake.value = ss(.975, .997, SUN.dot(SUN0)) * (L.moon ? 0 : 1); U.uNight.value = 1 - ss(.01, .2, L.scale);
      if (force) { last = L; applySky(computeSky(...L.dir, L.scale)); return L; }
      if (!last || Math.acos(Math.min(1, L.dir[0] * last.dir[0] + L.dir[1] * last.dir[1] + L.dir[2] * last.dir[2])) > .012 || Math.abs(Math.log(L.scale / last.scale)) > .12) request(L); return L; } };
}
