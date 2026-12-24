// Стройка: бревенчатые детали на сетке 3 м, привязка к краям и уровням, столкновения, призрак-превью
import * as THREE from 'three';
import { mat, GLSL_COMMON, GLSL_VOUT } from './common.js?v=64290685';
import { hAt } from './terrain.js?v=64290685';
import { Builder, M, T, pool, propMat } from './mesh.js?v=64290685';
export const CELL = 3, WALL_H = 3, LOG = .17;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WD = [M.WOOD, .75, 0, 0], BARK = [.95, .82, .66], PLANK = [1.15, .95, .72];
const logX = (B, x0, x1, y, z, r = LOG) => B.tube([[x0, y, z], [x1, y, z]], r, BARK, WD, 8);
// ---- формы деталей: локальные координаты, низ стены в y=0, стена вдоль x
function wallShape(kind) { const B = new Builder(), n = 9, st = WALL_H / n;
  for (let k = 0; k < n; k++) { const y = st * (k + .5); if (kind === 'doorway' && y < 2.25) { logX(B, -1.62, -.58, y, 0); logX(B, .58, 1.62, y, 0); continue; } if (kind === 'window' && y > .95 && y < 1.95) { logX(B, -1.62, -.62, y, 0); logX(B, .62, 1.62, y, 0); continue; } logX(B, -1.62, 1.62, y, 0); }
  if (kind === 'doorway') { B.box(.12, 2.3, .3, -.55, 1.15, 0, PLANK, WD); B.box(.12, 2.3, .3, .55, 1.15, 0, PLANK, WD); B.box(1.25, .14, .3, 0, 2.3, 0, PLANK, WD); }
  if (kind === 'window') { B.box(1.3, .1, .34, 0, .95, 0, PLANK, WD); B.box(1.3, .1, .34, 0, 1.95, 0, PLANK, WD); B.box(.06, 1.0, .06, 0, 1.45, 0, PLANK, WD); }
  for (const x of [-1.5, 1.5]) B.box(.08, WALL_H, .36, x, WALL_H / 2, 0, [.8, .68, .52], WD); return B; }
function platform(B, posts) { for (let k = 0; k < 9; k++) B.tube([[-1.5 + (k + .5) / 3 - .0, -LOG, -1.55], [-1.5 + (k + .5) / 3, -LOG, 1.55]], LOG * 1.02, BARK, WD, 8); B.box(3.1, .1, .25, 0, -.37, -1.35, PLANK, WD); B.box(3.1, .1, .25, 0, -.37, 1.35, PLANK, WD); if (posts) for (const [x, z] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35], [0, 0]]) B.cyl(.16, .14, 3.4, x, -3.6, z, BARK, WD, 8); return B; }
function roofShape() { const B = new Builder(), rise = 1.6, half = 1.65, sl = Math.hypot(half, rise), a = Math.atan2(rise, half);
  for (const s of [-1, 1]) { B.push(T(0, rise / 2, s * half / 2, 0, s * a, 0)); for (let k = 0; k < 7; k++) B.box(3.3, .07, sl / 7 + .02, 0, 0, -s * (k + .5 - 3.5) * sl / 7, k & 1 ? [1.0, .84, .62] : PLANK, WD, { b: .01 }); B.pop(); }
  B.tube([[-1.7, rise + .05, 0], [1.7, rise + .05, 0]], .12, BARK, WD, 8); for (const x of [-1.5, 1.5]) for (let k = 0; k < 4; k++) { const y = .2 + k * .38, w = half * (1 - y / rise); logX(B, x - .0001, x, 0, 0, 0); B.box(.16, .36, w * 2, x, y, 0, BARK, WD, { b: .03 }); } return B; }
function stairsShape() { const B = new Builder(); for (let k = 0; k < 10; k++) { const z = 1.35 - k * .3, y = (k + 1) * .3; B.box(1.2, .07, .32, 0, y - .04, z, PLANK, WD); } B.push(T(0, 1.5, 0, 0, -Math.atan2(3, 3), 0)); for (const x of [-.62, .62]) B.box(.08, .22, 4.25, x, 0, 0, BARK, WD); B.pop(); return B; }
function doorShape() { const B = new Builder(); for (let k = 0; k < 5; k++) B.box(.2, 2.15, .07, .11 + k * .205, 1.08, 0, k & 1 ? [1.05, .88, .66] : PLANK, WD, { b: .01 }); for (const y of [.4, 1.75]) B.box(1.0, .14, .05, .52, y, .05, [.8, .66, .5], WD); B.box(.04, .12, .08, .9, 1.05, .09, [.1, .1, .1], [M.STEEL, .5, .8, 0]); return B; }
function chestShape() { const B = new Builder(); B.box(1.1, .55, .62, 0, .28, 0, PLANK, WD); B.box(1.14, .14, .66, 0, .62, 0, [1.05, .86, .62], WD); for (const x of [-.45, .45]) B.box(.08, .7, .68, x, .34, 0, [.4, .4, .42], [M.STEEL, .5, .7, 0]); return B; }
function bedShape() { const B = new Builder(); B.box(1.0, .25, 2.1, 0, .14, 0, PLANK, WD); B.box(.9, .14, 1.9, 0, .32, 0, [.42, .3, .2], [M.FUR, .9, 0, 0]); B.box(.6, .12, .35, 0, .42, -.75, [.55, .5, .42], [M.FAB, .9, 0, 0]); return B; }
function stakesShape() { const B = new Builder(); for (let k = 0; k < 9; k++) { const x = -1.4 + k * .35, h = 2.1 + (k * 37 % 5) * .08; B.cyl(.13, .12, h, x, -.4, 0, BARK, WD, 8); B.cyl(.12, .01, .45, x, h - .4, 0, [1.1, .9, .7], WD, 8); } B.tube([[-1.6, .9, .14], [1.6, .9, .14]], .07, BARK, WD, 6); return B; }
function fireShape() { const B = new Builder(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; B.box(.22, .14, .18, Math.cos(a) * .5, .06, Math.sin(a) * .5, [.5, .49, .47], [M.ROCK, .85, 0, 0], { r: [a, 0, 0], b: .05 }); } for (let k = 0; k < 4; k++) { const a = k / 4 * 6.283 + .4; B.tube([[Math.cos(a) * .42, .05, Math.sin(a) * .42], [Math.cos(a) * .05, .32, Math.sin(a) * .05]], .05, [.35, .3, .25], WD, 6); } return B; }
function flameShape() { const B = new Builder(); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; B.cyl(.12, .0, .55 + (k % 2) * .2, Math.cos(a) * .09, .12, Math.sin(a) * .09, [1, .45, .12], [M.GLOW, 1, 0, 0], 6); } B.cyl(.09, .0, .38, 0, .12, 0, [1, .8, .35], [M.GLOW, 1, 0, 0], 6); return B; }
const SHAPES = { foundation: () => platform(new Builder(), true), floor: () => platform(new Builder(), false), wall: () => wallShape('wall'), doorway: () => wallShape('doorway'), window: () => wallShape('window'), roof: roofShape, stairs: stairsShape, door: doorShape, chest: chestShape, bed: bedShape, stakes: stakesShape, campfire: fireShape, flame: flameShape };
export const EDGE = { wall: 1, doorway: 1, window: 1 }, CELLP = { foundation: 1, floor: 1, roof: 1, stairs: 1 };

// ---- коробки столкновений: [cx, cy, cz, hx, hy, hz, yaw]
export function boxes(p) { const c = Math.cos(p.r), s = Math.sin(p.r), at = (lx, ly, lz, hx, hy, hz) => [p.x + c * lx + s * lz, p.y + ly, p.z - s * lx + c * lz, hx, hy, hz, p.r];
  switch (p.t) {
    case 'foundation': { const b = Math.max(.4, p.y - p.g + .2); return [at(0, -b / 2, 0, 1.5, b / 2, 1.5)]; }
    case 'floor': return [at(0, -.2, 0, 1.5, .2, 1.5)];
    case 'wall': return [at(0, 1.5, 0, 1.5, 1.5, .18)];
    case 'doorway': return [at(-1.05, 1.5, 0, .47, 1.5, .18), at(1.05, 1.5, 0, .47, 1.5, .18), at(0, 2.65, 0, .6, .35, .18)];
    case 'window': return [at(-1.05, 1.5, 0, .45, 1.5, .18), at(1.05, 1.5, 0, .45, 1.5, .18), at(0, .48, 0, .62, .48, .18), at(0, 2.47, 0, .62, .53, .18)];
    case 'door': return p.open ? [at(0, 1.08, .52, .06, 1.08, .52)] : [at(.52, 1.08, 0, .52, 1.08, .06)];
    case 'chest': return [at(0, .35, 0, .56, .35, .32)]; case 'bed': return [at(0, .22, 0, .5, .22, 1.05)]; case 'stakes': return [at(0, 1.0, 0, 1.55, 1.4, .2)];
    case 'campfire': return []; case 'roof': return [at(0, .8, -.8, 1.65, .1, .85), at(0, .8, .8, 1.65, .1, .85)]; case 'stairs': return [];
  } return []; }

export function makeBuild(scene, sh) {
  const pm = propMat(scene, sh), P = {}; for (const k in SHAPES) P[k] = pool(scene, sh, SHAPES[k](), 1500, pm, k !== 'flame');
  // призрак: та же геометрия, полупрозрачный зелёный/красный
  const gm = mat({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uG: { value: new THREE.Vector4() }, uOk: { value: 1 } },
    vs: `${GLSL_COMMON}${GLSL_VOUT} uniform vec4 uG; out vec3 vN; void main(){float c=cos(uG.w),s=sin(uG.w);vec3 l=position;vec3 w=vec3(c*l.x+s*l.z,l.y,-s*l.x+c*l.z)+uG.xyz;vN=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);emit(w,w);}`,
    fs: `${GLSL_COMMON} uniform float uOk; in vec3 vN; in vec4 vC,vP; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oVel; void main(){float l=.5+.5*max(dot(normalize(vN),uSun),0.);vec3 c=(uOk>.5?vec3(.25,1.,.45):vec3(1.,.25,.2))*l*.9;oCol=vec4(c*.4,.4);oVel=vec4(0,0,0,.4);}` });
  const gg = {}; for (const k in SHAPES) { const B = SHAPES[k](), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(B.n), 3)); g.setIndex(B.i); gg[k] = g; }
  const ghost = new THREE.Mesh(gg.wall, gm); ghost.frustumCulled = false; ghost.renderOrder = 4000; ghost.visible = false; scene.add(ghost);
  let list = [], nid = 1; const fires = [];
  const refresh = () => { fires.length = 0; for (const p of list) { (P[p.t] || P.wall).put(p.x, p.y, p.z, p.t === 'door' && p.open ? p.r - 1.5708 : p.r); if (p.t === 'campfire') fires.push(p); } for (const k in P) if (k !== 'flame') P[k].flush(); };
  const api = { get list() { return list; }, fires, ghost,
    load(l) { list = (l || []).map(p => ({ ...p })); nid = list.reduce((a, p) => Math.max(a, p.id || 0), 0) + 1; refresh(); },
    add(p) { p.id = nid++; p.hp = p.hp || 100; list.push(p); refresh(); return p; },
    remove(p) { list = list.filter(q => q !== p); refresh(); },
    toggle(p) { p.open = !p.open; refresh(); },
    flames(t) { for (const f of fires) P.flame.put(f.x, f.y + .02, f.z, t * 3 + f.id, Math.sin(t * 9 + f.id) * .05); P.flame.flush(); },
    // столкновения с постройками: f(box)
    near(x, z, r, f) { for (const p of list) if (Math.abs(p.x - x) < r + 3 && Math.abs(p.z - z) < r + 3) for (const b of boxes(p)) f(b, p); },
    // высота пола под точкой (лестницы — наклон), иначе -1e9
    floorAt(x, z, yMax) { let best = -1e9; for (const p of list) { if (Math.abs(p.x - x) > 2.2 || Math.abs(p.z - z) > 2.2) continue;
      if (p.t === 'stairs') { const c = Math.cos(p.r), s = Math.sin(p.r), dx = x - p.x, dz = z - p.z, lx = c * dx - s * dz, lz = s * dx + c * dz; if (Math.abs(lx) < .7 && Math.abs(lz) < 1.5) { const y = p.y + (1.5 - lz) / 3 * 3; if (y <= yMax) best = Math.max(best, y); } continue; }
      for (const b of boxes(p)) { if (p.t === 'roof') continue; const c = Math.cos(b[6]), s = Math.sin(b[6]), dx = x - b[0], dz = z - b[2], lx = c * dx - s * dz, lz = s * dx + c * dz; if (Math.abs(lx) < b[3] && Math.abs(lz) < b[5]) { const top = b[1] + b[4]; if (top <= yMax) best = Math.max(best, top); } } } return best; },
    // луч до детали: { p, t }
    ray(o, d, max) { let hit = null, bt = max; for (const p of list) { if (Math.hypot(p.x - o.x, p.z - o.z) > max + 4) continue; const bb = p.t === 'campfire' ? [[p.x, p.y + .2, p.z, .6, .3, .6, 0]] : p.t === 'stairs' ? [[p.x, p.y + 1.5, p.z, .7, 1.5, 1.5, p.r]] : boxes(p); for (const b of bb) { const c = Math.cos(b[6]), s = Math.sin(b[6]); const ox = o.x - b[0], oz = o.z - b[2], lo = [c * ox - s * oz, o.y - b[1], s * ox + c * oz], ld = [c * d.x - s * d.z, d.y, s * d.x + c * d.z], h = [b[3], b[4], b[5]]; let t0 = 0, t1 = bt, ok = true; for (let k = 0; k < 3; k++) { if (Math.abs(ld[k]) < 1e-9) { if (Math.abs(lo[k]) > h[k]) { ok = false; break; } continue; } let a = (-h[k] - lo[k]) / ld[k], e = (h[k] - lo[k]) / ld[k]; if (a > e) [a, e] = [e, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, e); if (t0 > t1) { ok = false; break; } } if (ok && t0 < bt) { bt = t0; hit = { p, t: t0 }; } } } return hit; },
    // куда встанет деталь type при прицеле в точку hit (x,y,z), игрок смотрит yaw
    place(type, hit, yaw) { const gx = Math.floor(hit.x / CELL), gz = Math.floor(hit.z / CELL); let cx = (gx + .5) * CELL, cz = (gz + .5) * CELL; const q = Math.round(yaw / (Math.PI / 2)) * Math.PI / 2;
      const cellTops = (x, z) => list.filter(p => (p.t === 'foundation' || p.t === 'floor') && Math.abs(p.x - x) < .1 && Math.abs(p.z - z) < .1).map(p => p.y);
      const ground = (x, z, w = 1.5) => Math.max(hAt(x - w, z - w), hAt(x + w, z - w), hAt(x - w, z + w), hAt(x + w, z + w), hAt(x, z));
      let p = null, ok = true;
      if (type === 'foundation') { let y = ground(cx, cz) + .25; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const t of cellTops(cx + dx * CELL, cz + dz * CELL)) if (Math.abs(t - y) < 1.6 && t >= ground(cx, cz) + .05) y = t; p = { t: type, x: cx, y, z: cz, r: 0, g: Math.min(hAt(cx - 1.5, cz - 1.5), hAt(cx + 1.5, cz + 1.5), hAt(cx - 1.5, cz + 1.5), hAt(cx + 1.5, cz - 1.5)) }; ok = y - p.g < 3.6 && !cellTops(cx, cz).some(t => Math.abs(t - y) < 1); }
      else if (EDGE[type] || type === 'stakes' && false) { const fx = hit.x / CELL - gx - .5, fz = hit.z / CELL - gz - .5; let ex, ez, r; if (Math.abs(fx) > Math.abs(fz)) { ex = (gx + .5 + Math.sign(fx) * .5) * CELL; ez = cz; r = Math.PI / 2; } else { ex = cx; ez = (gz + .5 + Math.sign(fz) * .5) * CELL; r = 0; }
        const lv = []; for (const p2 of list) { if ((p2.t === 'foundation' || p2.t === 'floor') && Math.abs(p2.x - ex) <= 1.51 && Math.abs(p2.z - ez) <= 1.51) lv.push(p2.y); if (EDGE[p2.t] && Math.abs(p2.x - ex) < .1 && Math.abs(p2.z - ez) < .1) lv.push(p2.y + WALL_H); }
        let y = Math.min(hAt(ex - 1.5 * Math.cos(r), ez + 1.5 * Math.sin(r)), hAt(ex + 1.5 * Math.cos(r), ez - 1.5 * Math.sin(r))) - .05; if (lv.length) y = lv.reduce((a, b) => Math.abs(b - hit.y + .5) < Math.abs(a - hit.y + .5) ? b : a);
        p = { t: type, x: ex, y, z: ez, r }; ok = !list.some(q2 => EDGE[q2.t] && Math.abs(q2.x - ex) < .1 && Math.abs(q2.z - ez) < .1 && Math.abs(q2.y - y) < 1); }
      else if (type === 'floor' || type === 'roof') { const walls = (x, z) => list.filter(p2 => EDGE[p2.t] && Math.abs(Math.abs(p2.x - x) + Math.abs(p2.z - z) - 1.5) < .1 && Math.abs(p2.x - x) < 1.6 && Math.abs(p2.z - z) < 1.6).length;
        { const fx = hit.x / CELL - gx - .5, fz = hit.z / CELL - gz - .5; let nx = cx, nz = cz; if (Math.abs(fx) > .38 && Math.abs(fx) >= Math.abs(fz)) nx = cx + Math.sign(fx) * CELL; else if (Math.abs(fz) > .38) nz = cz + Math.sign(fz) * CELL; if ((nx !== cx || nz !== cz) && walls(nx, nz) > walls(cx, cz)) { cx = nx; cz = nz; } }
        const lv = []; for (const p2 of list) if (EDGE[p2.t] && Math.abs(Math.abs(p2.x - cx) + Math.abs(p2.z - cz) - 1.5) < .1 && Math.abs(p2.x - cx) < 1.6 && Math.abs(p2.z - cz) < 1.6) lv.push(p2.y + WALL_H); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const p2 of list) if (p2.t === 'floor' && Math.abs(p2.x - cx - dx * CELL) < .1 && Math.abs(p2.z - cz - dz * CELL) < .1) lv.push(p2.y);
        if (!lv.length) { p = { t: type, x: cx, y: hAt(cx, cz) + WALL_H, z: cz, r: type === 'roof' ? (Math.abs(Math.sin(q)) > .5 ? 0 : Math.PI / 2) : 0 }; ok = false; }
        else { const y = lv.reduce((a, b) => Math.abs(b - hit.y) < Math.abs(a - hit.y) ? b : a); p = { t: type, x: cx, y, z: cz, r: type === 'roof' ? (Math.abs(Math.sin(q)) > .5 ? 0 : Math.PI / 2) : 0 }; ok = !list.some(q2 => (q2.t === type) && Math.abs(q2.x - cx) < .1 && Math.abs(q2.z - cz) < .1 && Math.abs(q2.y - y) < .5); } }
      else if (type === 'stairs') { const t = cellTops(cx, cz); const y = t.length ? t.reduce((a, b) => Math.abs(b - hit.y) < Math.abs(a - hit.y) ? b : a) : ground(cx, cz, .6); p = { t: type, x: cx, y, z: cz, r: q }; ok = !list.some(q2 => q2.t === 'stairs' && Math.abs(q2.x - cx) < .1 && Math.abs(q2.z - cz) < .1 && Math.abs(q2.y - y) < .5); }
      else if (type === 'door') { let best = null, bd = 3; for (const p2 of list) if (p2.t === 'doorway') { const d = Math.hypot(p2.x - hit.x, p2.y + 1.2 - hit.y, p2.z - hit.z); if (d < bd) { bd = d; best = p2; } } if (best) { const c = Math.cos(best.r), s = Math.sin(best.r); p = { t: type, x: best.x - c * .52, y: best.y, z: best.z + s * .52, r: best.r }; ok = !list.some(q2 => q2.t === 'door' && Math.hypot(q2.x - p.x, q2.z - p.z) < .2 && Math.abs(q2.y - p.y) < .5); } else { p = { t: type, x: hit.x, y: hit.y, z: hit.z, r: q }; ok = false; } }
      else { const fy = api.floorAt(hit.x, hit.z, hit.y + .3); const y = Math.max(hAt(hit.x, hit.z), fy) - (type === 'stakes' ? .1 : 0); p = { t: type, x: hit.x, y, z: hit.z, r: yaw }; }
      return { p, ok }; },
    showGhost(r) { if (!r) { ghost.visible = false; return; } ghost.visible = true; ghost.geometry = gg[r.p.t]; gm.uniforms.uG.value.set(r.p.x, r.p.y, r.p.z, r.p.t === 'door' && r.p.open ? r.p.r - 1.5708 : r.p.r); gm.uniforms.uOk.value = r.ok ? 1 : 0; } };
  return api;
}
