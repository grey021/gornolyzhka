# Атлас листвы берёзы 2×2: альбедо+альфа и нормали (rg), снег (b=0), затенение (a). Запуск: python3 survival/gen/leaves.py
import os, math, random, numpy as np
from PIL import Image, ImageDraw
OUT = os.path.dirname(os.path.abspath(__file__)) + '/../tex/'
S = 2048; C = S // 2  # с запасом, потом уменьшим вдвое
col = Image.new('RGBA', (S, S), (0, 0, 0, 0)); nrm = Image.new('RGBA', (S, S), (128, 128, 0, 0))
dc, dn = ImageDraw.Draw(col), ImageDraw.Draw(nrm)
def leaf(cx, cy, ang, L, rnd):
    w = L * .62; pts = []
    for k in range(17):
        t = k / 16; s = math.sin(t * math.pi) ** .8 * (1 - .35 * t); tooth = 1 + .08 * (k % 2)
        pts.append((t * L, s * w * .5 * tooth))
    pts = pts + [(x, -y) for (x, y) in reversed(pts)]
    ca, sa = math.cos(ang), math.sin(ang); P = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]
    g = rnd.uniform(.82, 1.12); base = (int(118 * g * rnd.uniform(.9, 1.1)), int(165 * g), int(58 * g * rnd.uniform(.7, 1.2)))
    dc.polygon(P, fill=base + (255,))
    dc.line([(cx, cy), (cx + L * .9 * ca, cy + L * .9 * sa)], fill=(int(base[0] * .8), int(base[1] * .85), int(base[2] * .7), 255), width=2)
    nx, ny = rnd.uniform(-.55, .55), rnd.uniform(-.55, .55); ao = rnd.randint(150, 255)
    dn.polygon(P, fill=(int(128 + nx * 127), int(128 + ny * 127), 0, ao))
for cell in range(4):
    rnd = random.Random(cell * 7 + 3); ox, oy = (cell & 1) * C, (cell >> 1) * C
    # веточка снизу вверх по середине ячейки
    pts = [(ox + C * .5 + rnd.uniform(-20, 20), oy + C * (.02 + t * .95)) for t in np.linspace(0, 1, 9)]
    for a, b in zip(pts[:-1], pts[1:]): dc.line([a, b], fill=(70, 55, 45, 255), width=7); dn.line([a, b], fill=(128, 128, 0, 120), width=7)
    for k in range(16):
        t = .05 + .9 * k / 16 + rnd.uniform(-.02, .02); bx = ox + C * .5; by = oy + C * (.04 + t * .9); side = 1 if k % 2 else -1
        ln = C * (.16 + .30 * math.sin(t * math.pi) ** .6) * rnd.uniform(.8, 1.1); a0 = math.radians(rnd.uniform(35, 60))
        P = []; x, y, a = bx, by, a0
        for j in range(8):
            P.append((x, y)); st = ln / 8; x += side * math.cos(a) * st; y += math.sin(a) * st; a += math.radians(rnd.uniform(-6, 4))
        for q0, q1 in zip(P[:-1], P[1:]): dc.line([q0, q1], fill=(78, 62, 50, 255), width=3)
        for j in range(1, 8):
            for sd in (-1, 1):
                if rnd.random() < .15: continue
                qx, qy = P[j]; la = math.atan2(P[j][1] - P[j - 1][1], P[j][0] - P[j - 1][0]) + sd * rnd.uniform(.5, 1.1)
                L = rnd.uniform(40, 58); lx, ly = qx + math.cos(la) * 8, qy + math.sin(la) * 8
                dc.line([(qx, qy), (lx, ly)], fill=(85, 80, 45, 255), width=2)
                leaf(min(ox + C - 30, max(ox + 30, lx)), min(oy + C - 30, max(oy + 30, ly)), la + rnd.uniform(-.3, .3), L, rnd)
        leaf(*P[-1], math.atan2(P[-1][1] - P[-2][1], P[-1][0] - P[-2][0]), 48, rnd)
col = col.resize((1024, 1024), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM); nrm = nrm.resize((1024, 1024), Image.LANCZOS).transpose(Image.FLIP_TOP_BOTTOM)
n_ = np.array(nrm); n_[..., 1] = 255 - n_[..., 1]; nrm = Image.fromarray(n_)  # в горнолыжке основание веточки внизу ячейки
a = np.array(col).astype(np.float32); al = a[..., 3:] / 255
# окрашиваем прозрачные края цветом листвы, чтобы мип-уровни не темнели
mean = (a[..., :3] * al).sum((0, 1)) / max(1, al.sum()); a[..., :3] = np.where(al > .02, a[..., :3] / np.maximum(al, 1e-3) * (al > .02), mean)
a[..., :3] = np.clip(a[..., :3], 0, 255)
Image.fromarray(a.astype(np.uint8)).save(OUT + 'leaf.webp', quality=90, method=6)
nrm.save(OUT + 'leaf_n.webp', quality=92, method=6)
print('ok', os.path.getsize(OUT + 'leaf.webp'), os.path.getsize(OUT + 'leaf_n.webp'))
