// Puts the valley together and exposes the film, the waiting picture and the arrival as plain calls.
import * as THREE from 'three';
import * as C from './core.js';
import { makeGround, makeSky, makeWater, makeFalls } from './land.js';
import { makeTrees } from './flora.js';
import { makeShip, makeHall, makePeg, makeIce, makeMotes } from './build.js';
import { createDragonFactory } from './dragon.js';
import { Film, HALL, makeBurst } from './film.js';
import { GoldAct } from './gold.js';

const COAT = ['ember', 'fern', 'tarn', 'bark', 'heather', 'slate', 'ember', 'bark', 'tarn', 'fern', 'heather', 'ember', 'slate', 'fern'];
// opts.data: the baked files, from data.js
// opts.village: the game's own valley (village.js create()), and opts.land: a scene with it and the World team's
// mountains, woods and close-up grass. The film only borrows them, so nothing is built twice.
// opts.factory: anything with spawn({kind, coat, scale, seed}) can replace the stand-in dragons
export async function createStage({ canvas, renderer, data, factory, village, land, onStep = () => { } }) {
  const tick = () => new Promise(r => setTimeout(r)); await C.loadWorld(data.world); await tick(); onStep(.28);
  const rig = new C.Rig(canvas, renderer), s = rig.scene, ground = makeGround(s); makeSky(s); rig.water = makeWater(s); const falls = makeFalls(s); await tick(); onStep(.5); const trees = makeTrees(s), ship = makeShip(s), ice = makeIce(s), motes = makeMotes(s); await tick(); onStep(.7);
  const gold = new GoldAct(rig.r, village, land);
  const hall = makeHall(s, HALL, HALL.base), keeper = makePeg(s); gold.own(hall.group); gold.own(keeper); gold.carve(HALL.x - 9.5, HALL.x + 9.5, HALL.z - 20.5, HALL.z + 18); await tick(); onStep(.88);
  const F = factory || await createDragonFactory(data.dragon), lone = F.spawn({ kind: 'adult', coat: 'bark', scale: 1.0, seed: 1 }), flock = COAT.map((c, i) => F.spawn({ kind: 'adult', coat: c, scale: .8 + (i * 37 % 10) / 10 * .3, seed: i + 2 })); [lone, ...flock].forEach(q => s.add(q.object)); await tick();
  const set = { lone, flock, ship, hall, keeper, ice, motes, gold, burst: { mesh: new THREE.Object3D(), u: { uT: { value: 0 } } } }, film = new Film(rig, set); set.burst = makeBurst(s, film.nests, C.mat); gold.own(set.burst.mesh);
  rig.noReflect = [falls[1], motes.mesh]; rig.onMirror = (on, c) => trees.reflect(on, c); rig.beforeView = c => { ground.userData.update(c); trees.update(c, rig.near || 1); }; onStep(1);
  return { rig, film, set, trees };
}
