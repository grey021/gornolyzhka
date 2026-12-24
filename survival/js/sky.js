// Небо: Рэлей + Ми + озон, одиночное рассеяние (из горнолыжки). Без three, чтобы считать и в фоновом потоке
const lerp = (a, b, t) => a + (b - a) * t;
export function computeSky(sx, sy, sz, scale = 1) {
  const W = 256, H = 128, R = 6360e3, T = 6460e3, h0 = R + 2300, bR = [5.802e-6, 13.558e-6, 33.1e-6], bM = 2.2e-6, bMe = 2.5e-6, bO = [.65e-6, 1.881e-6, .085e-6], g = .78, s = { x: sx, y: sy, z: sz };
  const top = (r, mu) => { const d = r * r * (mu * mu - 1) + T * T; return Math.max(0, -r * mu + Math.sqrt(d)); };
  const od = (r, mu, n, L) => { let a = 0, b = 0, c = 0; const dt = L / n; for (let i = 0; i < n; i++) { const t = (i + .5) * dt, rr = Math.sqrt(r * r + t * t + 2 * r * mu * t), h = Math.max(0, rr - R); a += Math.exp(-h / 8000) * dt; b += Math.exp(-h / 1200) * dt; c += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; } return [a, b, c]; };
  const tr = o => [0, 1, 2].map(k => Math.exp(-(bR[k] * o[0] + bMe * o[1] + bO[k] * o[2])));
  const E = 20, data = new Float32Array(W * H * 4);
  const sunT = tr(od(h0, s.y, 24, top(h0, s.y)));
  const at = (dx, dy, dz) => { const mu = Math.max(dy, .0), L = Math.min(top(h0, mu), 400e3), n = 20, mus = dx * s.x + dy * s.y + dz * s.z, pR = 3 / (16 * Math.PI) * (1 + mus * mus), pM = 3 / (8 * Math.PI) * (1 - g * g) * (1 + mus * mus) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mus, 1.5)); let oa = 0, ob = 0, oc = 0; const c = [0, 0, 0]; let t0 = 0;
    for (let i = 0; i < n; i++) { const t1 = L * ((i + 1) / n) ** 2, dt = t1 - t0, t = (t0 + t1) / 2; t0 = t1; const r = Math.sqrt(h0 * h0 + t * t + 2 * h0 * mu * t), h = r - R, dR = Math.exp(-h / 8000) * dt, dM = Math.exp(-h / 1200) * dt; oa += dR; ob += dM; oc += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; const ms = Math.min(1, Math.max(.05, (h0 * s.y + t * (dx * s.x + dy * s.y + dz * s.z)) / r)), o = od(r, ms, 6, top(r, ms)), Ts = tr(o), Tv = tr([oa, ob, oc]);
      for (let k = 0; k < 3; k++) c[k] += Tv[k] * Ts[k] * (bR[k] * dR * (pR + .075 + .05 * (1 - mu) ** 4) + bM * dM * (pM + .10)); } return c.map(v => v * E); };
  for (let j = 0; j < H; j++) { const v = (j + .5) / H * 2 - 1, th = Math.sign(v) * v * v * Math.PI / 2; for (let i = 0; i < W; i++) { const ph = (i + .5) / W * 2 * Math.PI, c = at(Math.cos(ph) * Math.cos(th), Math.sin(th), Math.sin(ph) * Math.cos(th)), p = (j * W + i) * 4; const lu = c[0] * .25 + c[1] * .5 + c[2] * .25, hz = .62 * Math.exp(-Math.max(0, Math.sin(th)) * 7); data[p] = lerp(c[0], lu * .90, hz); data[p + 1] = lerp(c[1], lu * .98, hz); data[p + 2] = lerp(c[2], lu * 1.16, hz); data[p + 3] = 1; } }
  const sun = sunT.map(v => v * E * .80); // .80: калибровка солнце/небо под фото на снегу
  // SH2 верхней полусферы (снизу — отражение от снега, добавляется отдельно)
  const sh = [...Array(9)].map(() => [0, 0, 0]); const ns = 4000; for (let i = 0; i < ns; i++) { const y = (i + .5) / ns, ph = i * 2.399963, q = Math.sqrt(1 - y * y), x = Math.cos(ph) * q, z = Math.sin(ph) * q; const v = Math.sqrt(Math.asin(y) / (Math.PI / 2)), jj = Math.min(H - 1, (v * .5 + .5) * H | 0), ii = Math.floor((((Math.atan2(z, x) / (2 * Math.PI)) % 1) + 1) % 1 * W) % W, p = (jj * W + ii) * 4, b = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) sh[k][c] += Math.min(data[p + c], 3) * b[k] * 2 * Math.PI / ns; }
  const A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25], SH = sh.map((c, k) => c.map(v => v * A[k] * scale)); // уже делено на pi
  const up = [0, 1, 2].map(c => .282095 * sh[0][c] + .488603 * sh[1][c] * 2 / 3); const bounce = [0, 1, 2].map(c => .82 * (sun[c] / Math.PI * Math.max(s.y, .02) * .62 + up[c] * .9) * scale);
  if (scale !== 1) for (let i = 0; i < data.length; i++) if ((i & 3) !== 3) data[i] *= scale;
  return { data, sunCol: sun.map(v => v * scale), sh: SH, bounce };
}
