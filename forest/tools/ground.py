"""Build the ground pictures for the forest tracks. Everything repeats at the edges.

Run from the repository root: python3 forest/tools/ground.py
Needs numpy, scipy and Pillow. Writes public/forest/ground.webp (colour) and relief.webp
(red and green: slope, blue: height), four square layers from top to bottom. No photos are used.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

N = 1024
rng = np.random.default_rng(7219)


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


def paint(stops, t):
    t = np.clip(t, 0, 1)
    at = [s[0] for s in stops]
    return np.stack([np.interp(t, at, [s[1][k] for s in stops]) for k in range(3)], -1).astype(np.float32)


def window(cx, cy, R):
    X, Y = np.meshgrid(np.arange(-R, R + 1), np.arange(-R, R + 1))
    return X, Y, np.ix_((np.arange(-R, R + 1) + int(cy)) % N, (np.arange(-R, R + 1) + int(cx)) % N)


def stones(h, rgb, count, small, large, power, colours, bury=0.55):
    """Press stones into a surface, large ones first."""
    for r in np.sort(small + (large - small) * rng.random(count) ** power)[::-1]:
        X, Y, at = window(*(rng.random(2) * N), int(r * 1.5) + 2)
        a = rng.random() * np.pi
        u = (X * np.cos(a) + Y * np.sin(a)) / r
        v = (-X * np.sin(a) + Y * np.cos(a)) / (r * (0.55 + 0.4 * rng.random()))
        t = np.arctan2(v, u)
        edge = 1 + 0.1 * np.sin(3 * t + rng.random() * 6) + 0.07 * np.sin(5 * t + rng.random() * 6)
        d = (np.abs(u) ** 2.5 + np.abs(v) ** 2.5) ** 0.4 / edge
        top = h[at].mean() + np.clip(1 - d**2.4, 0, 1) ** 0.55 * r * bury + (u * rng.normal() + v * rng.normal()) * r * 0.1
        on = np.clip((1 - d) * r * 0.9, 0, 1) * (top > h[at])
        tone = 0.78 + 0.4 * rng.random()
        colour = paint(colours, np.float32(rng.random())) * tone
        # Dirt lies against the foot of each stone.
        near = np.exp(-np.clip(d - 1, 0, None) * 5) * (d >= 1)
        rgb[at] *= (1 - 0.3 * near)[..., None]
        rgb[at] = rgb[at] * (1 - on[..., None]) + colour * on[..., None]
        h[at] = np.where(on > 0.5, top, h[at])


def leaves(h, rgb, count, colours, long=(20, 52), patch=None):
    """Fallen gum leaves: long, curved and folded along the middle."""
    for _ in range(count):
        cx, cy = rng.random(2) * N
        if patch is not None and patch[int(cy), int(cx)] < 0.36 + 0.26 * rng.random():
            continue
        L = (long[0] + (long[1] - long[0]) * rng.random()) / 2
        W = L * (0.15 + 0.12 * rng.random())
        X, Y, at = window(cx, cy, int(L) + 2)
        a = rng.random() * 2 * np.pi
        u = (X * np.cos(a) + Y * np.sin(a)) / L
        v = (-X * np.sin(a) + Y * np.cos(a)) / W + rng.normal() * 0.9 * (u * u - 0.3)
        half = np.clip(1 - np.abs(u) ** 1.7, 0, 1) * (1 - 0.25 * u)
        on = np.clip((half - np.abs(v)) * W * 0.8, 0, 1) * (np.abs(u) < 1)
        fold = 1 - 0.35 * np.abs(v)
        lift = h[at].mean() + 2 + 2.5 * rng.random() + 1.6 * fold + u * rng.normal() * 1.6
        light = (0.72 + 0.42 * rng.random()) * (1 + 0.13 * np.sign(v)) * np.where(np.abs(v) < 0.13, 1.16, 1)
        colour = paint(colours, np.float32(rng.random())) * light[..., None]
        # A soft shadow beneath the raised edge.
        under = np.exp(-(u**2 * 1.6 + (v * 0.55 - 0.35) ** 2 * 2.2))
        rgb[at] *= (1 - 0.3 * under)[..., None]
        rgb[at] = rgb[at] * (1 - on[..., None]) + colour * on[..., None]
        h[at] = np.where(on > 0.5, lift, h[at])


def strands(h, rgb, count, long, colours, wide=1, patch=None, bend=0.5, lift=3):
    """Twigs, needles and blades of grass."""
    for _ in range(count):
        cx, cy = rng.random(2) * N
        if patch is not None and patch[int(cy), int(cx)] < 0.34 + 0.3 * rng.random():
            continue
        a, l = rng.random() * 2 * np.pi, long[0] + (long[1] - long[0]) * rng.random() ** 2
        t = np.linspace(0, 1, int(l * 1.5))
        turn = rng.normal() * bend
        colour = paint(colours, np.float32(rng.random())) * (0.75 + 0.5 * rng.random())
        up = lift * (0.5 + rng.random())
        for w in range(wide):
            px = (cx + l * t * np.cos(a + turn * t) - w * np.sin(a)).astype(int) % N
            py = (cy + l * t * np.sin(a + turn * t) + w * np.cos(a)).astype(int) % N
            k = (0.62 + 0.38 * np.sin(np.pi * (w + 0.7) / (wide + 0.4)))
            rgb[py, px] = colour * k * (0.7 + 0.45 * t[:, None])
            h[py, px] = np.maximum(h[py, px], up * k + 6)
            low = (py + 1 + wide) % N
            rgb[low, px] *= 0.82


layers = []


def layer(rgb, h, slope, strength):
    hollow = blur(h, 9) - h
    rgb = rgb * np.clip(1 - strength * hollow, 0.5, 1.25)[..., None]
    soft = blur(h, 0.6)
    gx = (np.roll(soft, -1, 1) - np.roll(soft, 1, 1)) * slope
    gy = (np.roll(soft, -1, 0) - np.roll(soft, 1, 0)) * slope
    lo, hi = np.percentile(h, [1, 99.6])
    relief = np.stack([0.5 + 0.5 * np.tanh(gx), 0.5 + 0.5 * np.tanh(gy), np.clip((h - lo) / (hi - lo), 0, 1)], -1)
    layers.append((np.clip(rgb, 0, 255).astype(np.uint8), (relief * 255).astype(np.uint8)))


GUM = [(0, (74, 48, 32)), (0.3, (120, 78, 48)), (0.55, (158, 112, 70)), (0.8, (182, 142, 98)), (0.93, (166, 84, 48)), (1, (134, 128, 84))]
BARK = [(0, (62, 44, 34)), (0.5, (104, 78, 58)), (1, (158, 132, 106))]
ROCK = [(0, (104, 84, 74)), (0.35, (146, 116, 98)), (0.7, (172, 146, 124)), (1, (120, 98, 92))]
fine = cloud(0.7, 20)
broad = cloud(1.9, 2, 60)

# 0. Packed clay on the wheel tracks: grit, small stones and a few hairline cracks.
h = 10 * cloud(1.7, 3) + 2.4 * fine
rgb = paint([(0, (112, 76, 54)), (0.5, (150, 106, 76)), (1, (188, 142, 106))], 0.5 * broad + 0.5 * fine)
vein = np.abs(cloud(1.7, 5, 200) - 0.5)
crack = np.clip(1 - vein / 0.006, 0, 1) * (broad > 0.52)
rgb *= (1 - 0.35 * crack)[..., None]
h -= 3 * crack
stones(h, rgb, 4200, 1.2, 15, 5.5, ROCK, 0.36)
strands(h, rgb, 260, (8, 40), BARK, 1)
layer(rgb, h, 0.32, 0.045)

# 1. Leaf litter: gum leaves, twigs and bark over dark soil.
h = 9 * cloud(1.6, 3) + 2 * fine
rgb = paint([(0, (56, 40, 30)), (0.5, (86, 62, 45)), (1, (118, 88, 64))], 0.5 * broad + 0.5 * fine)
leaves(h, rgb, 2600, GUM, (14, 34))
strands(h, rgb, 900, (14, 90), BARK, 2, bend=0.35)
leaves(h, rgb, 4300, GUM, (22, 56), blur(cloud(1.6, 3, 24), 3))
strands(h, rgb, 90, (60, 200), BARK, 5, bend=0.3, lift=7)
layer(rgb, h, 0.26, 0.032)

# 2. Low green cover: short grass and moss with soil and leaves showing through.
h = 12 * cloud(1.6, 4) + 2 * fine
patch = blur(cloud(1.6, 3, 26), 3)
rgb = paint([(0, (52, 46, 28)), (0.5, (78, 74, 42)), (1, (104, 104, 58))], 0.45 * broad + 0.55 * fine)
leaves(h, rgb, 900, GUM, (16, 40))
GREEN = [(0, (52, 66, 28)), (0.45, (86, 104, 44)), (0.8, (122, 134, 62)), (1, (160, 146, 84))]
strands(h, rgb, 15000, (10, 34), GREEN, 2, patch, 0.8, 6)
strands(h, rgb, 9000, (8, 26), GREEN, 1, None, 0.8, 7)
leaves(h, rgb, 330, GUM, (20, 46))
layer(rgb, h, 0.2, 0.03)

# 3. Broken stone washed out of the banks and along the creeks.
h = 6 * cloud(1.5, 4) + 2 * fine
rgb = paint([(0, (100, 72, 54)), (1, (166, 126, 96))], fine)
stones(h, rgb, 8000, 2.4, 48, 4, ROCK, 0.55)
rgb *= (0.86 + 0.28 * cloud(1.1, 6))[..., None]
strands(h, rgb, 160, (12, 40), BARK, 1)
layer(rgb, h, 0.2, 0.026)

Image.fromarray(np.concatenate([a for a, _ in layers])).save("public/forest/ground.webp", quality=80, method=5)
Image.fromarray(np.concatenate([b for _, b in layers])).save("public/forest/relief.webp", quality=80, method=5)
for a, _ in layers:
    c = (a.astype(np.float32) / 255) ** 2.2
    print("average", np.round(c.reshape(-1, 3).mean(0), 3))
