/**
 * Where each piece of the game comes from.
 *
 * `load` is the finished piece and `standIn` is a simple replacement. A piece with no
 * `load` yet uses its stand-in. Open the game with ?standin=village,hero (or
 * ?standin=all) to work on one piece without waiting for the others to load.
 * `weight` is the piece's share of the loading bar, roughly its download in megabytes.
 * `files` are its large files, which can be downloaded ahead of time.
 */
export const registry = {
  ui: { weight: 0.2, load: () => import('./ui/index.js'), standIn: () => import('./ui/standin.js') },
  cinematic: {
    weight: 4, load: () => import('./cinematic/index.js'), standIn: () => import('./cinematic/standin.js'),
    files: ['ao', 'far', 'flow', 'h', 's'].map((name) => `cinematic/world-${name}.bin`),
  },
  loading: { weight: 0.1, load: () => import('./loading/index.js'), standIn: () => import('./loading/standin.js') },
  village: {
    weight: 3, load: () => import('./village/index.js'), standIn: () => import('./village/standin.js'),
    files: ['village/gi.bin', 'village/ao.bin'],
  },
  // The first hero is set aside while she is designed again. To try a new one, load './hero/index.js'
  // here, with files: ['hero/hero.glb'].
  hero: { weight: 0.1, load: () => import('./hero/placeholder.js'), standIn: () => import('./hero/standin.js') },
  dragon: {
    weight: 3, load: () => import('./dragon/index.js'), standIn: () => import('./dragon/standin.js'),
    files: ['dragon/harrowhorn.glb'],
  },
};

const wanted = new URLSearchParams(location.search).get('standin')?.split(',') ?? [];

const usesStandIn = (name) => !registry[name].load || wanted.includes('all') || wanted.includes(name);

/** Downloads a piece's code and large files into the browser's cache, without building anything. */
export function prefetchPiece(name, store) {
  if (usesStandIn(name)) return;
  const { load, files = [] } = registry[name];
  // A download that fails here is tried again, and reported, when the piece is created.
  load().catch(() => {});
  files.forEach((path) => store.prefetch(path));
}

export async function createPiece(name, context, setProgress) {
  const { load, standIn } = registry[name];
  const module = await (usesStandIn(name) ? standIn() : load());
  const piece = await module.create({
    ...context,
    assets: context.store.forPiece((value) => setProgress(value * 0.9)),
    onProgress: setProgress,
  });
  setProgress(1);
  return piece;
}
