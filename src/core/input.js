const MOVE = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Keyboard and mouse for desktop. Read `move` and `look` each frame; subscribe to key presses. */
export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.handlers = new Map();
    this.drag = { x: 0, y: 0 };
    this.zoom = 0;
    this.enabled = false;

    addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement && event.code !== 'Escape') return;
      if (event.code === 'Space' || event.code.startsWith('Arrow')) {
        if (this.enabled) event.preventDefault();
      }
      if (event.repeat) return;
      this.held.add(event.code);
      this.handlers.get(event.code)?.forEach((handler) => handler(event));
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('pointerdown', (event) => canvas.setPointerCapture(event.pointerId));
    canvas.addEventListener('pointermove', (event) => {
      if (!canvas.hasPointerCapture(event.pointerId)) return;
      this.drag.x += event.movementX;
      this.drag.y += event.movementY;
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoom += Math.sign(event.deltaY);
    }, { passive: false });
  }

  onPress(code, handler) {
    if (!this.handlers.has(code)) this.handlers.set(code, new Set());
    this.handlers.get(code).add(handler);
    return () => this.handlers.get(code).delete(handler);
  }

  /** Writes the wanted direction (x right, y forward), at most length 1. */
  readMove(target) {
    target.set(0, 0);
    if (!this.enabled) return target;
    for (const code of this.held) {
      const move = MOVE[code];
      if (move) {
        target.x += move[0];
        target.y += move[1];
      }
    }
    target.x = Math.sign(target.x);
    target.y = Math.sign(target.y);
    if (target.lengthSq() > 1) target.normalize();
    return target;
  }

  /** Mouse drag and wheel since the last call. */
  takeLook(target) {
    target.x = this.enabled ? this.drag.x : 0;
    target.y = this.enabled ? this.drag.y : 0;
    target.zoom = this.enabled ? this.zoom : 0;
    this.drag.x = this.drag.y = this.zoom = 0;
    return target;
  }

  get walking() {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight');
  }

  get jumping() {
    return this.enabled && this.held.has('Space');
  }
}
