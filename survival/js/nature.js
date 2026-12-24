// Мелочь на земле: камни, палки, кусты с ягодами, высокая трава, грибы, валуны, пни. Куски по 64 м, взятое помним
import * as THREE from 'three';
import { rng, ss, lerp, vnoise } from './common.js?v=621d3891';
import { hAt, gAt, wAt, forestAt, snowAt, shoreAt, inWorld } from './terrain.js?v=621d3891';
import { Builder, M, T, pool, propMat } from './mesh.js?v=621d3891';
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const RESP = { stone: 1000, stick: 800, bush: 600, grass: 500, mushroom: 700, boulder: 2400 };
const CH = 64;

// ---- формы
function rock(B, R, sx, sy, sz, y, col, seed, det = 14) { const f = (u, v) => { const th = u * 6.2832, ph = v * Math.PI, x = Math.sin(ph) * Math.cos(th), z = Math.sin(ph) * Math.sin(th), w = Math.cos(ph); const n = vnoise(x * 1.7 + seed, z * 1.7 + w * 1.3) * .35 + vnoise(x * 4.1 + seed * 2, w * 4.1 + z) * .15 - .25; const r = 1 + n; return v3(x * sx * r, y + w * sy * r * (w < 0 ? .45 : 1), z * sz * r); }; B.surf(f, det, det >> 1 | 0, col, [M.ROCK, .85, 0, 0], [0, y, 0]); }
function leafBall(B, x, y, z, r, col, seed) { const f = (u, v) => { const th = u * 6.2832, ph = v * Math.PI, a = Math.sin(ph) * Math.cos(th), c = Math.sin(ph) * Math.sin(th), b = Math.cos(ph); const k = 1 + (vnoise(a * 3 + seed, c * 3 + b * 2) - .5) * .55; return v3(x + a * r * k, y + b * r * k * .8, z + c * r * k); }; B.surf(f, 10, 6, col, [M.LEAF, .8, 0, 0], [x, y, z]); }
function shapes() {
  const S = {};
  { const B = new Builder(); rock(B, 0, .17, .11, .14, .06, [.55, .53, .5], 3, 8); S.stone = B; }
  { const B = new Builder(); rock(B, 0, 1.3, 1.0, 1.15, .55, [.62, .6, .57], 7); S.boulder = B; }
  { const B = new Builder(); rock(B, 0, 2.2, 1.5, 1.8, .7, [.58, .57, .55], 11, 18); S.boulder2 = B; }
  { const B = new Builder(); B.tube([[-.55, .04, 0], [-.1, .05, .03], [.25, .04, -.02], [.6, .06, .05]], [.028, .024, .02, .014], [.9, .8, .7], [M.WOOD, .8, 0, 0], 6); B.tube([[.05, .05, .02], [.2, .07, .16], [.32, .08, .24]], [.014, .01, .007], [.9, .8, .7], [M.WOOD, .8, 0, 0], 5); S.stick = B; }
  const bush = berries => { const B = new Builder(), R = rng(berries ? 4 : 4); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28, r = .32 + .12 * R(); leafBall(B, Math.cos(a) * .32, .38 + .25 * R(), Math.sin(a) * .32, r, [.20 + .05 * R(), .36, .10], k * 3.1); } leafBall(B, 0, .72, 0, .38, [.22, .38, .1], 9);
    if (berries) for (let k = 0; k < 26; k++) { const a = R() * 6.28, y = .35 + .55 * R(), rr = .52 + .12 * R(); B.box(.055, .055, .055, Math.cos(a) * rr, y, Math.sin(a) * rr, [.42, .03, .12], [M.PAINT, .25, 0, 0], { b: .02 }); } return B; };
  S.bush = bush(true); S.bushE = bush(false);
  { const B = new Builder(), R = rng(8); for (let k = 0; k < 16; k++) { const a = R() * 6.28, r = .12 * R(), h = .7 + .5 * R(), lx = Math.cos(a) * (.15 + .2 * R()), lz = Math.sin(a) * (.15 + .2 * R()); B.tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r + lx * .4, h * .55, Math.sin(a) * r + lz * .4], [Math.cos(a) * r + lx, h, Math.sin(a) * r + lz]], [.018, .012, .004], [.24, .34, .10], [M.LEAF, .8, 0, 0], 4); if (k < 7) B.box(.04, .16, .04, Math.cos(a) * r + lx, h + .02, Math.sin(a) * r + lz, [.55, .25, .5], [M.PAINT, .7, 0, 0], { b: .015 }); } S.grass = B; }
  { const B = new Builder(); B.cyl(.025, .03, .09, 0, 0, 0, [.85, .82, .75], [M.PAINT, .7, 0, 0], 8); B.surf((u, v) => { const th = u * 6.2832, ph = v * Math.PI * .5; return v3(Math.cos(th) * Math.sin(ph) * .07, .08 + Math.cos(ph) * .045, Math.sin(th) * Math.sin(ph) * .07); }, 12, 5, [.5, .2, .06], [M.PAINT, .5, 0, 0], [0, 0, 0]); S.mushroom = B; }
  { const B = new Builder(); B.cyl(.30, .27, .42, 0, -.05, 0, [.9, .82, .7], [M.WOOD, .8, 0, 0], 12); B.cyl(.27, .27, .01, 0, .37, 0, [1.4, 1.15, .8], [M.PAINT, .8, 0, 0], 12); S.stump = B; }
  return S;
}

export function makeNature(scene, sh, trees) {
  const pm = propMat(scene, sh), S = shapes(), P = {}; for (const k in S) P[k] = pool(scene, sh, S[k], k === 'boulder' || k === 'boulder2' ? 400 : 1500, pm, k !== 'grass' && k !== 'stone' && k !== 'mushroom' && k !== 'stick');
  let taken = {}, now = 0; const chunks = new Map();
  const gen = (cx, cz) => { const R = rng(cx * 92837111 ^ cz * 689287499 ^ 0x2545f491), list = [], st = 4; let id = 0;
    for (let z = cz * CH; z < (cz + 1) * CH; z += st) for (let x = cx * CH; x < (cx + 1) * CH; x += st) { const X = x + R() * st, Z = z + R() * st, r = R(), r2 = R(), k = id++; if (!inWorld(X, Z, 40) || r > .09) continue; const h = hAt(X, Z); if (wAt(X, Z) > h - .1) continue; const sn = snowAt(X, Z); if (sn > .5 && r > .004) continue;
      const fo = forestAt(X, Z), g = gAt(X, Z, 1), sl = Math.hypot(g[0], g[1]), sho = shoreAt(X, Z); let t = null;
      const pr = { boulder: .0025 + .012 * ss(.3, .9, sl), stone: .02 + .03 * sho + .01 * ss(.3, .7, sl), stick: .006 + .022 * fo, bush: .011 * ss(.03, .25, fo) * (1 - ss(.65, .9, fo)) * (1 - ss(150, 350, h)), grass: .022 * (1 - ss(.3, .6, fo)) * (1 - ss(250, 420, h)) * (1 - sho), mushroom: .008 * ss(.4, .7, fo) }; // ресурсов хватает рядом, но без изобилия
      let acc = 0; for (const q in pr) { acc += pr[q]; if (r < acc) { t = q; break; } } if (!t || sl > 1.1 && t !== 'boulder') continue;
      const big = t === 'boulder' && r2 < .3, o = { t, x: X, y: h - (t === 'boulder' ? .35 : 0), z: Z, rot: r2 * 6.2832, key: cx + ':' + cz + ':' + k, big, r: t === 'boulder' ? (big ? 2.0 : 1.2) : t === 'bush' ? .55 : 0, hp: t === 'boulder' ? (big ? 12 : 6) : 1 };
      if (t === 'stone' || t === 'stick' || t === 'mushroom') { const g2 = gAt(X, Z, .3); o.y = h - .01; o.tilt = g2; }
      list.push(o); }
    return { list }; };
  const chunk = (cx, cz) => { const k = cx * 100000 + cz; let c = chunks.get(k); if (!c) { c = gen(cx, cz); c.cx = cx; c.cz = cz; chunks.set(k, c); } return c; };
  const evict = (x, z) => { if (chunks.size < 1500) return; const cx = Math.floor(x / CH), cz = Math.floor(z / CH); for (const [k, c] of chunks) if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > 12) chunks.delete(k); };
  const alive = o => { const t = taken[o.key]; if (t === undefined) return true; if (now - t > RESP[o.t]) { delete taken[o.key]; return true; } return false; };
  const each = (x, z, r, f, all) => { for (let j = Math.floor((z - r) / CH); j <= Math.floor((z + r) / CH); j++) for (let i = Math.floor((x - r) / CH); i <= Math.floor((x + r) / CH); i++) for (const o of chunk(i, j).list) { if (Math.abs(o.x - x) > r || Math.abs(o.z - z) > r) continue; if (all || alive(o) || o.t === 'bush') f(o); } };
  const DIST = { stone: 70, stick: 70, mushroom: 55, grass: 110, bush: 160, boulder: 420 };
  return { each, get taken() { return taken; }, set taken(v) { taken = v || {}; }, setTime(t) { now = t; },
    take(o) { taken[o.key] = now; }, ripe: o => o.t !== 'bush' || alive(o),
    solids(x, z, r, f) { each(x, z, r + 3, o => { if ((o.t === 'boulder') && alive(o)) f(o); }); },
    update(cam) { const cx = cam.x, cz = cam.z; evict(cx, cz);
      each(cx, cz, 420, o => { const d = Math.hypot(o.x - cx, o.z - cz); if (d > DIST[o.t]) return; if (o.t === 'bush') { (alive(o) ? P.bush : P.bushE).put(o.x, o.y, o.z, o.rot); return; } if (o.t === 'boulder') { if (!alive(o)) return; (o.big ? P.boulder2 : P.boulder).put(o.x, o.y, o.z, o.rot); return; } if (!alive(o)) return; P[o.t].put(o.x, o.y, o.z, o.rot, o.tilt ? Math.atan(o.tilt[0]) * .8 : 0); });
      trees.stumps(cx, cz, 160, s => P.stump.put(s.x, s.y, s.z, s.s * 3));
      for (const k in P) P[k].flush(); } };
}
