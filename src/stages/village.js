import { Scene, Vector3 } from 'three';
import { applyCraft } from '../craft/index.js';
import { Companion } from '../play/companion.js';
import { FollowCamera } from '../craft/camera/followCamera.js';
import { ARRIVAL } from '../craft/camera/shots.js';
import { Player } from '../play/player.js';

const GREET_DISTANCE = 6;
// The dragon's head, from its middle, in metres.
const HEAD_FORWARD = 2.5;
const HEAD_HEIGHT = 2.9;
const GOALS = {
  meet: { title: 'Someone is waiting', text: 'A dragon has come down to the path.' },
  greet: { title: 'Greet the dragon', text: 'Slowly. Let it look at you first.' },
  explore: { title: 'Walk the valley together', text: 'It will stay at your side.' },
};

/** Copies a world's sun, sky and wind into the shared environment. */
function adoptEnvironment(env, values = {}) {
  for (const name of ['sunDirection', 'sunColor', 'skyColor', 'groundColor', 'fogColor', 'wind']) {
    if (values[name]) env[name].copy(values[name]);
  }
  for (const name of ['sunIntensity', 'ambientIntensity', 'fogDensity']) {
    if (values[name] !== undefined) env[name] = values[name];
  }
}

/** The playable village: hero, dragon and camera in the world piece, with the first small goal. */
export class VillageStage {
  /** Builds the stage and lets every craft team finish it. */
  static async create(options) {
    const stage = new VillageStage(options);
    const { context, world, hero } = options;
    stage.craft = await applyCraft({
      ...context,
      name: 'village',
      scene: stage.scene,
      camera: stage.camera,
      look: stage.look,
      focus: stage.player.position,
      pieces: { world, hero, dragon: stage.companion.dragon },
    });
    return stage;
  }

  constructor({ context, look, input, ui, save, onSave, world, hero, dragons }) {
    this.input = input;
    this.ui = ui;
    this.save = save;
    this.onSave = onSave;
    this.world = world;
    this.look = { ...look, ...world.look };

    this.scene = new Scene();
    this.promptPoint = new Vector3();
    this.scene.add(world.object, hero.object);
    adoptEnvironment(context.env, world.environment);

    this.player = new Player(hero, world, input);
    const dragon = dragons.spawn();
    this.scene.add(dragon.object);
    this.companion = new Companion(dragon, world, world.anchors.meet);
    // Where grass should make room, with the radius in metres.
    this.walkers = [{ x: 0, z: 0, radius: 1.3 }, { x: 0, z: 0, radius: 2.6 }];
    this.follow = new FollowCamera(world, save.settings);
    this.camera = this.follow.camera;
    this.follow.seeOver({ position: this.companion.walker.position, radius: 1.9, height: 3 });
    this.follow.snap(this.player.position, world.spawn.heading);
    this.companion.friend = save.dragons.length > 0;

    input.onPress('KeyE', () => this.#interact());
    this.update(0, 0); // puts everything in place for the first frame
  }

  enter() {
    this.active = true;
    this.input.enabled = true;
    if (!this.world.isStandIn) this.follow.arrive(ARRIVAL.village);
    this.ui.showControls(!this.companion.friend);
    this.#refreshGoal();
    this.#showCompanion();
    this.ui.announce(this.world.title ?? { title: 'The village', text: '' });
  }

  #showCompanion() {
    this.ui.setCompanion(this.companion.friend ? { species: 'harrowhorn', name: 'Harrowhorn', text: 'At your side' } : null);
  }

  /** Directions for the compass, clockwise from north, which is -Z. */
  #refreshCompass() {
    const { position: from } = this.player;
    const { position: to } = this.companion.walker;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const { heading } = this.follow;
    this.ui.setCompass(Math.atan2(Math.sin(heading), -Math.cos(heading)), this.companion.friend ? [] : [
      { id: 'dragon', kind: 'dragon', bearing: Math.atan2(dx, -dz), distance: Math.hypot(dx, dz) },
    ]);
  }

  leave() {
    this.active = false;
    this.input.enabled = false;
    this.ui.setPrompt(null);
    this.ui.showControls(false);
  }

  update(dt, t) {
    this.player.update(dt, t, this.follow.heading);
    this.companion.update(dt, t, this.player.walker);
    this.follow.update(dt, this.input, this.player.walker);
    [this.player, this.companion].forEach(({ walker }, i) => {
      this.walkers[i].x = walker.position.x;
      this.walkers[i].z = walker.position.z;
    });
    this.world.update(dt, t, { camera: this.camera, walkers: this.walkers });
    this.craft?.update(dt, t);
    if (!this.input.enabled) return;
    this.#refreshGoal();
    this.#refreshCompass();
  }

  #canGreet() {
    const { companion, player } = this;
    return !companion.friend && player.position.distanceTo(companion.walker.position) < GREET_DISTANCE;
  }

  #refreshGoal() {
    const near = this.#canGreet();
    this.ui.setGoal(this.companion.friend ? GOALS.explore : near ? GOALS.greet : GOALS.meet);
    if (!near) {
      this.ui.setPrompt(null);
      return;
    }
    const { position, heading } = this.companion.walker;
    const point = this.promptPoint.copy(position);
    point.x += Math.sin(heading) * HEAD_FORWARD;
    point.y += HEAD_HEIGHT;
    point.z += Math.cos(heading) * HEAD_FORWARD;
    this.camera.updateMatrixWorld();
    point.project(this.camera);
    this.ui.setPrompt({
      key: 'E',
      text: 'Greet',
      x: (point.x * 0.5 + 0.5) * innerWidth,
      y: (0.5 - point.y * 0.5) * innerHeight,
      onPress: () => this.#interact(),
    });
  }

  #interact() {
    if (!this.active || !this.input.enabled || !this.#canGreet()) return;
    this.companion.greet();
    this.ui.showControls(false); // whoever gets here knows how to move, and the notice needs the room
    this.save.dragons.push({ species: 'harrowhorn' });
    this.onSave();
    this.ui.toast({ icon: 'bond', kind: 'good', title: 'A bond begins', text: 'The Harrowhorn will walk with you.' });
    this.#showCompanion();
    this.#refreshGoal();
  }
}
