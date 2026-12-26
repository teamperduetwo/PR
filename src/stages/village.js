import { Scene } from 'three';
import { applyCraft } from '../craft/index.js';
import { Companion } from '../play/companion.js';
import { FollowCamera } from '../craft/camera/followCamera.js';
import { Player } from '../play/player.js';

const GREET_DISTANCE = 3.4;
const GOALS = {
  meet: 'Find the dragon waiting in the village',
  greet: 'Say hello to the dragon',
  explore: 'Explore the village together',
};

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

  constructor({ look, input, ui, save, onSave, world, hero, dragons }) {
    this.input = input;
    this.ui = ui;
    this.save = save;
    this.onSave = onSave;
    this.world = world;
    this.look = { ...look, ...world.look };

    this.scene = new Scene();
    this.scene.add(world.object, hero.object);

    this.player = new Player(hero, world, input);
    const dragon = dragons.spawn();
    this.scene.add(dragon.object);
    this.companion = new Companion(dragon, world, world.anchors.dragon);
    this.follow = new FollowCamera(world);
    this.camera = this.follow.camera;
    this.follow.snap(this.player.position, world.spawn.heading);
    this.companion.friend = save.dragons.length > 0;

    input.onPress('KeyE', () => this.#interact());
    this.update(0, 0); // puts everything in place for the first frame
  }

  enter() {
    this.input.enabled = true;
    this.#refreshGoal();
  }

  leave() {
    this.input.enabled = false;
    this.ui.setPrompt(null);
  }

  update(dt, t) {
    this.player.update(dt, t, this.follow.heading);
    this.companion.update(dt, t, this.player.position);
    this.follow.update(dt, this.input, this.player.walker);
    this.world.update(dt, t, { camera: this.camera, player: this.player.position });
    this.craft?.update(dt, t);
    if (this.input.enabled) this.#refreshGoal();
  }

  #canGreet() {
    const { companion, player } = this;
    return !companion.friend && player.position.distanceTo(companion.walker.position) < GREET_DISTANCE;
  }

  #refreshGoal() {
    const near = this.#canGreet();
    this.ui.setGoal(this.companion.friend ? GOALS.explore : near ? GOALS.greet : GOALS.meet);
    this.ui.setPrompt(near ? { key: 'E', text: 'Say hello' } : null);
  }

  #interact() {
    if (!this.input.enabled || !this.#canGreet()) return;
    this.companion.greet();
    this.save.dragons.push({ species: 'marigale' });
    this.onSave();
    this.ui.toast('The Marigale likes you! She will follow you now.');
    this.#refreshGoal();
  }
}
