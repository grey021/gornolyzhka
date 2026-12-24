# Генератор мира выживания: рельеф 11.6 x 11.6 км из данных горнолыжки + долина, озёра, реки.
# Запуск из корня репозитория: python3 survival/gen/world.py  (numpy, scipy, numba, pillow)
import gzip, os, sys, math, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt, label, zoom, binary_dilation, maximum_filter, minimum_filter
import numba as nb

ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../..'
OUT = ROOT + '/survival/data/'
CACHE = '/tmp/wgen/'; os.makedirs(CACHE, exist_ok=True)
N, S, CX, CZ = 4096, 11584.0, 0.0, -2208.0   # сетка, размер, центр мира
CELL = S / N
SUN = np.array([math.sin(math.radians(52)) * math.cos(math.radians(25)), math.sin(math.radians(25)), -math.cos(math.radians(52)) * math.cos(math.radians(25))])

def load(path):
    s = np.frombuffer(gzip.open(path).read(), np.uint8); n = len(s) // 4; a = s.reshape(4, n).T.copy().reshape(-1); w = int(round(n ** .5))
    if path.endswith('.f32.gz'):
        return np.cumsum(a.view(np.uint32).reshape(w, w).astype(np.uint64), axis=1).astype(np.uint32).view(np.float32)
    return np.cumsum(a.reshape(w, w, 4).astype(np.uint32), axis=1).astype(np.uint8)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def coords():
    t = (np.arange(N, dtype=np.float64) + .5) / N - .5
    return CX + t * S, CZ + t * S  # x по i, z по j

# ---------- шум ----------
def hash2(ix, iz, seed):
    h = (ix * 374761393 + iz * 668265263 + seed * 144269504) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 16777216.0

def vnoise(x, z, seed):
    ix, iz = np.floor(x).astype(np.int64), np.floor(z).astype(np.int64); fx, fz = x - ix, z - iz
    fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz)
    a = hash2(ix, iz, seed); b = hash2(ix + 1, iz, seed); c = hash2(ix, iz + 1, seed); d = hash2(ix + 1, iz + 1, seed)
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz

def fbm(x, z, oct, seed, ridged=False):
    s, a, tot = 0.0, 1.0, 0.0
    for k in range(oct):
        n = vnoise(x, z, seed + k * 17)
        if ridged: n = 1 - abs(n * 2 - 1)
        s = s + a * n; tot += a; a *= .5; x, z = x * 2.03 + 7.1, z * 2.03 - 3.3
    return s / tot

# ---------- 1. базовый рельеф ----------
def base():
    f = CACHE + 'base.npy'
    if os.path.exists(f): return np.load(f)
    D = ROOT + '/data/'; F = load(D + 'far.f32.gz'); Hn = load(D + 'near.f32.gz')
    xs, zs = coords(); H = np.zeros((N, N), np.float32)
    for j0 in range(0, N, 512):
        X, Z = np.meshgrid(xs, zs[j0:j0 + 512])
        fb = map_coordinates(F, [(Z / 48000 + .5) * 2048 - .5, (X / 48000 + .5) * 2048 - .5], order=3, mode='nearest')
        nb_ = map_coordinates(Hn, [np.clip((Z / 4096 + .5) * 2048 - .5, 0, 2047), np.clip((X / 4096 + .5) * 2048 - .5, 0, 2047)], order=3, mode='nearest')
        m = ss(0, 160, 2048 - 24 - np.maximum(abs(X), abs(Z)))
        # детали вне ближней карты: эрозионные складки, мельче на равнине
        g = H[j0:j0 + 512]  # заглушка
        H[j0:j0 + 512] = fb * (1 - m) + nb_ * m
    np.save(f, H); return H

def detail(H):
    f = CACHE + 'detail.npy'
    if os.path.exists(f): return np.load(f)
    xs, zs = coords(); out = H.copy()
    sm = gaussian_filter(H, 6)
    gz, gx = np.gradient(sm, CELL)
    slope = np.hypot(gx, gz)
    for j0 in range(0, N, 512):
        X, Z = np.meshgrid(xs, zs[j0:j0 + 512]); sl = slope[j0:j0 + 512]; h = H[j0:j0 + 512]
        m = 1 - ss(0, 160, 2048 - 24 - np.maximum(abs(X), abs(Z)))       # 1 вне ближней карты
        rug = ss(.08, .6, sl) * .85 + .15
        big = (fbm(X / 260, Z / 260, 4, 11, True) - .55) * 16 * rug          # гребни и ложбины
        mid = (fbm(X / 48, Z / 48, 4, 23) - .5) * 5 * (.35 + .65 * rug)
        sml = (fbm(X / 9, Z / 9, 3, 37) - .5) * 1.1 * (.4 + .6 * rug)
        flat = 1 - ss(-700, -560, h) * 0   # равнина тоже с бугорками
        out[j0:j0 + 512] = h + m * (big + mid + sml)
    np.save(f, out); return out

# ---------- 2. летняя долина: широкое корыто с пологим дном ----------
def zv(x): return -5050 + 260 * np.sin(x / 1700 + .4) + 120 * np.sin(x / 640 + 2)
def wv(x): return 950 + 260 * np.sin(x / 1300 + 1.1) + 90 * np.sin(x / 470)
def floor(x, z):
    q = np.minimum(np.abs(z - zv(x)) / wv(x), 1.3); k = ss(.05, .7, q)   # у оси долины ровнее, к бортам бугры
    k2 = .4 + .6 * k   # холмы и у оси долины, не только у бортов
    return (-748 + 26 * (x / 5792) + 22 * q * q + (fbm(x / 480, z / 480, 4, 101) - .4) * 36 * k2
            + (fbm(x / 150, z / 150, 3, 131) - .5) * 10 * (.55 + .45 * k) + (fbm(x / 45, z / 45, 2, 141) - .5) * 2.6
            + (fbm(x / 22, z / 22, 2, 151) - .5) * 1.0)

LAKES = [  # x, z, rx, rz, глубина, поворот
    (1350, -5150, 520, 260, 14, .25), (-2450, -4850, 230, 150, 8, -.4), (380, -4560, 70, 46, 3.5, .7), (-4300, -5350, 300, 160, 9, .1),
    (3900, -4700, 160, 120, 6, .9)]
def valley(H):
    f = CACHE + 'valley.npy'
    if os.path.exists(f): return np.load(f)
    xs, zs = coords(); out = H.copy()
    for j0 in range(0, N, 512):
        X, Z = np.meshgrid(xs, zs[j0:j0 + 512]); h = H[j0:j0 + 512]
        d = np.abs(Z - zv(X)); w = wv(X); fl = floor(X, Z)
        b = ss(w * .55, w + 650, d)                      # 0 на дне, 1 в горах
        # склоны корыта: горы не ниже профиля долины
        prof = fl + ss(w * .5, w + 1400, d) ** 1.6 * 520
        hm = np.maximum(h, prof * .0 + np.minimum(h, prof))
        o = fl * (1 - b) + np.maximum(h, fl + 4 * b) * b
        # прижать крутые горы у края дна, чтобы был склон, а не стена
        o = np.where(d < w + 1400, np.minimum(o, prof + (h - fl) * ss(w, w + 1600, d) + 30 * b), o)
        o = np.maximum(o, fl)
        for (lx, lz, rx, rz, dep, rot) in LAKES:
            c, s_ = math.cos(rot), math.sin(rot); u = ((X - lx) * c + (Z - lz) * s_) / rx; v = (-(X - lx) * s_ + (Z - lz) * c) / rz
            q = np.hypot(u, v) + (fbm(X / 90, Z / 90, 3, 201) - .5) * .5
            o = o - dep * ss(1.15, .25, q) ** .8
        e = ss(0, 700, S / 2 - np.maximum(np.abs(X - CX), np.abs(Z - CZ)))   # у края мира — исходные горы
        out[j0:j0 + 512] = h + (o - h) * e
    np.save(f, out); return out

# ---------- 3. гидрология на грубой сетке ----------
@nb.njit(cache=True)
def pflood(h):
    n = h.shape[0]; f = h.copy(); done = np.zeros((n, n), np.bool_)
    # двоичная куча (высота, индекс)
    hv = np.empty(n * n + 8, np.float64); hi = np.empty(n * n + 8, np.int64); m = 0
    for j in range(n):
        for i in range(n):
            if i == 0 or j == 0 or i == n - 1 or j == n - 1:
                done[j, i] = True; hv[m] = f[j, i]; hi[m] = j * n + i; k = m; m += 1
                while k > 0:
                    p = (k - 1) // 2
                    if hv[p] <= hv[k]: break
                    hv[p], hv[k] = hv[k], hv[p]; hi[p], hi[k] = hi[k], hi[p]; k = p
    while m > 0:
        v = hv[0]; c = hi[0]; m -= 1; hv[0] = hv[m]; hi[0] = hi[m]; k = 0
        while True:
            l = 2 * k + 1; r = l + 1; s = k
            if l < m and hv[l] < hv[s]: s = l
            if r < m and hv[r] < hv[s]: s = r
            if s == k: break
            hv[s], hv[k] = hv[k], hv[s]; hi[s], hi[k] = hi[k], hi[s]; k = s
        cj = c // n; ci = c % n
        for dj in range(-1, 2):
            for di in range(-1, 2):
                jj = cj + dj; ii = ci + di
                if jj < 0 or ii < 0 or jj >= n or ii >= n or done[jj, ii]: continue
                done[jj, ii] = True
                if f[jj, ii] <= v + 1e-3: f[jj, ii] = v + 1e-3
                hv[m] = f[jj, ii]; hi[m] = jj * n + ii; k = m; m += 1
                while k > 0:
                    p = (k - 1) // 2
                    if hv[p] <= hv[k]: break
                    hv[p], hv[k] = hv[k], hv[p]; hi[p], hi[k] = hi[k], hi[p]; k = p
    return f

@nb.njit(cache=True)
def d8(f):
    n = f.shape[0]; to = -np.ones((n, n), np.int64)
    for j in range(1, n - 1):
        for i in range(1, n - 1):
            best = 0.0; b = -1
            for dj in range(-1, 2):
                for di in range(-1, 2):
                    if di == 0 and dj == 0: continue
                    d = (f[j, i] - f[j + dj, i + di]) / (1.4142 if di != 0 and dj != 0 else 1.0)
                    if d > best: best = d; b = (j + dj) * n + i + di
            to[j, i] = b
    return to

@nb.njit(cache=True)
def accum(f, to):
    n = f.shape[0]; order = np.argsort(-f.ravel()); a = np.ones(n * n)
    for c in order:
        t = to.ravel()[c]
        if t >= 0: a[t] += a[c]
    return a.reshape(n, n)

def hydro(H):
    f = CACHE + 'hydro.npz'
    if os.path.exists(f): z = np.load(f); return z['lo'], z['fill'], z['to'], z['acc']
    L = 1024; lo = H.reshape(L, 4, L, 4).mean(axis=(1, 3)).astype(np.float64)
    fill = pflood(lo); to = d8(fill); acc = accum(fill, to)
    np.savez(f, lo=lo, fill=fill, to=to, acc=acc); return lo, fill, to, acc

# ---------- 4. снег: высота + северные склоны ----------
def snowmap(H):
    xs, zs = coords(); X, Z = np.meshgrid(xs, zs)
    sm = gaussian_filter(H, 3); gz, gx = np.gradient(sm, CELL); n = np.stack([-gx, np.ones_like(sm), -gz], 0); n /= np.linalg.norm(n, axis=0)
    sh = np.array([SUN[0], SUN[2]]); sh /= np.linalg.norm(sh); asp = -(n[0] * sh[0] + n[2] * sh[1]) / np.maximum(1e-3, np.hypot(n[0], n[2])) * ss(.05, .3, np.hypot(n[0], n[2]))
    line = 130 + 110 * (fbm(X / 700, Z / 700, 3, 301) - .5) * 2 - 30 * (fbm(X / 90, Z / 90, 2, 311) - .5)
    return np.maximum(ss(line - 70, line + 70, H + 170 * asp), winter(X, Z)).astype(np.float32)

# гора горнолыжки (север карты) остаётся зимней, как в оригинале; лето начинается ниже
def winter(X, Z):
    return ss(-2850, -2150, Z + 260 * (fbm(X / 500, Z / 500, 3, 351) - .5) * 2 + 60 * (fbm(X / 80, Z / 80, 2, 353) - .5))

# трасса горнолыжки: та же кривая, что в js/common.js
def pisteX(z):
    t = (1100 - z) / 2200; e = ss(-.02, .12, t) * (1 - ss(.9, 1, t)); return e * (150 * np.sin(t * 7.4 + .3) + 60 * np.sin(t * 15.1 + 1.2))
def pisteW(z):
    t = (1100 - z) / 2200; return 25 + 9 * np.sin(t * 11 + 2) + 5 * np.sin(t * 23) + 26 * (1 - ss(0, .07, t)) + 50 * ss(.93, 1, t)

# ---------- 5. реки и озёра на полной сетке ----------
def chaikin(P, it=3):
    for _ in range(it):
        if len(P) < 3: break
        Q = [P[0]]
        for a, b in zip(P[:-1], P[1:]): Q += [a * .75 + b * .25, a * .25 + b * .75]
        Q.append(P[-1]); P = np.array(Q)
    return P

def bil(A, x, z, size=S, cx=CX, cz=CZ):
    n = A.shape[0]; u = ((x - cx) / size + .5) * n - .5; v = ((z - cz) / size + .5) * n - .5
    return map_coordinates(A, [np.atleast_1d(v), np.atleast_1d(u)], order=1, mode='nearest')

def water(H, snow):
    lo, fill, to, acc = hydro(H); L = lo.shape[0]; LC = S / L
    lake = (fill - lo) > .5; lab, n = label(lake); sz = np.bincount(lab.ravel())
    keep = np.zeros(n + 1, bool)
    for k in range(1, n + 1):
        if sz[k] < 150: continue
        jj, ii = np.nonzero(lab == k); x = CX + ((ii + .5) / L - .5) * S; z = CZ + ((jj + .5) / L - .5) * S
        nearb = (np.abs(np.maximum(np.abs(x), np.abs(z)) - 2048) < 140).any(); edge = (np.maximum(np.abs(x - CX), np.abs(z - CZ)) > S / 2 - 250).any()
        if not nearb and not edge and (z > -2500).mean() < .2: keep[k] = True
    lk = keep[lab] & (lab > 0)
    # ненужные впадины засыпаем: ровные лужайки вместо болот
    up = lambda A: np.kron(A, np.ones((4, 4), A.dtype))
    drop = lake & ~lk; Hf = H.copy()
    dm = gaussian_filter(up(drop).astype(np.float32), 2) > .3
    Hf = np.where(dm, np.maximum(H, up(fill.astype(np.float32)) - .15), H)
    print('lakes kept', keep.sum())
    # --- реки: цепочки по D8
    A0 = 900; riv = (acc > A0) & ~lk; tof = to.ravel(); accf = acc.ravel()
    upc = np.zeros(L * L, np.int32)
    for c in np.nonzero(riv.ravel())[0]:
        t = tof[c]
        if t >= 0: upc[t] += 1
    seen = np.zeros(L * L, bool); chains = []
    order = np.argsort(-fill.ravel()); rf = riv.ravel()
    for c in order:
        if not rf[c] or seen[c] or upc[c] > 0 and False: continue
        if seen[c]: continue
        ch = [c]; seen[c] = True; t = tof[c]
        while t >= 0 and rf[t] and not seen[t]: ch.append(t); seen[t] = True; t = tof[t]
        end = t if t >= 0 else -1
        if end >= 0: ch.append(end)   # к узлу слияния или в озеро
        chains.append(ch)
    print('chains', len(chains))
    cl = np.zeros((N, N), bool); cs = np.zeros((N, N), np.float32); cw = np.zeros((N, N), np.float32); cd = np.zeros((N, N), np.float32); cdx = np.zeros((N, N), np.float32); cdz = np.zeros((N, N), np.float32)
    lakelev = np.full(n + 1, -9999.0); 
    for k in np.nonzero(keep)[0]: lakelev[k] = fill[lab == k].max()
    for ch in chains:
        jj = np.array([c // L for c in ch]); ii = np.array([c % L for c in ch])
        P = np.stack([CX + ((ii + .5) / L - .5) * S, CZ + ((jj + .5) / L - .5) * S], 1).astype(np.float64)
        a = accf[ch].astype(np.float64)
        if len(P) < 2: continue
        P = chaikin(P, 3); a = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(ch)), a)
        # плотнее: шаг ~1 м
        seg = np.hypot(*np.diff(P, axis=0).T); sl = np.concatenate([[0], np.cumsum(seg)]); m = max(2, int(sl[-1] / 1.0))
        t = np.linspace(0, sl[-1], m); P = np.stack([np.interp(t, sl, P[:, 0]), np.interp(t, sl, P[:, 1])], 1); a = np.interp(t, sl, a)
        w = np.minimum(34, 1.5 + 1.6 * np.sqrt(a / A0)); dep = np.minimum(2.8, .35 + .25 * np.sqrt(a / A0))
        # излучины: русло петляет поперёк линии стока, к концам цепочки — без сдвига
        if len(P) > 40:
            tg = np.gradient(P, axis=0); tg /= np.maximum(1e-6, np.linalg.norm(tg, axis=1, keepdims=True)); nrm = np.stack([-tg[:, 1], tg[:, 0]], 1)
            ph = (hash2(np.array([len(ch)]), np.array([int(ch[0])]), 77)[0]) * 6.283
            amp = np.minimum(12, .9 * w + 2) * ss(0, 60, t) * ss(0, 60, t[-1] - t)
            off = amp * (np.sin(t / 47 + ph) * .7 + np.sin(t / 19 + 2 * ph) * .3)
            P = P + nrm * gaussian_filter(off, 6)[:, None]
        hs = bil(Hf, P[:, 0], P[:, 1])
        # дно русла — минимум рельефа поперёк, уровень воды монотонно вниз
        surf = np.minimum.accumulate(hs) - .2
        k = 9; sm = np.convolve(np.pad(surf, k, mode='edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid'); surf = np.minimum.accumulate(np.minimum(surf, sm))
        sn = bil(snow, P[:, 0], P[:, 1])
        d = np.gradient(P, axis=0); d /= np.maximum(1e-6, np.linalg.norm(d, axis=1, keepdims=True))
        gi = np.clip(((P[:, 0] - CX) / S + .5) * N, 0, N - 1).astype(int); gj = np.clip(((P[:, 1] - CZ) / S + .5) * N, 0, N - 1).astype(int)
        ok = (sn < .55) & (w > cw[gj, gi])
        cl[gj[ok], gi[ok]] = True; cs[gj[ok], gi[ok]] = surf[ok]; cw[gj[ok], gi[ok]] = w[ok]; cd[gj[ok], gi[ok]] = dep[ok]; cdx[gj[ok], gi[ok]] = d[ok, 0]; cdz[gj[ok], gi[ok]] = d[ok, 1]
    dist, (ij, ii_) = distance_transform_edt(~cl, return_indices=True); dist = (dist * CELL).astype(np.float32)
    S_ = cs[ij, ii_]; W_ = cw[ij, ii_]; D_ = cd[ij, ii_]; hw = W_ * .5
    rel = dist / np.maximum(hw, .5)
    near = dist < hw + 9
    lkf = binary_dilation(up(lk), iterations=3); lkl = up(lakelev[lab].astype(np.float32))
    lkl = maximum_filter(lkl, 7)
    Hc = Hf.copy()
    bed = S_ - D_ * np.clip(1 - rel * rel, 0, 1) - .05
    ch_ = near & (rel < 1)
    Hc = np.where(ch_, np.minimum(Hc, bed), Hc)
    bank = near & (rel >= 1)
    top = S_ + .25 + (dist - hw) * .55
    Hc = np.where(bank, np.minimum(Hc, top), Hc)
    lev = S_ + .14; f = ss(hw + 6, hw + 1.5, dist) * (~lkf)
    Hc = np.where(bank, np.maximum(Hc, Hc + (lev - Hc).clip(0) * f), Hc)
    Wt = np.full((N, N), -9999.0, np.float32)
    Wt = np.where(near & (rel < 1.08) & (S_ > Hc), S_, Wt)
    lw = lkf & (lkl > -9000) & (Hc < lkl - .02)
    Wt = np.where(lw & (lkl > Wt), lkl, Wt)
    fx = np.where(near & (rel < 1.3), cdx[ij, ii_], 0); fz = np.where(near & (rel < 1.3), cdz[ij, ii_], 0)
    spd = np.where(near & (rel < 1.3), np.clip(np.sqrt(W_) * .25, .2, 1), 0) * (~lw)
    return Hc.astype(np.float32), Wt, fx.astype(np.float32), fz.astype(np.float32), spd.astype(np.float32)

# ---------- 6. маски: солнце, AO, лес, берег ----------
@nb.njit(cache=True, parallel=True)
def sunvis(h, cell, sx, sy, sz):
    n = h.shape[0]; out = np.ones((n, n), np.float32); hl = math.hypot(sx, sz); dx = sx / hl; dz = sz / hl; tg = sy / hl
    for j in nb.prange(n):
        for i in range(n):
            h0 = h[j, i] + 1.0; best = 1.0
            for k in range(1, 900):
                t = k * 1.5; x = i + dx * t; z = j + dz * t
                if x < 0 or z < 0 or x >= n - 1 or z >= n - 1: break
                xi = int(x); zi = int(z); fx = x - xi; fz = z - zi
                hh = (h[zi, xi] * (1 - fx) + h[zi, xi + 1] * fx) * (1 - fz) + (h[zi + 1, xi] * (1 - fx) + h[zi + 1, xi + 1] * fx) * fz
                ray = h0 + t * cell * tg; d = (ray - hh) / (t * cell * .05 + 2.0)
                if d < best: best = d
                if best <= 0: break
            out[j, i] = max(0.0, min(1.0, best))
    return out

def masks(H, W, snow):
    h2 = H.reshape(2048, 2, 2048, 2).mean(axis=(1, 3))
    sv = sunvis(h2.astype(np.float64), CELL * 2, SUN[0], SUN[1], SUN[2]); sv = np.kron(sv, np.ones((2, 2), np.float32)); sv = gaussian_filter(sv, 1.2)
    ao = np.ones_like(H)
    for r, k in ((3, .05), (12, .02), (45, .006)):
        b = gaussian_filter(H, r); ao -= np.clip(b - H, 0, None) * k
    ao = np.clip(ao, .45, 1)
    xs, zs = coords(); X, Z = np.meshgrid(xs, zs)
    gz, gx = np.gradient(gaussian_filter(H, 1.5), CELL); sl = np.hypot(gx, gz)
    wet = W > -9000
    dw = distance_transform_edt(~wet) * CELL
    line = 395 + 90 * (fbm(X / 180, Z / 180, 2, 401) - .5) * 2
    d = ss(.40, .60, fbm(X / 95, Z / 95, 3, 411) * .6 + fbm(X / 34, Z / 34, 2, 421) * .4)
    d = np.maximum(d, .85 * ss(line - 170, line - 330, H))
    # в долине: рощи и опушки, луга вдоль реки
    q = np.minimum(np.abs(Z - zv(X)) / wv(X), 1.3)
    grove = ss(.48, .62, fbm(X / 160, Z / 160, 3, 431) * .7 + fbm(X / 40, Z / 40, 2, 441) * .3)
    vb = ss(-560, -660, H)
    d = d * (1 - vb) + np.maximum(grove, ss(.55, 1.0, q) * .9) * vb
    d *= 1 - ss(line - 70, line + 25, H); d *= 1 - ss(.8, 1.05, sl); d *= ss(4, 14, dw)
    wz = winter(X, Z); d *= 1 - snow * .55 * (1 - wz)
    # трасса горнолыжки свободна от леса, как в оригинале
    zc = np.clip(Z, -1100, 1100); out = np.maximum(0, np.maximum(Z - 1100, -1100 - Z)); dp = np.hypot(X - pisteX(zc), out); w = pisteW(zc)
    d *= ss(w + 5, w + 17, dp + 8 * (fbm(X / 13, Z / 13, 1, 461) - .5))
    shore = ss(9, 1.5, dw) * (1 - ss(.35, .7, sl))
    return sv, ao, d.astype(np.float32), shore.astype(np.float32)

def enc16(A, path):
    u = A.astype(np.uint16); dlt = np.diff(u.astype(np.int32), axis=1, prepend=0).astype(np.uint16)
    b = dlt.view(np.uint8).reshape(-1, 2); gzip.open(path, 'wb', 9).write(np.concatenate([b[:, 0], b[:, 1]]).tobytes())
def enc8(A, path):  # A: N×N×4 uint8, формат как у горнолыжки
    d = np.diff(A.astype(np.int32), axis=1, prepend=0).astype(np.uint8).reshape(-1, 4)
    gzip.open(path, 'wb', 9).write(np.concatenate([d[:, k] for k in range(4)]).tobytes())

if __name__ == '__main__':
    H = base(); H = detail(H); H = valley(H)
    snow = snowmap(H)
    H2, Wt, fx, fz, spd = water(H, snow)
    np.save(CACHE + 'H2.npy', H2); np.save(CACHE + 'W.npy', Wt); np.save(CACHE + 'snow.npy', snow); np.savez(CACHE + 'flow.npz', fx=fx, fz=fz, spd=spd)
    print('H', H2.min(), H2.max(), 'water cells', (Wt > -9000).sum())
    sv, ao, fo, shore = masks(H2, Wt, snow)
    b = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    enc16(np.round((H2 + 1000) * 20), OUT + 'world.h.gz')
    enc16(np.where(Wt > -9000, np.round((Wt + 1000) * 20), 0), OUT + 'world.w.gz')
    half = lambda a: a.reshape(2048, 2, 2048, 2).mean(axis=(1, 3))
    enc8(np.stack([b(half(sv)), b(half(ao)), b(half(snow)), b(half(fo))], -1), OUT + 'world.m.gz')
    np.save(CACHE + 'masks.npy', np.stack([sv, ao, fo, shore]))
    enc8(np.stack([b(shore), b(spd), b(fx * .5 + .5), b(fz * .5 + .5)], -1), OUT + 'world.x.gz')
    for f in ('h', 'w', 'm', 'x'): print(f, os.path.getsize(OUT + 'world.%s.gz' % f) / 1e6, 'MB')
