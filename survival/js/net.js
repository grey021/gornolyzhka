// Загрузка упакованных данных: gzip, байты по плоскостям, построчные разности
// пути к данным: по умолчанию папки репозитория; страница может задать свои через window.GLUSH
export const CFG = { far: '../data/', tex: '../tex/', stex: 'tex/', gz: '.gz', ...(globalThis.GLUSH || {}) };
export const P = p => p.replace(/\.gz$/, CFG.gz);
const MB = { 'world.h.gz': 12.0, 'world.w.gz': .4, 'world.m.gz': 4.5, 'world.x.gz': .8, 'far.f32.gz': 11.5, 'far.rgba.gz': 1.4, 'branch.webp': 2.4, 'branch_n.webp': 3.1, 'branch_u.webp': 2.7, 'noise.webp': .6, 'powder.webp': 9.9, 'rock.webp': 2.5, 'rock_a.webp': .6, 'wood.webp': .4, 'wood_a.webp': .3, 'leaf.webp': .35, 'leaf_n.webp': .32, 'actors.bin.gz': 2.8 };
const got = {}, all = Object.values(MB).reduce((a, b) => a + b, 0);
export const mark = (f, part = 1) => { f = f.split('/').pop().replace(/\.bin$/, '.gz'); got[f] = (MB[f] || 0) * part; let sum = 0; for (const k in got) sum += got[k]; const l = document.getElementById('ld'); if (l) l.firstChild.textContent = `Выращиваем лес… ${Math.min(99, Math.round(sum / all * 100))}%`; };
// сжатые данные; если сервер уже распаковал их сам, берём как есть
async function fetchGz(path) {
  const r = await fetch(path); if (!r.ok) throw new Error(path + ' ' + r.status); let n = 0; const key = path.split('/').pop().replace(/\.bin$/, '.gz');
  const count = new TransformStream({ transform(c, t) { n += c.byteLength; mark(key, Math.min(1, n / ((MB[key] || 1) * 1e6))); t.enqueue(c); } });
  const u = new Uint8Array(await new Response(r.body.pipeThrough(count)).arrayBuffer());
  if (u[0] !== 0x1f || u[1] !== 0x8b) return u;
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
// формат горнолыжки: 4 плоскости; f32 — разности слов по строке, rgba — разности по каналам
export async function bin(path) {
  const s = await fetchGz(path), N = s.length >> 2, a = new Uint8Array(s.length); for (let p = 0; p < 4; p++) { const o = p * N; for (let i = 0; i < N; i++) a[i * 4 + p] = s[o + i]; }
  if (path.includes('.f32')) { const u = new Uint32Array(a.buffer), w = Math.round(Math.sqrt(N)); for (let j = 0; j < w; j++) for (let i = 1, k = j * w + 1; i < w; i++, k++) u[k] = u[k] + u[k - 1]; }
  else { const w = Math.round(Math.sqrt(N)) * 4; for (let j = 0; j < a.length; j += w) for (let i = 4; i < w; i++) a[j + i] = a[j + i] + a[j + i - 4]; }
  return a.buffer;
}
// 16 бит: 2 плоскости, разности по строке → Uint16Array
export async function bin16(path) {
  const s = await fetchGz(path), N = s.length >> 1, u = new Uint16Array(N), w = Math.round(Math.sqrt(N));
  for (let i = 0; i < N; i++) u[i] = s[i] | s[N + i] << 8;
  for (let j = 0; j < w; j++) for (let i = 1, k = j * w + 1; i < w; i++, k++) u[k] = (u[k] + u[k - 1]) & 65535;
  return u;
}
