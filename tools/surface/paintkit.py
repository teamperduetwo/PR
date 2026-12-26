"""Painting tools for tileable textures.

Everything here wraps at the edges. Images are float32 arrays in 0..1, indexed
[row, column]; colours are sRGB. Row 0 is the top of the picture.
"""
import os

import cv2
import numpy as np
from scipy.spatial import cKDTree

N = int(os.environ.get('SURFACE_WORK_SIZE', 1024))  # working size; saved files are 1024 or less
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


# -------------------------------------------------------------------- colour

def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.maximum(c, 0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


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
        toward = np.zeros((len(q), 2))
        for n in range(1, k):
            d = (tiles[index[:, n]] - near) * scale
            length = np.linalg.norm(d, axis=1) + 1e-9
            away = length / 2 - (off * d).sum(1) / length
            closer = away < edge
            edge[closer] = away[closer]
            toward[closer] = (d / length[:, None])[closer]
        self.ex, self.ey = (toward[:, i].reshape(x.shape).astype(np.float32) for i in (0, 1))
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


# ------------------------------------------------------------------ finishing

def normals(h, depth, metres):
    """Tangent-space normal (x right, y up) of a height map `depth` metres tall."""
    k = depth * N / metres / 2
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)
