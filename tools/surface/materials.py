"""The painted surfaces. Each function returns a dict:

    colour  sRGB, [N, N, 3]            height  0..1, [N, N]
    rough   0..1, [N, N] or a number   depth   metres from height 0 to 1
    metres  size of one tile           tint    True when made pale, to be dyed in the game
    pixels  size of the saved files; fine cloth repeats so often that 512 is plenty

All designs are our own and drawn by this code; nothing is sampled from a picture.
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

from paintkit import *

ALONG_U, ALONG_V = np.zeros((N, N), np.float32), np.full((N, N), np.pi / 2, np.float32)
SURFACES = {}


def surface(metres, depth, tint=False, pixels=N):
    def register(fn):
        name = fn.__name__.replace('_', '-')
        SURFACES[name] = lambda: {'rough': 0.85, 'metres': metres, 'depth': depth, 'tint': tint, 'pixels': pixels, **fn()}
        return fn
    return register


# ---------------------------------------------------------------------- wood

def grain(seed, stretch=3, bands=26, knots=9):
    """Flowing wood grain along U. Returns (rings 0..1, knot mask, direction)."""
    rng = np.random.default_rng(seed)
    y = Y + 0.018 * fbm(stretch, 6, 3, seed)
    mask = np.zeros((N, N), np.float32)
    for kx, ky in spread(knots, seed, 0.6):
        dx = np.mod(X - kx + 0.5, 1) - 0.5
        dy = np.mod(Y - ky + 0.5, 1) - 0.5
        r = rng.uniform(0.010, 0.02)
        near = np.exp(-(dx / (r * 5)) ** 2 - (dy / (r * 2.2)) ** 2)
        y = y - np.tanh(dy / r) * near * r * 1.3
        mask = np.maximum(mask, np.exp(-((dx / (r * 1.5)) ** 2 + (dy / r) ** 2) ** 1.5))
    v = np.mod(y, 1)
    wave = v * bands + 1.6 * noise(stretch, 9, seed + 5, X, v)
    rings = 0.5 + 0.5 * np.sin(wave * 2 * np.pi)
    rings = rings ** 0.7 * 0.6 + 0.4 * norm(noise(4, 130, seed + 6, X, v) + 0.7 * noise(8, 230, seed + 7, X, v))
    gy, gx = np.gradient(blur(y, 2))
    return rings.astype(np.float32), mask, np.arctan2(-gx, gy + 1e-6).astype(np.float32)


@surface(2.0, 0.030)
def timber_planks():
    rng = np.random.default_rng(3)
    widths = np.array([1.0, 1.25, 0.85, 1.15, 0.95, 1.3, 0.9])
    tops = np.concatenate([[0], np.cumsum(widths) / widths.sum()])
    wander = 0.0035 * fbm(4, 3, 3, 11)
    v = np.mod(Y + wander, 1)
    row = np.clip(np.searchsorted(tops, v, side='right') - 1, 0, len(widths) - 1)
    joints = rng.random(len(widths))
    u = np.mod(X - joints[row] + 0.0015 * noise(3, 14, 12), 1)
    along = np.minimum(u, 1 - u)
    across = np.minimum(v - tops[row], tops[row + 1] - v)
    chip = 0.0035 * np.maximum(0, fbm(24, 40, 3, 13))
    edge = np.minimum(across - chip, along * 0.9 - 0.0016 * np.maximum(0, noise(3, 44, 14)))
    rings, knots, flow = grain(21, knots=12)
    shift = rng.integers(0, N, len(widths))
    # Give every plank its own piece of the grain.
    index = (COLS.astype(int) + shift[row]) % N
    rings, knots, flow = (a[ROWS.astype(int), index] for a in (rings, knots, flow))
    form = smooth(0.0, 0.011, edge) * 0.5 + smooth(0.0, 0.028, edge) * 0.12
    tilt = (v - tops[row]) / (tops[row + 1] - tops[row]) - 0.5
    # Cut the faces first and the gaps afterwards, so that tool marks never bridge a joint.
    face = 0.5 + 0.10 * (rings - 0.5) + 0.05 * fbm(6, 30, 3, 17) - 0.10 * knots
    face = sculpt(face, flow, [(110, 12), (60, 7)], 19, opacity=0.6, coverage=1.3) - 0.5
    h = form + tilt * rng.uniform(-0.12, 0.12, len(widths))[row] + rng.uniform(0, 0.12, len(widths))[row]
    h = h + form * face
    split = smooth(0.13, 0.01, along) * smooth(0.90, 0.97, norm(noise(2, 60, 18)))
    h = clamp(h - split * 0.30 * form)
    tone = 0.46 + 0.26 * (rings - 0.5) + rng.uniform(-0.16, 0.16, len(widths))[row] + 0.16 * fbm(3, 5, 3, 20)
    c = ramp(tone, '#3d2a20', '#6b4a31', '#94693f', '#b98c58', '#d3b07c')
    grey = smooth(0.35, 0.8, norm(fbm(3, 6, 3, 23)) + 0.25 * rings)
    c = mix(c, ramp(tone, '#4a4440', '#847a6c', '#b5a88f'), grey * 0.55)
    c = mix(c, rgb('#4a2c1c'), clamp(knots * 1.1) * 0.75)
    nails = np.zeros((N, N), np.float32)
    middle = (tops[row] + tops[row + 1]) / 2
    for side in (0.022, 0.978):
        for off in (-0.028, 0.028):
            d = np.hypot((u - side), (v - middle - off))
            nails = np.maximum(nails, smooth(0.0068, 0.0048, d))
            h = h - 0.10 * np.exp(-(d / 0.010) ** 2)
            c = mix(c, rgb('#5a3420'), np.exp(-(np.abs(v - middle - off) / 0.006) ** 2 - (np.abs(u - side) / 0.02) ** 2) * 0.35)
    c = paint(c, flow, [(120, 16), (70, 8), (36, 4)], 24, jitter=0.03)
    c = shade(c, h, '#2b1a1c', '#e2c08c', rim=0.5)
    h = clamp(h + nails * 0.14)
    c = mix(c, mix(rgb('#3b3634'), rgb('#77706a'), smooth(0, 0.008, Y * 0 + nails * 0.006)), nails)
    return {'colour': c, 'height': h, 'rough': clamp(0.88 - 0.14 * rings - 0.3 * nails)}


@surface(2.0, 0.035)
def timber_beam():
    """Axe-hewn timber: long shallow cuts and drying cracks."""
    rings, knots, flow = grain(41, bands=15, knots=5)
    pts = spread(150, 42, 0.32)
    cells = Cells(pts, 0.32, X + 0.02 * noise(5, 9, 43), Y)
    bowl = (cells.dx * 0.32) ** 2 + (cells.dy * 0.8) ** 2
    h = 0.62 + cells.random(44, -0.10, 0.10) - norm(bowl) * -0.16 + cells.dy * cells.random(45, -2.4, 2.4)
    h = h + 0.07 * (rings - 0.5)
    crack = np.zeros((N, N), np.float32)
    rng = np.random.default_rng(46)
    bend = 0.010 * noise(5, 3, 47) + 0.003 * noise(18, 5, 48)
    for cx, cy in spread(17, 46, 0.25):
        reach = rng.uniform(0.08, 0.26)
        along = (np.mod(X - cx + 0.5, 1) - 0.5) / reach
        away = np.abs(np.mod(Y + bend + 0.012 * along * rng.uniform(-1, 1) - cy + 0.5, 1) - 0.5)
        wide = 0.0042 * np.sqrt(np.maximum(0, 1 - along ** 2))
        crack = np.maximum(crack, smooth(0.0015, -0.0015, away - wide) * (np.abs(along) < 1))
    h = sculpt(clamp(h), flow, [(130, 26), (70, 14)], 49, opacity=0.75, coverage=1.6)
    h = clamp(h - crack * 0.55 - knots * 0.10)
    tone = 0.45 + 0.20 * (rings - 0.5) + cells.random(50, -0.09, 0.09) + 0.18 * fbm(3, 4, 3, 51)
    c = ramp(tone, '#33221c', '#5c3f2b', '#855c39', '#aa7c4c', '#c79f69')
    c = mix(c, rgb('#43271a'), clamp(knots) * 0.75)
    c = paint(c, flow, [(150, 24), (80, 11), (40, 5)], 52, jitter=0.03)
    c = shade(c, h, '#241619', '#d9b27a', rim=0.6)
    return {'colour': c, 'height': h, 'rough': clamp(0.84 - 0.10 * rings)}


@surface(0.6, 0.06)
def cut_wood():
    """The sawn end of a log. One disc, centred, not a tile."""
    x, y = X - 0.5, Y - 0.5
    a = np.arctan2(y, x)
    wob = 0.016 * np.sin(a * 2 + 1) + 0.010 * np.sin(a * 5 + 2) + 0.006 * np.sin(a * 9)
    r = np.hypot(x * 1.03 + 0.01, y) + wob * np.hypot(x, y) * 2.4
    ring = 0.5 + 0.5 * np.sin((r * 34 + 0.9 * np.sin(r * 23) + 0.35 * fbm(7, 7, 2, 61)) * 2 * np.pi)
    rng = np.random.default_rng(62)
    crack = np.zeros((N, N), np.float32)
    for k in range(6):
        at = k / 6 * 2 * np.pi + rng.uniform(-0.25, 0.25)
        bend = 0.035 * np.sin(r * 17 + k * 3) + 0.03 * fbm(9, 9, 2, 67)
        d = np.abs(np.angle(np.exp(1j * (a - at - bend)))) * r
        inner = rng.uniform(0.02, 0.25)
        wide = 0.0065 * clamp((r - inner) / 0.35)
        crack = np.maximum(crack, smooth(0.0016, -0.0012, d - wide) * (r > inner))
    bark = smooth(0.432, 0.440, r)
    h = 0.72 - 0.05 * ring - 0.5 * crack + 0.10 * bark * (1 + noise(30, 30, 63))
    h = h * smooth(0.487, 0.474, r)
    tone = 0.62 - 0.22 * ring + 0.10 * fbm(4, 4, 3, 64) - 0.25 * smooth(0.12, 0.0, r) + 0.1 * smooth(0.36, 0.42, r)
    c = ramp(tone, '#7d4f2c', '#b98149', '#dcb274', '#f0d49c')
    c = mix(c, ramp(0.5 + 0.4 * noise(24, 24, 65), '#38261f', '#5f4433'), bark)
    c = paint(c, np.mod(a + np.pi / 2, np.pi).astype(np.float32), [(46, 9), (26, 4)], 66)
    c = shade(c, h, '#3a2018', '#ffe6b4', rim=0.4)
    return {'colour': c, 'height': clamp(h), 'rough': 0.86}


@surface(1.5, 0.075)
def bark():
    y, x = Y + 0.02 * fbm(8, 3, 2, 70), X + 0.022 * fbm(4, 5, 3, 71)
    cells = Cells(spread(95, 72, 3.4), 3.4, x, y)
    e = cells.edge - 0.0035 * np.abs(noise(40, 24, 73)) 
    plate = smooth(0.001, 0.016, e)
    h = plate * (0.62 + cells.random(74, -0.12, 0.16)) + plate * cells.dx * cells.random(75, -5, 5)
    h = h + plate * (0.10 * fbm(34, 6, 3, 76) + 0.06 * noise(12, 44, 77))
    flow = ALONG_V + 0.35 * noise(5, 4, 78)
    h = clamp(sculpt(clamp(h), flow, [(70, 16), (36, 9)], 79, opacity=0.8, coverage=1.5))
    tone = 0.34 + 0.42 * h + cells.random(80, -0.10, 0.10) + 0.12 * fbm(4, 4, 3, 81)
    c = ramp(tone, '#2a1d1c', '#553c2f', '#7d5f49', '#a18468', '#bfa588')
    lichen = smooth(0.68, 0.80, norm(fbm(7, 7, 4, 82)) * 0.75 + 0.25 * h) * plate
    c = mix(c, ramp(0.5 + 0.5 * noise(20, 20, 83), '#77805a', '#a7ab7c'), lichen * 0.7)
    c = paint(c, flow, [(64, 14), (34, 7), (18, 4)], 84, jitter=0.035)
    c = shade(c, h, '#1c1318', '#d0b492', rim=0.45)
    return {'colour': c, 'height': h, 'rough': 0.93}


# --------------------------------------------------------------------- roofs

@surface(1.2, 0.09)
def thatch():
    """Bundled straw in overlapping courses, laid stalk by stalk."""
    rng = np.random.default_rng(90)
    courses = 3
    base = np.zeros((N, N, 4), np.float32)
    base[..., :3] = rgb('#3a2719')
    canvas = Canvas(base)
    stalks = []
    for course in range(courses):
        for k in range(5200):
            t = rng.random() ** 0.8
            stalks.append((course, rng.random(), t))
    hang = 0.040 * noise(5, 3, 91) + 0.022 * noise(13, 3, 96)
    lay = 0.20 * noise(6, 6, 92) + 0.10 * noise(17, 9, 93)
    tone = 0.10 * noise(5, 6, 94) + 0.10 * noise(23, 3, 95)
    for course, x, t in stalks:
        col = int(x * N)
        row = (course + 1 - t * 0.92) / courses * N
        row += hang[int(row) % N, col] * N
        lean = np.pi / 2 + lay[int(row) % N, col] + rng.normal(0, 0.07)
        width = int(rng.choice([6, 7, 8, 10]))
        a, along, across = brush(int(rng.choice([110, 140, 170])), width, int(round(lean * 36 / np.pi)) % 72, int(rng.integers(5)))
        round_ = np.sqrt(np.maximum(0, 1 - (across / (width / 2)) ** 2))
        body = 0.18 + 0.62 * (1 - t) + 0.10 * rng.random()
        shine = clamp(0.50 + tone[int(row) % N, col] + rng.normal(0, 0.12) - 0.20 * t)
        colour = ramp(np.full((1, 1), shine), '#4f3b28', '#80663f', '#a98c58', '#c9b180', '#ddcfa8')[0, 0]
        value = np.empty((*a.shape, 4), np.float32)
        value[..., :3] = colour * (0.72 + 0.32 * round_[..., None])
        value[..., 3] = body + 0.10 * round_
        canvas.put(row, col, np.minimum(1, a * 1.8), value, by_height=True)
    out = canvas.image()
    h, c = clamp(out[..., 3]), clamp(out[..., :3])
    c = shade(c, h, '#2a1a18', '#fff0c0', cav=0.75, rim=0.25)
    return {'colour': c, 'height': h, 'rough': 0.9}


@surface(1.2, 0.05)
def shingles():
    """Split-wood shingles with rounded, uneven butts."""
    rng = np.random.default_rng(100)
    rows, per = 6, 9
    best = np.full((N, N), -1.0, np.float32)
    ident = np.zeros((N, N), np.int32)
    local = np.zeros((N, N), np.float32)
    rim = np.zeros((N, N), np.float32)
    wob = 0.004 * noise(14, 14, 101)
    for r in range(rows):
        for k in range(per):
            i = r * per + k
            cx = (k + 0.5 * (r % 2) + rng.uniform(-0.07, 0.07)) / per
            w = rng.uniform(0.90, 1.0) / per / 2
            bottom = (r + 1 + rng.uniform(-0.09, 0.09)) / rows
            dx = np.mod(X + wob - cx + 0.5, 1) - 0.5
            up = np.mod(bottom - Y + wob, 1)
            curve = 0.030 * (np.abs(dx) / w) ** 2.6 + 0.007 * rng.uniform(-1, 1) * dx / w
            d = np.minimum(w - np.abs(dx), (up - curve) * 0.9)
            inside = (d > 0) & (up < 1.75 / rows)
            z = 0.95 - 0.48 * up * rows + rng.uniform(-0.05, 0.05) + rng.uniform(-0.08, 0.08) * dx / w
            z = z - 0.22 * smooth(0.010, 0.0, d)
            take = inside & (z > best)
            best[take], ident[take], local[take], rim[take] = z[take], i, up[take], d[take]
    shift = rng.integers(0, N, rows * per)
    rings, knots, _ = grain(103, bands=44, knots=3)
    rings = rings.T[ROWS.astype(int), (COLS.astype(int) + shift[ident]) % N]
    h = clamp(best + 0.07 * (rings - 0.5))
    h = clamp(sculpt(h, ALONG_V, [(56, 8), (30, 5)], 104, opacity=0.5, coverage=1.2))
    tone = 0.50 + rng.uniform(-0.17, 0.17, rows * per)[ident] + 0.24 * (rings - 0.5) - 0.16 * local * rows + 0.1 * fbm(3, 3, 3, 105)
    c = ramp(tone, '#30262a', '#5b4a43', '#83705f', '#aa947a', '#cbb797')
    warm = rng.random(rows * per)[ident]
    c = mix(c, ramp(tone, '#3b241c', '#7a4f33', '#b17c4c', '#d2a56e'), smooth(0.45, 0.95, warm) * 0.7)
    c = paint(c, ALONG_V, [(64, 12), (36, 6), (18, 4)], 106, jitter=0.032)
    under = np.roll(best, 14, 0) - best
    c = c * (1 - 0.55 * smooth(0.12, 0.5, blur(np.maximum(under, 0), 5)))[..., None]
    c = shade(c, h, '#1f1720', '#e6d3b0', rim=0.6)
    return {'colour': c, 'height': h, 'rough': 0.88}


# --------------------------------------------------------- stone and plaster

def facets(cells, seed, slope):
    return cells.dx * cells.random(seed, -slope, slope) + cells.dy * cells.random(seed + 1, -slope, slope)


@surface(2.0, 0.12)
def stone_wall():
    """Dry-stacked field stones, small stones packed into the gaps."""
    rng = np.random.default_rng(110)
    pts = []
    for r, count in enumerate([4, 6, 3, 5, 7, 4]):
        gaps = rng.uniform(0.7, 1.35, count)
        at = (np.cumsum(gaps) - gaps / 2) / gaps.sum() + rng.random()
        pts += [[a, (r + 0.5 + rng.uniform(-0.16, 0.16)) / 6] for a in at]
    x, y = X + 0.016 * fbm(5, 5, 3, 111), Y + 0.016 * fbm(5, 5, 3, 112)
    cells = Cells(np.mod(np.array(pts), 1), 0.62, x, y)
    small = Cells(spread(420, 113), 1.0, x, y)
    inner = cells.edge - 0.009
    round_ = 1 - (1 - smooth(-0.03, 0.10, inner)) ** 2
    dome = smooth(0.0, 0.016, inner) * 0.45 + 0.55 * np.sqrt(clamp(inner / 0.085)) * smooth(0, 0.01, inner)
    dome = dome * round_
    big = dome * (0.72 + cells.random(114, -0.06, 0.10)) + dome * facets(cells, 115, 1.0)
    cut = Cells(spread(110, 117), 1.0, x, y)
    big = big + dome * facets(cut, 118, 1.7)
    chips = np.sqrt(smooth(0.0, 0.018, small.edge)) * (0.14 + small.random(120, 0.0, 0.16))
    h = np.maximum(big, chips)
    is_big = smooth(-0.02, 0.05, big - chips)
    flow = (cells.random(121, 0, np.pi) + 0.8 * noise(5, 5, 122)).astype(np.float32)
    h = clamp(sculpt(clamp(h), flow, [(70, 38), (40, 22), (24, 12)], 123, opacity=0.8, coverage=1.8))
    tone = 0.44 + cells.random(124, -0.13, 0.17) + 0.13 * fbm(4, 4, 4, 125) + 0.34 * (h - 0.72)
    c = ramp(tone, '#3b3c44', '#6b6d70', '#969489', '#bbb29f', '#d8ceb5')
    hue = cells.random(126)
    c = mix(c, ramp(tone, '#45342f', '#836b58', '#b59b7e', '#d9c4a0'), smooth(0.55, 0.9, hue) * 0.7)
    c = mix(c, ramp(tone, '#343e4a', '#616f7b', '#929ea2', '#bcc4bf'), smooth(0.35, 0.10, hue) * 0.6)
    c = mix(ramp(0.2 + 0.6 * small.random(127), '#38322f', '#6b6055'), c, is_big)
    moss = smooth(0.74, 0.86, norm(fbm(4, 4, 4, 128)) + 0.30 * (0.55 - h))
    c = mix(c, ramp(0.5 + 0.5 * noise(30, 30, 129), '#4f5a2f', '#7d8645'), moss * 0.55)
    c = paint(c, flow, [(70, 30), (40, 15), (20, 7)], 130, jitter=0.028)
    c = shade(c, h, '#241f28', '#f2e8cd', rim=0.55, sizes=(2, 7, 20), gain=(5, 3.2, 1.6))
    return {'colour': c, 'height': h, 'rough': 0.9}


@surface(3.0, 0.26)
def rock():
    """Cliff and boulder stone: broken planes, stepped along soft layers."""
    x, y = X + 0.030 * fbm(3, 3, 3, 140), Y + 0.030 * fbm(3, 3, 3, 141)
    h = np.zeros((N, N), np.float32)
    # Each layer keeps the highest of many tilted slabs, so planes meet in ridges, not in cracks.
    for count, seed, aspect, slope, weight in ((14, 142, 0.6, 1.5, 1.0), (55, 143, 0.55, 2.6, 0.45), (210, 144, 0.7, 4.0, 0.20)):
        rng = np.random.default_rng(seed)
        layer = np.full((N, N), -9.0, np.float32)
        for px, py in spread(count, seed, aspect):
            dx, dy = np.mod(x - px + 0.5, 1) - 0.5, np.mod(y - py + 0.5, 1) - 0.5
            reach = np.maximum(np.abs(dx) * 0.62, np.abs(dy)) * count ** 0.5
            slab = 0.5 + rng.uniform(-0.12, 0.12) + slope * (dx * rng.uniform(-1, 1) + dy * rng.uniform(-0.4, 1.2)) - 1.5 * reach ** 2
            layer = np.maximum(layer, slab)
        h = h + weight * layer
    strata = np.sin((y * 5 + 0.5 * fbm(2, 3, 3, 150)) * 2 * np.pi)
    h = norm(h + 0.07 * strata)
    gy, gx = np.gradient(blur(h, 8))
    flow = np.mod(np.arctan2(gy, gx) + np.pi / 2, np.pi).astype(np.float32)
    h = clamp(sculpt(h, flow, [(80, 44), (44, 24)], 152, opacity=0.6, coverage=1.6))
    slope = np.clip(-gy * 90, -1, 1)
    tone = 0.14 + 0.44 * h + 0.16 * slope + 0.14 * fbm(3, 3, 4, 155) + 0.05 * strata
    c = ramp(tone, '#45444a', '#6b6968', '#8f8a80', '#aea48f', '#cbc0a6')
    c = mix(c, ramp(tone, '#4f403c', '#927a66', '#c8af8d'), smooth(0.45, 0.8, norm(fbm(2, 3, 3, 156))) * 0.5)
    lichen = smooth(0.76, 0.84, norm(fbm(7, 7, 4, 157)))
    c = mix(c, ramp(0.5 + 0.5 * noise(24, 24, 158), '#94945f', '#c2bd88'), lichen * 0.45)
    c = paint(c, flow, [(110, 44), (60, 20), (28, 9)], 159, jitter=0.028)
    c = shade(c, h, '#2a2631', '#f5ebd0', rim=0.7, sizes=(3, 9, 26))
    return {'colour': c, 'height': h, 'rough': 0.92}


@surface(2.0, 0.025)
def daub():
    """Lime-washed clay over woven sticks, smoothed by hand."""
    flow = (1.4 * fbm(4, 4, 2, 170) + 0.5).astype(np.float32)
    h = norm(fbm(5, 5, 4, 171)) * 0.5 + 0.25
    h = sculpt(h, flow, [(130, 44), (80, 26), (44, 14)], 172, opacity=0.9, coverage=2.0, lift=0.022)
    wear = smooth(0.82, 0.90, norm(fbm(3, 3, 5, 173)))
    cells = Cells(spread(46, 174), 1.0, X + 0.03 * fbm(6, 6, 4, 175), Y + 0.03 * fbm(6, 6, 4, 176))
    crack = smooth(0.0022, 0.0, cells.edge) * smooth(0.05, 0.4, noise(4, 4, 177) + 0.5 * wear)
    h = clamp(h - 0.28 * wear - 0.30 * crack)
    tone = 0.55 + 0.45 * (h - 0.5) + 0.16 * fbm(3, 3, 4, 178)
    c = ramp(tone, '#a08a6b', '#cdb98f', '#e4d5ae', '#f0e6c8')
    c = mix(c, ramp(0.5 + 0.5 * fbm(12, 12, 3, 179), '#8a6440', '#b48a59'), wear)
    c = paint(c, flow, [(120, 34), (70, 17), (32, 8)], 180, jitter=0.02)
    canvas = Canvas(np.dstack([c, h]))
    rng = np.random.default_rng(181)
    for _ in range(420):
        r, k = rng.integers(0, N, 2)
        if wear[r, k] < 0.3 and rng.random() < 0.7:
            continue
        a, *_ = brush(int(rng.choice([18, 26, 36])), 4, int(rng.integers(72)), int(rng.integers(5)))
        canvas.put(r, k, a * 0.8, np.array([*(rgb('#d9bd7c') * rng.uniform(0.75, 1.05)), min(1, h[r, k] + 0.12)]))
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    c = shade(c, h, '#5b4033', '#fff7dd', cav=0.6, rim=0.35)
    return {'colour': clamp(c, 0, 0.92), 'height': h, 'rough': 0.93}


# ------------------------------------------------------------------- grounds

def pebbles(canvas, count, radius, seed, palette, mask=None, lift=0.5, sink=0.0):
    """Drop smooth, slightly angular stones onto a [colour + height] canvas."""
    rng = np.random.default_rng(seed)
    for _ in range(count):
        r, c = rng.integers(0, N, 2)
        if mask is not None and rng.random() > mask[r, c]:
            continue
        s = rng.uniform(*radius)
        R = int(s * 1.5) + 2
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
        th, squash = rng.uniform(0, np.pi), rng.uniform(0.62, 0.92)
        u, v = xx * np.cos(th) + yy * np.sin(th), (-xx * np.sin(th) + yy * np.cos(th)) / squash
        a = np.arctan2(v, u)
        d = np.hypot(u, v) / (s * (1 + 0.07 * np.sin(a * 3 + rng.uniform(0, 6)) + 0.04 * np.sin(a * 5 + rng.uniform(0, 6))))
        top = np.sqrt(np.maximum(0, 1 - d ** 2.4))
        tilt = (u * rng.uniform(-1, 1) + v * rng.uniform(-1, 1)) / s * 0.10
        here = canvas.a[r + canvas.m, c + canvas.m, 3]
        z = here - sink + (top * lift + tilt) * (s / radius[1])
        base = ramp(np.full((1, 1), rng.random()), *palette)[0, 0] * rng.uniform(0.88, 1.08)
        band = 0.05 * np.sin(v / s * rng.uniform(3, 9) + rng.uniform(0, 6))
        value = np.dstack([base * (0.70 + 0.34 * top + band)[..., None], z])
        rim = smooth(1.30, 0.95, d) * 0.28
        canvas.put(r, c, rim, np.array([0.12, 0.09, 0.08, max(0, here - 0.04)], np.float32))
        canvas.put(r, c, smooth(1.0, 1.0 - 2.2 / s, d), value.astype(np.float32))


def clods(seed, amount=1.0):
    x, y = X + 0.012 * fbm(9, 9, 3, seed), Y + 0.012 * fbm(9, 9, 3, seed + 1)
    big, small = Cells(spread(190, seed + 2), 1, x, y), Cells(spread(900, seed + 3), 1, x, y)
    pick = smooth(0.45, 0.85, big.random(seed + 4))
    h = np.sqrt(smooth(0, 0.028, big.edge)) * 0.62 * pick + pick * facets(big, seed + 5, 4)
    h = h * amount + np.sqrt(smooth(0, 0.013, small.edge)) * 0.28 * small.random(seed + 7)
    return h + 0.10 * fbm(6, 6, 4, seed + 8), big


SOIL = ('#2e1f1b', '#523727', '#785238', '#9a7049', '#b98f61')


@surface(2.0, 0.07)
def meadow_soil():
    h, cells = clods(200, 0.75)
    flow = (1.6 * fbm(5, 5, 2, 210)).astype(np.float32)
    h = clamp(sculpt(norm(h) * 0.7, flow, [(40, 20), (22, 11)], 211, coverage=1.6))
    tone = 0.30 + 0.45 * h + cells.random(212, -0.07, 0.07) + 0.15 * fbm(3, 3, 4, 213)
    c = paint(ramp(tone, *SOIL), flow, [(44, 18), (24, 9), (13, 5)], 214, jitter=0.03)
    canvas = Canvas(np.dstack([c, h]))
    pebbles(canvas, 46, (7, 20), 215, ('#6f6a66', '#a39a88', '#c9b999'), lift=0.30)
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    return {'colour': shade(c, h, '#21131a', '#d3aa78', rim=0.35), 'height': h, 'rough': 0.95}


@surface(2.0, 0.16)
def ploughed_soil():
    """Turned earth. Furrows run along U, four to a tile."""
    wander = 0.014 * fbm(3, 2, 3, 220)
    f = np.mod((Y + wander) * 4, 1)
    ridge = np.where(f < 0.64, smooth(0, 0.64, f), smooth(1, 0.64, f))
    h, cells = clods(221, 1.0)
    h = norm(ridge * 1.15 + 0.62 * norm(h) * (0.45 + 0.75 * ridge))
    flow = (0.9 * fbm(5, 5, 2, 230)).astype(np.float32)
    h = clamp(sculpt(h, flow, [(50, 22), (28, 12)], 231, coverage=1.7))
    tone = 0.10 + 0.56 * h + cells.random(232, -0.07, 0.07) + 0.10 * fbm(3, 3, 4, 233)
    c = paint(ramp(tone, '#281916', '#472d22', '#6b4530', '#8d6141', '#a97c54'), flow, [(54, 20), (28, 10), (14, 5)], 234, jitter=0.03)
    canvas = Canvas(np.dstack([c, h]))
    rng = np.random.default_rng(235)
    for _ in range(260):
        r, k = rng.integers(0, N, 2)
        a, *_ = brush(int(rng.choice([22, 34, 48])), 4, int(rng.integers(-8, 9)) % 72, int(rng.integers(5)))
        canvas.put(r, k, a * 0.85, np.array([*(rgb('#c6a561') * rng.uniform(0.6, 1.0)), min(1, h[r, k] + 0.05)]))
    pebbles(canvas, 26, (6, 14), 236, ('#6f6a66', '#a39a88'), lift=0.12)
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    return {'colour': shade(c, h, '#1c1016', '#c99f70', rim=0.30, sizes=(2, 8, 30)), 'height': h, 'rough': 0.95}


@surface(2.0, 0.045)
def packed_path():
    flow = (0.5 * fbm(4, 4, 2, 240)).astype(np.float32)
    h = norm(fbm(5, 5, 5, 241, 0.55)) * 0.55 + 0.15
    h = sculpt(h, flow, [(90, 36), (50, 20), (26, 10)], 242, coverage=1.7, lift=0.012)
    tone = 0.50 + 0.35 * (h - 0.4) + 0.20 * fbm(3, 3, 4, 243)
    c = paint(ramp(tone, '#6d4e38', '#97724e', '#bb9668', '#d6b98a'), flow, [(90, 28), (48, 13), (24, 6)], 244, jitter=0.024)
    canvas = Canvas(np.dstack([c, clamp(h)]))
    where = smooth(0.35, 0.75, norm(fbm(4, 4, 3, 245)))
    stone = ('#7d6f62', '#9c8a76', '#b8a386', '#a98d6f')
    pebbles(canvas, 110, (14, 34), 246, stone, where, lift=0.26, sink=0.05)
    pebbles(canvas, 380, (5, 11), 247, stone, where * 0.8 + 0.08, lift=0.12)
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    return {'colour': shade(c, h, '#432b25', '#f0d9ae', cav=0.5, rim=0.3), 'height': h, 'rough': 0.93}


@surface(1.5, 0.09)
def gravel():
    """Water-worn river stones."""
    base = np.dstack([ramp(0.5 + 0.5 * fbm(20, 20, 3, 250), '#40362f', '#6a5b4a'), np.full((N, N), 0.05, np.float32)])
    canvas = Canvas(base)
    stone = ('#5f6670', '#868b8c', '#a9a69a', '#c9bfa8', '#ab8f76', '#7c6a62')
    pebbles(canvas, 2600, (8, 16), 251, stone, lift=0.18)
    pebbles(canvas, 420, (18, 34), 252, stone, lift=0.30, sink=0.02)
    pebbles(canvas, 60, (38, 60), 253, stone, lift=0.42, sink=0.02)
    out = canvas.image()
    c, h = clamp(out[..., :3]), norm(out[..., 3])
    flow = (2 * fbm(9, 9, 2, 255)).astype(np.float32)
    c = paint(c, flow, [(26, 10), (14, 5)], 256, jitter=0.02, coverage=1.4, base=c)
    return {'colour': shade(c, h, '#1f1a22', '#f5ecd6', rim=0.4), 'height': h, 'rough': clamp(0.80 - 0.22 * h)}


def leaf(length, width, angle, notch):
    R = int(length / 2) + 3
    yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    u = (xx * np.cos(angle) + yy * np.sin(angle)) / (length / 2)
    v = (-xx * np.sin(angle) + yy * np.cos(angle)) / (width / 2)
    v = v + 0.25 * u * u * notch
    shape = np.maximum(0, 1 - u * u) ** 0.75 * (1 - 0.30 * u) * (1 + 0.10 * np.sin(u * 16))
    alpha = smooth(0, 5.0 / width, shape - np.abs(v))
    vein = smooth(0.14, 0.0, np.abs(v)) + 0.55 * smooth(0.25, 0.0, np.abs(np.mod(u * 4 - np.abs(v) * 1.3, 1) - 0.5) * 2 - 0.05)
    fold = 1 - np.abs(v) * 0.5
    return alpha, clamp(vein), fold, v


@surface(2.0, 0.06)
def forest_floor():
    h, _ = clods(260, 0.6)
    h = norm(h) * 0.40
    c = ramp(0.35 + 0.5 * h + 0.2 * fbm(4, 4, 4, 261), '#231815', '#49301f', '#6b4a2d', '#855f39')
    canvas = Canvas(np.dstack([c, h]))
    rng = np.random.default_rng(262)
    for k in range(9000):
        r, q = rng.integers(0, N, 2)
        a, *_ = brush(int(rng.choice([22, 30, 40])), int(rng.choice([3, 4])), int(rng.integers(72)), int(rng.integers(5)))
        colour = ramp(np.full((1, 1), rng.random()), '#4c2f1c', '#7c4e29', '#a8733a', '#c2954f')[0, 0]
        canvas.put(r, q, a, np.array([*colour, 0.25 + 0.25 * k / 9000]))
    greens = ('#8a5a2a', '#b9782f', '#cf9a3e', '#9a9142', '#6d7a38')
    for k in range(330):
        r, q = rng.integers(0, N, 2)
        size = rng.uniform(44, 84)
        a, vein, fold, v = leaf(size, size * rng.uniform(0.40, 0.55), rng.uniform(0, 2 * np.pi), rng.uniform(-1, 1))
        colour = ramp(np.full((1, 1), rng.random()), *greens)[0, 0] * rng.uniform(0.75, 1.05)
        z = 0.46 + 0.30 * k / 330 + 0.12 * fold
        value = np.dstack([colour * (0.80 + 0.22 * fold - 0.05 * v)[..., None] * (1 - 0.22 * vein[..., None]), z - 0.03 * vein])
        canvas.put(r + 5, q + 3, a * 0.45, np.array([0.10, 0.06, 0.06, 0.35]))
        canvas.put(r, q, a, value.astype(np.float32))
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    c = paint(c, (2 * fbm(6, 6, 2, 263)).astype(np.float32), [(20, 7), (12, 4)], 264, coverage=1.0, jitter=0.02, base=c)
    return {'colour': shade(c, h, '#1c1118', '#f0cf8a', rim=0.30, cav=0.7), 'height': h, 'rough': 0.92}


@surface(1.5, 0.07)
def turf():
    """Short grazed grass, for the ground under the real grass blades."""
    rng = np.random.default_rng(270)
    canvas = Canvas(np.dstack([ramp(0.5 + 0.5 * fbm(8, 8, 3, 271), '#2f3a1c', '#4a5426'), np.full((N, N), 0.1, np.float32)]))
    lay = 2.4 * fbm(5, 5, 2, 272) + 0.8
    light = 0.5 + 0.55 * fbm(4, 4, 4, 273)
    dry = smooth(0.40, 0.95, norm(fbm(3, 3, 4, 274)))
    for k in range(15000):
        t = k / 15000
        r, q = rng.integers(0, N, 2)
        a, along, across = brush(int(rng.choice([40, 54, 70])), int(rng.choice([6, 8, 10])), int(round((lay[r, q] + rng.normal(0, 0.35)) * 36 / np.pi)) % 72, int(rng.integers(5)))
        s = clamp(0.34 + 0.42 * t + 0.38 * (light[r, q] - 0.5) + rng.normal(0, 0.08))
        g = ramp(np.full((1, 1), s), '#333d20', '#525f2e', '#79833f', '#a3a35a')[0, 0]
        y = ramp(np.full((1, 1), s), '#544727', '#84703a', '#b09756', '#cdb87a')[0, 0]
        colour = g + (y - g) * dry[r, q] * rng.uniform(0.3, 0.9)
        colour = colour * (0.90 + 0.12 * np.sqrt(np.maximum(0, 1 - (across / 5) ** 2)))[..., None]
        canvas.put(r, q, a, np.dstack([colour, np.full_like(a, 0.15 + 0.65 * t + rng.normal(0, 0.04))]).astype(np.float32))
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    return {'colour': shade(c, h, '#2a3319', '#eae39a', rim=0.20, cav=0.55), 'height': h, 'rough': 0.92}


# --------------------------------------------------------- cloth and leather

def weave(warps, wefts, pattern, seed, slub=0.18):
    """Over-under threads. `pattern(i, j)` is True where the upright thread is on top."""
    x = X + 0.0022 * fbm(5, 9, 3, seed)
    y = Y + 0.0022 * fbm(9, 5, 3, seed + 1)
    u, v = np.mod(x, 1) * warps, np.mod(y, 1) * wefts
    i, j = np.floor(u).astype(int) % warps, np.floor(v).astype(int) % wefts
    fu, fv = np.mod(u, 1) * 2 - 1, np.mod(v, 1) * 2 - 1
    rng = np.random.default_rng(seed + 2)
    thick_u = 1 + slub * (noise(warps, 7, seed + 3) + rng.normal(0, 0.35, warps)[i])
    thick_v = 1 + slub * (noise(7, wefts, seed + 4) + rng.normal(0, 0.35, wefts)[j])
    top = pattern(i, j)
    # How far each thread continues on top, so that long floats read as one stitch.
    def float_end(over, coord, step):
        before, after = pattern(i - step[0], j - step[1]) == over, pattern(i + step[0], j + step[1]) == over
        return np.where(coord < 0, np.where(before, 0, coord), np.where(after, 0, coord))
    lu, lv = float_end(True, fv, (0, 1)), float_end(False, fu, (1, 0))
    up = np.sqrt(np.maximum(0, 1 - (fu / thick_u) ** 2 * 0.95)) * (1 - 0.42 * lu ** 2)
    side = np.sqrt(np.maximum(0, 1 - (fv / thick_v) ** 2 * 0.95)) * (1 - 0.42 * lv ** 2)
    h = np.where(top, up, side)
    twist = np.where(top, np.sin((v * 5 + fu * 2.0) * np.pi), np.sin((u * 5 + fv * 2.0) * np.pi))
    tone = np.where(top, rng.normal(0, 1, warps)[i], rng.normal(0, 1, wefts)[j])
    return (h + 0.09 * twist * h).astype(np.float32), top, tone.astype(np.float32), i, j


def cloth(h, tone, seed, stops, mottling=0.13):
    t = 0.62 + 0.34 * (h - 0.75) + 0.045 * tone + mottling * fbm(3, 3, 4, seed)
    return ramp(t, *stops)


@surface(0.30, 0.0022, tint=True)
def wool():
    """Heavy twill with a brushed, felted face. Pale, meant to be dyed."""
    h, top, tone, _, _ = weave(72, 72, lambda i, j: np.mod(i - j, 4) < 2, 300, slub=0.22)
    h = clamp(blur(norm(h), 1.6) * 0.75 + 0.12 + 0.10 * fbm(12, 12, 4, 305))
    c = cloth(h, blur(tone, 1.5), 306, ('#94887c', '#beb1a1', '#dbd0be', '#ede5d5'), mottling=0.20)
    diagonal = np.full((N, N), np.pi / 4, np.float32) + 0.5 * noise(6, 6, 307)
    c = paint(c, diagonal, [(30, 9), (16, 5)], 308, coverage=1.3, jitter=0.024, base=c, opacity=0.65)
    canvas = Canvas(np.dstack([c, h]))
    rng = np.random.default_rng(309)
    for _ in range(3600):
        r, q = rng.integers(0, N, 2)
        a, *_ = brush(int(rng.choice([22, 34, 46])), 3, int(rng.integers(72)), int(rng.integers(5)))
        canvas.put(r, q, a * 0.5, np.array([*clamp(c[r, q] + rng.uniform(-0.03, 0.08)), min(1, h[r, q] + 0.08)]))
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    return {'colour': shade(c, h, '#7a686a', '#fffaf0', cav=0.40, rim=0.12), 'height': h, 'rough': 0.96}


@surface(0.24, 0.0018, tint=True, pixels=512)
def linen():
    h, top, tone, _, _ = weave(80, 80, lambda i, j: np.mod(i + j, 2) == 0, 320, slub=0.22)
    h = blur(clamp(norm(h)), 0.9)
    c = cloth(h, tone * 1.3, 326, ('#93866f', '#c4b698', '#e2d7bb', '#f3ecd8'), 0.10)
    return {'colour': shade(c, h, '#86735f', '#fffbee', cav=0.35, rim=0.10), 'height': h, 'rough': 0.88}


@surface(0.24, 0.004, pixels=512)
def woven_band():
    """Tablet-woven trim, our own motif. The band runs along U and fills V."""
    cols, rows = 96, 36
    u, v = X * cols, Y * rows
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = np.mod(i, 24) - 11.5, j - 17.5
    gem = np.abs(a) * 0.95 + np.abs(b)
    cls = np.zeros((N, N), int)                                  # 0 madder ground
    cls[(gem < 11.6) & (gem > 8.4)] = 1                          # gold lozenge
    cls[(gem <= 8.4)] = 2                                        # blue field
    cls[(gem <= 6.6) & ((np.abs(a) < 1.1) | (np.abs(b) < 1.1) | (np.abs(np.abs(a) - np.abs(b)) < 0.9))] = 1
    cls[gem < 1.6] = 0
    a2 = np.mod(i + 12, 24) - 11.5
    beak = np.abs(np.abs(b) - 9.5) + np.abs(a2) * 0.9
    cls[(beak < 3.6) & (cls == 0)] = 3                           # cream darts between
    cls[(beak < 1.4)] = 0
    ab = np.abs(b)
    cls[(ab > 12) & (ab < 15)] = np.where(np.mod(i + j * np.sign(b).astype(int), 6) < 3, 1, 2)[(ab > 12) & (ab < 15)]
    cls[(ab >= 15)] = 2
    cls[(ab >= 11) & (ab <= 12)] = 0
    fu, fv = np.mod(u, 1) * 2 - 1, np.mod(v, 1) * 2 - 1
    slant = np.where(np.mod(j, 2) == 0, 1, -1)
    w = fv ** 2 * 0.95 + (np.abs(np.mod(u + slant * fv * 0.32, 1) * 2 - 1)) ** 3 * 0.45
    h = clamp(np.sqrt(np.maximum(0, 1 - w)) * 0.85 + 0.06 * noise(40, 40, 331))
    dyes = [('#54201c', '#8f3a2e', '#b45c46'), ('#7d5a28', '#bd9145', '#dfc07a'),
            ('#24344a', '#3f5d75', '#688797'), ('#a08c6c', '#dccba4', '#f4ead0')]
    rng = np.random.default_rng(332)
    t = 0.25 + 0.55 * h + rng.normal(0, 0.05, (rows, cols))[np.clip(j, 0, rows - 1), np.clip(i, 0, cols - 1)] + 0.12 * fbm(4, 3, 3, 333)
    c = np.zeros((N, N, 3), np.float32)
    for k, stops in enumerate(dyes):
        c[cls == k] = ramp(t, *stops)[cls == k]
    c = paint(c, ALONG_U, [(9, 5)], 334, coverage=1.2, jitter=0.02, base=c, opacity=0.5)
    return {'colour': shade(c, h, '#1d1016', '#fff0cc', cav=0.55, rim=0.12), 'height': h, 'rough': 0.86}


@surface(0.5, 0.0030)
def leather():
    x, y = X + 0.010 * fbm(6, 6, 3, 340), Y + 0.010 * fbm(6, 6, 3, 341)
    cells = Cells(spread(5200, 342, tries=3), 1, x, y, k=5)
    grain_ = smooth(0, 0.0055, cells.edge)
    crease = np.zeros((N, N), np.float32)
    for k in range(2):
        line = np.abs(fbm(2, 4 + k, 2, 343 + k, x=x, y=y))
        crease = np.maximum(crease, smooth(0.10, 0.0, line) * smooth(0.0, 0.5, noise(3, 3, 346 + k)))
    h = clamp(0.60 + 0.22 * fbm(4, 4, 3, 349) + 0.10 * grain_ - 0.16 * crease)
    tone = 0.46 + 0.55 * (h - 0.6) + 0.30 * fbm(3, 3, 4, 350)
    c = ramp(tone, '#2d1d18', '#523526', '#7a5339', '#a07a57', '#c4a37c')
    c = paint(c, (2 * fbm(4, 4, 2, 351)).astype(np.float32), [(80, 30), (42, 14), (20, 6)], 352, jitter=0.024)
    c = clamp(c * (0.93 + 0.08 * grain_)[..., None])
    scuff = np.maximum(smooth(0.66, 0.88, norm(fbm(9, 5, 4, 353))), 0.8 * smooth(0.03, 0.0, np.abs(noise(5, 9, 354, x, y))) * smooth(0.15, 0.5, noise(6, 6, 355)))
    c = mix(c, rgb('#d3a478'), scuff * 0.30)
    return {'colour': shade(c, h, '#27130f', '#e8b984', cav=0.6, rim=0.3), 'height': h, 'rough': clamp(0.60 + 0.16 * crease + 0.18 * scuff - 0.06 * grain_)}


@surface(0.5, 0.008, tint=True)
def fur():
    """Thick sheepskin: long soft locks that overlap, tips towards the bottom."""
    rng = np.random.default_rng(360)
    canvas = Canvas(np.dstack([ramp(np.zeros((N, N)), '#b9a793', '#b9a793'), np.full((N, N), 0.12, np.float32)]))
    lay = 0.42 * noise(3, 3, 361) + 0.30 * noise(7, 7, 362)
    light = 0.13 * fbm(4, 4, 3, 363)
    R = 96
    yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
    for y, x in spread(1150, 364, tries=4):
        r, q = int(y * N) % N, int(x * N) % N
        ang = lay[r, q] + rng.normal(0, 0.16)
        u, v = (yy * np.cos(ang) - xx * np.sin(ang)) / 92, xx * np.cos(ang) + yy * np.sin(ang)
        curl = rng.uniform(9, 20) * rng.choice([-1, 1])
        v = v - curl * np.sin((u + 1) * rng.uniform(1.6, 2.6))
        half = rng.uniform(17, 27) * smooth(1.02, -0.35, u) ** 0.8 + 0.6
        k = v / half
        strand = 0.55 * np.sin(k * 5.5 + rng.uniform(0, 6)) + 0.45 * np.sin(k * 13 + rng.uniform(0, 6) + u * 2)
        a = smooth(1.0, 0.72, np.abs(k) + 0.10 * strand) * smooth(1.0, 0.9, u) * smooth(-1.0, -0.35, u)
        dome = np.sqrt(np.maximum(0, 1 - np.minimum(1, np.abs(k)) ** 2))
        t = 0.40 + 0.20 * u + 0.20 * dome + 0.10 * strand + light[r, q] + rng.normal(0, 0.03)
        z = 0.32 + 0.24 * u + 0.24 * dome + 0.045 * strand + rng.uniform(-0.08, 0.08)
        value = np.dstack([ramp(t, '#a89683', '#c9b9a4', '#e0d4bf', '#f2eadb'), z]).astype(np.float32)
        canvas.put(y * N, x * N, a, value, by_height=True)
    out = canvas.image()
    c, h = clamp(out[..., :3]), clamp(out[..., 3])
    h = 0.35 * h + 0.65 * blur(h, 4)
    c = shade(c, h, '#9a8678', '#fffdf4', cav=0.25, rim=0.15)
    return {'colour': c, 'height': blur(h, 1.2), 'rough': 0.95}


# --------------------------------------------------------------------- metal

def hammered(seed, count, radius):
    """Overlapping hammer blows. Every blow is a shallow dish; the deepest one shows."""
    rng = np.random.default_rng(seed)
    canvas = Canvas(np.dstack([np.full((N, N), 0.5, np.float32), np.full((N, N), -9.0, np.float32)]), margin=320)
    for y, x in spread(count, seed, tries=5):
        r, c = int(y * N) % N, int(x * N) % N
        s = rng.uniform(*radius)
        R = int(s * 2.2)
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
        th, squash = rng.uniform(0, np.pi), rng.uniform(0.70, 1.0)
        d = np.hypot(xx * np.cos(th) + yy * np.sin(th), (yy * np.cos(th) - xx * np.sin(th)) / squash) / s
        dish = rng.uniform(-0.05, 0.05) + 0.16 * d ** 2
        canvas.put(r, c, np.ones_like(d), np.dstack([np.full_like(d, rng.random()), -dish]).astype(np.float32), by_height=True)
    out = canvas.image()
    return norm(blur(-out[..., 1], 2.5) + 0.05 * fbm(3, 3, 3, seed + 1)), blur(out[..., 0], 2)


@surface(0.5, 0.0030)
def iron():
    """Forge-black iron, brighter where hands and hammer polished it."""
    h, blow = hammered(370, 330, (40, 64))
    pits = smooth(0.70, 0.84, norm(fbm(22, 22, 4, 375))) * smooth(0.45, 0.8, norm(fbm(3, 3, 3, 376)))
    tone = 0.46 + 0.16 * (blow - 0.5) + 0.22 * fbm(3, 3, 4, 378)
    c = ramp(tone, '#44464d', '#73767b', '#9d9e9e', '#c6c3bc')
    c = mix(c, ramp(0.5 + 0.5 * noise(40, 40, 379), '#5a3426', '#8d5636'), pits * 0.6)
    flow = (2 * fbm(5, 5, 2, 380)).astype(np.float32)
    c = paint(c, flow, [(56, 20), (28, 9)], 381, jitter=0.022)
    h = clamp(h - 0.14 * pits)
    return {'colour': shade(c, h, '#2a2830', '#e4e0d6', cav=0.10, rim=0.10), 'height': h, 'rough': clamp(0.46 - 0.10 * h + 0.10 * (blow - 0.5) + 0.32 * pits + 0.12 * fbm(6, 6, 3, 382))}


@surface(0.5, 0.0026)
def bronze():
    h, blow = hammered(390, 460, (34, 54))
    tone = 0.54 + 0.14 * (blow - 0.5) + 0.20 * fbm(3, 3, 4, 396)
    c = ramp(tone, '#5a3a24', '#8f6235', '#b98a4c', '#d9b577')
    green = smooth(0.66, 0.90, norm(fbm(4, 4, 5, 397)) + 0.35 * (0.45 - h))
    c = mix(c, ramp(0.5 + 0.5 * noise(30, 30, 398), '#4d7a68', '#7fa88c'), green * 0.55)
    c = paint(c, (2 * fbm(5, 5, 2, 399)).astype(np.float32), [(48, 18), (24, 8)], 400, jitter=0.02)
    return {'colour': shade(c, h, '#4a2a1c', '#ffe7ae', cav=0.10, rim=0.10), 'height': h, 'rough': clamp(0.34 + 0.40 * green + 0.10 * (blow - 0.5) + 0.10 * fbm(6, 6, 3, 401))}


# ---------------------------------------------------- bodies: hero and dragon

@surface(0.4, 0.0012, tint=True)
def skin():
    """Quiet, warm brushwork. Tinted to any skin tone."""
    flow = (2 * fbm(3, 3, 2, 410)).astype(np.float32)
    h = clamp(0.5 + 0.25 * fbm(10, 10, 4, 411))
    tone = 0.42 + 0.24 * fbm(3, 3, 4, 412)
    c = ramp(tone, '#e0b8a4', '#eed0bd', '#f5e0d0', '#faebdd')
    c = mix(c, rgb('#e9a996'), norm(fbm(3, 3, 3, 413)) * 0.12)
    c = paint(c, flow, [(90, 40), (54, 22), (30, 12)], 414, jitter=0.010, hue=0.006)
    return {'colour': c, 'height': h, 'rough': clamp(0.58 + 0.10 * fbm(6, 6, 3, 415))}


@surface(0.3, 0.010, tint=True)
def hair():
    """Bundled strands along V, for sculpted hair. Pale, tinted in the game."""
    x = X + 0.022 * noise(3, 2, 420) + 0.007 * noise(9, 3, 421)
    big, mid, fine = strands(13, 422, x), strands(41, 423, x + 0.004 * noise(12, 2, 424)), strands(170, 425, x)
    gloss = 0.5 + 0.5 * noise(16, 2, 426, np.mod(x, 1), Y)
    h = clamp(0.42 * big + 0.34 * mid + 0.16 * fine + 0.08 * gloss)
    tone = 0.30 + 0.42 * h + 0.14 * (fine - 0.5) + 0.16 * (gloss - 0.5)
    c = ramp(tone, '#76685d', '#ab9d8c', '#d6cab5', '#f4ecd9')
    c = paint(c, ALONG_V + 0.10 * noise(3, 2, 427), [(130, 12), (80, 6), (44, 3)], 428, coverage=1.6, jitter=0.03)
    return {'colour': shade(c, h, '#5b4a49', '#fffaf0', cav=0.5, rim=0.25), 'height': h, 'rough': clamp(0.56 - 0.12 * h)}


@surface(0.5, 0.008, tint=True)
def horn():
    """Growth rings across V, for horns, claws, teeth and bone."""
    y = Y + 0.012 * noise(3, 3, 430) + 0.003 * noise(13, 5, 431)
    ring = strands(26, 432, y) * 0.6 + strands(70, 433, y + 0.002 * noise(9, 9, 434)) * 0.4
    fibre = strands(130, 435, X + 0.006 * noise(3, 3, 436))
    h = clamp(0.20 + 0.62 * ring + 0.04 * (fibre - 0.5) + 0.08 * fbm(4, 4, 3, 437))
    h = clamp(sculpt(h, ALONG_V, [(34, 12)], 438, opacity=0.4, coverage=1.2))
    tone = 0.24 + 0.58 * h + 0.14 * fbm(2, 3, 4, 439) + 0.04 * (fibre - 0.5)
    c = ramp(tone, '#7a6a5c', '#b3a28a', '#dccfb2', '#f5edd8')
    c = paint(c, ALONG_U, [(60, 14), (32, 6)], 440, jitter=0.02)
    return {'colour': shade(c, h, '#5d4a42', '#fffbec', cav=0.45, rim=0.3), 'height': h, 'rough': clamp(0.48 - 0.12 * h)}


@surface(0.8, 0.018, tint=True)
def hide():
    """Overlapping dragon scales, tips towards the bottom. Pale, so any breed can be coloured."""
    rng = np.random.default_rng(440)
    rows, per = 16, 12
    best, up_, ident = np.full((N, N), -1.0, np.float32), np.zeros((N, N), np.float32), np.zeros((N, N), int)
    rim, ridge = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
    x, y = X + 0.014 * noise(4, 4, 441), Y + 0.014 * noise(4, 4, 442)
    for r in range(rows):
        for k in range(per):
            i = r * per + k
            size = rng.uniform(0.92, 1.10)
            cx, w = (k + 0.5 * (r % 2) + rng.uniform(-0.05, 0.05)) / per, 0.60 / per * size
            tip = (r + 1 + rng.uniform(-0.10, 0.10)) / rows
            dx = (np.mod(x - cx + 0.5, 1) - 0.5) / w
            up = np.mod(tip - y, 1) * rows
            # A rounded shield with a soft point.
            shape = 0.62 * np.abs(dx) ** 1.55 + 0.22 * np.abs(dx) ** 6
            d = np.minimum(up - shape, 3)
            inside = (d > 0) & (np.abs(dx) < 1.05) & (up < 2.3)
            keel = np.maximum(0, 1 - np.abs(dx) * 3.2) * smooth(0.05, 0.5, up) * smooth(1.7, 0.7, up)
            z = 0.90 - 0.36 * up - 0.16 * dx ** 2 - 0.22 * smooth(0.16, 0.0, d) + rng.uniform(-0.03, 0.03)
            take = inside & (z > best)
            for store, value in ((best, z), (up_, up), (rim, d), (ridge, keel)):
                store[take] = value[take]
            ident[take] = i
    h = clamp(best + 0.055 * ridge + 0.03 * fbm(20, 20, 3, 443))
    h = clamp(sculpt(h, ALONG_V, [(20, 9)], 444, opacity=0.35, coverage=1.2))
    # A hard life: healed gashes, and chips missing from some scale tips.
    scar = np.zeros((N, N), np.float32)
    for cx, cy in spread(5, 448):
        turn, reach, bow = rng.uniform(0.2, 1.3), rng.uniform(0.07, 0.15), rng.uniform(-0.03, 0.03)
        for side in range(rng.integers(1, 4)):
            ax = np.mod(X - cx + 0.5, 1) - 0.5
            ay = np.mod(Y - cy + 0.5, 1) - 0.5
            u = (ax * np.cos(turn) + ay * np.sin(turn)) / reach
            v = -ax * np.sin(turn) + ay * np.cos(turn) - side * 0.034 - bow * u * u + 0.004 * noise(18, 18, 449)
            scar = np.maximum(scar, smooth(0.0085, 0.002, np.abs(v) + 0.007 * u * u) * (np.abs(u) < 1))
    chip = smooth(0.70, 0.78, norm(fbm(17, 17, 3, 450))) * smooth(0.35, 0.0, rim)
    h = clamp(h * (1 - 0.75 * scar) + 0.30 * scar - 0.18 * chip)
    tone = 0.74 - 0.30 * smooth(0.1, 1.5, up_) + rng.uniform(-0.09, 0.09, rows * per)[ident] + 0.08 * ridge + 0.08 * fbm(3, 3, 3, 445)
    c = ramp(tone, '#6d6668', '#a39c98', '#d3ccc2', '#f4efe4')
    c = paint(c, ALONG_V, [(30, 11), (16, 6)], 446, jitter=0.022, coverage=1.6)
    c = mix(c, ramp(0.5 + 0.5 * noise(24, 24, 451), '#8f8078', '#d9c8ba'), clamp(scar * 0.8 + chip * 0.5))
    under = np.maximum(np.roll(best, 9, 0) - best, 0) * (1 - scar)
    c = c * (1 - 0.5 * smooth(0.10, 0.5, blur(under, 4)))[..., None]
    return {'colour': shade(c, h, '#3a3040', '#fffdf4', cav=0.7, rim=0.55), 'height': h, 'rough': clamp(0.60 - 0.18 * smooth(0, 0.5, rim) + 0.08 * fbm(8, 8, 3, 447))}


def veins_of(seed, mains=5):
    """Long veins along V joined by bowed cross veins, as in a bat's wing."""
    rng = np.random.default_rng(seed)
    out = np.zeros((N * 3, N * 3), np.float32)
    waves = [(rng.uniform(-0.022, 0.022, 3), rng.uniform(0, 6, 3)) for _ in range(mains)]

    def main(k, v):
        amp, phase = waves[k % mains]
        wave = sum(a * np.sin(2 * np.pi * v * (n + 1) + p) for n, (a, p) in enumerate(zip(amp, phase)))
        return (k + 0.5) / mains + wave

    def draw(x, y, start, end):
        for i in (0, 1, 2):
            for j in (0, 1, 2):
                pts = np.stack([(x + i) * N, (y + j) * N], -1) * 8
                pts = pts.astype(np.int32)
                for k in range(len(pts) - 1):
                    w = start + (end - start) * k / len(pts)
                    cv2.line(out, tuple(map(int, pts[k])), tuple(map(int, pts[k + 1])), min(1.0, 0.25 + w / 14), max(2, round(w)), cv2.LINE_AA, 3)

    s = np.linspace(0, 1, 28)
    fine = []
    for k in range(mains):
        v = rng.random()
        for _ in range(7):
            v += rng.uniform(0.09, 0.19)
            rise = rng.uniform(0.05, 0.16) * rng.choice([1, 1, -1])
            y = v - rise * s + 0.035 * np.sin(np.pi * s) + 0.006 * np.sin(9 * s + rng.uniform(0, 6))
            x = main(k, v) * (1 - s) + main(k + 1, v - rise) * s
            fine.append((x, y, 5.5, 2.5))
            n = rng.integers(6, 22)
            reach = rng.uniform(0.05, 0.10) * rng.choice([1, -1])
            fine.append((x[n] + 0.03 * s * rng.uniform(-1, 1) + 0.008 * np.sin(4 * s), y[n] + reach * s, 3.2, 2.0))
    for x, y, a, b in fine:
        draw(x, y, a, b)
    for k in range(mains):
        v = np.linspace(0, 1, 60)
        draw(main(k, v), v, 9, 9)
    return out[N:2 * N, N:2 * N]


@surface(1.0, 0.010, tint=True)
def membrane():
    """Wing skin. Height is thickness: veins are thick, the web between them thin."""
    veins = veins_of(450)
    soft = clamp(0.55 * blur(veins, 2.0) + 0.8 * blur(veins, 7))
    cloud = fbm(4, 3, 4, 459)
    h = clamp(0.20 + 0.10 * cloud + 0.62 * soft + 0.04 * fbm(18, 18, 3, 458))
    tone = 0.64 - 0.34 * soft + 0.24 * cloud
    c = ramp(tone, '#8a6f68', '#c0a69a', '#e2d0c2', '#f5eadd')
    c = paint(c, ALONG_V + 0.5 * noise(4, 3, 460), [(90, 28), (46, 12), (20, 5)], 461, jitter=0.024)
    return {'colour': c, 'height': h, 'rough': clamp(0.52 + 0.12 * fbm(5, 5, 3, 462))}


# ----------------------------------------------------------- carved ornament

@surface(1.0, 0.030)
def carved_band():
    """A carved three-cord plait of our own. It runs along U and fills V."""
    t = np.linspace(-0.1, 1.1, 4000)
    pixels = np.stack([X, Y], -1).reshape(-1, 2)
    width = 0.058
    plait, top = np.zeros((N, N), np.float32), np.full((N, N), -9.0, np.float32)
    for k in range(3):
        phase = 2 * np.pi * (t + k / 3)
        path = np.stack([t, 0.5 + 0.215 * np.sin(phase)], -1)
        d, i = cKDTree(path).query(pixels, workers=-1)
        s = d.reshape(N, N).astype(np.float32) / width
        # Each cord rises and dips in turn, which makes it pass over, then under.
        level = 0.62 + 0.20 * np.sin(phase * 2)[i].reshape(N, N).astype(np.float32)
        body = level * (0.35 + 0.65 * np.sqrt(np.maximum(0, 1 - np.minimum(s, 1) ** 2)))
        body = body - 0.16 * smooth(0.15, 0.04, np.abs(s - 0.50))
        wins = (s < 1.28) & (level > top)
        plait = np.where(wins, np.where(s < 1, body, 0), plait)
        top = np.where(wins, level, top)
    for k in range(12):
        cx, cy = (k + 0.5) / 12, 0.170 if k % 2 else 0.830
        d = np.hypot(np.mod(X - cx + 0.5, 1) - 0.5, Y - cy)
        plait = np.maximum(plait, np.sqrt(np.maximum(0, 1 - (d / 0.018) ** 2)) * 0.45 * (plait < 0.05))
    rail = np.minimum(Y, 1 - Y)
    bar = np.sqrt(np.maximum(0, 1 - ((rail - 0.050) / 0.040) ** 2)) * 0.85
    notch = np.mod(X * 32 + np.where(Y < 0.5, 1, -1) * (rail - 0.050) * 20, 1)
    bar = bar * (1 - 0.35 * smooth(0.13, 0.02, np.abs(notch - 0.5)))
    form = blur(np.maximum(plait, bar), 1.0) * 0.86 + 0.08
    rings, _, flow = grain(470, bands=20, knots=0)
    cut = Cells(spread(700, 471, 0.4, tries=6), 0.4)
    h = clamp(form + 0.04 * (rings - 0.5) + facets(cut, 472, 1.4) * (0.4 + 0.6 * (form < 0.13)))
    tone = 0.24 + 0.48 * h + 0.16 * (rings - 0.5) + 0.14 * fbm(3, 3, 3, 473)
    c = ramp(tone, '#2f1c18', '#643f28', '#94653a', '#bd8b54', '#dcb47c')
    c = mix(c, ramp(0.5 + 0.5 * fbm(8, 8, 3, 474), '#55231c', '#80392b'), smooth(0.24, 0.12, form) * 0.65)
    c = paint(c, flow, [(50, 9), (28, 5), (14, 3)], 475, jitter=0.028)
    return {'colour': shade(c, h, '#22121a', '#f0cb90', cav=0.85, rim=0.7), 'height': h, 'rough': clamp(0.78 - 0.12 * h)}
