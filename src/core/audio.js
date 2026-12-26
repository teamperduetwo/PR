/** One audio graph for the game. Browsers only allow sound after a click or key press. */
export class Audio {
  constructor({ music, effects }) {
    this.levels = { music, effects };
    this.context = null;
  }

  /** Call from inside a click or key handler. */
  unlock() {
    if (!this.context) {
      this.context = new AudioContext();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.context.suspend();
        else this.context.resume();
      });
      this.music = this.#bus(this.levels.music);
      this.effects = this.#bus(this.levels.effects);
    }
    return this.context.resume();
  }

  setLevel(bus, level) {
    this.levels[bus] = level;
    if (this.context) this[bus].gain.setTargetAtTime(level, this.context.currentTime, 0.05);
  }

  #bus(level) {
    const gain = this.context.createGain();
    gain.gain.value = level;
    gain.connect(this.context.destination);
    return gain;
  }
}
