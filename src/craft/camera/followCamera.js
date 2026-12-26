import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { BoardView } from './boardView.js';
import { FlyView } from './flyView.js';
import { Pose } from './pose.js';
import { CameraSpace } from './space.js';
import { WalkView } from './walkView.js';

const SECONDS = { walk: 1.4, fly: 1.6, board: 1.8 };
const ARRIVAL_HOLD = 2.8;
const ARRIVAL_TRAVEL = 3.4;

/**
 * The player's camera. It has three views: `walk`, `fly` and `board`, and moves smoothly between them.
 *
 * `settings.reducedMotion` turns off the parts that move by themselves: turning behind the hero,
 * widening with speed and leaning in turns. Changing views then cuts instead of travelling.
 *
 * The subject is anything with { position, velocity, heading, turning, speed }, such as a Walker.
 */
export class FollowCamera {
  constructor(world, settings = {}) {
    this.settings = settings;
    this.camera = new PerspectiveCamera(48, 1, 0.1, 2500);
    this.world = world;
    this.space = new CameraSpace(world);
    const { space } = this;
    this.views = {
      walk: new WalkView(space, settings),
      fly: new FlyView(space, settings),
      board: new BoardView(),
    };
    this.view = 'walk';
    this.pose = new Pose();
    this.from = new Pose();
    this.travel = 1; // 0 when leaving a view, 1 when settled in the next
    this.travelSeconds = 1;
    this.hold = 0; // seconds left to look at a composed view before moving on
    this.lastSubject = new Vector3();
    this.input = { x: 0, y: 0, zoom: 0 };
  }

  /** Which way "forward" is for the player's keys. */
  get heading() {
    return this.views[this.view].heading;
  }

  /** Goes straight behind the hero, on foot. */
  snap(position, heading) {
    this.view = 'walk';
    this.travel = 1;
    this.hold = 0;
    this.views.walk.enter({ position }, heading);
    this.lastSubject.copy(position);
    this.#show(this.views.walk.pose);
  }

  /** Opens on a composed view, then settles behind the hero. Moving or looking around skips the wait. */
  arrive({ x, z, above, lookAt, fov }) {
    this.from.position.set(x, this.world.heightAt(x, z) + above, z);
    const [dx, dy, dz] = lookAt.map((value, i) => value - this.from.position.getComponent(i));
    this.from.aim(Math.atan2(dx, dz), -Math.atan2(dy, Math.hypot(dx, dz)));
    this.from.fov = fov;
    this.hold = ARRIVAL_HOLD;
    this.travel = 0;
    this.travelSeconds = ARRIVAL_TRAVEL;
    this.#show(this.from);
  }

  /** Keeps the hero in sight over something that moves: { position, radius, height } in metres. */
  seeOver(mover) {
    this.space.movers.push(mover);
  }

  /** Moves to another view. `board` needs a board: { centre, width, depth, heading, margins }. */
  setView(name, subject, { seconds = SECONDS[name], board } = {}) {
    if (board) this.views.board.setBoard(board);
    if (name === this.view) return;
    this.hold = 0;
    const heading = this.view === 'board' ? subject.heading : this.heading;
    this.view = name;
    this.views[name].enter(subject, heading);
    this.from.copy(this.pose);
    this.travelSeconds = seconds;
    this.travel = this.settings.reducedMotion || seconds <= 0 ? 1 : 0;
  }

  update(dt, input, subject) {
    const look = input.takeLook(this.input);
    const view = this.views[this.view];
    view.update(dt, look, subject, this.camera.aspect);

    if (this.hold > 0) {
      this.hold -= dt;
      if (look.x || look.y || subject.speed > 0.5) {
        this.hold = 0;
        this.travelSeconds = SECONDS.walk;
      }
      if (this.hold <= 0 && this.settings.reducedMotion) this.travel = 1;
      this.#show(this.from);
    } else if (this.travel < 1) {
      this.travel = Math.min(1, this.travel + dt / this.travelSeconds);
      // The old view keeps moving along with its subject, so a running hero never jerks.
      if (this.view !== 'board') {
        this.from.position.add(subject.position).sub(this.lastSubject);
      }
      this.pose.blend(this.from, view.pose, MathUtils.smootherstep(this.travel, 0, 1));
      this.#show(this.pose);
    } else {
      this.#show(view.pose);
    }
    this.lastSubject.copy(subject.position);
  }

  #show(pose) {
    if (pose !== this.pose) this.pose.copy(pose);
    const { camera } = this;
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    if (camera.fov !== pose.fov) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
  }
}
