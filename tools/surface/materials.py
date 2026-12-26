"""Every painted surface of Goldvale, drawn to the rules in docs/STYLE.md.

One recipe for all of them: one body colour, a darker one low down and in the gaps, a paler one
on worn edges, and a few long soft marks that follow the form. No grain, no speckle, no cracks.
Forms are smooth distances, so edges are always round. Each function returns a dict:

    colour  [N, N, 3] sRGB     height [N, N] 0..1, `depth` metres tall
    rough   number or [N, N]   metres size of one repeat      tint  made to be dyed
"""
import cv2
import numpy as np

from paintkit import *

SURFACES = {}

# The village's own colours (src/pieces/village/valley/models.js).
STRAW, STRAW_LIGHT, STRAW_LOW = '#e0b75c', '#f0cd74', '#a8772f'
WOOD, WOOD_LIGHT, WOOD_LOW, WOOD_GAP = '#92633f', '#c39a6c', '#6d4630', '#452d21'
STONE, STONE_LIGHT, STONE_LOW, STONE_GAP = '#a39f98', '#c9cdd0', '#7d7b7c', '#5a5148'
CREAM, CREAM_LOW = '#ffdca4', '#e2b375'


def surface(metres, depth, tint=False, pixels=1024):
    def register(fn):
        def run():
            m = dict(metres=metres, depth=depth, tint=tint, pixels=min(pixels, N), rough=0.9)
            m.update(fn())
            m['colour'] = clamp(m['colour']).astype(np.float32)
            m['height'] = clamp(m['height']).astype(np.float32)
            return m
        SURFACES[fn.__name__.replace('_', '-')] = run
        return run
    return register


# ---------------------------------------------------------------- the recipe

def tone(body, amount=0.10, seed=0, cells=2):
    """The body colour with broad, slow warm and cool patches."""
    drift = noise(cells, cells, seed)[..., None]
    return rgb(body) * (1 + drift * amount * np.array([1.0, 0.85, 0.6], np.float32))


def marks(fx, fy, seed, keep=0.5, bend=0.0):
    """Long soft strokes along X, 0..1. `fx` and `fy` are how many fit along and across."""
    y = Y + bend * noise(2, 2, seed + 7)
    a = noise(fx, fy, seed, y=y) + 0.35 * noise(fx, fy, seed + 3, x=X * 1.0 + 0.37, y=y)
    return smooth(1 - keep, 1 - keep + 0.55, a * 1.5 + 0.35)


def turned(fn, *args, **kw):
    return np.rot90(fn(*args, **kw))


def rounded(edge, radius):
    """Height of a pillow: 0 at its edge, level after `radius`."""
    t = clamp(edge / radius)
    return np.sqrt(np.maximum(0, 1 - (1 - t) ** 2))


def softened(edge, radius, melt=0.004):
    """The same shapes with round corners: distance to a smaller core, grown back by `radius`."""
    m = N // 8
    core = np.pad(edge < radius, m, mode='wrap').astype(np.uint8)
    away = cv2.distanceTransform(core, cv2.DIST_L2, 5)[m:-m, m:-m] / N
    return blur(np.where(edge < radius, radius - away, edge), melt * N)


def worn(edge, start, width):
    """A pale band just inside an edge."""
    return smooth(start, start + width * 0.35, edge) * smooth(start + width, start + width * 0.45, edge)


def courses(rows, seed, tabs=None, ragged=0.0, count=0, soft=0.25):
    """Overlapping rows, as on a roof. Gives (f, row, side, tab): f is 0 under the row above, 1 at the lip."""
    lip = 0.0
    for r in range(3):
        lip = lip + (strands(count or 8, seed + r, X + r * 0.31) - 0.5) * ragged / (r + 1) if ragged else lip
    v = Y * rows + lip + 0.10 * noise(2, 1, seed + 9)
    row = np.floor(v).astype(np.int32)
    f = v - row
    if tabs is None:
        return f, row % rows, None, None
    x = np.mod(X * tabs + 0.5 * (row % 2) + 0.12 * np.sin(row * 2.4), tabs)
    tab = np.floor(x).astype(np.int32)
    return f, row % rows, np.minimum(x - tab, 1 - x + tab) * 2, tab + tabs * (row % rows)


def pick(index, seed, lo=0.0, hi=1.0):
    return np.random.default_rng(seed).uniform(lo, hi, 4096).astype(np.float32)[index % 4096]


def turned_cells(cells, seed):
    a = cells.random(seed, 0, 2 * np.pi)
    return cells.dx * np.cos(a) + cells.dy * np.sin(a), -cells.dx * np.sin(a) + cells.dy * np.cos(a)


def pebbles(count, seed, share=1.0, size=1.0):
    """Separate rounded stones: distance inside (negative outside), and their cells."""
    cells = Cells(spread(count, seed), k=5)
    u, v = turned_cells(cells, seed + 1)
    r = size * cells.random(seed + 2, 0.55, 1.0) * 0.42 / np.sqrt(count)
    d = r - np.sqrt((u / 1.25) ** 2 + (v * 1.15) ** 2) - 0.10 * r * np.sin(3 * np.arctan2(v, u) + cells.id)
    return np.where(cells.random(seed + 3) < share, np.minimum(d, cells.edge), -1.0), cells


# ---------------------------------------------------------------------- wood

def wood_grain(seed, rows=20, knots=()):
    """Where the grain runs, bent round a few knots. Gives (soft dark lines, soft pale lines, knot)."""
    y, eye = Y + 0.012 * noise(2, 2, seed), np.zeros_like(X)
    for kx, ky, r in knots:
        dx, dy = np.mod(X - kx + 0.5, 1) - 0.5, np.mod(Y - ky + 0.5, 1) - 0.5
        q = np.exp(-(dx / (r * 3.2)) ** 2 - (dy / (r * 1.5)) ** 2)
        y = y - np.sign(dy) * q * r * 0.75 * smooth(0, r * 0.6, np.abs(dy))
        eye = np.maximum(eye, smooth(1.0, 0.55, np.hypot(dx / (r * 1.25), dy / (r * 0.72))))
    a = noise(2, rows, seed + 1, y=y) + 0.4 * noise(3, rows * 2, seed + 2, y=y)
    return smooth(0.18, 0.75, a), smooth(0.20, 0.80, -a), eye


@surface(2.0, 0.026)
def timber_planks():
    count = 5
    rng = np.random.default_rng(503)
    wide = rng.uniform(0.85, 1.2, count)
    top = np.concatenate([[0], np.cumsum(wide) / wide.sum()])
    v = np.mod(Y + 0.004 * noise(2, 2, 504), 1)
    row = np.clip(np.searchsorted(top, v, side='right') - 1, 0, count - 1)
    u = np.mod(X - ((np.arange(count) * 0.382 + 0.2) % 1)[row], 1)
    side, end = np.minimum(v - top[row], top[row + 1] - v), np.minimum(u, 1 - u)
    e = np.where((side < 0.022) & (end < 0.022), 0.022 - np.hypot(0.022 - side, 0.022 - end), np.minimum(side, end)) - 0.0045
    dark, pale, eye = wood_grain(505, 26, [(0.22, 0.31, 0.022), (0.74, 0.70, 0.018)])
    c = tone(WOOD, 0.06, 506) * (0.88 + 0.26 * pick(row, 507))[..., None]
    c = mix(c, rgb(WOOD_LOW), dark * 0.42)
    c = mix(c, rgb(WOOD_LIGHT), pale * 0.22)
    c = mix(c, rgb(WOOD_LOW), eye * 0.7)
    c = mix(c, rgb(WOOD_LOW), smooth(0.35, 1.0, (v - top[row]) / (top[row + 1] - top[row])) * 0.22)
    c = mix(c, rgb(WOOD_LIGHT), worn(e, 0.0, 0.016) * 0.75)
    c = mix(c, rgb(WOOD_GAP), smooth(0.0015, -0.0015, e))
    return dict(colour=c, height=0.94 * rounded(e, 0.020) - 0.05 * dark)


@surface(2.0, 0.016)
def timber_beam():
    dark, pale, eye = wood_grain(520, 22, [(0.30, 0.24, 0.026), (0.80, 0.66, 0.020)])
    c = tone(WOOD, 0.09, 521)
    c = mix(c, rgb(WOOD_LOW), dark * 0.50)
    c = mix(c, rgb(WOOD_LIGHT), pale * 0.32)
    c = mix(c, rgb(WOOD_LOW), eye * 0.75)
    return dict(colour=c, height=0.75 - 0.4 * dark + 0.15 * pale)


@surface(0.6, 0.012)
def cut_wood():
    x, y = X - 0.5, Y - 0.5
    a = np.arctan2(y, x)
    r = np.hypot(x, y) * (1 + 0.05 * np.sin(a * 2 + 1) + 0.03 * np.sin(a * 3))
    ring = 0.5 - 0.5 * np.cos((r / 0.45) ** 0.85 * 6.5 * 2 * np.pi)
    c = tone(CREAM, 0.05, 530)
    c = mix(c, rgb(CREAM_LOW), smooth(0.35, 1.0, ring) * 0.75)
    c = mix(c, rgb(CREAM_LOW), smooth(0.10, 0.0, r) * 0.7)
    split = smooth(0.014, 0.004, np.abs(np.sin(a - 0.9)) * r + 0.012 * (r / 0.4)) * smooth(0.05, 0.12, r) * (np.cos(a - 0.9) > 0)
    c = mix(c, rgb(WOOD), split * 0.8)
    c = mix(c, rgb(WOOD_LIGHT), smooth(0.415, 0.435, r) * 0.6)
    c = mix(c, rgb(WOOD_LOW), smooth(0.440, 0.455, r))
    return dict(colour=c, height=0.8 - 0.25 * ring - 0.5 * split - 0.3 * smooth(0.435, 0.46, r))


@surface(1.5, 0.034)
def bark():
    x = X + 0.030 * noise(2, 3, 540) + 0.008 * noise(5, 6, 541)
    cells = Cells(spread(34, 542, aspect=5.0), aspect=5.0, x=x)
    e = softened(cells.edge, 0.008, 0.002) - 0.0025
    c = tone('#86654a', 0.08, 543) * cells.random(544, 0.90, 1.10)[..., None]
    c = mix(c, rgb('#6b4d39'), turned(marks, 3, 16, 545, 0.55) * 0.35)
    c = mix(c, rgb('#b18f6d'), worn(e, 0.001, 0.016) * 0.55)
    c = mix(c, rgb('#54392b'), smooth(0.004, -0.004, e) * 0.85)
    return dict(colour=c, height=0.9 * blur(rounded(e, 0.030), 4))


# -------------------------------------------------------------------- roofs

@surface(1.2, 0.034)
def thatch():
    f, row, _, _ = courses(3, 550, ragged=0.10, count=14)
    straw = strands(38, 551, X + 0.010 * noise(3, 3, 552) + row * 0.37)
    fine = strands(80, 553, X + 0.006 * noise(3, 3, 552) + row * 0.19)
    c = tone(STRAW, 0.07, 554) * (0.94 + 0.10 * pick(row, 555))[..., None]
    c = mix(c, rgb(STRAW_LOW), smooth(0.45, 0.95, straw) * 0.38)
    c = mix(c, rgb(STRAW_LIGHT), smooth(0.55, 1.0, 1 - straw) * 0.35 + 0.18 * fine)
    c = mix(c, rgb(STRAW_LOW), smooth(0.40, 0.0, f) * 0.55)
    c = mix(c, rgb(STRAW_LIGHT), smooth(0.72, 0.93, f) * 0.60)
    c = mix(c, rgb('#9a6a2c'), smooth(0.10, 0.0, f) * 0.70)
    h = 0.18 + 0.66 * f + 0.10 * (1 - straw) + 0.05 * fine
    return dict(colour=c, height=blur(h * smooth(1.0, 0.86, f) + 0.18 * smooth(0.86, 1.0, f), 7))


@surface(1.2, 0.035)
def shingles():
    f, row, side, tab = courses(5, 560, tabs=6)
    lip = 0.93 - 0.20 * (1 - np.sqrt(np.maximum(0, 1 - (1 - side) ** 2.6))) - 0.05 * pick(tab, 561)
    under = smooth(0.0, 0.03, f - lip)                      # past the lip you see the row below
    e = np.minimum((lip - f) * 0.9, side * 0.42 - 0.030)
    c = tone('#94704e', 0.05, 562) * pick(tab, 563, 0.86, 1.12)[..., None]
    c = mix(c, rgb('#6d4d36'), turned(marks, 3, 30, 564, 0.5) * 0.35)
    c = mix(c, rgb('#6d4d36'), smooth(0.45, 0.0, f) * 0.45)
    c = mix(c, rgb('#c7a273'), worn(e, 0.0, 0.14) * 0.70)
    c = mix(c, rgb('#4a3224'), np.maximum(smooth(0.012, -0.012, e), under))
    return dict(colour=c, height=blur((0.30 + 0.62 * f) * smooth(-0.02, 0.14, e), 4))


# ------------------------------------------------------------- stone and walls

def stone_paint(c, e, h, up, seed, edge=0.02):
    c = mix(c, rgb(STONE_LOW), smooth(0.2, -0.9, up) * 0.45)
    c = mix(c, rgb(STONE_LIGHT), smooth(0.1, 0.9, up) * 0.40)
    return mix(c, rgb('#dddcd6'), worn(e, edge * 0.15, edge) * 0.40)


@surface(2.0, 0.085)
def stone_wall():
    points = spread(20, 578)
    cells = Cells(points, aspect=0.62, x=X + 0.012 * noise(3, 3, 571), y=Y + 0.012 * noise(3, 3, 572))
    e = softened(cells.edge, 0.040) - 0.009
    size = np.zeros(cells.count)
    np.maximum.at(size, cells.id.ravel(), cells.edge.ravel())
    up = -cells.dy / (size[cells.id] * 1.3)
    c = tone(STONE, 0.05, 573) * (1 + (cells.random(574) - 0.5)[..., None] * np.array([0.20, 0.17, 0.13]))
    c = stone_paint(c, e, None, up, 575, 0.030)
    c = mix(c, rgb(STONE_GAP), smooth(0.007, -0.009, e))
    lean = 0.5 + 0.5 * clamp((cells.dx * cells.random(576, -1, 1) + cells.dy * cells.random(577, -1, 1)) * 5, -1, 1)
    return dict(colour=c, height=blur(rounded(e, 0.060), 5) * (0.80 + 0.18 * lean))


@surface(3.0, 0.14)
def rock():
    # A few broad planes that melt into each other. The rock's shape comes from its model.
    rng = np.random.default_rng(580)
    pts = spread(9, 581)
    stack = []
    for px, py in pts:
        dx, dy = np.mod(X + 0.03 * noise(2, 2, 582) - px + 0.5, 1) - 0.5, np.mod(Y - py + 0.5, 1) - 0.5
        gx, gy = rng.uniform(-0.9, 0.9, 2)
        stack.append(rng.uniform(0.7, 1.0) - 3.2 * (dx * dx + dy * dy) + gx * dx + gy * dy)
    s = np.sort(np.stack(stack), 0)
    crest = s[-1] - s[-2]                                    # 0 where two planes meet
    h = norm(blur(s[-1], 9))
    up = (np.roll(h, -6, 0) - np.roll(h, 6, 0)) * N / 12 * 0.30
    c = tone(STONE, 0.07, 583)
    c = mix(c, rgb(STONE_LOW), smooth(0.1, -0.9, up) * 0.45)
    c = mix(c, rgb(STONE_LIGHT), smooth(0.0, 0.9, up) * 0.50)
    c = mix(c, rgb('#dcdbd5'), smooth(0.05, 0.0, crest) * smooth(0.45, 0.75, h) * 0.45)
    return dict(colour=c, height=h)


@surface(2.0, 0.012)
def daub():
    trowel = marks(3, 7, 590, 0.55, bend=0.10)
    c = tone('#ecd3a2', 0.05, 591)
    c = mix(c, rgb('#d2b07c'), trowel * 0.38)
    c = mix(c, rgb('#fae7bf'), marks(3, 6, 592, 0.45, bend=0.10) * 0.45)
    return dict(colour=c, height=0.5 + 0.18 * noise(2, 3, 593) - 0.28 * trowel)


# -------------------------------------------------------------------- ground

@surface(2.0, 0.040)
def meadow_soil():
    d, cells = pebbles(34, 600, share=0.55, size=1.1)
    c = tone('#8f653f', 0.09, 601)
    c = mix(c, rgb('#6f4a2f'), smooth(0.1, 0.8, noise(4, 4, 602)) * 0.45)
    c = mix(c, rgb('#ab7e52'), smooth(-0.003, 0.022, d) * 0.60)
    return dict(colour=c, height=0.40 + 0.12 * noise(3, 3, 603) + 0.30 * blur(rounded(d, 0.05), 5))


@surface(2.0, 0.13)
def ploughed_soil():
    v = Y * 5 + 0.10 * noise(3, 3, 610) + 0.05 * noise(7, 5, 611)
    ridge = 0.5 + 0.5 * np.cos(2 * np.pi * v)
    clod, _ = pebbles(60, 612, share=0.6)
    c = tone('#8a5a3a', 0.07, 613)
    c = mix(c, rgb('#54331f'), smooth(0.55, 0.05, ridge) * 0.75)
    c = mix(c, rgb('#b27d50'), smooth(0.70, 1.0, ridge) * 0.55)
    c = mix(c, rgb('#a26f47'), smooth(0, 0.02, clod) * 0.45)
    return dict(colour=c, height=0.08 + 0.72 * ridge ** 0.8 + 0.12 * blur(rounded(clod, 0.03), 4))


@surface(2.0, 0.022)
def packed_path():
    d, cells = pebbles(40, 620, share=0.30, size=0.85)
    c = tone('#d9b684', 0.06, 621)
    c = mix(c, rgb('#bd9562'), marks(2, 6, 622, 0.45, bend=0.12) * 0.40)
    c = mix(c, rgb('#ecd1a2'), marks(2, 5, 623, 0.45, bend=0.12) * 0.40)
    c = mix(c, rgb('#a8835a'), smooth(-0.008, 0.0, d) * 0.45)
    c = mix(c, rgb('#c3b49b') * cells.random(624, 0.92, 1.08)[..., None], smooth(-0.001, 0.003, d))
    return dict(colour=c, height=0.40 + 0.12 * noise(2, 3, 625) + 0.35 * blur(rounded(d, 0.03), 4))


@surface(1.5, 0.045)
def gravel():
    cells = Cells(spread(70, 630), x=X + 0.006 * noise(5, 5, 631), y=Y + 0.006 * noise(5, 5, 632))
    e = softened(cells.edge, 0.026, 0.003) - 0.007
    c = tone('#b1a48f', 0.05, 633) * (1 + (cells.random(634) - 0.5)[..., None] * np.array([0.24, 0.20, 0.14]))
    c = mix(c, rgb('#d8ccb5'), smooth(0.012, 0.032, e) * 0.35)
    c = mix(c, rgb('#7b6449'), smooth(0.005, -0.006, e))
    return dict(colour=c, height=blur(rounded(e, 0.036), 4) * cells.random(635, 0.65, 0.95))


@surface(2.0, 0.030)
def forest_floor():
    c = tone('#7a6238', 0.10, 640)
    c = mix(c, rgb('#6f8038'), smooth(0.0, 0.7, noise(2, 3, 641)) * 0.65)
    h = 0.30 + 0.12 * noise(3, 3, 642)
    for layer, (count, colours) in enumerate([(30, ('#a87a3c', '#8f6233')), (24, ('#c98f42', '#b26a35'))]):
        cells = Cells(spread(count, 643 + layer), k=5)
        u, v = turned_cells(cells, 650 + layer)
        size = cells.random(655 + layer, 0.050, 0.072)
        t = clamp(np.abs(u) / size)
        d = size * 0.42 * (1 - t ** 2) - np.abs(v - 0.25 * u * u / size)
        on = smooth(-0.0012, 0.0012, d) * (np.abs(u) < size) * (cells.random(660 + layer) < 0.75)
        leaf = mix(rgb(colours[0]), rgb(colours[1]), cells.random(662 + layer))
        leaf = mix(leaf, rgb('#e2b566'), smooth(0.004, 0.0, np.abs(v - 0.25 * u * u / size)) * 0.45)
        c = mix(c * (1 - 0.28 * smooth(-0.012, 0.0, d) * (np.abs(u) < size * 1.1) * (on < 0.5) * (cells.random(660 + layer) < 0.75))[..., None], leaf, on)
        h = np.maximum(h, on * (0.55 + 0.22 * layer + 0.15 * u / size))
    return dict(colour=c, height=h)


@surface(1.5, 0.035)
def turf():
    e, f, tab = locks(5, 14, 670, tip=2.2, sway=0.9, vary=0.20)
    c = tone('#7fa63b', 0.12, 672) * pick(tab, 673, 0.92, 1.08)[..., None]
    c = mix(c, rgb('#5c832f'), smooth(0.70, 0.10, f) * 0.60)
    c = mix(c, rgb('#b5bf4c'), smooth(0.50, 1.0, f) * 0.70)
    c = mix(c, rgb('#5c832f'), smooth(0.14, 0.0, e) * 0.45)
    return dict(colour=c, height=blur(0.15 + 0.55 * f + 0.25 * clamp(e), 5))


# ------------------------------------------------------------ cloth and leather

def weave(count, seed, lean=1):
    """Soft diagonal ribs, 0..1."""
    wave = X * count + lean * Y * count + 0.35 * noise(3, 3, seed)
    return 0.5 + 0.5 * np.cos(2 * np.pi * wave)


@surface(0.30, 0.00045, tint=True)
def wool():
    w = weave(12, 680)
    c = tone('#ddd2bd', 0.06, 682, 3) * (0.98 + 0.025 * w)[..., None]
    return dict(colour=c, height=w * 0.9, rough=0.95)


@surface(0.24, 0.0003, tint=True, pixels=512)
def linen():
    slub = marks(2, 14, 693, 0.45)
    c = mix(tone('#eadfc8', 0.04, 692), rgb('#d9caae'), slub * 0.15)
    return dict(colour=c, height=0.3 + 0.5 * slub, rough=0.92)


@surface(0.24, 0.0024, pixels=512)
def woven_band():
    # Our banner sign, an egg in a ring, with an ear of wheat between each pair.
    c, h = tone('#a8452f', 0.04, 700), np.full((N, N), 0.35, np.float32)
    x, y = np.mod(X * 2, 1) - 0.5, Y - 0.5
    r = np.hypot(x / 0.26, (y + 0.02) / (0.30 - 0.05 * np.sign(y) * smooth(0, 0.3, np.abs(y))))
    egg = np.maximum(smooth(0.03, -0.03, np.abs(r - 0.85) - 0.13), smooth(0.03, -0.03, r - 0.42))
    x2 = np.mod(X * 2 + 0.5, 1) - 0.5
    ear = np.zeros_like(X)
    for k in range(5):
        for s in (-1, 1):
            u, v = s * x2 - 0.065, y - (-0.22 + k * 0.105)
            p, q = u * 0.62 - v * 0.78, u * 0.78 + v * 0.62
            ear = np.maximum(ear, smooth(1.08, 0.92, np.hypot(p / 0.075, q / 0.034)))
    ear = np.maximum(ear, smooth(0.016, 0.010, np.abs(x2)) * smooth(0.36, 0.34, np.abs(y)))
    rail = smooth(0.012, 0.0, np.abs(np.abs(y) - 0.42) - 0.022)
    for mask, colour in ((egg, '#f3dcae'), (ear, '#e6b04a'), (rail, '#e6b04a')):
        c, h = mix(c, rgb(colour), mask), h + 0.45 * mask
    w = weave(20, 701)
    return dict(colour=c * (0.95 + 0.06 * w)[..., None], height=h * (0.9 + 0.1 * w), rough=0.95)


@surface(0.5, 0.0020)
def leather():
    crease = marks(2, 5, 710, 0.28, bend=0.25)
    c = tone('#8f5a37', 0.10, 711)
    c = mix(c, rgb('#b98152'), smooth(0.0, 0.8, noise(3, 3, 712)) * 0.35)
    c = mix(c, rgb('#6c3f27'), crease * 0.45)
    return dict(colour=c, height=0.6 + 0.2 * noise(3, 3, 713) - 0.4 * crease, rough=0.72)


def locks(rows, tabs, seed, tip=2.4, sway=0.35, vary=0.18):
    """Overlapping pointed tufts, tips down: (distance inside the tip, f, tab)."""
    v = Y * rows + 0.12 * noise(2, 2, seed)
    best, info = np.full((N, N), -9.0, np.float32), np.zeros((N, N, 2), np.float32)
    for back in (1, 0):                                       # the row above lies on top
        row = np.floor(v).astype(np.int32) - back
        f = (v - row) / 2.0
        x = X * tabs + 0.5 * (row % 2) + sway * f * f * np.sin(row * 1.7 + 1) + 0.06 * noise(3, 3, seed + 1)
        tab = np.floor(x).astype(np.int32) % tabs + tabs * (row % rows)
        side = np.abs(x - np.floor(x) - 0.5) * 2
        length = 0.98 - vary * pick(tab, seed + 2)
        d = (1 - clamp(f / length) ** tip) * 1.25 - side
        on = (d > 0) if back else (best <= 0)
        best = np.where(on, d, best)
        info[on] = np.stack([f / length, tab], -1)[on]
    return best, info[..., 0], info[..., 1].astype(np.int32)


@surface(0.5, 0.005, tint=True)
def fur():
    e, f, tab = locks(4, 9, 720)
    c = tone('#e6d9c4', 0.04, 721) * pick(tab, 722, 0.93, 1.05)[..., None]
    c = mix(c, rgb('#b59f86'), smooth(0.65, 0.10, f) * 0.60)
    c = mix(c, rgb('#fbf3e2'), smooth(0.55, 0.95, f) * 0.70)
    c = mix(c, rgb('#b59f86'), smooth(0.10, 0.0, e) * 0.35)
    fine = strands(60, 724, X + 0.01 * noise(3, 3, 725))
    c = c * (0.95 + 0.08 * fine)[..., None]
    return dict(colour=c, height=blur(0.10 + 0.55 * f + 0.25 * clamp(e) + 0.08 * fine, 3), rough=0.95)


# --------------------------------------------------------------------- metal

def hammered(count, seed):
    cells = Cells(spread(count, seed), k=4)
    return norm(blur(1 - (cells.near * np.sqrt(count)) ** 2, 5)), cells


@surface(0.5, 0.0024)
def iron():
    dent, cells = hammered(26, 730)
    c = tone('#7d7a78', 0.06, 731)
    c = mix(c, rgb('#a7a39c'), (1 - dent) * 0.40)
    c = mix(c, rgb('#8a6a55'), smooth(0.35, 0.9, noise(3, 3, 732)) * 0.30)
    return dict(colour=c, height=1 - 0.9 * dent, rough=0.52 + 0.10 * noise(2, 2, 733))


@surface(0.5, 0.0018)
def bronze():
    dent, cells = hammered(20, 740)
    c = tone('#b98343', 0.06, 741)
    c = mix(c, rgb('#e0b069'), (1 - dent) * 0.45)
    c = mix(c, rgb('#7f8a62'), smooth(0.45, 0.95, noise(3, 3, 742)) * 0.30)
    return dict(colour=c, height=1 - 0.9 * dent, rough=0.45 + 0.10 * noise(2, 2, 743))


# ------------------------------------------------------- people and dragons

@surface(0.4, 0.0004, tint=True)
def skin():
    c = tone('#f3d6bf', 0.02, 750)
    c = mix(c, rgb('#eec0a4'), smooth(0.0, 0.9, noise(3, 3, 751)) * 0.35)
    return dict(colour=c, height=0.5 + 0.2 * noise(4, 4, 752), rough=0.62)


@surface(0.3, 0.004, tint=True)
def hair():
    x = X + 0.05 * noise(2, 2, 760)
    n = 11
    lock = np.floor(np.mod(x, 1) * n)
    u = np.abs(np.mod(x * n, 1) - 0.5) * 2
    c = tone('#c9bba6', 0.04, 761) * pick(lock.astype(np.int32), 762, 0.90, 1.08)[..., None]
    c = mix(c, rgb('#eee3cf'), smooth(0.65, 0.0, u) * 0.45)
    c = mix(c, rgb('#8d7c69'), smooth(0.62, 1.0, u) * 0.60)
    fine = strands(44, 763, x)
    c = c * (0.95 + 0.08 * fine)[..., None]
    return dict(colour=c, height=0.85 * np.sqrt(1 - u ** 2 * 0.95) + 0.12 * fine, rough=0.55)


@surface(0.5, 0.005, tint=True)
def horn():
    v = Y * 6 + 0.25 * noise(2, 2, 770) + 0.20 * noise(3, 2, 771)
    f = np.mod(v, 1)
    c = tone('#ddcaa6', 0.05, 772)
    c = mix(c, rgb('#ab8f69'), smooth(0.40, 0.0, f) * 0.55)
    c = mix(c, rgb('#f7ebcd'), smooth(0.55, 0.92, f) * 0.55)
    c = mix(c, rgb('#b79b73'), turned(marks, 2, 9, 773, 0.4) * 0.22)
    return dict(colour=c, height=blur(0.25 + 0.65 * f * smooth(1.0, 0.82, f), 5), rough=0.58)


@surface(0.8, 0.009, tint=True)
def hide():
    # Broad scales that overlap downwards, with round tips.
    e, f, tab = locks(7, 7, 780, tip=4.5, sway=0.0, vary=0.10)
    lip = smooth(0.34, 0.04, e)
    c = tone('#c9c2b6', 0.05, 783) * pick(tab, 784, 0.93, 1.06)[..., None]
    c = mix(c, rgb('#968f86'), smooth(0.75, 0.25, f) * 0.45)
    c = mix(c, rgb('#ece6d8'), lip * smooth(0.45, 0.85, f) * 0.65)
    c = mix(c, rgb('#857d75'), smooth(0.07, 0.0, e) * 0.40)
    h = 0.12 + 0.50 * f + 0.34 * rounded(e, 0.55)
    return dict(colour=c, height=blur(h, 5), rough=0.68)


@surface(1.0, 0.007, tint=True)
def membrane():
    # A few long veins that fork, and nothing else.
    vein = np.zeros((N, N), np.float32)
    for k, (count, width, sway, seed) in enumerate([(3, 0.016, 0.06, 790), (6, 0.008, 0.10, 792)]):
        x = X * count + count * sway * noise(1, 2, seed) + 0.25 * k
        d = np.abs(np.mod(x, 1) - 0.5) / count
        vein = np.maximum(vein, smooth(width, width * 0.15, d) * (1 - 0.45 * k))
    c = tone('#e3cdb8', 0.06, 794)
    c = mix(c, rgb('#f6e6d2'), smooth(0.0, 0.9, noise(2, 2, 795)) * 0.40)
    c = mix(c, rgb('#b48f7a'), vein * 0.60)
    return dict(colour=c, height=0.3 + 0.55 * blur(vein, 4) + 0.10 * noise(2, 3, 796), rough=0.66)


@surface(1.0, 0.016)
def carved_band():
    # One long stem with leaves like ears of wheat, cut out of a beam.
    stem_y = 0.5 + 0.16 * np.sin(2 * np.pi * X)
    slope = np.cos(np.arctan(0.16 * 2 * np.pi * np.cos(2 * np.pi * X)))
    d = 0.026 - np.abs(Y - stem_y) * slope
    for k in range(10):
        t = (k + 0.5) / 10
        s = 1 if k % 2 else -1
        ang = np.arctan(0.16 * 2 * np.pi * np.cos(2 * np.pi * t)) + s * 0.72
        cx, cy = t + 0.085 * np.cos(ang), 0.5 + 0.16 * np.sin(2 * np.pi * t) + 0.085 * np.sin(ang)
        dx, dy = np.mod(X - cx + 0.5, 1) - 0.5, Y - cy
        u, v = dx * np.cos(ang) + dy * np.sin(ang), -dx * np.sin(ang) + dy * np.cos(ang)
        d = np.maximum(d, 0.036 * (1 - clamp(np.abs(u) / 0.080) ** 2.2) - np.abs(v) - np.maximum(0, np.abs(u) - 0.080))
    d = np.maximum(d, 0.040 - np.abs(np.abs(Y - 0.5) - 0.455))
    dark, pale, _ = wood_grain(800, 18)
    raised = smooth(-0.002, 0.004, d)
    c = mix(tone(WOOD_LOW, 0.05, 801), tone(WOOD, 0.05, 801), raised)
    c = mix(c, rgb(WOOD_LOW) * 0.85, dark * 0.25)
    c = mix(c, rgb('#d6a46c'), worn(d, 0.0, 0.022) * 0.70)
    c = mix(c, rgb(WOOD_GAP), smooth(-0.022, 0.0, d) * (1 - raised) * 0.60)
    return dict(colour=c, height=blur(0.15 + 0.78 * rounded(d, 0.030), 3))
