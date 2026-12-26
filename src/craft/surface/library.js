import {
  Color, FrontSide, Matrix3, MeshStandardMaterial, RepeatWrapping, Vector2, Vector3, Vector4,
} from 'three';
import surfaces from './surfaces.json';
import { paintShader } from './shader.js';

/** How each surface answers light, on top of its painting. Anything here can be overridden per use. */
const CHARACTER = {
  'cut-wood': { variation: 0.15 },
  bark: { upright: true },
  thatch: { upright: true, fuzz: 0.35 },
  shingles: { upright: true },
  wool: { fuzz: 0.9, variation: 0.12 },
  linen: { fuzz: 0.35, variation: 0.1 },
  fur: { fuzz: 1.1, upright: true, variation: 0.1, scatter: '#6b4a34' },
  'woven-band': { fuzz: 0.4, variation: 0.08 },
  leather: { variation: 0.12 },
  iron: { metalness: 0.92, variation: 0.1 },
  bronze: { metalness: 0.95, variation: 0.1 },
  skin: { scatter: '#e0603f', variation: 0.03, upright: true },
  hair: { strand: true, upright: true, variation: 0.06, scatter: '#50301c' },
  horn: { upright: true, scatter: '#6a4a34', variation: 0.06 },
  hide: { upright: true, variation: 0.06 },
  membrane: { upright: true, variation: 0.05, through: '#d9713a' },
};

const GRAIN = {
  x: new Matrix3(),
  y: new Matrix3().set(0, 1, 0, 0, 0, 1, 1, 0, 0),
  z: new Matrix3().set(0, 0, 1, 1, 0, 0, 0, 1, 0),
};
const PATTERNS = { none: 0, bands: 1, dapple: 2, saddle: 3 };

/** Names of all painted surfaces. */
export const surfaceNames = Object.keys(surfaces);

/** Size in metres of one repeat, relief depth in metres, and whether it is made to be dyed. */
export const surfaceInfo = (name) => surfaces[name];

/**
 * The game's painted materials. Every one is a MeshStandardMaterial, so it takes the scene's
 * lights, shadows, environment and fog.
 *
 *     const library = new SurfaceLibrary(assets);
 *     await library.load(['timber-beam', 'wool']);
 *     mesh.material = library.material('timber-beam', { grain: 'y', moss: 0.3 });
 *     cape.material = library.material('wool', { mapping: 'uv', repeat: [4, 6], color: '#8f3a2e' });
 */
export class SurfaceLibrary {
  #textures = new Map();
  #materials = new Map();

  constructor(assets) {
    this.assets = assets;
  }

  /** Loads the pictures of the named surfaces. Call it before `material`. */
  async load(names) {
    await Promise.all([...names].map(async (name) => {
      if (!surfaces[name]) throw new Error(`There is no surface called "${name}"`);
      if (this.#textures.has(name)) return;
      const [color, data] = await Promise.all([
        this.assets.texture(`surface/${name}.color.webp`, { srgb: true }),
        this.assets.texture(`surface/${name}.data.webp`),
      ]);
      for (const texture of [color, data]) texture.wrapS = texture.wrapT = RepeatWrapping;
      this.#textures.set(name, { color, data });
    }));
  }

  /** The two pictures of a loaded surface, for teams that blend them in their own shader. */
  textures(name) {
    const found = this.#textures.get(name);
    if (!found) throw new Error(`Load the surface "${name}" before using it`);
    return found;
  }

  /**
   * A material. The same name and options always give the same one.
   *
   * mapping    'box' (default): measured in metres from the object, no UVs needed.
   *            'world': the same from the world position, for things that never move.
   *            'uv': uses the mesh's UVs, repeated `repeat` times.
   * grain      'x' | 'y' | 'z': the object's axis that wood grain, courses and strands follow.
   *            By default wood and stone run along x; thatch, bark, fur and scales hang along y.
   * scale      size of the painting, 1 is life size
   * color      dye, multiplied with the painting
   * relief     depth of the bumps, 1 is as painted
   * roughness  multiplies the painted roughness
   * variation  slow change of colour over metres, 0 to 1
   * moss       0 to 1. Grows on tops and in gaps
   * damp       { ground, reach }: darker near the ground, heights in world metres
   * fuzz, scatter, through, strand, metalness: how it answers light; see CHARACTER
   * breed      for 'hide': { belly, mark, dust, pattern: 'none'|'bands'|'dapple'|'saddle', size, strength, seed }
   * side, vertexColors, transparent, opacity: as in three
   */
  material(name, options = {}) {
    const key = `${name} ${JSON.stringify(options)}`;
    let material = this.#materials.get(key);
    if (!material) {
      material = this.#build(name, { ...CHARACTER[name], ...options });
      this.#materials.set(key, material);
    }
    return material;
  }

  #build(name, o) {
    const { color, data } = this.textures(name);
    const { mapping = 'box', scale = 1, repeat = [1, 1] } = o;
    const upright = Boolean(o.upright);
    const defines = {};
    const uniforms = {
      surfColor: { value: color },
      surfData: { value: data },
      surfMetres: { value: surfaces[name].metres * scale },
      surfRelief: { value: o.relief ?? 1 },
      surfVariation: { value: o.variation ?? 0.3 },
      surfRoughness: { value: o.roughness ?? 1 },
      surfPale: { value: surfaces[name].tint && o.color ? undyed(surfaces[name].mean) : new Vector3(1, 1, 1) },
      surfAxes: { value: GRAIN[o.grain ?? (upright ? 'y' : 'x')] },
      surfRepeat: { value: new Vector2(...repeat) },
    };
    if (mapping !== 'uv') defines.SURF_BOX = '';
    if (mapping === 'world') defines.SURF_WORLD = '';
    if (upright) defines.SURF_UPRIGHT = '';
    const add = (define, uniform, value) => {
      defines[define] = '';
      if (uniform) uniforms[uniform] = { value };
    };
    if (o.moss) add('SURF_MOSS', 'surfMoss', o.moss);
    if (o.damp) add('SURF_DAMP', 'surfDamp', new Vector2(o.damp.ground ?? 0, o.damp.reach ?? 0.6));
    if (o.fuzz) add('SURF_FUZZ', 'surfFuzz', o.fuzz);
    if (o.scatter) add('SURF_SCATTER', 'surfScatter', asVector(o.scatter));
    if (o.through) add('SURF_THROUGH', 'surfThrough', asVector(o.through));
    if (o.metalness) add('SURF_METAL');
    if (o.strand && mapping === 'uv') add('SURF_STRAND', 'surfGloss', asVector(o.color ?? '#c8a878'));
    if (name === 'hide') {
      const breed = o.breed ?? {};
      add('SURF_HIDE', 'surfBelly', new Color(breed.belly ?? o.color ?? '#ffffff'));
      uniforms.surfMark = { value: new Color(breed.mark ?? '#40302a') };
      uniforms.surfDust = { value: new Color(breed.dust ?? '#8a8276') };
      const kind = PATTERNS[breed.pattern ?? 'none'];
      uniforms.surfPattern = { value: new Vector4(kind, breed.size ?? 0.4, kind ? breed.strength ?? 0.85 : 0, breed.seed ?? 0) };
    }

    const material = new MeshStandardMaterial({
      name: `surface:${name}`,
      color: o.color ?? '#ffffff',
      metalness: o.metalness ?? 0,
      side: o.side ?? FrontSide,
      vertexColors: o.vertexColors ?? false,
      transparent: o.transparent ?? false,
      opacity: o.opacity ?? 1,
    });
    material.defines = { ...material.defines, ...defines };
    material.userData.surfaceUniforms = uniforms;
    material.onBeforeCompile = paintShader;
    return material;
  }

  dispose() {
    for (const material of this.#materials.values()) material.dispose();
    this.#materials.clear();
  }
}

/** Takes the pale painting's own cream color out, so that a dye comes out as the color that was asked for. */
function undyed(mean) {
  return new Vector3(...mean.map((value) => 0.9 / value));
}

function asVector(color) {
  const { r, g, b } = new Color(color);
  return new Vector3(r, g, b);
}
