export const QUALITY = {
  low: { samples: 0, pixelRatio: 1, bloom: false, shadowSize: 1024 },
  medium: { samples: 4, pixelRatio: 1.25, bloom: true, shadowSize: 2048 },
  high: { samples: 4, pixelRatio: 2, bloom: true, shadowSize: 4096 },
};

const MIN_SCALE = 0.55;
const WINDOW = 1.5; // seconds of frames to judge at a time
const SLOW = 1 / 50;
const FAST = 1 / 58;

/**
 * Keeps the game smooth by lowering the resolution of the 3D view when frames
 * are slow, and raising it again when there is room. The interface stays sharp.
 */
export class ResolutionGovernor {
  constructor() {
    this.scale = 1;
    this.reset();
  }

  reset() {
    this.elapsed = 0;
    this.frames = 0;
    this.goodWindows = 0;
  }

  /** Returns true when the scale changed. */
  frame(dt) {
    if (dt > 0.25) {
      this.reset(); // the tab was hidden or something loaded: not a sign of a slow computer
      return false;
    }
    this.elapsed += dt;
    this.frames += 1;
    if (this.elapsed < WINDOW) return false;
    const average = this.elapsed / this.frames;
    this.elapsed = 0;
    this.frames = 0;

    const before = this.scale;
    if (average > SLOW) {
      this.goodWindows = 0;
      this.scale = Math.max(MIN_SCALE, this.scale * Math.max(0.75, Math.sqrt(SLOW / average)));
    } else if (average < FAST) {
      this.goodWindows += 1;
      if (this.goodWindows >= 4) {
        this.goodWindows = 0;
        this.scale = Math.min(1, this.scale * 1.08);
      }
    }
    return this.scale !== before;
  }
}
