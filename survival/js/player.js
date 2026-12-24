// Игрок от первого лица: ходьба, бег, прыжок, плавание, столкновения с лесом, камнями и постройками; руки с инструментом
import * as THREE from 'three';
import { WX0, WX1, WZ0, WZ1 } from './common.js?v=64290685';
import { hAt, gAt, wAt, snowAt } from './terrain.js?v=64290685';
import { Builder, M, T, pool, propMat } from './mesh.js?v=64290685';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const EYE = 1.62, RAD = .34;

// ---- руки: рукав, кисть и то, что в руке. Начало координат — кисть, рукоять вверх по y, предплечье к камере (+z)
const SLEEVE = [.10, .16, .22], SKIN = [.62, .42, .32], BARK = [.95, .82, .66], STONE = [.55, .54, .52];
function arm(B) { B.tube([[0, -.04, .55], [0, -.03, .3], [0, -.02, .08]], [.075, .066, .055], SLEEVE, [M.FAB, .9, 0, 0], 10); B.box(.085, .1, .11, 0, 0, 0, SKIN, [M.PAINT, .6, 0, 0], { b: .03 }); B.box(.03, .06, .09, -.05, .02, -.01, SKIN, [M.PAINT, .6, 0, 0], { b: .012 }); return B; }
function held(kind) { const B = arm(new Builder()), WD = [M.WOOD, .8, 0, 0], RK = [M.ROCK, .85, 0, 0], tie = (y) => B.cyl(.03, .03, .05, 0, y, 0, [.55, .48, .3], [M.FAB, .9, 0, 0], 8);
  if (kind === 'axe' || kind === 'pick') { B.cyl(.022, .02, .62, 0, -.12, 0, BARK, WD, 8); tie(.38); if (kind === 'axe') { B.box(.05, .09, .16, 0, .42, -.07, STONE, RK, { b: .02 }); B.box(.03, .14, .05, 0, .42, -.16, STONE, RK, { b: .01 }); } else { B.push(T(0, .44, 0, 0, 0, 0)); B.tube([[0, -.02, .16], [0, .03, 0], [0, -.02, -.16]], [.02, .035, .012], STONE, RK, 6); B.pop(); } }
  else if (kind === 'spear') { B.cyl(.018, .016, 1.6, 0, -.55, 0, BARK, WD, 8); tie(.98); B.cyl(.028, 0, .2, 0, 1.03, 0, STONE, RK, 5); }
  else if (kind === 'club') { B.cyl(.025, .06, .7, 0, -.12, 0, BARK, WD, 9); for (let k = 0; k < 5; k++) B.box(.03, .05, .03, Math.cos(k) * .055, .3 + k * .05, Math.sin(k) * .055, STONE, RK, { b: .01 }); }
  else if (kind === 'blade') { B.cyl(.022, .02, .18, 0, -.05, 0, [.4, .3, .22], [M.FUR, .9, 0, 0], 8); B.box(.05, .5, .012, 0, .38, -.01, [.9, .87, .78], [M.PAINT, .45, 0, 0], { b: .005 }); }
  else if (kind === 'bow') { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8 - .5; pts.push([0, t * 1.1, -.12 + t * t * .45]); } B.tube(pts, .016, BARK, WD, 6); B.tube([[0, -.55, -.01], [0, .55, -.01]], .003, [.9, .88, .8], [M.FAB, .9, 0, 0], 4, false); }
  else if (kind === 'torch') { B.cyl(.022, .02, .55, 0, -.15, 0, BARK, WD, 8); B.cyl(.045, .04, .1, 0, .36, 0, [.3, .22, .12], [M.FUR, .9, 0, 0], 8); B.cyl(.05, 0, .2, 0, .44, 0, [1, .5, .15], [M.GLOW, 1, 0, 0], 6); }
  else if (kind === 'block') B.box(.12, .12, .12, 0, .07, -.03, [.7, .62, .5], [M.WOOD, .8, 0, 0], { b: .02 });
  return B; }
const HELD = ['hands', 'axe', 'pick', 'spear', 'club', 'blade', 'bow', 'torch', 'block'];

export function makePlayer(scene, sh, W) {
  const S = { p: V(0, 0, 0), v: V(), yaw: 0, pitch: 0, ground: true, swim: false, wade: 0, run: false, bob: 0, step: 0, swing: 0, swingK: 0, fallV: 0, hurt: 0, onSnow: 0, surf: 'grass' };
  const I = { f: 0, b: 0, l: 0, r: 0, jump: 0, run: 0, dx: 0, dy: 0 };
  const pm = propMat(scene, sh, { hand: 1 }), hands = {}; for (const k of HELD) { hands[k] = pool(scene, sh, held(k), 1, pm, false); hands[k].mesh.renderOrder = -5; }
  const cam = W.cam, E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), Mx = new THREE.Matrix4(), M2 = new THREE.Matrix4(), eye = V(), tmp = V();
  let show = 'hands', camY = 0;
  const place = (x, z, yaw = 0) => { S.p.set(x, Math.max(hAt(x, z), W.build.floorAt(x, z, 1e9)), z); S.v.set(0, 0, 0); S.yaw = yaw; S.pitch = 0; camY = S.p.y; W.cut?.(); };
  const ground = (x, z, y) => Math.max(hAt(x, z), W.build.floorAt(x, z, y + .65));
  // выталкивание из круга и коробок
  const push = (cx, cz, r) => { const dx = S.p.x - cx, dz = S.p.z - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { S.p.x = cx + dx / d * r; S.p.z = cz + dz / d * r; const n = [dx / d, dz / d], vn = S.v.x * n[0] + S.v.z * n[1]; if (vn < 0) { S.v.x -= vn * n[0]; S.v.z -= vn * n[1]; } } };
  const collide = () => { const p = S.p;
    W.trees.each(p.x, p.z, 3, t => push(t.x, t.z, t.r + RAD));
    W.nature.solids(p.x, p.z, 3, o => { if (p.y < o.y + o.r * 1.4) push(o.x, o.z, o.r * .9 + RAD); });
    W.trees.stumps(p.x, p.z, 2, s => { if (p.y < s.y + .3) push(s.x, s.z, .3 + RAD); });
    W.mobs?.each(p.x, p.z, 3, m => { if (!m.dead) push(m.x, m.z, m.r + RAD); });
    W.build.near(p.x, p.z, 1, (b) => { const top = b[1] + b[4], bot = b[1] - b[4]; if (p.y + .62 > top || p.y + 1.75 < bot) return; const c = Math.cos(b[6]), s = Math.sin(b[6]), dx = p.x - b[0], dz = p.z - b[2], lx = c * dx - s * dz, lz = s * dx + c * dz, qx = clamp(lx, -b[3], b[3]), qz = clamp(lz, -b[5], b[5]), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      let nx, nz, pen; if (d > 1e-5) { if (d >= RAD) return; nx = ex / d; nz = ez / d; pen = RAD - d; } else { const ax = b[3] - Math.abs(lx), az = b[5] - Math.abs(lz); if (ax < az) { nx = Math.sign(lx) || 1; nz = 0; pen = ax + RAD; } else { nx = 0; nz = Math.sign(lz) || 1; pen = az + RAD; } }
      const wx = c * nx + s * nz, wz = -s * nx + c * nz; p.x += wx * pen; p.z += wz * pen; const vn = S.v.x * wx + S.v.z * wz; if (vn < 0) { S.v.x -= vn * wx; S.v.z -= vn * wz; } });
    p.x = clamp(p.x, WX0 + 90, WX1 - 90); p.z = clamp(p.z, WZ0 + 90, WZ1 - 90); };
  function move(dt) { const p = S.p, v = S.v, fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
    let ix = (I.f - I.b), iz = (I.r - I.l); const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const wl = wAt(p.x, p.z), depth = wl - p.y; S.wade = clamp(depth / 1.1, 0, 1); S.swim = depth > 1.25; const tired = W.stats().stam < 2;
    S.run = I.run && il > 0 && !S.swim && !tired && I.f;
    const sp = S.swim ? 2.3 : (S.run ? 6.8 : 4.1) * (1 - .45 * S.wade) * (W.stats().hp < 25 ? .8 : 1);
    const wx = (fx * ix + rx * iz) * sp, wz = (fz * ix + rz * iz) * sp;
    const g = gAt(p.x, p.z, .6), sl = Math.hypot(g[0], g[1]), gy0 = ground(p.x, p.z, p.y), onT = gy0 === hAt(p.x, p.z);
    if (S.swim) { v.x = damp(v.x, wx, 3, dt); v.z = damp(v.z, wz, 3, dt); const ty = wl - 1.38 + Math.sin(W.time() * 1.7) * .04; v.y = damp(v.y, (ty - p.y) * 3 + (I.jump ? 1.5 : 0), 4, dt); }
    else if (S.ground) { const k = il > 0 ? 14 : 10; v.x = damp(v.x, wx, k, dt); v.z = damp(v.z, wz, k, dt);
      if (onT && sl > .95) { const s = Math.min(9, (sl - .95) * 22); v.x -= g[0] / sl * s * dt * 6; v.z -= g[1] / sl * s * dt * 6; const up = v.x * g[0] + v.z * g[1]; if (up > 0) { v.x -= g[0] / sl * up / sl; v.z -= g[1] / sl * up / sl; } }
      if (I.jump && !tired) { v.y = 6.2; S.ground = false; W.onJump?.(); } else v.y = 0; }
    else { v.x = damp(v.x, wx, 1.5, dt); v.z = damp(v.z, wz, 1.5, dt); v.y -= 19 * dt; }
    I.jump = 0;
    const oy = p.y; p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt; collide();
    const gy = ground(p.x, p.z, oy);
    if (S.swim) { if (p.y < gy) p.y = gy; S.ground = p.y <= gy + .02; }
    else if (S.ground) { if (gy < p.y - .6) { S.ground = false; } else { p.y = gy; } }
    else if (p.y <= gy) { const hit = -v.y; p.y = gy; S.ground = true; if (hit > 11.5 && S.wade < .4) W.onFall?.((hit - 11.5) * 7); else if (hit > 4) W.onLand?.(hit); v.y = 0; }
    const hs = Math.hypot(v.x, v.z); if (S.ground && !S.swim && hs > .5) { S.step += hs * dt; if (S.step > (S.run ? 2.2 : 1.7)) { S.step = 0; W.onStep?.(S.run); } }
    S.bob += hs * dt * (S.ground ? 1 : 0); S.onSnow = snowAt(p.x, p.z);
  }
  const api = { S, I, place,
    look(dx, dy) { S.yaw -= dx * .0024; S.pitch = clamp(S.pitch - dy * .0022, -1.45, 1.4); },
    attack(k = 1) { if (S.swing > 0) return false; S.swing = 1; S.swingK = k; return true; },
    hold(kind) { show = HELD.includes(kind) ? kind : 'block'; },
    eye: () => eye, dir: () => V(-Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch)),
    update(dt, live) {
      if (live) { const st = Math.max(1, Math.ceil(dt / .012)); for (let i = 0; i < st; i++) move(dt / st); }
      // камера: сглаженный подъём по ступенькам, покачивание при шаге
      camY = Math.abs(camY - S.p.y) > 1.2 ? S.p.y : damp(camY, S.p.y, 18, dt);
      const hs = Math.hypot(S.v.x, S.v.z), bob = S.ground && !S.swim ? Math.sin(S.bob * (S.run ? 1.9 : 2.3)) * .035 * Math.min(1, hs / 4) : 0;
      eye.set(S.p.x, (S.swim ? S.p.y : camY) + EYE + bob, S.p.z); cam.position.copy(eye); const hurt = S.hurt > 0 ? Math.sin(S.hurt * 40) * S.hurt * .04 : 0; S.hurt = Math.max(0, S.hurt - dt * 2);
      cam.rotation.set(S.pitch + hurt, S.yaw, Math.sin(S.bob * 1.15) * .004 * Math.min(1, hs / 4), 'YXZ'); cam.fov = damp(cam.fov, S.run ? 80 : 74, 5, dt);
      // руки: удар — замах и выпад
      if (S.swing > 0) S.swing = Math.max(0, S.swing - dt / (S.swingK || .5)); const sw = S.swing, a = sw > .55 ? (1 - sw) / .45 : sw / .55, hit = show === 'bow' ? 0 : (sw > .55 ? -.7 * a : -.7 + 1.9 * (1 - a) * (sw > 0 ? 1 : 0));
      const ph = sw > 0 ? (sw > .55 ? .9 * (1 - sw) / .45 : .9 * sw / .55 - .2) : 0, walk = Math.sin(S.bob * 2.3) * .012 * Math.min(1, hs / 4);
      E.set(S.pitch, S.yaw, 0); Q.setFromEuler(E); Mx.compose(V(), Q, V(1, 1, 1));
      const bowA = show === 'bow' ? 1 : 0; E.set(-.25 + ph * 1.2 - (sw > 0 ? 0 : 0) + bowA * .2, .08 - ph * .5 - bowA * .3, -.22 - ph * .6 + bowA * 1.2); M2.compose(V(.27 - bowA * .12 + walk, -.33 + walk * .6 + (sw > 0 ? -ph * .05 : 0), -.42 - (sw > 0 ? ph * .08 : 0)), new THREE.Quaternion().setFromEuler(E), V(1, 1, 1)); Mx.multiply(M2);
      pm.uPM.value.copy(pm.uM.value); pm.uM.value.copy(Mx); for (const k of HELD) { if (k === show && live !== false && W.firstPerson()) hands[k].put(eye.x, eye.y, eye.z, 0); hands[k].flush(); } } };
  return api;
}
