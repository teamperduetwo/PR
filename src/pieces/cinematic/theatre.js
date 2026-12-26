import { Scene } from 'three';
import { apply as dressLand } from '../../craft/world/index.js';
import { loadFilmData } from './film/data.js';
import { DURATION, TITLE } from './film/film.js';
import { Score } from './film/sound.js';
import { createStage } from './film/stage.js';

const MAX_HEIGHT = 1080;
const TITLE_MOMENT = 3.6; // the still view behind the title screen
const ARRIVE_SECONDS = 5;
const LANTERNS = 7;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

let open = null;

/**
 * The opening film, the picture behind the loading screen and the walk out of the hall all
 * happen in one place, so the cinematic and loading pieces share it.
 */
export function openTheatre(context) {
  open ??= Theatre.create(context);
  return open;
}

/** The film draws itself: its mist and clouds need the depth of its own scene. */
class Theatre {
  static async create(context) {
    const { renderer, assets, audio, breathe, quality, world } = context;
    const theatre = new Theatre(renderer, audio);
    const data = await loadFilmData(assets);
    // The golden half is shot in the game's own village. With a stand-in village, the film brings the real one.
    const { valley } = world?.valley ? world : await (await import('../village/index.js')).create(context);
    const land = new Scene();
    land.add(valley.object);
    await dressLand({ scene: land, renderer, quality, pieces: { world: valley } });
    await breathe();
    await theatre.#asFilm(async () => {
      Object.assign(theatre, await createStage({ renderer, data, village: valley, land }));
    });
    theatre.film.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    theatre.resize(innerWidth, innerHeight, 1, 1);
    // Draw one frame of each kind of scene now, so that no shot waits for its shaders.
    const { film } = theatre;
    for (const pose of [() => film.update(26), () => film.update(35), () => film.update(46), () => film.update(58), () => film.waiting(2, 0.5), () => film.update(TITLE_MOMENT)]) {
      pose();
      theatre.render(1);
      await breathe();
    }
    return theatre;
  }

  constructor(renderer, audio) {
    this.renderer = renderer;
    this.audio = audio;
    this.mode = 'title';
    this.time = 0;
    this.pointer = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.onPointer = (event) => {
      this.pointer.x = (event.clientX / innerWidth) * 2 - 1;
      this.pointer.y = 1 - (event.clientY / innerHeight) * 2;
    };
    addEventListener('pointermove', this.onPointer);
  }

  /** Runs `work` with the renderer set up for the film, then puts it back for the rest of the game. */
  #asFilm(work) {
    const { renderer } = this;
    const { autoClear, outputColorSpace, toneMapping } = renderer;
    const shadows = renderer.shadowMap.enabled;
    const restore = () => {
      Object.assign(renderer, { autoClear, outputColorSpace, toneMapping });
      renderer.shadowMap.enabled = shadows;
    };
    renderer.autoClear = false;
    renderer.shadowMap.enabled = false;
    const result = work();
    if (result instanceof Promise) return result.finally(restore);
    restore();
    return result;
  }

  resize(width, height, ratio, scale) {
    const { rig } = this;
    rig.steps = scale < 0.8 ? { fog: 15, cloud: 28 } : { fog: 22, cloud: 44 };
    rig.near = scale < 0.7 ? 0.6 : 1;
    rig.reflect = scale > 0.6;
    rig.size(width, height, Math.min(ratio, MAX_HEIGHT / height) * scale);
  }

  /** `clear` is 0 for black and 1 for the full picture. */
  render(clear) {
    const { uFade } = this.rig.uFin;
    const own = uFade.value;
    uFade.value = own * clear;
    this.#asFilm(() => this.rig.render());
    uFade.value = own;
  }

  playFilm() {
    this.mode = 'film';
    this.time = 0;
    this.score = new Score(this.audio.context, this.audio.music);
    this.startedAt = this.audio.context.currentTime + 0.1;
    this.score.film(this.startedAt);
  }

  get filmFinished() {
    return this.time >= DURATION - 0.03;
  }

  /** How visible the game's name is during the film, 0 to 1. */
  get titleOpacity() {
    if (this.mode !== 'film') return 0;
    return smooth(TITLE[0], TITLE[0] + 1.4, this.time) * (1 - smooth(TITLE[1] - 1.2, TITLE[1], this.time));
  }

  quiet(seconds) {
    this.score?.stop(seconds);
  }

  /** Shows the hall before sunrise. Its lanterns and the dawn follow `progress`. */
  wait() {
    this.mode = 'wait';
    this.time = 0;
    this.progress = 0;
    this.lit = 0;
    if (!this.audio.context) return;
    this.score ??= new Score(this.audio.context, this.audio.music);
    this.score.waiting(this.audio.context.currentTime + 0.4);
  }

  arrive() {
    this.mode = 'arrive';
    this.waited = this.time;
    this.time = 0;
    this.score?.stop(1.5);
    this.arrivalSound = false;
  }

  get arrived() {
    return this.mode === 'arrive' && this.time >= ARRIVE_SECONDS;
  }

  update(dt) {
    const { film, look, pointer } = this;
    const follow = Math.min(1, dt * 2.5);
    look.x += (pointer.x - look.x) * follow;
    look.y += (pointer.y - look.y) * follow;
    this.time += dt;
    if (this.mode === 'title') {
      film.update(TITLE_MOMENT + Math.sin(this.time * 0.2) * 0.8);
      this.rig.uFin.uFade.value = 0.5;
    } else if (this.mode === 'film') {
      this.#followSound(dt);
      film.update(Math.max(0, this.time));
    } else if (this.mode === 'wait') {
      const lit = Math.min(LANTERNS, Math.floor(this.progress * LANTERNS + 0.001));
      for (; this.lit < lit; this.lit += 1) this.score?.lantern(this.lit);
      film.waiting(this.time, this.progress, look.x, look.y);
    } else {
      if (!this.arrivalSound && this.time > 1.55) {
        this.arrivalSound = true;
        this.score?.arrive();
      }
      film.arrive(this.waited + this.time, film.calm ? 1 : Math.min(1, this.time / ARRIVE_SECONDS), look.x, look.y);
    }
  }

  /** The music was written to the cuts, so the picture stays with it when frames are late. */
  #followSound(dt) {
    const { context } = this.audio;
    if (context.state !== 'running') return;
    const ahead = context.currentTime - this.startedAt - this.time;
    if (Math.abs(ahead) < 1.5) this.time += ahead * Math.min(1, dt * 5);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    open = null;
    removeEventListener('pointermove', this.onPointer);
    this.score?.stop(2);
    this.set.gold.dispose();
    this.rig.dispose();
  }
}
