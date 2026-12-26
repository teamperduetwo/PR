// Puts the valley together and exposes the film, the waiting picture and the arrival as plain calls.
import * as THREE from 'three';
import * as C from './core.js';
import { makeGround, makeSky, makeWater, makeFalls } from './land.js';
import { makeTrees, makeGrass } from './flora.js';
import { makeVillage, makeShip, makeHall, makeKeeper, makeIce, makeMotes } from './build.js';
import { createDragonFactory } from './dragon.js';
import { Film, makeBurst } from './film.js';

const COAT = ['ember', 'fern', 'tarn', 'bark', 'heather', 'slate', 'ember', 'bark', 'tarn', 'fern', 'heather', 'ember', 'slate', 'fern'];
// opts.factory: anything with spawn({kind, coat, scale, seed}) can replace the stand-in dragons
export async function createStage({ canvas, renderer, data, factory, onStep = () => { } }) {
  const tick = () => new Promise(r => setTimeout(r)); await C.loadWorld(data.world); await tick(); onStep(.5);
  const rig = new C.Rig(canvas, renderer), s = rig.scene, ground = makeGround(s); makeSky(s); rig.water = makeWater(s); const falls = makeFalls(s); await tick(); onStep(.62); const trees = makeTrees(s), grass = makeGrass(s); await tick(); onStep(.72);
  const village = makeVillage(s), ship = makeShip(s); await tick(); onStep(.8); const hall = makeHall(s), ice = makeIce(s), motes = makeMotes(s), keeper = await makeKeeper(s, data.keeper); await tick(); onStep(.88);
  const F = factory || await createDragonFactory(data.dragon), lone = F.spawn({ kind: 'adult', coat: 'wheat', scale: 1.0, seed: 1 }), flock = COAT.map((c, i) => F.spawn({ kind: 'adult', coat: c, scale: .95 + (i * 37 % 10) / 10 * .75, seed: i + 2 })); [lone, ...flock].forEach(q => s.add(q.object)); await tick();
  const set = { lone, flock, ship, hall, keeper, ice, motes, village, burst: { mesh: new THREE.Object3D(), u: { uT: { value: 0 } } } }, film = new Film(rig, set); set.burst = makeBurst(s, film.nests, C.mat);
  rig.noReflect = [...grass.rings, falls[1], village.smoke, motes.mesh, set.burst.mesh]; rig.onMirror = (on, c) => trees.reflect(on, c); rig.beforeView = c => { ground.userData.update(c); trees.update(c, rig.near || 1); grass.update(c); }; onStep(1);
  return { rig, film, set, trees, grass };
}
