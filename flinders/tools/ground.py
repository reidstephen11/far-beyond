"""Build the ground pictures for the Flinders track. Everything repeats at the edges.

Run from the repository root: python3 flinders/tools/ground.py
Needs numpy, scipy and Pillow. Writes public/flinders/ground.webp (colour) and relief.webp
(red and green: slope, blue: height), six square layers from top to bottom.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

N = 1024
rng = np.random.default_rng(4417)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)


def cloud(beta, lo=1, hi=N):
    """Random relief with features between two frequencies, scaled to 0..1."""
    f = np.fft.fft2(rng.standard_normal((N, N)))
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(N, 1 / N), np.fft.fftfreq(N, 1 / N)))
    k[0, 0] = 1
    a = np.real(np.fft.ifft2(f * k ** (-beta) * (k >= lo) * (k <= hi)))
    a = (a - a.mean()) / a.std()
    return np.clip(a * 0.2 + 0.5, 0, 1).astype(np.float32)


def blur(a, r):
    return nd.gaussian_filter(a, r, mode="wrap")


def scatter(count, small, large, power, flat=0.7, height=None, col=None, sharp=2.6, tones=(0.75, 1.2)):
    """Lay stones over a surface, small ones last between the large ones."""
    h = np.zeros((N, N), np.float32) if height is None else height.copy()
    tone = np.zeros((N, N), np.float32)
    mask = np.zeros((N, N), np.float32)
    hue = np.zeros((N, N), np.float32)
    sizes = np.sort(small + (large - small) * rng.random(count) ** power)[::-1]
    for r in sizes:
        cx, cy = rng.random(2) * N
        R = int(r * 1.5) + 2
        X, Y = np.meshgrid(np.arange(-R, R + 1), np.arange(-R, R + 1))
        a = rng.random() * np.pi
        u = (X * np.cos(a) + Y * np.sin(a)) / r
        v = (-X * np.sin(a) + Y * np.cos(a)) / (r * (0.58 + 0.4 * rng.random()))
        t = np.arctan2(v, u)
        # Broken edges: a few straight chips around each stone.
        edge = 1 + 0.08 * np.sin(3 * t + rng.random() * 6) + 0.06 * np.sin(5 * t + rng.random() * 6)
        d = (np.abs(u) ** sharp + np.abs(v) ** sharp) ** (1 / sharp) / edge
        dome = np.clip(1 - d**2.4, 0, 1) ** 0.55 * r * flat * (0.6 + 0.6 * rng.random())
        dome = dome + (u * rng.normal() + v * rng.normal()) * r * 0.1 * (d < 1)
        iy, ix = np.ix_((np.arange(-R, R + 1) + int(cy)) % N, (np.arange(-R, R + 1) + int(cx)) % N)
        base = h[iy, ix].mean()
        top = base + dome
        on = (d < 1) & (top > h[iy, ix])
        for layer, value in ((h, top), (tone, tones[0] + (tones[1] - tones[0]) * rng.random()), (mask, 1), (hue, rng.random())):
            layer[iy, ix] = np.where(on, value, layer[iy, ix])
    return h, tone, mask, hue


def paint(stops, t):
    t = np.clip(t, 0, 1)
    at = [s[0] for s in stops]
    return np.stack([np.interp(t, at, [s[1][k] for s in stops]) for k in range(3)], -1).astype(np.float32)


def shade(rgb, h, strength):
    """Darken hollows a little, so the pictures keep their depth in shadow."""
    hollow = blur(h, 9) - h
    return rgb * np.clip(1 - strength * hollow, 0.55, 1.22)[..., None]


layers = []


def layer(rgb, h, slope, strength):
    rgb = shade(rgb, h, strength)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * slope
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * slope
    lo, hi = np.percentile(h, [1, 99.6])
    relief = np.stack([0.5 + 0.5 * np.tanh(gx), 0.5 + 0.5 * np.tanh(gy), np.clip((h - lo) / (hi - lo), 0, 1)], -1)
    layers.append((np.clip(rgb, 0, 255).astype(np.uint8), (relief * 255).astype(np.uint8)))


fine = cloud(0.7, 20)
broad = cloud(1.9, 2, 90)
# 0. Hard red earth with small stones pressed into it.
h = 9 * cloud(1.6, 3) + 2.2 * fine
h, tone, on, hue = scatter(5200, 1.1, 13, 5, 0.42, h)
earth = paint([(0, (122, 62, 38)), (0.45, (168, 93, 57)), (0.75, (193, 118, 76)), (1, (214, 146, 101))], broad * 0.7 + fine * 0.5 - 0.1)
stone = paint([(0, (131, 74, 54)), (0.5, (164, 108, 84)), (0.8, (188, 150, 124)), (1, (205, 186, 164))], hue) * tone[..., None]
layer(earth * (1 - on[..., None]) + stone * on[..., None], h, 0.34, 0.05)

# 1. Dry grass litter over the earth.
h = 6 * cloud(1.5, 3) + 1.5 * fine
rgb = paint([(0, (116, 66, 42)), (0.5, (152, 94, 60)), (1, (186, 128, 86))], broad * 0.6 + fine * 0.5)
patch = blur(cloud(1.7, 3, 30), 3)
S = 2
big = Image.fromarray(np.zeros((N, N), np.uint8))
straw = np.zeros((N, N), np.float32)
tint = np.zeros((N, N), np.float32)
for _ in range(17000):
    cx, cy = rng.random(2) * N
    if patch[int(cy), int(cx)] < 0.32 + 0.34 * rng.random():
        continue
    a, l = rng.random() * np.pi * 2, 8 + 34 * rng.random() ** 2
    n = int(l * 1.4)
    t = np.linspace(0, 1, n)
    bend = rng.normal() * 0.5
    px = (cx + l * t * np.cos(a + bend * t)).astype(int) % N
    py = (cy + l * t * np.sin(a + bend * t)).astype(int) % N
    lift = 1.2 + 2.6 * rng.random()
    straw[py, px] = np.maximum(straw[py, px], lift)
    tint[py, px] = 0.25 + 0.75 * rng.random()
    if rng.random() < 0.4:
        straw[(py + 1) % N, px] = np.maximum(straw[(py + 1) % N, px], lift * 0.8)
        tint[(py + 1) % N, px] = tint[py, px] * 0.9
leaf = paint([(0, (98, 72, 47)), (0.4, (156, 122, 76)), (0.8, (205, 173, 115)), (1, (232, 209, 160))], tint)
on = np.clip(blur((straw > 0).astype(np.float32), 0.45) * 1.25, 0, 1)[..., None]
layer(rgb * (1 - on) + leaf * on, h + straw, 0.42, 0.045)

# 2. River stones: quartzite, red sandstone and grey shale.
h0 = 5 * cloud(1.4, 4) + 2 * fine
h, tone, on, hue = scatter(9500, 2.4, 47, 4.2, 0.6, h0, sharp=2.25, tones=(0.72, 1.18))
stone = paint([(0, (106, 92, 87)), (0.2, (143, 128, 119)), (0.4, (163, 112, 92)), (0.55, (181, 137, 113)), (0.75, (198, 178, 159)), (0.9, (218, 205, 189)), (1, (122, 80, 71))], hue)
stone *= (tone * (0.84 + 0.32 * cloud(1.1, 6)))[..., None]
bed = paint([(0, (120, 82, 60)), (1, (190, 145, 108))], fine)
layer(bed * (1 - on[..., None]) + stone * on[..., None], h, 0.2, 0.03)

# 3. Wind ripples on red sand.
warp = 1.5 * (blur(cloud(2.4, 1, 12), 6) - 0.5) + 0.35 * (cloud(2, 5, 40) - 0.5)
phase = 2 * np.pi * (14 * yy / N + 2 * xx / N + 2.6 * warp)
wave = 0.5 + 0.5 * np.sin(phase + 0.55 * np.sin(phase))
h = 11 * wave * (0.55 + 0.45 * blur(cloud(2, 2, 16), 8) * 2) + 1.3 * fine
rgb = paint([(0, (168, 82, 41)), (0.5, (203, 112, 60)), (0.8, (222, 138, 82)), (1, (235, 165, 112))], 0.45 * wave + 0.3 * fine + 0.35 * broad)
layer(rgb, h, 0.26, 0.018)

# 4. Clay that has dried and cracked.
P = 210
pts = rng.random((P, 2)) * N
tree_pts = np.concatenate([pts + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
from scipy.spatial import cKDTree
wx = 26 * (cloud(1.9, 4, 60) - 0.5)
wy = 26 * (cloud(1.9, 4, 60) - 0.5)
d, who = cKDTree(tree_pts).query(np.stack([yy + wy, xx + wx], -1).reshape(-1, 2), k=2)
d = d.reshape(N, N, 2).astype(np.float32)
gap = blur(d[..., 1] - d[..., 0], 0.8)
own = (who[:, 0] % P).reshape(N, N)
plate = np.clip(gap / 9, 0, 1) ** 0.6
curl = np.clip(1 - gap / 34, 0, 1) * 3.2
lift = rng.random(P)[own] * 2
h = 15 * plate + curl * plate + lift * plate + 2.2 * cloud(1.2, 8)
rgb = paint([(0, (150, 100, 70)), (0.5, (186, 137, 101)), (1, (219, 178, 139))], 0.4 * rng.random(P)[own] + 0.35 * broad + 0.35 * fine)
rgb *= (0.38 + 0.62 * plate)[..., None]
layer(rgb, h, 0.22, 0.012)

# 5. Quartzite, from the CC0 rock scan already used on the Moab track.
rock = Image.open("public/moab/sandstone.jpg").convert("RGB").resize((N, N), Image.LANCZOS)
rock = np.asarray(rock).astype(np.float32)
grey = rock.mean(-1)
normal = np.asarray(Image.open("public/moab/sandstone-normal.jpg").convert("RGB").resize((N, N), Image.LANCZOS)).astype(np.float32)
h = grey - blur(grey, 40)
flat = rock / np.maximum(blur(grey, 90), 20)[..., None] * 150
hue = flat / np.maximum(flat.mean(-1, keepdims=True), 1)
rgb = flat.mean(-1, keepdims=True) * (0.55 * hue + 0.45 * np.array([1.18, 0.96, 0.84]))
lo, hi = np.percentile(h, [1, 99])
relief = np.stack([normal[..., 0], 255 - normal[..., 1], np.clip((h - lo) / (hi - lo), 0, 1) * 255], -1)
layers.append((np.clip(rgb, 0, 255).astype(np.uint8), np.clip(relief, 0, 255).astype(np.uint8)))

Image.fromarray(np.concatenate([a for a, _ in layers])).save("public/flinders/ground.webp", quality=80, method=5)
Image.fromarray(np.concatenate([b for _, b in layers])).save("public/flinders/relief.webp", quality=82, method=5)
