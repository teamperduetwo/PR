/**
 * Where each piece of the game comes from.
 *
 * `load` is the finished piece and `standIn` is a simple replacement. A piece with no
 * `load` yet uses its stand-in. Open the game with ?standin=village,hero (or
 * ?standin=all) to work on one piece without waiting for the others to load.
 * `weight` is the piece's share of the loading bar, roughly its download in megabytes.
 */
export const registry = {
  ui: { weight: 0.6, load: null, standIn: () => import('./ui/standin.js') },
  cinematic: { weight: 4, load: null, standIn: () => import('./cinematic/standin.js') },
  loading: { weight: 0.5, load: null, standIn: () => import('./loading/standin.js') },
  village: { weight: 3, load: () => import('./village/index.js'), standIn: () => import('./village/standin.js') },
  hero: { weight: 4, load: () => import('./hero/index.js'), standIn: () => import('./hero/standin.js') },
  dragon: { weight: 2, load: () => import('./dragon/index.js'), standIn: () => import('./dragon/standin.js') },
};

const wanted = new URLSearchParams(location.search).get('standin')?.split(',') ?? [];

export async function createPiece(name, context, setProgress) {
  const { load, standIn } = registry[name];
  const useStandIn = !load || wanted.includes('all') || wanted.includes(name);
  const module = await (useStandIn ? standIn() : load());
  const piece = await module.create({
    ...context,
    assets: context.store.forPiece((value) => setProgress(value * 0.9)),
    onProgress: setProgress,
  });
  setProgress(1);
  return piece;
}
