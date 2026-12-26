import { MathUtils, Vector3 } from 'three';
import { Pose } from './pose.js';

const PITCH = 1.05; // 60 degrees down: every square is clear, and the dragons still have faces
const FOV = 26; // a long lens, so far squares look nearly as large as near ones
const PIECE_HEIGHT = 1.6;
/** The part of the screen that the board may fill. The rest is for the interface. */
const MARGINS = { left: 0.08, right: 0.08, top: 0.1, bottom: 0.22 };

/**
 * Looks down on the battle board, with the player's own side at the bottom of the screen.
 * The whole board always fits, whatever the shape of the window. Scrolling leans in a little.
 */
export class BoardView {
  constructor() {
    this.pose = new Pose(FOV);
    this.centre = new Vector3();
    this.zoom = 0;
    this.shownZoom = 0;
  }

  /** `heading` is the way the player's army faces; `width` and `depth` are the board's size in metres. */
  setBoard({ centre, width, depth, heading = 0, margins = MARGINS }) {
    this.centre.copy(centre);
    this.width = width;
    this.depth = depth;
    this.heading = heading;
    this.margins = margins;
    this.zoom = this.shownZoom = 0;
    this.aspect = 0;
  }

  enter() {}

  update(dt, look, subject, aspect) {
    this.zoom = MathUtils.clamp(this.zoom - look.zoom * 0.2, 0, 1);
    this.shownZoom += (this.zoom - this.shownZoom) * (1 - Math.exp(-8 * dt));
    if (aspect !== this.aspect) this.#fit(aspect);
    const distance = this.fitDistance * (1 - 0.3 * this.shownZoom);
    const raise = this.fitRaise * (1 - this.shownZoom);
    const flat = Math.cos(PITCH) * distance + Math.sin(PITCH) * -raise;
    this.pose.aim(this.heading, PITCH);
    this.pose.position.set(
      this.centre.x - Math.sin(this.heading) * flat,
      this.centre.y + Math.sin(PITCH) * distance + Math.cos(PITCH) * raise,
      this.centre.z - Math.cos(this.heading) * flat,
    );
  }

  /** Finds the shortest distance, and the shift up the picture, at which every corner is inside the margins. */
  #fit(aspect) {
    this.aspect = aspect;
    const { left, right, top, bottom } = this.margins;
    const tan = Math.tan(MathUtils.degToRad(FOV / 2));
    const side = 1 - 2 * Math.max(left, right);
    const high = 1 - 2 * top;
    const low = 1 - 2 * bottom;
    const corners = [];
    for (const forward of [-0.5, 0.5]) {
      for (const y of [0, PIECE_HEIGHT]) {
        const f = forward * this.depth;
        corners.push({
          up: f * Math.sin(PITCH) + y * Math.cos(PITCH),
          near: -f * Math.cos(PITCH) + y * Math.sin(PITCH),
        });
      }
    }
    const bounds = (distance) => {
      let min = -Infinity;
      let max = Infinity;
      for (const { up, near } of corners) {
        const half = (distance - near) * tan;
        min = Math.max(min, up - high * half);
        max = Math.min(max, up + low * half);
        if (this.width / 2 > side * half * aspect) return null;
      }
      return min <= max ? (min + max) / 2 : null;
    };
    let short = this.depth / 2 + PIECE_HEIGHT;
    let long = 1000;
    for (let i = 0; i < 40; i += 1) {
      const middle = (short + long) / 2;
      if (bounds(middle) === null) short = middle;
      else long = middle;
    }
    this.fitDistance = long;
    this.fitRaise = bounds(long);
  }
}
