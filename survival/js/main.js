// Глушь: выживание в горной долине. Сборка мира, игровой цикл, ввод
import { mark as netMark, CFG } from './net.js?v=621d3891';
import * as THREE from 'three';
import { U, SUN, CAPS, buildSky, WCX, WCZ } from './common.js?v=621d3891';
import { loadTerrain, makeTerrain, hAt, wAt, snowAt, forestAt, gAt, X as XM, inWorld } from './terrain.js?v=621d3891';
import { makeWater } from './water.js?v=621d3891';
import { makeGrass } from './grass.js?v=621d3891';
import { makePost, makeSky } from './post.js?v=621d3891';
import { makeShadows } from './shadow.js?v=621d3891';
import { makeTrees, TREE_R } from './trees.js?v=621d3891';
import { initMesh } from './mesh.js?v=621d3891';
import { makeNature } from './nature.js?v=621d3891';
import { makeBuild } from './build.js?v=621d3891';
import { makePlayer, EYE } from './player.js?v=621d3891';
import { makeMobs, KINDS } from './mobs.js?v=621d3891';
import { makeAudio } from './audio.js?v=621d3891';
import { makeDayNight, clock, CYCLE } from './daynight.js?v=621d3891';
import { makeUI } from './ui.js?v=621d3891';
import { Q as QL, GFX, saveGfx, MAXPX, bootOk } from './quality.js?v=621d3891';
import { makeTouch, isTouch } from './touch.js?v=621d3891';
import * as GM from './game.js?v=621d3891';
const { ITEMS, RECIPES, HOT, SLOTS } = GM;
const Q = new URLSearchParams(location.search), canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, reversedDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.setClearColor(0, 1); renderer.info.autoReset = false; window.__r = renderer; window.THREE = THREE;
const gl = renderer.getContext(); ['EXT_color_buffer_float', 'OES_texture_float_linear', 'EXT_float_blend', 'EXT_clip_control'].forEach(e => { if (!gl.getExtension(e)) console.warn('нет расширения', e); });
CAPS.fl = !!gl.getExtension('OES_texture_float_linear');
if (!renderer.capabilities.reversedDepthBuffer) { // нет EXT_clip_control (часть iPhone и старые браузеры): обратная глубина вручную
  const df = gl.depthFunc.bind(gl), cd = gl.clearDepth.bind(gl), ss = gl.shaderSource.bind(gl), F = { [gl.LESS]: gl.GREATER, [gl.GREATER]: gl.LESS, [gl.LEQUAL]: gl.GEQUAL, [gl.GEQUAL]: gl.LEQUAL };
  gl.depthFunc = f => df(F[f] ?? f); gl.clearDepth = d => cd(1 - d); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); // three уже выставил их до подмены и запомнил
  gl.shaderSource = (sh, src) => { if (gl.getShaderParameter(sh, gl.SHADER_TYPE) === gl.VERTEX_SHADER && /void\s+main\s*\(\s*\)/.test(src)) src = src.replace(/void\s+main\s*\(\s*\)/, 'void main_rz()') + '\nvoid main(){main_rz();gl_Position.z=2.*gl_Position.z-gl_Position.w;}'; ss(sh, src); }; }
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(74, 1, .08, 50000), dummy = Object.assign(new THREE.Camera(), { _reversedDepth: true });
const texL = (f, an = 8, base = CFG.tex) => new Promise((ok, no) => new THREE.TextureLoader().load(base + f, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; netMark(f); ok(t); }, undefined, no));
const dn = makeDayNight(); dn.update(.5, true);
const [pow, rock, rockA, noise, br, brN, brU, wood, woodA, lf, lfN, trk] = await Promise.all([texL('powder.webp'), texL('rock.webp'), texL('rock_a.webp'), texL('noise.webp'), texL('branch.webp', 4), texL('branch_n.webp', 4), texL('branch_u.webp', 4), texL('wood.webp'), texL('wood_a.webp'), texL('leaf.webp', 4, CFG.stex), texL('leaf_n.webp', 4, CFG.stex), texL('tracks.webp'), loadTerrain()]);
U.uPow.value = pow; U.uTrk.value = trk; U.uRock.value = rock; U.uRockA.value = rockA; U.uNoise.value = noise; U.uTreeR.value = TREE_R; initMesh({ wood, woodA });
const terrain = makeTerrain(scene), water = makeWater(scene), grass = makeGrass(scene), sky = makeSky(scene), post = makePost(renderer), shadows = makeShadows(renderer);
const trees = await makeTrees(renderer, scene, shadows, br, brN, brU, lf, lfN);
const build = makeBuild(scene, shadows), nature = makeNature(scene, shadows, trees);
let G = GM.load() || GM.newState(), mode = 'menu', paused = false, audio = null, muted = false, cutNext = false, menuT = 0;
const world = { cam, trees, build, nature, mobs: null, stats: () => G, time: () => G.t, night: () => (dn.cur?.day ?? 1) < .3, firstPerson: () => mode === 'play', cut() { post.reset(); cutNext = true; },
  safe: (x, z) => (G.start && Math.hypot(x - G.start[0], z - G.start[1]) < 260 && G.t < 360) || build.fires.some(f => Math.hypot(f.x - x, f.z - z) < 16) };
const player = makePlayer(scene, shadows, world), mobs = makeMobs(scene, shadows, world); world.mobs = mobs;
const S = player.S, I = player.I;
// ---------- кадр ----------
let frame = 0; const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const P = new THREE.Matrix4(), Vm = new THREE.Matrix4(), VP = new THREE.Matrix4(), CP = new THREE.Matrix4(), fwd = new THREE.Vector3();
export function renderFrame(w, h, dt, all) {
  const fov0 = cam.fov, asp = w / h; if (asp < 1.2) cam.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * Math.pow(1.2 / asp, .6)) * 180 / Math.PI;
  post.resize(w, h); cam.aspect = asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); Vm.copy(cam.matrixWorld).invert(); const f = 1 / Math.tan(cam.fov * Math.PI / 360), n = .08; P.set(f / cam.aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, 0, n, 0, 0, -1, 0);
  U.uPVP.value.copy(U.uVP.value); VP.multiplyMatrices(P, Vm); U.uVP.value.copy(VP); if (all) U.uPVP.value.copy(VP); sky.uniforms.uIVP.value.copy(VP).invert(); CP.multiplyMatrices(cam.projectionMatrix, Vm);
  frame++; const j = frame % 16 + 1; U.uJit.value.set((halton(j, 2) - .5) * 2 / w, (halton(j, 3) - .5) * 2 / h); U.uFrame.value = frame % 4096; U.uTime.value += dt; U.uRes.value.set(w, h); U.uCam.value.copy(cam.position); cam.getWorldDirection(fwd);
  { const F = U.uFire.value, list = build.fires.map(f => [f, Math.hypot(f.x - cam.position.x, f.z - cam.position.z)]).sort((a, b) => a[1] - b[1]); for (let i = 0; i < 4; i++) { const q = i < 3 && list[i]; if (q) F[i].set(q[0].x, q[0].y + .5, q[0].z, 4.5 * (.85 + .15 * Math.sin(U.uTime.value * 11 + i) * Math.sin(U.uTime.value * 7.3))); else F[i].w = 0; } const h = GM.held(G); if (mode === 'play' && h && h.id === 'torch') { const e = player.eye(), d = player.dir(); F[3].set(e.x + d.x * .6 + Math.cos(S.yaw) * .3, e.y - .1, e.z + d.z * .6 - Math.sin(S.yaw) * .3, 2.6 * (.9 + .1 * Math.sin(U.uTime.value * 13))); } }
  renderer.info.reset(); trees.update(CP, cam.position); nature.update(cam.position); mobs.draw(); build.flames(U.uTime.value);
  shadows.update(cam.position, fwd, all, i => { trees.shadow(i, cam.position); }); terrain.update(CP, cam.position);
  renderer.setRenderTarget(post.main); renderer.clear(); renderer.render(scene, dummy);
  const s = SUN.clone().multiplyScalar(1e4).add(cam.position).applyMatrix4(CP); const vis = s.z < 1 && Math.abs(s.x) < 1.25 && Math.abs(s.y) < 1.25 ? 1 : 0; post.fin.uniforms.sunS.value.set(s.x * .5 + .5, s.y * .5 + .5); post.fin.uniforms.sunV.value = vis; post.render(null, frame); cam.fov = fov0;
}
// ---------- точка появления: сухо, ровно, у воды в долине ----------
function findSpawn(x0, z0) { for (let r = 0; r < 400; r += 6) for (let a = 0; a < 6.28; a += .5) { const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, h = hAt(x, z), g = gAt(x, z, 2); if (wAt(x, z) > h - .6 || Math.hypot(...g) > .25 || trees.near(x, z, 2.5) || snowAt(x, z) > .2) continue; return [x, z]; } return [x0, z0]; }
function newGame() { GM.wipe(); G = GM.newState(); dn.update(G.tod, true); const [x, z] = findSpawn(470, -4400); G.start = [x, z]; G.p = [x, hAt(x, z), z]; G.yaw = 2.6; build.load([]); trees.restore([]); nature.taken = {}; mobs.load([]); player.place(x, z, G.yaw); GM.add(G, 'berries', 3); }
function resume() { dn.update(G.tod ?? .12, true); build.load(G.builds); trees.restore(G.cut || []); nature.taken = G.taken || {}; mobs.load([]); player.place(G.p[0], G.p[2], G.yaw); S.p.y = Math.max(S.p.y, G.p[1]); S.pitch = G.pitch || 0; if (!G.start) G.start = [G.p[0], G.p[2]]; }
const saveNow = () => { G.p = [S.p.x, S.p.y, S.p.z]; G.yaw = S.yaw; G.pitch = S.pitch; G.builds = build.list.map(p => ({ ...p })); G.cut = trees.cutList(); G.taken = nature.taken; return GM.save(G); };
// ---------- цели-подсказки ----------
const GOALS = [
  [s => GM.count(s, 'axe') > 0 || s.seen.axe, 'Соберите 2 палки, 2 камня и волокно из высокой травы. Сделайте каменный топор (Tab)'],
  [s => s.seen.wood, 'Срубите дерево топором: ЛКМ по стволу'],
  [s => s.builds.some(p => p.t === 'foundation'), 'Сделайте настил и поставьте его (выберите в поясе, ЛКМ)'],
  [s => s.builds.filter(p => p.t === 'wall' || p.t === 'doorway' || p.t === 'window').length >= 3, 'Поставьте стены по краям настила, одну — с проёмом'],
  [s => s.builds.some(p => p.t === 'roof'), 'Накройте дом крышей: она ложится на верх стен'],
  [s => s.seen.weapon, 'Смастерите копьё или лук со стрелами: в лесу волки'],
  [s => s.seen.cook, 'Сложите костёр и пожарьте мясо (E у костра)'],
  [s => s.kills >= 3, 'Отбейтесь от зверья. Лешаки бродят в горном ельнике'],
];
const goal = () => { for (const [ok, t] of GOALS) if (!ok(G)) return t; return 'Дом построен. Исследуйте горы: на вершинах снег и холод'; };
// ---------- прицел: что перед игроком ----------
const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
const RAD = { stone: .35, stick: .55, mushroom: .3, grass: .55, bush: .85 };
function aim() { const o = player.eye(), d = player.dir(); ray.o.copy(o); ray.d.copy(d); let best = null, bt = 3.0; const tp = t => { if (t < bt) { bt = t; return true; } return false; };
  const bh = build.ray(o, d, 3.4); if (bh && tp(bh.t)) best = { k: 'build', p: bh.p, t: bh.t };
  nature.each(o.x, o.z, 5, ob => { if (ob.t === 'boulder' && !nature.ripe(ob)) return; if (ob.t !== 'bush' && ob.t !== 'boulder' && !nature.ripe(ob)) return; const cy = ob.y + (ob.t === 'boulder' ? ob.r * .6 : ob.t === 'bush' ? .5 : ob.t === 'grass' ? .4 : .08), r = ob.t === 'boulder' ? ob.r * 1.05 : RAD[ob.t]; const vx = ob.x - o.x, vy = cy - o.y, vz = ob.z - o.z, t = vx * d.x + vy * d.y + vz * d.z; if (t < 0) return; const px = o.x + d.x * t - ob.x, py = o.y + d.y * t - cy, pz = o.z + d.z * t - ob.z; if (Math.hypot(px, py, pz) < r && tp(Math.max(0, t - r * .5))) best = { k: 'nat', o: ob, t }; });
  trees.each(o.x, o.z, 4, tr => { for (let t = 0; t < bt; t += .08) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y > tr.y - .5 && y < tr.y + 6 && Math.hypot(x - tr.x, z - tr.z) < tr.r + .12) { if (tp(t)) best = { k: 'tree', tr, t }; break; } } });
  mobs.each(o.x, o.z, 5, m => { const cy = m.y + (m.dead ? .3 : m.K.h * .5), r = m.dead ? .9 : Math.max(m.r, m.K.h * .35); const vx = m.x - o.x, vy = cy - o.y, vz = m.z - o.z, t = vx * d.x + vy * d.y + vz * d.z; if (t < 0) return; if (Math.hypot(o.x + d.x * t - m.x, o.y + d.y * t - cy, o.z + d.z * t - m.z) < r + .2 && tp(t)) best = { k: 'mob', m, t }; });
  for (let t = .3; t < Math.min(bt, 3.2); t += .1) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, wl = wAt(x, z); if (wl > -9000 && y < wl && wl > hAt(x, z)) { best = { k: 'water', t }; bt = t; break; } if (y < hAt(x, z)) break; }
  return best; }
function groundHit(maxT = 7) { const o = player.eye(), d = player.dir(); const bh = build.ray(o, d, maxT); for (let t = .5; t < maxT; t += .05) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (bh && t >= bh.t) return new THREE.Vector3(x, y, z); if (y < Math.max(hAt(x, z), build.floorAt(x, z, y + .3))) return new THREE.Vector3(x, y, z); } return null; }
// ---------- действия ----------
const say = (t, s) => ui.msg(t, s), gain = (id, n) => { const left = GM.add(G, id, n); if (left < n) ui.msg(`+${n - left} ${ITEMS[id].n}`, 1.6); if (left) ui.msg('Некуда положить: пояс и сумка полны', 2); ui.hot(G); return n - left; };
const NAT = { stone: ['stone', 1], stick: ['stick', 1], mushroom: ['mushroom', 1] };
function interact(a) { if (!a) return;
  if (a.k === 'nat') { const o = a.o; if (NAT[o.t]) { if (gain(...NAT[o.t])) { nature.take(o); audio?.pick(); } } else if (o.t === 'grass') { if (gain('fiber', 2 + (Math.random() * 2 | 0))) { nature.take(o); audio?.pick(); } } else if (o.t === 'bush') { if (nature.ripe(o)) { gain('berries', 3 + (Math.random() * 3 | 0)); gain('fiber', 1); nature.take(o); audio?.pick(); } else say('Ягоды ещё не выросли', 1.5); } else if (o.t === 'boulder') say('Валун: нужна кирка, ЛКМ', 1.8); }
  else if (a.k === 'water') { G.water = Math.min(100, G.water + 22); audio?.drink(); say('Вода холодная и чистая', 1.2); }
  else if (a.k === 'mob' && a.m.dead && !a.m.looted) { a.m.looted = true; for (const [k, v] of Object.entries(a.m.K.drop)) gain(k, v); audio?.pick(); }
  else if (a.k === 'build') { const p = a.p; if (p.t === 'door') { build.toggle(p); audio?.place(); } else if (p.t === 'chest') { G.chests[p.id] = G.chests[p.id] || Array(16).fill(null); openPanel(G.chests[p.id]); } else if (p.t === 'bed') { G.spawn = [p.x, p.y, p.z]; G.stam = 100; if (world.night()) { if (mobs.list.some(m => !m.dead && m.st === 'chase' && Math.hypot(m.x - S.p.x, m.z - S.p.z) < 40)) say('Рядом враги, уснуть не выйдет', 2); else fadeTo(() => { G.tod = .02; G.dayN++; G.food = Math.max(5, G.food - 15); G.water = Math.max(5, G.water - 15); G.hp = Math.min(100, G.hp + 25); dn.update(G.tod, true); say('Утро. Здесь вы очнётесь, если погибнете', 2.6); saveNow(); }); } else say('Здесь вы очнётесь, если погибнете. Ночью можно поспать', 2.4); saveNow(); } else if (p.t === 'campfire') { const raw = ['meat'].find(id => GM.count(G, id) > 0); if (raw) { GM.take(G, raw, 1); gain(ITEMS[raw].cook, 1); G.seen.cook = 1; audio?.craft(); } else say('Греет. Сырое мясо можно пожарить здесь', 1.8); } } }
let pendingHit = null;
function useHeld() { const s = GM.held(G), it = s && ITEMS[s.id];
  if (it && it.place) { const r = placeGhost(); if (r && r.ok) { const p = build.add(r.p); GM.take(G, s.id, 1); audio?.place(); if (p.t === 'campfire') say('Костёр горит. Звери к нему не подходят', 2.2); ui.hot(G); saveNow(); } else if (r) say('Сюда не встанет', 1); return; }
  if (it && it.eat) { const e = GM.eat(G, G.sel); if (e) { s.id === 'bandage' ? audio?.craft() : audio?.eat(); ui.hot(G); if (e.hp < 0) say('Сыроватое… лучше пожарить', 1.6); } return; }
  if (it && it.tool === 'bow') { if (!GM.take(G, 'arrow', 1)) { say('Нет стрел', 1.2); return; } if (!player.attack(.5)) { GM.add(G, 'arrow', 1); return; } const d = player.dir(); mobs.shoot(player.eye().clone().addScaledVector(d, .4), d, it.dmg); audio?.swish(); if (GM.wear(G, 1)) say('Лук сломался', 1.6); ui.hot(G); G.seen.weapon = 1; return; }
  const spd = it ? it.spd : .45; if (!player.attack(spd)) return; audio?.swish(); pendingHit = { t: spd * .45, tool: it ? it.tool : null, dmg: it ? it.dmg : 5, reach: it ? it.reach : 2.0 }; }
function resolveHit(h) { const a = aim(), d = player.dir(); d.y = 0; d.normalize();
  // зверь в конусе перед игроком
  let tgt = null, bd = h.reach + .6; mobs.each(S.p.x, S.p.z, 5, m => { if (m.dead) return; const dx = m.x - S.p.x, dz = m.z - S.p.z, dist = Math.hypot(dx, dz) - m.r; if (dist > h.reach || (dx * d.x + dz * d.z) / Math.max(.1, Math.hypot(dx, dz)) < .55 || Math.abs(m.y - S.p.y) > 3) return; if (dist < bd) { bd = dist; tgt = m; } });
  if (tgt) { mobs.hurt(tgt, h.dmg * (.85 + Math.random() * .3), d); audio?.hit(); if (GM.wear(G, 1)) say('Инструмент сломался', 1.6); ui.hot(G); return; }
  if (!a) return;
  if (a.k === 'tree') { if (h.tool !== 'axe') { say(h.tool ? 'Деревья рубят топором' : 'Голыми руками ствол не взять. Нужен топор', 1.8); audio?.chop(false); return; } const t = a.tr; t.hp--; t.sway = .06; audio?.chop(true); GM.wear(G, 1);
    if (t.hp <= 0) { trees.cut(t); audio?.fall(); const n = t.v === 2 ? 2 : 3 + (t.s > 1 ? 1 : 0); gain('wood', n); gain('stick', 2); G.seen.wood = 1; saveNow(); } ui.hot(G); }
  else if (a.k === 'nat' && a.o.t === 'boulder') { if (h.tool !== 'pick') { say('Камень бьют киркой', 1.6); audio?.chop(false); return; } audio?.stone(); a.o.hp--; GM.wear(G, 1); gain('stone', 1); if (a.o.hp <= 0) { nature.take(a.o); a.o.hp = a.o.big ? 12 : 6; gain('stone', 4); } ui.hot(G); }
  else if (a.k === 'nat' && (a.o.t === 'grass' || a.o.t === 'bush')) interact(a);
  else if (a.k === 'build') audio?.chop(false); }
function placeGhost() { const s = GM.held(G), it = s && ITEMS[s.id]; if (!it || !it.place || mode !== 'play') { build.showGhost(null); return null; } const hit = groundHit(it.place === 'foundation' ? 9 : 7); if (!hit) { build.showGhost(null); return null; } const r = build.place(it.place, hit, S.yaw); if (r.ok && Math.hypot(r.p.x - S.p.x, r.p.z - S.p.z) < 1.2 && Math.abs(r.p.y - S.p.y) < 1.8 && !['foundation', 'floor', 'roof', 'stairs'].includes(r.p.t)) r.ok = false; build.showGhost(r); return r; }
const REFUND = id => RECIPES.find(r => r.o === id)?.need || {};
function dismantle(a) { if (!a || a.k !== 'build') return; const p = a.p; build.remove(p); const id = p.t; for (const [k, v] of Object.entries(REFUND(id))) { const n = Math.max(k === 'wood' ? 1 : 0, Math.floor(v / 2)); if (n) GM.add(G, k, n); } if (p.t === 'chest' && G.chests[p.id]) { for (const s of G.chests[p.id]) if (s) GM.add(G, s.id, s.n); delete G.chests[p.id]; } audio?.chop(false); ui.hot(G); saveNow(); }
// ---------- панели ----------
let chestOpen = null;
const lock = () => { if (!ui.touch && mode === 'play' && !ui.open && !paused) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch (e) { } } };
function openPanel(chest) { chestOpen = chest || null; ui.panel(G, chestOpen); document.exitPointerLock?.(); }
function closePanel() { ui.close(); chestOpen = null; lock(); }
const ui = makeUI({
  go(fresh) { if (ui.touch && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    if (mode === 'play' && !fresh) { paused = false; ui.menu(false); ui.hudOn(true); audio?.ctx.resume(); lock(); return; } if (!audio) { try { audio = makeAudio(); } catch (e) { console.warn(e); } } audio?.ctx.resume(); ui.menu(false); paused = false; ui.hudOn(true);
    if (fresh || !GM.load()) { mode = 'play'; fadeTo(() => { newGame(); ui.msg('Вы в долине. Лето внизу, снег наверху.\nСоберите палки, камни и траву', 4.5); }); } else { mode = 'play'; fadeTo(() => { resume(); ui.msg('С возвращением', 2); }); } lock(); },
  respawn() { const sp = G.spawn || [G.start[0], hAt(G.start[0], G.start[1]), G.start[1]]; G.hp = 60; G.food = Math.max(G.food, 50); G.water = Math.max(G.water, 50); G.warm = 80; G.stam = 100; S.dead = false; ui.dead(false); fadeTo(() => { player.place(sp[0], sp[2], S.yaw); S.p.y = Math.max(S.p.y, sp[1]); }); lock(); },
  select(i) { G.sel = i; ui.hot(G); },
  invClick(i) { const s = G.inv[i]; if (chestOpen) { if (!s) return; const st = ITEMS[s.id].tool ? 1 : ITEMS[s.id].st || 1; for (let k = 0; k < chestOpen.length && G.inv[i]; k++) { const c = chestOpen[k]; if (c && c.id === s.id && c.n < st) { const m = Math.min(st - c.n, s.n); c.n += m; s.n -= m; if (!s.n) G.inv[i] = null; } } if (G.inv[i]) { const e = chestOpen.indexOf(null); if (e >= 0) { chestOpen[e] = G.inv[i]; G.inv[i] = null; } } ui.panel(G, chestOpen); ui.hot(G); saveNow(); return; }
    if (s && ITEMS[s.id].eat) { GM.eat(G, i); audio?.eat(); } else if (i >= HOT) { const t = G.inv[G.sel]; G.inv[G.sel] = s; G.inv[i] = t; } else G.sel = i; ui.panel(G); ui.hot(G); },
  chestClick(i) { const c = chestOpen?.[i]; if (!c) return; const left = GM.add(G, c.id, c.n); if (left) c.n = left; else chestOpen[i] = null; if (c.d && !left) { const s = G.inv.find(q => q && q.id === c.id && q.d === ITEMS[c.id].dur); if (s) s.d = c.d; } ui.panel(G, chestOpen); ui.hot(G); saveNow(); },
  closePanel() { closePanel(); },
  setQ(q) { GFX.q = q; saveGfx(); }, qPending: () => GFX.q !== QL.id, setRes(r) { GFX.res = r; saveGfx(); scale = 1; }, applyQ() { if (GFX.q !== QL.id) { bootOk(); if (mode === 'play') saveNow(); location.reload(); } },
  craft(r) { const R = RECIPES[r]; if (GM.craft(G, R)) { audio?.craft(); const it = ITEMS[R.o]; if (it.tool === 'axe') G.seen.axe = 1; if (['spear', 'bow', 'bonesword', 'club'].includes(it.tool) || R.o === 'arrow') G.seen.weapon = 1; const k = G.inv.findIndex(s => s && s.id === R.o); if (k >= 0 && k < HOT && (it.tool || it.place)) G.sel = k; ui.panel(G, chestOpen); ui.hot(G); saveNow(); } } });
const tc = makeTouch({ I, look: (dx, dy) => { if (mode === 'play' && !paused && !ui.open && !S.dead) player.look(dx, dy); }, use: () => { if (mode === 'play' && !paused && !ui.open && !S.dead) useHeld(); },
  act: () => { if (!S.dead) { const a = aim(); if (a) interact(a); } }, del: () => dismantle(aim()), bag: () => { if (ui.open) closePanel(); else if (!S.dead) openPanel(); }, pause: () => pause(), wake: () => audio?.ctx.resume() });
const setTouch = v => { if (v === ui.touch) return; ui.setTouch(v); ui.hot(G); }; setTouch(isTouch());
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); else if (e.pointerType === 'mouse' && ui.touch && !isTouch()) setTouch(false); }, { capture: true });
let tcOn = null; const tcSync = () => { const v = ui.touch && mode === 'play' && !paused && !ui.open && !S.dead; if (v !== tcOn) { tcOn = v; tc.show(v); } if (v) tc.tick(); };
const fadeTo = f => { ui.fade(1); setTimeout(() => { f(); ui.fade(0); }, 380); };
ui.menu(true, !!GM.load()); if (GFX.recovered) setTimeout(() => ui.msg('Прошлый запуск не справился с графикой,\nпоэтому настройки снижены. Их можно вернуть в «Графике»', 7), 900);
// ---------- ввод ----------
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (KEY[e.code]) { I[KEY[e.code]] = 1; e.preventDefault(); } if (mode !== 'play') return;
  if (e.code === 'Tab' || e.code === 'KeyI' || e.code === 'KeyC') { e.preventDefault(); if (ui.open) closePanel(); else if (!S.dead) openPanel(); return; }
  if (e.code === 'Escape') { if (ui.open) { closePanel(); return; } pause(); return; }
  if (ui.open || S.dead || paused) return;
  if (e.code === 'Space') { if (!e.repeat) I.jump = 1; e.preventDefault(); }
  if (e.repeat) return; if (e.code === 'KeyE') interact(aim()); if (e.code === 'KeyX' || e.code === 'Delete') dismantle(aim()); if (e.code === 'KeyM') audio?.mute(muted = !muted);
  if (/^Digit[1-8]$/.test(e.code)) { G.sel = +e.code[5] - 1; ui.hot(G); } });
addEventListener('keyup', e => { if (KEY[e.code]) I[KEY[e.code]] = 0; }); addEventListener('blur', () => { for (const k of ['f', 'b', 'l', 'r', 'run']) I[k] = 0; });
canvas.addEventListener('mousedown', e => { if (mode !== 'play' || ui.open || paused || S.dead) return; if (document.pointerLockElement !== canvas) { lock(); return; } if (e.button === 0) useHeld(); else if (e.button === 2) { const a = aim(); if (a) interact(a); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas && mode === 'play' && !paused) player.look(e.movementX, e.movementY); });
addEventListener('wheel', e => { if (mode !== 'play' || ui.open) return; G.sel = (G.sel + (e.deltaY > 0 ? 1 : HOT - 1)) % HOT; ui.hot(G); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && mode === 'play' && !ui.open && !S.dead && !paused) pause(); });
function pause() { paused = true; saveNow(); ui.menu(true, true); ui.hudOn(false); audio?.ctx.suspend(); document.exitPointerLock?.(); }
// ---------- события мира ----------
Object.assign(world, { onStep: run => audio?.step(S.wade > .2 ? 'water' : S.onSnow > .5 ? 'snow' : build.floorAt(S.p.x, S.p.z, S.p.y + .1) > hAt(S.p.x, S.p.z) ? 'wood' : 'grass', run), onJump: () => audio?.jump(), onLand: k => audio?.land(Math.min(1, k / 10)),
  onFall: d => { G.hp -= d; S.hurt = 1; audio?.hurt(); }, onMobHit: () => {}, onMobDie: m => { G.kills++; audio?.die(); say(`${m.K.n} повержен. E — разделать`, 2); }, onMobAggro: m => { audio?.growl(m.k); if (m.k === 'wolf' && Math.random() < .3) audio?.howl(); },
  onMobAttack: (m, dmg) => { if (S.dead || mode !== 'play') return; G.hp -= dmg; S.hurt = 1; audio?.hurt(); hurtK = 1; } });
let hurtK = 0;
// ---------- облёт в меню ----------
const VIEWS = [[300, -3000, 60, 0, -8, 62], [470, -4400, 2.2, -20, -2, 62], [-40, -1500, 3, 180, -4, 60], [0, 600, 3, 0, -5, 60]];
const menuCam = dt => { menuT += dt; const k = Math.floor(menuT / 10) % VIEWS.length, q = (menuT % 10) / 10 - .5, v = VIEWS[k]; if (frame && Math.floor((menuT - dt) / 10) !== Math.floor(menuT / 10)) world.cut(); const yaw = (v[3] + q * 6) * Math.PI / 180, x = v[0] - Math.sin(yaw) * q * 8, z = v[1] - Math.cos(yaw) * q * 8; cam.position.set(x, Math.max(hAt(x, z), wAt(x, z)) + v[2], z); cam.rotation.set(v[4] * Math.PI / 180, yaw, 0, 'YXZ'); cam.fov = v[5]; };
// ---------- цикл ----------
let scale = 1, cap = 1.3, ema = 16, tA = 0, nF = 0, nS = 0, lastT = performance.now(), saveT = 0, envT = 0; const env = { alt: 0, river: 0, fire: 0, birds: 0 };
let playT = 0; function step(dt) { tcSync(); if (mode === 'play' && playT < 20 && (playT += dt) >= 20) bootOk(); /* игра проработала 20 с — настройки безопасны */ const live = mode === 'play' && !paused && !ui.open && !S.dead;
  if (mode === 'play' && !paused) { if (live) { const was = world.night(); G.tod = (G.tod + dt / CYCLE) % 1; if (G.tod < dt / CYCLE) G.dayN++; dn.update(G.tod); if (world.night() !== was) say(was ? 'Светает' : 'Темнеет. Ночью лешаки выходят из леса', 3); } player.update(dt, live); nature.setTime(G.t);
    const fire = build.fires.some(f => Math.hypot(f.x - S.p.x, f.z - S.p.z) < 4.5), held = GM.held(G), torch = held && held.id === 'torch';
    const cold = Math.max(S.onSnow > .45 ? .6 + .4 * S.onSnow : 0, Math.max(0, (S.p.y - 250) / 500)) * (build.floorAt(S.p.x, S.p.z, S.p.y + .1) > -1e8 && build.list.some(p => p.t === 'roof' && Math.abs(p.x - S.p.x) < 1.6 && Math.abs(p.z - S.p.z) < 1.6) ? .3 : 1);
    if (live && GM.tick(G, dt, { run: S.run && (I.f || I.b || I.l || I.r), swim: S.swim, cold, fire, torch, rest: false })) { S.dead = true; ui.dead(true, G.water <= 0 ? 'От жажды' : G.food <= 0 ? 'От голода' : G.warm <= 0 ? 'От холода' : 'В схватке'); document.exitPointerLock?.(); }
    if (pendingHit) { pendingHit.t -= dt; if (pendingHit.t <= 0) { resolveHit(pendingHit); pendingHit = null; } }
    for (const t of [trees.near(S.p.x, S.p.z, 4)]) if (t && t.sway) t.sway = Math.max(0, t.sway - dt * .25);
    mobs.update(dt, { x: S.p.x, y: S.p.y, z: S.p.z, dead: S.dead || !live }, live);
    if (live) { const a = aim(), s = GM.held(G), it = s && ITEMS[s.id]; let pr = null, sub = null;
      if (a) { if (a.k === 'nat') { const o = a.o; pr = o.t === 'bush' ? (nature.ripe(o) ? 'E — сорвать ягоды' : 'Куст без ягод') : o.t === 'boulder' ? 'Валун' : o.t === 'grass' ? 'E — нарвать волокна' : 'E — подобрать: ' + ITEMS[NAT[o.t][0]].n.toLowerCase(); if (o.t === 'boulder') sub = it && it.tool === 'pick' ? 'ЛКМ — колоть' : 'Нужна кирка'; }
        else if (a.k === 'tree') { pr = 'Ель'; sub = it && it.tool === 'axe' ? 'ЛКМ — рубить' : 'Нужен топор'; } else if (a.k === 'water') pr = 'E — напиться'; else if (a.k === 'mob') pr = a.m.dead ? (a.m.looted ? '' : 'E — разделать: ' + a.m.K.n.toLowerCase()) : a.m.K.n;
        else if (a.k === 'build') { const p = a.p; pr = ITEMS[p.t].n; sub = (p.t === 'door' ? 'E — открыть/закрыть · ' : p.t === 'chest' ? 'E — открыть · ' : p.t === 'bed' ? 'E — запомнить место · ' : p.t === 'campfire' ? 'E — пожарить мясо · ' : '') + 'X — разобрать'; } }
      if (it && it.place) { const r = placeGhost(); pr = (r ? (r.ok ? 'ЛКМ — поставить: ' : 'Сюда не встанет: ') : 'Наведите на землю: ') + it.n.toLowerCase(); sub = it.place === 'wall' || it.place === 'doorway' || it.place === 'window' ? 'Стены встают по краю клетки 3×3 м' : null; } else build.showGhost(null);
      if (it && it.eat && !pr) pr = 'ЛКМ — ' + (s.id === 'bandage' ? 'перевязать раны' : 'съесть: ' + it.n.toLowerCase());
      ui.prompt(pr, sub); player.hold(it ? (it.tool ? (it.tool === 'blade' ? 'blade' : it.tool) : 'block') : 'hands'); } else build.showGhost(null);
    hurtK = Math.max(0, hurtK - dt * 1.5); ui.hurt(Math.max(hurtK, G.hp < 30 ? (30 - G.hp) / 60 : 0)); ui.cold(G.warm < 40 ? (40 - G.warm) / 60 : 0); ui.bars(G, performance.now()); ui.hot(G);
    envT -= dt; if (envT < 0) { envT = .5; let rv = 0; for (let k = 0; k < 9; k++) { const a = k * .785, r = k ? 14 : 0, x = S.p.x + Math.cos(a) * r, z = S.p.z + Math.sin(a) * r, u = Math.min(4095, Math.max(0, ((x - WCX) / 11584 + .5) * 4096 | 0)), v = Math.min(4095, Math.max(0, ((z - WCZ) / 11584 + .5) * 4096 | 0)); rv = Math.max(rv, XM[(v * 4096 + u) * 4 + 1] / 255 * (k ? .6 : 1)); } env.river = Math.min(1, rv * 1.6); env.alt = Math.min(1, Math.max(0, (S.p.y + 650) / 1300)); env.fire = Math.max(0, ...build.fires.map(f => 1 - Math.hypot(f.x - S.p.x, f.z - S.p.z) / 12), 0); env.birds = (1 - S.onSnow) * (S.p.y < -300 ? 1 : .3); env.run = S.run;
      ui.info(`День ${G.dayN} · ${clock(G.tod)} · ${Math.round(1800 + S.p.y)} м · ${goal()}`); }
    audio?.update(dt, env); saveT += dt; if (saveT > 20 && live) { saveT = 0; saveNow(); } }
  else if (mode === 'menu') menuCam(dt); }
function loop(now) { requestAnimationFrame(loop); const raw = now - lastT; lastT = now; if (Q.has('shot')) return; const dt = Math.max(0, Math.min(.05, raw / 1000)); ema += (Math.min(raw, 100) - ema) * .04; tA += raw; nF++; if (raw > 19.5) nS++; if (tA > 1500) { const q = nS / nF; tA = nF = nS = 0; if (q > .35) { cap = Math.max(.6, scale - .04); scale = Math.max(.5, scale - .1); } else if (q < .08) { cap = Math.min(1.3, cap + .01); scale = Math.min(cap, scale + .04); } }
  const pr = GFX.res === 'auto' ? Math.min(devicePixelRatio, QL.pr) * scale : devicePixelRatio * GFX.res, k = Math.min(1, Math.sqrt(MAXPX / Math.max(1, innerWidth * innerHeight * pr * pr))), w = Math.max(320, Math.round(innerWidth * pr * k / 8) * 8), h = Math.max(180, Math.round(innerHeight * pr * k / 8) * 8); if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
  step(paused ? 0 : dt); const c = cutNext; cutNext = false; post.fin.uniforms.frost.value = 0;
  { const d = new THREE.Vector3(); cam.getWorldDirection(d); const sn = Math.max(snowAt(cam.position.x, cam.position.z), snowAt(cam.position.x + d.x * 150, cam.position.z + d.z * 150) * .8), sc = dn.cur?.scale ?? 1, tgt = (1.32 - .5 * sn) * Math.min(30, Math.max(1, Math.pow(1 / sc, .6))); post.fin.uniforms.ex.value += (tgt - post.fin.uniforms.ex.value) * Math.min(1, dt * 1.5); } renderFrame(w, h, paused ? 0 : dt, c || frame === 0); }
// ---------- отладка и проверки ----------
window.__game = () => ({ G, S, mode, mobs: mobs.list.length, trees: trees.total });
window.__step = (sec, o = {}) => { const dt = 1 / 60; for (let i = 0; i < sec * 60; i++) { if (o.keys) for (const [a, b, k] of o.keys) I[k] = i * dt >= a && i * dt < b ? 1 : 0; step(dt); } return JSON.stringify({ p: S.p.toArray().map(v => +v.toFixed(2)), hp: +G.hp.toFixed(1), food: +G.food.toFixed(1), swim: S.swim, mobs: mobs.list.length }); };
window.__start = fresh => { mode = 'play'; fresh ? newGame() : resume(); ui.menu(false); ui.hudOn(true); };
window.__shot = (x, z, eye, yaw, pitch, fov = 74, n = 24, w = 1280, h = 720) => { renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.fov = fov; cam.position.set(x, Math.max(hAt(x, z), wAt(x, z)) + eye, z); cam.rotation.set(pitch * Math.PI / 180, -yaw * Math.PI / 180, 0, 'YXZ'); post.reset(); for (let i = 0; i < n; i++) renderFrame(w, h, 1 / 60, i === 0); return JSON.stringify({ trees: trees.total, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }); };
window.__api = { G: () => G, S, I, aim, useHeld, interact, build, trees, nature, mobs, GM, player, step, saveNow, newGame, resume, renderFrame };
requestAnimationFrame(loop);
window.__ready = true; { const l = document.getElementById('ld'); l.style.opacity = 0; setTimeout(() => l.remove(), 700); }
