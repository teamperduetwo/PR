# Surfaces

Painted, tileable materials for the whole game. All 28 are drawn by `tools/surface/materials.py`;
nothing is taken from photos or other works.

## Using one

In a model: name a material `surface:<name>`, for example `surface:timber-beam`. The Surface team's
`apply(stage)` replaces it when the stage loads. The material's color becomes the dye, and
`userData.surface` (extras in a GLB) holds options, for example `{ "grain": "y", "moss": 0.3 }`.

In code:

    import { SurfaceLibrary } from '../../craft/surface/index.js';
    const library = new SurfaceLibrary(ctx.assets);
    await library.load(['timber-beam', 'wool']);
    post.material = library.material('timber-beam', { grain: 'y', damp: { ground: 0, reach: 0.7 } });

By default a surface is measured in metres from the object itself, so it needs no UVs and stays
in place on animated models. Use `mapping: 'uv'` for cloth, hair, roofs and anything that bends.
`library.js` lists every option.

| kind | names |
|---|---|
| wood | timber-planks, timber-beam, carved-band, cut-wood, bark |
| roof, wall, stone | thatch, shingles, stone-wall, rock, daub |
| ground | turf, meadow-soil, ploughed-soil, packed-path, gravel, forest-floor |
| cloth, leather, metal | wool, linen, woven-band, fur, leather, iron, bronze |
| bodies | skin, hair, horn, hide, membrane |

Pale ones (`"tint": true` in `surfaces.json`) are meant to be dyed with `color`. `hide` takes a
`breed`: a few muted colours and one of three markings, so a new dragon needs no new texture.

## In your own shader

`library.textures(name)` gives `color` (sRGB) and `data` (linear): red = normal X, green = normal Y
(up), blue = roughness, alpha = height from 0.1 to 1. `surfaces.json` has each tile's size in metres.

## Changing one

    pip install -r tools/surface/requirements.txt
    python tools/surface/bake.py --only bark --preview .cache/bark
    npx vite tools/surface/samples

The last command opens the sample page: a farmyard corner that uses the surfaces at real size, and a
close look at each. Follow [docs/STYLE.md](../../../docs/STYLE.md): one body colour, a darker low side,
pale worn edges and a few long soft marks. No grain.

The starting village doesn't use these. It carries its own modelled detail and vertex colours, and it
looks better without them.
