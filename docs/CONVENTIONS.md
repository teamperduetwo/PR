# Shared conventions, v2

One three.js browser game, for desktop. These rules exist so that separately made
pieces drop into one page. They do not change how any piece looks.

## Space
- 1 unit = 1 metre. Right-handed, Y up (three.js and glTF default).
- Models face +Z at rotation 0. Origin on the ground, centred between the feet.
- Hero is 1.6 m tall. A grown Harrowhorn is about 2.2 m at the shoulder and 7 m long.
- World: +X east, -Z north, sea or river level at its true height, village centre near (0, 0).
- Heading is radians about +Y; 0 looks along +Z.

## Engine
- three 0.180.0, `WebGLRenderer` (WebGL2), plain ES modules, bundled by Vite.
  Import from `three` and `three/addons/...`. No CDN links, no other 3D library.
- The game owns the renderer, canvas, main loop, clock, resize, input and post chain.
  A piece never creates a renderer, calls requestAnimationFrame, or listens for resize.
- Seconds everywhere. No work per frame that allocates.

## Colour and light
- Linear workflow, sRGB output. Colour textures are sRGB; normal, roughness, AO and masks are linear.
- Tone mapping happens once, at the end, in the game. Custom shaders output scene-linear
  colour: in the last lines of a ShaderMaterial include `<tonemapping_fragment>` and
  `<colorspace_fragment>`, never a hand-written curve.
- One sun, one sky, one fog, all owned by the Light team (`src/craft/light/`). Other pieces add no
  directional or hemisphere light, no `scene.fog` and no sky. They read `ctx.env`: `sunDirection`
  (towards the sun), `sunColor`, `skyColor`, `groundColor`, `fogColor`, `fogDensity`, `time` ({value}).
- One wind: `ctx.env.wind` (Vector2, x and z, metres a second). Grass, trees, cloth and hair all use it.
  The World team sets its strength and gusts. The Motion team only reads it.

## A piece
Lives in `src/pieces/<name>/`, with binary files in `public/assets/<name>/`:

    export async function create(ctx) { return piece }

    ctx   = { renderer, assets, env, quality: 'low'|'medium'|'high', onProgress }
    piece = { object, update(dt, t), dispose() }   // plus the piece's own calls, below

Load files through `ctx.assets` (`gltf(path)`, `texture(path, {srgb})`, `json`, `binary`),
so that loading progress is counted and files are shared.

| piece       | extra calls the game uses |
|-------------|---------------------------|
| `hero`      | `setMotion({speed, turning, grounded})`, `play(clip)`, `setSlot(slot, id)` |
| `dragon`    | `create(ctx)` returns `{ spawn(options) }`; each spawn has `object`, `setMotion({speed, flying})`, `play(clip)`, `update` |
| `village`   | `heightAt(x, z)`, `collide(position, radius)` (pushes position out of things), `walkable(x, z)`, `spawn {position, heading}`, `anchors` (named places; `meet` is where the first dragon waits), `environment` (its own values for `ctx.env`), and if it draws its own sky (`drawsSky`): `fixedSunMap {texture, matrix, size}` and `cloudShadeAt(x, z)`, which shade the characters |
| `cinematic` | `scene` and `camera`, or its own `render(clear)` and `resize(width, height, ratio, scale)`; `play()`, `update`, `finished`, `skip()`, `leave()`; dragons come from a factory it is given |
| `loading`   | `show()`, `setProgress(0..1)`, `hide()` (promise); progress is real loading |
| `ui`        | the calls in `src/pieces/ui/index.js`. New screens use its variables (`--oak`, `--bone`, `--gold`, `--titles`, `--text`, `--u`) and `parts/element.js`. Lettering and thin lines over the world; a panel only for decisions |

Clip names: `idle`, `walk`, `run`, `fly`, `glide`, `happy`; extras are welcome.

## Files and budgets
- Models: `.glb`, meshopt compressed if it helps. Textures: WebP, 2048 at most, inside the GLB or beside it.
- Target: 60 fps at 1080p on an ordinary laptop with integrated graphics, at the Medium level.
- Download, compressed: 5 MB before the opening starts, 20 MB before play starts.
- Instance anything repeated and merge still props that share a material. One sun with shadows, no
  point lights with shadows.

Budgets for a whole view, shadow passes included. These are plans by the Optimization team, not yet
measured on a real graphics card:

| level | draws | triangles |
|---|---|---|
| Low | 250 | 0.75M |
| Medium | 400 | 1.5M |
| High | 600 | 3M |

| at Medium | draws | triangles | GPU time | texture memory |
|---|---|---|---|---|
| terrain, foliage, water | 100 | 800k | 4 ms | 64 MB |
| buildings and props | 120 | 300k | 1.5 ms | 120 MB |
| hero | 12 | 40k | 0.5 ms | 24 MB |
| dragons in view, together | 8 | 60k | 0.5 ms | 24 MB |
| sky and shadows | 100 | 300k | 2.5 ms | 24 MB |
| bloom, grading, final image | 10 | | 2 ms | |

- The site is on GitHub Pages: 1 GB at most, and about 100 GB of traffic a month, which is why download size matters.
- Everything has a source: keep the scripts that make baked files, under `tools/<name>/`.
- Fonts and any third-party file need a licence that allows a commercial game. List them in `CREDITS.md`.

## Originality
World, characters, dragons, names, art, interface and music are our own. Films, shows and games
that come up as inspiration are for genre and mood only. The repository is public: never commit
reference pictures, passwords or keys. If a piece looks too close to a known work, say so before merging it.
