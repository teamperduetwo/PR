"""Paint every surface and write the game's texture files.

    python bake.py [--out DIR] [--only name,name] [--preview DIR] [--jobs 4]

Writes <name>.color.webp (sRGB) and <name>.data.webp (linear) for each surface:
red = normal X, green = normal Y (up), blue = roughness, alpha = height (0.1 to 1).
Also updates src/craft/surface/surfaces.json, which tells the game the size of each tile.
Needs numpy, scipy, opencv-python-headless and pillow.
"""
import argparse
import json
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

import materials
from paintkit import N, clamp, normals, oklab, to_linear, to_srgb, un_oklab

ROOT = Path(__file__).resolve().parents[2]


def lit(m, n):
    """A quick relief-lit picture, two tiles wide, to judge the painting by eye."""
    sun, sky = np.array([-0.55, 0.55, 0.63]), np.array([0, 0.3, 0.95])
    light = np.maximum(n @ sun, 0)[..., None] * [1.9, 1.65, 1.35] + np.maximum(n @ sky, 0)[..., None] * [0.28, 0.34, 0.45]
    out = clamp(to_srgb(to_linear(m['colour']) * light))
    return np.tile(out, (1, 2, 1))


def weathered(colour):
    """Pulls colours towards grey a little, for the game's sober, lived-in look."""
    lab = oklab(colour)
    lab[..., 1:] *= 0.84
    return clamp(un_oklab(lab))


def bake(name, out, preview):
    start = time.time()
    m = materials.SURFACES[name]()
    m['colour'] = weathered(m['colour'])
    n = normals(m['height'], m['depth'], m['metres'])
    # Never darker or brighter than real matte surfaces, so any lighting works.
    colour = to_srgb(np.clip(to_linear(m['colour']), 0.008, 0.80))
    rough = np.broadcast_to(np.asarray(m['rough'], np.float32), (N, N))
    data = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough, 0.1 + 0.9 * m['height']])

    def as_bytes(a):
        if m['pixels'] < N:
            a = cv2.resize(np.asarray(a, np.float32), (m['pixels'],) * 2, interpolation=cv2.INTER_AREA)
        return (clamp(a) * 255 + 0.5).astype(np.uint8)

    Image.fromarray(as_bytes(colour)).save(out / f'{name}.color.webp', quality=80, method=6)
    Image.fromarray(as_bytes(data), 'RGBA').save(out / f'{name}.data.webp', quality=78, alpha_quality=60, method=6, exact=True)
    if preview:
        Image.fromarray(as_bytes(lit(m, n))).save(preview / f'{name}.png')
    size = sum((out / f'{name}.{k}.webp').stat().st_size for k in ('color', 'data')) / 1024
    mean = [round(float(v), 3) for v in to_linear(colour).mean((0, 1))]
    print(f'{name:15} {time.time() - start:5.1f} s  {size:5.0f} KB  mean albedo {mean}', flush=True)
    return name, {'metres': m['metres'], 'depth': m['depth'], 'tint': m['tint'], 'mean': mean}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, default=ROOT / 'public/assets/surface')
    ap.add_argument('--index', type=Path, default=ROOT / 'src/craft/surface/surfaces.json')
    ap.add_argument('--only')
    ap.add_argument('--preview', type=Path)
    ap.add_argument('--jobs', type=int, default=4)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
    names = args.only.split(',') if args.only else list(materials.SURFACES)
    table = json.loads(args.index.read_text()) if args.index.exists() else {}
    with ProcessPoolExecutor(args.jobs) as pool:
        table.update(pool.map(bake, names, [args.out] * len(names), [args.preview] * len(names)))
    args.index.write_text(json.dumps({k: table[k] for k in materials.SURFACES if k in table}, indent=1) + '\n')
