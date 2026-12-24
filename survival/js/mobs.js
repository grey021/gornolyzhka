// Звери и чудища: волки в лесу, кабаны на лугах, лешаки в горном ельнике. Простые состояния: бродит, гонится, бьёт, бежит
import * as THREE from 'three';
import { rng, ss, lerp } from './common.js?v=621d3891';
import { hAt, gAt, wAt, forestAt, snowAt, inWorld } from './terrain.js?v=621d3891';
import { Builder, M, T, pool, propMat } from './mesh.js?v=621d3891';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ang = a => Math.atan2(Math.sin(a), Math.cos(a));
export const KINDS = {
  wolf: { n: 'Волк', hp: 45, walk: 2.4, run: 8.2, aggro: 26, dmg: 11, reach: 1.9, r: .5, cd: 1.1, h: .8, legs: [[.17, -.42], [-.17, -.42], [.17, .38], [-.17, .38]], hip: .62, leg: .6, drop: { meat: 2, hide: 1, bone: 1 }, fear: 9 },
  boar: { n: 'Кабан', hp: 70, walk: 1.6, run: 7.0, aggro: 0, dmg: 15, reach: 1.7, r: .6, cd: 1.3, h: .75, legs: [[.2, -.4], [-.2, -.4], [.2, .42], [-.2, .42]], hip: .5, leg: .48, drop: { meat: 3, hide: 1 }, fear: 6 },
  leshak: { n: 'Лешак', hp: 170, walk: 1.5, run: 4.6, aggro: 36, dmg: 26, reach: 2.6, r: .8, cd: 1.7, h: 2.6, legs: [[.32, 0], [-.32, 0]], hip: 1.25, leg: 1.25, arms: [[.62, 0], [-.62, 0]], sh: 2.15, arm: 1.3, drop: { wood: 5, bone: 2, stick: 4 }, fear: 0 },
};
const FUR = (c) => [c, [M.FUR, .9, 0, 0]];
// формы; вперёд — к -z. Ноги строятся вдоль -y от бедра, качаются вокруг z (вперёд = +x)
function wolfBody(dead) { const B = new Builder(), [c, m] = FUR([.30, .29, .27]), dk = [.13, .12, .11];
  B.tube([[0, .64, .5], [0, .68, .1], [0, .7, -.3], [0, .74, -.52]], [.15, .2, .21, .17], c, m, 10); B.tube([[0, .78, -.55], [0, .82, -.75], [0, .74, -.98]], [.14, .12, .05], c, m, 10);
  for (const s of [-1, 1]) { B.cyl(.045, 0, .12, s * .07, .88, -.68, c, m, 5); B.box(.03, .03, .02, s * .06, .82, -.86, [1.2, .9, .2], [M.GLOW, 1, 0, 0]); }
  B.tube([[0, .7, .52], [0, .6, .75], [0, .48, .9]], [.07, .07, .03], dk, m, 6); B.box(.04, .04, .04, 0, .74, -1.0, [.02, .02, .02], [M.PAINT, .3, 0, 0]);
  if (dead) for (const [x, z] of KINDS.wolf.legs) B.tube([[x, .62, z], [x * 1.4, .3, z], [x * 1.6, .02, z + .05]], [.055, .04, .03], dk, m, 6); return B; }
function boarBody(dead) { const B = new Builder(), [c, m] = FUR([.24, .17, .11]);
  B.surf((u, v) => { const th = u * 6.2832, ph = v * Math.PI, x = Math.sin(ph) * Math.cos(th), y = Math.sin(ph) * Math.sin(th), z = Math.cos(ph); return new THREE.Vector3(x * .32, .58 + y * .3 + (y > .6 ? .06 * (1 - Math.abs(z)) : 0), z * .62); }, 14, 9, c, m, [0, .58, 0]);
  B.tube([[0, .62, -.5], [0, .55, -.78], [0, .45, -.92]], [.22, .16, .08], c, m, 10); B.cyl(.07, .07, .05, 0, .45, -.95, [.5, .35, .32], [M.PAINT, .6, 0, 0], 8);
  for (const s of [-1, 1]) { B.tube([[s * .1, .42, -.85], [s * .16, .5, -.88], [s * .17, .58, -.82]], [.022, .016, .006], [.9, .88, .8], [M.PAINT, .4, 0, 0], 5); B.box(.025, .025, .02, s * .1, .62, -.76, [.05, .03, .02], [M.PAINT, .3, 0, 0]); }
  if (dead) for (const [x, z] of KINDS.boar.legs) B.cyl(.06, .05, .45, x * 1.3, .02, z, [.15, .1, .07], m, 6); return B; }
function leshakBody(dead) { const B = new Builder(), W = [M.WOOD, .85, 0, 0], BK = [.6, .52, .42], ML = [.16, .26, .08];
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; B.tube([[Math.cos(a) * .2, 1.2, Math.sin(a) * .15], [Math.cos(a + .6) * .26, 1.7, Math.sin(a + .6) * .2], [Math.cos(a + 1.2) * .2, 2.2, Math.sin(a + 1.2) * .16]], [.11, .12, .09], BK, W, 7); }
  B.tube([[0, 2.15, 0], [0, 2.45, -.05], [0, 2.7, .02]], [.2, .22, .14], BK, W, 9); for (const s of [-1, 1]) { B.box(.06, .04, .03, s * .09, 2.5, -.19, [1.4, 1.1, .3], [M.GLOW, 1, 0, 0]); B.tube([[s * .12, 2.62, 0], [s * .35, 2.95, .05], [s * .4, 3.2, -.1]], [.04, .03, .01], BK, W, 5); B.tube([[s * .3, 3.0, .03], [s * .55, 3.05, .12]], [.02, .01], BK, W, 4); }
  for (let k = 0; k < 6; k++) { const a = k * 1.1; B.surf((u, v) => { const th = u * 6.2832, ph = v * Math.PI; return new THREE.Vector3(Math.cos(a) * .2 + Math.sin(ph) * Math.cos(th) * .14, 1.45 + k * .14 + Math.cos(ph) * .07, Math.sin(a) * .18 + Math.sin(ph) * Math.sin(th) * .14); }, 6, 4, ML, [M.LEAF, .9, 0, 0], [Math.cos(a) * .2, 1.45 + k * .14, Math.sin(a) * .18]); }
  if (dead) { for (const [x] of KINDS.leshak.legs) B.tube([[x, 1.25, 0], [x * 1.2, .6, .05], [x * 1.3, 0, .1]], [.1, .09, .07], BK, W, 6); for (const [x] of KINDS.leshak.arms) B.tube([[x, 2.15, 0], [x * 1.4, 1.5, -.1], [x * 1.5, .9, -.2]], [.08, .06, .03], BK, W, 6); } return B; }
const legShape = (L, r, c, m, claw) => { const B = new Builder(); B.tube([[0, 0, 0], [.04, -L * .5, 0], [-.02, -L + .04, 0]], [r, r * .8, r * .7], c, m, 7); B.box(r * 2.2, .05, r * 1.6, .03, -L + .02, 0, claw || c, m, { b: .02 }); return B; };
const armShape = () => { const B = new Builder(), W = [M.WOOD, .85, 0, 0], BK = [.6, .52, .42]; B.tube([[0, 0, 0], [.05, -.6, 0], [.18, -1.2, 0], [.3, -1.42, .06]], [.09, .075, .05, .02], BK, W, 7); B.tube([[.16, -1.18, 0], [.32, -1.3, -.08]], [.03, .01], BK, W, 4); B.tube([[.15, -1.2, 0], [.1, -1.45, .05]], [.03, .01], BK, W, 4); return B; };

export function makeMobs(scene, sh, W) {
  const pm = propMat(scene, sh), P = {
    wolf: pool(scene, sh, wolfBody(0), 24, pm), wolfD: pool(scene, sh, wolfBody(1), 24, pm), wolfL: pool(scene, sh, legShape(.6, .05, [.24, .23, .21], [M.FUR, .9, 0, 0]), 96, pm),
    boar: pool(scene, sh, boarBody(0), 16, pm), boarD: pool(scene, sh, boarBody(1), 16, pm), boarL: pool(scene, sh, legShape(.48, .06, [.18, .12, .08], [M.FUR, .9, 0, 0], [.1, .08, .06]), 64, pm),
    leshak: pool(scene, sh, leshakBody(0), 8, pm), leshakD: pool(scene, sh, leshakBody(1), 8, pm), leshakL: pool(scene, sh, legShape(1.25, .1, [.6, .52, .42], [M.WOOD, .85, 0, 0]), 16, pm), leshakA: pool(scene, sh, armShape(), 16, pm),
    arrow: pool(scene, sh, (() => { const B = new Builder(); B.cyl(.008, .008, .75, 0, 0, 0, [.95, .82, .66], [M.WOOD, .8, 0, 0], 5); B.cyl(.02, 0, .07, 0, .75, 0, [.5, .5, .5], [M.ROCK, .8, 0, 0], 4); B.box(.002, .1, .04, 0, .05, 0, [.85, .85, .8], [M.FAB, .9, 0, 0]); return B; })(), 64, pm, false) };
  const list = [], arrows = [], R = rng(1234); let spawnT = 0, uid = 1;
  const each = (x, z, r, f) => { for (const m of list) if (Math.abs(m.x - x) < r && Math.abs(m.z - z) < r) f(m); };
  const spawn = (k, x, z) => { const K = KINDS[k]; const m = { id: uid++, k, K, x, z, y: hAt(x, z), yaw: R() * 6.28, hp: K.hp, st: 'idle', t: 0, cd: 0, ph: R() * 6, sp: 0, tx: x, tz: z, r: K.r, dead: 0, looted: false, alarm: 0 }; list.push(m); return m; };
  const walkable = (x, z) => inWorld(x, z, 120) && wAt(x, z) < hAt(x, z) + .35 && Math.hypot(...gAt(x, z, 1)) < 1.0;
  const fireNear = (x, z, r) => W.build.fires.some(f => Math.hypot(f.x - x, f.z - z) < r);
  function trySpawn(px, pz) { const near = list.filter(m => !m.dead && Math.hypot(m.x - px, m.z - pz) < 260); const cnt = k => near.filter(m => m.k === k).length;
    for (let tries = 0; tries < 6; tries++) { const a = R() * 6.283, d = 110 + 110 * R(), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (!walkable(x, z)) continue; const fo = forestAt(x, z), sn = snowAt(x, z), h = hAt(x, z), safe = W.safe(x, z);
      const night = W.night?.() || 0; if ((fo > .55 && h > -620 || night && fo > .3) && sn < .6 && cnt('leshak') < (night ? 2 : 1) && !safe && R() < (night ? .5 : .25)) { spawn('leshak', x, z); return; }
      if (fo > .35 && sn < .8 && cnt('wolf') < 4 && !safe) { const n = 1 + (R() * 3 | 0); for (let i = 0; i < n; i++) spawn('wolf', x + R() * 6 - 3, z + R() * 6 - 3); return; }
      if (fo < .4 && sn < .3 && cnt('boar') < 2) { spawn('boar', x, z); return; } } }
  function steer(m, tx, tz, speed, dt) { let want = Math.atan2(-(tx - m.x), -(tz - m.z)); for (const off of [0, .6, -.6, 1.2, -1.2, 2.2, -2.2]) { const a = want + off, nx = m.x - Math.sin(a) * 1.5, nz = m.z - Math.cos(a) * 1.5; if (walkable(nx, nz)) { want = a; break; } }
    m.yaw += clamp(ang(want - m.yaw), -4 * dt, 4 * dt); m.sp = lerp(m.sp, speed, 1 - Math.exp(-4 * dt)); const nx = m.x - Math.sin(m.yaw) * m.sp * dt, nz = m.z - Math.cos(m.yaw) * m.sp * dt; if (walkable(nx, nz)) { m.x = nx; m.z = nz; } else m.sp *= .5;
    W.trees.each(m.x, m.z, 2, t => { const dx = m.x - t.x, dz = m.z - t.z, d = Math.hypot(dx, dz), r = t.r + m.r; if (d < r && d > 1e-4) { m.x = t.x + dx / d * r; m.z = t.z + dz / d * r; } });
    W.build.near(m.x, m.z, 2, (b, p) => { const c = Math.cos(b[6]), s = Math.sin(b[6]), dx = m.x - b[0], dz = m.z - b[2], lx = c * dx - s * dz, lz = s * dx + c * dz; if (Math.abs(lx) < b[3] + m.r && Math.abs(lz) < b[5] + m.r && m.y + .3 < b[1] + b[4]) { const ex = b[3] + m.r - Math.abs(lx), ez = b[5] + m.r - Math.abs(lz); let nx = 0, nz = 0; if (ex < ez) nx = Math.sign(lx) * ex; else nz = Math.sign(lz) * ez; m.x += c * nx + s * nz; m.z += -s * nx + c * nz; m.sp *= .6; if (p.t === 'stakes') hurt(m, 8 * dt, null, true); } });
    m.y = hAt(m.x, m.z); }
  function hurt(m, d, dir, quiet) { if (m.dead) return; m.hp -= d; m.alarm = 12; if (!quiet) W.onMobHit?.(m, d); if (dir) { m.x += dir.x * .35; m.z += dir.z * .35; } if (m.hp <= 0) { m.dead = 1; m.st = 'dead'; m.t = 0; W.onMobDie?.(m); } else if (m.k !== 'leshak' && m.hp < m.K.hp * .3) { m.st = 'flee'; m.t = 6; } else m.st = 'chase'; }
  const api = { list, each, hurt, arrows,
    shoot(o, d, dmg) { arrows.push({ p: o.clone(), v: d.clone().multiplyScalar(48), life: 25, dmg, stuck: 0 }); },
    load(l) { list.length = 0; },
    update(dt, pl, live) { const px = pl.x, pz = pl.z;
      if (live) { spawnT -= dt; if (spawnT <= 0) { spawnT = 4; trySpawn(px, pz); } }
      for (let i = list.length - 1; i >= 0; i--) { const m = list[i], K = m.K, d = Math.hypot(m.x - px, m.z - pz); if (d > 340 || m.dead && (m.t > 150 || m.looted && m.t > 4)) { list.splice(i, 1); continue; } if (!live) continue;
        m.t += dt; m.cd -= dt; m.alarm -= dt;
        if (m.dead) continue;
        const fire = K.fear && fireNear(m.x, m.z, K.fear);
        if (m.st === 'idle' || m.st === 'wander') { if (m.t > 3 + 4 * (m.ph % 1)) { m.t = 0; const a = R() * 6.28; m.tx = m.x + Math.cos(a) * 18; m.tz = m.z + Math.sin(a) * 18; m.st = R() < .6 ? 'wander' : 'idle'; } if (m.st === 'wander') steer(m, m.tx, m.tz, K.walk, dt); else m.sp *= Math.exp(-4 * dt);
          const ag = K.aggro * (W.night?.() ? 1.4 : 1); if ((ag && d < ag || m.k === 'boar' && d < 5) && !fire && !pl.dead) { m.st = 'chase'; W.onMobAggro?.(m); } }
        else if (m.st === 'chase') { if (pl.dead || d > K.aggro * 2.2 + 20 && m.alarm < 0 || fire) { m.st = fire ? 'flee' : 'idle'; m.t = fire ? 4 : 0; continue; } if (d > K.reach * .85) steer(m, px, pz, K.run, dt); else { m.sp *= Math.exp(-8 * dt); m.yaw += clamp(ang(Math.atan2(-(px - m.x), -(pz - m.z)) - m.yaw), -5 * dt, 5 * dt); }
          if (d < K.reach && m.cd <= 0 && Math.abs(pl.y - m.y) < 2.5) { m.cd = K.cd; m.bite = .35; W.onMobAttack?.(m, K.dmg); } }
        else if (m.st === 'flee') { m.t -= dt * 2; steer(m, m.x + (m.x - px), m.z + (m.z - pz), K.run, dt); if (m.t <= 0 && !fire) m.st = 'idle'; }
        m.bite = Math.max(0, (m.bite || 0) - dt); m.ph += m.sp * dt * (m.k === 'leshak' ? .9 : 1.7); }
      // стрелы
      for (let i = arrows.length - 1; i >= 0; i--) { const a = arrows[i]; a.life -= dt; if (a.life <= 0) { arrows.splice(i, 1); continue; } if (a.stuck) continue; const st = 4; for (let k = 0; k < st && !a.stuck; k++) { a.v.y -= 9.8 * dt / st; a.p.addScaledVector(a.v, dt / st); if (a.p.y < hAt(a.p.x, a.p.z)) { a.stuck = 1; a.life = Math.min(a.life, 20); break; } for (const m of list) { if (m.dead) continue; const dy = a.p.y - (m.y + m.K.h * .55); if (Math.hypot(a.p.x - m.x, a.p.z - m.z) < m.r + .25 && Math.abs(dy) < m.K.h * .6) { hurt(m, a.dmg, a.v.clone().setY(0).normalize()); a.life = 0; a.stuck = 1; break; } } } }
    },
    draw() { for (const m of list) { const K = m.K, x = m.x, y = m.y, z = m.z, c = Math.cos(m.yaw), s = Math.sin(m.yaw), sw = Math.sin(m.ph * 2) * Math.min(1, m.sp / (K.walk * 1.2)) * .55, bite = m.bite ? Math.sin(m.bite / .35 * Math.PI) * .25 : 0;
        if (m.dead) { P[m.k + 'D'].put(x, y + (m.k === 'leshak' ? .3 : .15), z, m.yaw, Math.min(1, m.t * 2.5) * 1.45); continue; }
        P[m.k].put(x, y + Math.abs(sw) * .04 * (m.k === 'leshak' ? 0 : 1), z, m.yaw, bite * .3);
        const at = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
        K.legs.forEach(([lx, lz], i) => { const [wx, wz] = at(lx, lz), ph = (i === 0 || i === 3 || K.legs.length === 2 && i === 1) ? 1 : -1; P[m.k + 'L'].put(wx, y + K.hip, wz, m.yaw + Math.PI / 2, sw * ph * (K.legs.length === 2 ? -1 : 1)); });
        if (K.arms) K.arms.forEach(([lx, lz], i) => { const [wx, wz] = at(lx, lz); P.leshakA.put(wx, y + K.sh, wz, m.yaw + Math.PI / 2, (i ? 1 : -1) * sw * .6 + bite * 3); }); }
      for (const a of arrows) { const v = a.v, l = v.length() || 1; P.arrow.put(a.p.x - v.x / l * .6, a.p.y - v.y / l * .6, a.p.z - v.z / l * .6, Math.atan2(v.z, -v.x), Math.acos(clamp(v.y / l, -1, 1))); }
      for (const k in P) P[k].flush(); } };
  return api;
}
