"""Painting tools for tileable textures.

Everything here wraps at the edges. Images are float32 arrays in 0..1, indexed
[row, column]; colours are sRGB. Row 0 is the top of the picture.

The hand-painted look comes from two ideas:
  paint()  repaints a picture with thousands of separate bristle strokes that
           follow a direction field, coarse first, then finer where detail is missing
  sculpt() does the same to a height map, which leaves flat tool-cut planes
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

N = 1024
cv2.setNumThreads(2)
ROWS, COLS = np.mgrid[0:N, 0:N].astype(np.float32)
X, Y = (COLS + 0.5) / N, (ROWS + 0.5) / N


# ---------------------------------------------------------------- basic maths

def clamp(a, lo=0.0, hi=1.0):
    return np.clip(a, lo, hi)


def smooth(lo, hi, a):
    t = clamp((a - lo) / (hi - lo))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    if np.ndim(t) == 2 and (np.ndim(a) == 3 or np.ndim(b) == 3 or np.ndim(b) == 1):
        t = t[..., None]
    return a * (1 - t) + b * t


def norm(a):
    lo, hi = np.percentile(a, [0.2, 99.8])
    return clamp((a - lo) / (hi - lo + 1e-9)).astype(np.float32)


def blur(a, sigma):
    pad = int(sigma * 3) + 2
    p = np.pad(a, [(pad, pad), (pad, pad)] + [(0, 0)] * (a.ndim - 2), mode='wrap')
    return cv2.GaussianBlur(p.astype(np.float32), (0, 0), sigma)[pad:-pad, pad:-pad]


def warp(a, dx, dy):
    """Sample `a` displaced by (dx, dy), given as fractions of the tile."""
    mx = np.mod(COLS + dx * N, N).astype(np.float32)
    my = np.mod(ROWS + dy * N, N).astype(np.float32)
    p = np.pad(a, [(0, 2), (0, 2)] + [(0, 0)] * (a.ndim - 2), mode='wrap')
    return cv2.remap(p.astype(np.float32), mx, my, cv2.INTER_LINEAR)


# --------------------------------------------------------------------- noise

def noise(fx, fy, seed, x=None, y=None):
    """Periodic gradient noise, about -1..1, with whole numbers of cells per tile."""
    x = X if x is None else x
    y = Y if y is None else y
    a = np.random.default_rng(seed).uniform(0, 2 * np.pi, (fy, fx))
    gx, gy = np.cos(a).astype(np.float32), np.sin(a).astype(np.float32)
    px, py = x * fx, y * fy
    ix, iy = np.floor(px).astype(np.int32), np.floor(py).astype(np.int32)
    u, v = px - ix, py - iy
    su, sv = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)

    def corner(ox, oy):
        j, i = (iy + oy) % fy, (ix + ox) % fx
        return gx[j, i] * (u - ox) + gy[j, i] * (v - oy)

    top = corner(0, 0) * (1 - su) + corner(1, 0) * su
    bottom = corner(0, 1) * (1 - su) + corner(1, 1) * su
    return (top * (1 - sv) + bottom * sv) * 1.5


def fbm(fx, fy, octaves, seed, gain=0.5, x=None, y=None):
    total, amp, weight = 0.0, 1.0, 0.0
    for o in range(octaves):
        total = total + noise(fx << o, fy << o, seed + 31 * o, x, y) * amp
        weight += amp
        amp *= gain
    return (total / weight).astype(np.float32)


# -------------------------------------------------------------------- colour

def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.maximum(c, 0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


_M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566],
                [.0883024619, .2817188376, .6299787005]])
_M2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099],
                [.0259040371, .7827717662, -.8086757660]])


def oklab(c):
    return np.cbrt(to_linear(c) @ _M1.T) @ _M2.T


def un_oklab(c):
    return to_srgb((c @ np.linalg.inv(_M2).T) ** 3 @ np.linalg.inv(_M1).T)


def ramp(t, *stops):
    """Gradient map. Stops are hex colours, evenly spaced, blended in OkLab."""
    lab = np.stack([oklab(rgb(s)) for s in stops])
    lut = np.stack([np.interp(np.linspace(0, len(stops) - 1, 512), range(len(stops)), lab[:, k])
                    for k in range(3)], -1)
    lut = clamp(un_oklab(lut)).astype(np.float32)
    return lut[(clamp(t) * 511).astype(np.int32)]


def strands(count, seed, x):
    """Smooth random values, 0..1, that change only with x: `count` strands per tile."""
    values = np.random.default_rng(seed).random(count)
    p = np.mod(x, 1) * count
    i = np.floor(p).astype(np.int32)
    f = p - i
    f = f * f * (3 - 2 * f)
    return (values[i % count] * (1 - f) + values[(i + 1) % count] * f).astype(np.float32)


# --------------------------------------------------------------------- cells

class Cells:
    """Tileable Voronoi cells. `aspect` > 1 makes cells longer along Y."""

    def __init__(self, points, aspect=1.0, x=None, y=None, k=6):
        x = X if x is None else x
        y = Y if y is None else y
        self.count = len(points)
        tiles = np.concatenate([points + [i, j] for j in (-1, 0, 1) for i in (-1, 0, 1)])
        scale = np.array([1.0, 1.0 / aspect])
        q = np.stack([np.mod(x, 1), np.mod(y, 1)], -1).reshape(-1, 2)
        dist, index = cKDTree(tiles * scale).query(q * scale, k=k, workers=-1)
        self.id = (index[:, 0] % self.count).reshape(x.shape)
        self.near = dist[:, 0].reshape(x.shape).astype(np.float32)
        near = tiles[index[:, 0]]
        off = (q - near) * scale
        self.dx = off[:, 0].reshape(x.shape).astype(np.float32)
        self.dy = off[:, 1].reshape(x.shape).astype(np.float32)
        edge = np.full(len(q), 9.0)
        for n in range(1, k):
            d = (tiles[index[:, n]] - near) * scale
            length = np.linalg.norm(d, axis=1) + 1e-9
            edge = np.minimum(edge, length / 2 - (off * d).sum(1) / length)
        self.edge = edge.reshape(x.shape).astype(np.float32)

    def random(self, seed, lo=0.0, hi=1.0):
        return np.random.default_rng(seed).uniform(lo, hi, self.count).astype(np.float32)[self.id]


def spread(count, seed, aspect=1.0, tries=12):
    """Evenly spread random points on the wrapped tile."""
    rng = np.random.default_rng(seed)
    pts = [rng.random(2)]
    for _ in range(count - 1):
        c = rng.random((tries, 2))
        d = np.abs(c[:, None] - np.array(pts)[None])
        d = np.minimum(d, 1 - d) * [1, 1 / aspect]
        pts.append(c[np.argmax((d ** 2).sum(-1).min(1))])
    return np.array(pts)


# ------------------------------------------------------------------- stamping

class Canvas:
    """Accepts small stamps anywhere and wraps them round the edges."""

    def __init__(self, image, margin=200):
        self.m = margin
        self.a = np.pad(image, [(margin, margin), (margin, margin), (0, 0)], mode='wrap').astype(np.float32)

    def put(self, row, col, alpha, value, by_height=False):
        """Blend `value` (colour, or an array of the stamp's size) at pixel (row, col).

        With `by_height`, only where the last channel is higher than what is there.
        """
        row, col = row % N, col % N
        h, w = alpha.shape
        r0, c0 = int(row) - h // 2, int(col) - w // 2
        a = alpha[..., None]
        for dr in ((0, N) if r0 < 0 else (0, -N) if r0 + h > N else (0,)):
            for dc in ((0, N) if c0 < 0 else (0, -N) if c0 + w > N else (0,)):
                r, c = r0 + dr + self.m, c0 + dc + self.m
                view = self.a[r:r + h, c:c + w]
                if by_height:
                    view += (value - view) * a * (value[..., -1:] > view[..., -1:])
                else:
                    view += (value - view) * a

    def image(self):
        m = self.m
        return self.a[m:-m, m:-m].copy()


_brushes = {}


def brush(length, width, angle, variant):
    key = (length, width, angle, variant)
    if key not in _brushes:
        rng = np.random.default_rng(variant * 7 + 1)
        r = int(np.hypot(length, width) / 2) + 2
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        th = angle * np.pi / 36
        u = (xx * np.cos(th) + yy * np.sin(th)) / (length / 2)
        v = (-xx * np.sin(th) + yy * np.cos(th)) / (width / 2)
        v = v + 0.18 * np.sin(u * 2 + variant)
        hairs = np.interp(v, np.linspace(-1.3, 1.3, 14), rng.uniform(0.35, 1, 14))
        ragged = np.interp(v, np.linspace(-1.3, 1.3, 10), rng.uniform(0.62, 1, 10))
        body = smooth(1.0, 1.0 - min(0.9, 3.0 / width), np.abs(v))
        ends = smooth(ragged, ragged - 0.35, np.abs(u))
        _brushes[key] = (body * ends * hairs).astype(np.float32), u * length / 2, v * width / 2
    return _brushes[key]


def paint(target, angle, sizes, seed, opacity=0.8, jitter=0.025, coverage=2.0, hue=0.012, base=None):
    """Repaint `target` with strokes. `angle` in radians; `sizes` is [(length, width), ...]."""
    rng = np.random.default_rng(seed)
    if base is None:
        base = blur(target, max(2, sizes[0][1] / 3))
    canvas = Canvas(base)
    turn = (np.round(angle * 36 / np.pi).astype(np.int32) % 72)
    for layer, (length, width) in enumerate(sizes):
        count = int(N * N / (length * width) * coverage)
        rows, cols = rng.integers(0, N, count), rng.integers(0, N, count)
        if layer:
            error = blur(np.abs(canvas.image() - target).sum(-1), 1.5)
            keep = rng.random(count) < 0.12 + error[rows, cols] * 9
            rows, cols = rows[keep], cols[keep]
        light = rng.normal(0, jitter, len(rows))
        tint = rng.normal(0, hue, (len(rows), 3))
        source = blur(target, 1.2)
        colours = clamp(source[rows, cols] + light[:, None] + tint)
        turns = (turn[rows, cols] + rng.integers(-2, 3, len(rows))) % 72
        variants = rng.integers(0, 5, len(rows))
        for r, c, t, k, colour in zip(rows, cols, turns, variants, colours):
            canvas.put(r, c, brush(length, width, int(t), int(k))[0] * opacity, colour)
    return clamp(canvas.image())


def sculpt(height, angle, sizes, seed, opacity=0.85, coverage=2.0, follow=1.0, lift=0.0):
    """Replace a height map by overlapping flat cuts that follow its slopes."""
    rng = np.random.default_rng(seed)
    canvas = Canvas(height[..., None])
    turn = (np.round(angle * 36 / np.pi).astype(np.int32) % 72)
    for length, width in sizes:
        soft = blur(height, width / 3)
        gy = (np.roll(soft, -1, 0) - np.roll(soft, 1, 0)) / 2 * follow
        gx = (np.roll(soft, -1, 1) - np.roll(soft, 1, 1)) / 2 * follow
        count = int(N * N / (length * width) * coverage)
        rows, cols = rng.integers(0, N, count), rng.integers(0, N, count)
        for r, c in zip(rows, cols):
            t = int((turn[r, c] + rng.integers(-3, 4)) % 72)
            a, _, _ = brush(length, width, t, int(rng.integers(5)))
            h, w = a.shape
            yy, xx = np.mgrid[-(h // 2):h - h // 2, -(w // 2):w - w // 2]
            plane = soft[r, c] + gx[r, c] * xx + gy[r, c] * yy + rng.normal(0, lift)
            canvas.put(r, c, np.minimum(1, a * 1.5) * opacity, plane[..., None])
    return canvas.image()[..., 0]


# ------------------------------------------------------------------ finishing

def cavity(h, sizes=(2, 6, 18), gain=(6, 4, 3)):
    """0 on open surfaces, up to 1 deep inside cracks."""
    c = sum(np.maximum(blur(h, s) - h, 0) * g for s, g in zip(sizes, gain))
    return clamp(c)


def edges(h, size=3, gain=8):
    """Raised rims that catch light."""
    return clamp(np.maximum(h - blur(h, size), 0) * gain)


def shade(colour, h, deep, light, cav=0.8, rim=0.35, **kw):
    """Hand-painted form: coloured shadow in the cracks, a lighter stroke on the rims."""
    colour = mix(colour, rgb(deep) * (0.35 + 0.65 * colour), cavity(h, **kw) * cav)
    return clamp(mix(colour, rgb(light), edges(h) * rim))


def normals(h, depth, metres):
    """Tangent-space normal (x right, y up) of a height map `depth` metres tall."""
    k = depth * N / metres / 2
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)
