import { profiles } from '../craft/camera/profiles.js';
import { View } from '../render/view.js';
import { createPiece, prefetchPiece, registry } from '../pieces/registry.js';
import { openDoor } from '../battle/door.js';
import { VillageStage } from '../stages/village.js';
import { AssetStore } from './assets.js';
import { Audio } from './audio.js';
import { createEnvironment } from './env.js';
import { Input } from './input.js';
import { Progress } from './progress.js';
import { ResolutionGovernor } from '../render/quality.js';
import { storeSave } from '../services/save.js';

const MAX_STEP = 1 / 15;
const FADE_SECONDS = 0.6;
const SKIP_SECONDS = 0.6; // how long to hold the key, so that nobody skips by accident
const CHARACTERS = ['hero', 'dragon'];

/**
 * The order of the opening: title, cinematic, loading screen, village.
 * The village is built before the title appears, because the second half of the cinematic is shot in it.
 * The hero and the dragon download while the cinematic plays, and are built behind the loading screen.
 *
 * Address options: ?skip goes straight to the village, ?standin=... uses stand-ins,
 * ?manual stops the clock so that game.step(seconds) moves it, ?debug shows frame details.
 */
export class Game {
  constructor({ canvas, uiRoot, save, options }) {
    this.options = options;
    this.uiRoot = uiRoot;
    this.save = save;
    this.view = new View(canvas);
    this.view.setQuality(save.settings.quality);
    this.governor = new ResolutionGovernor();
    this.input = new Input(canvas);
    this.audio = new Audio(save.settings);
    this.env = createEnvironment();
    this.stage = null;
    this.world = null;
    this.paused = false;
    this.time = 0;
    this.fade = 1;
    this.fadeTarget = 1;
    this.context = {
      renderer: this.view.renderer,
      store: new AssetStore(this.view.renderer),
      env: this.env,
      audio: this.audio,
      quality: save.settings.quality,
      root: uiRoot,
      // Heavy setup calls this between steps, so the cinematic keeps moving while the village is built.
      breathe: () => new Promise((resolve) => setTimeout(resolve)),
    };
    addEventListener('resize', () => this.view.resize());
  }

  async run() {
    if (this.options.has('debug')) this.#showDebug();
    if (!this.options.has('manual')) this.#startClock();

    const ignore = () => {};
    this.ui = await createPiece('ui', this.context, ignore);
    this.ui.onSettings((settings) => this.#applySettings(settings));
    this.input.onPress('Escape', () => this.#toggleMenu());

    if (this.options.has('battle')) {
      await this.enterBattle();
      return;
    }
    if (this.options.has('skip')) {
      const progress = new Progress();
      const showProgress = setInterval(() => this.ui.setOpening(progress.value), 100);
      await this.#enterVillage(this.#loadVillage(progress));
      clearInterval(showProgress);
      return;
    }

    const opening = new Progress();
    const steps = ['village', 'cinematic'].map((name) => {
      const set = opening.add(name, registry[name].weight);
      return (value) => {
        set(value);
        this.ui.setOpening(opening.value);
      };
    });
    prefetchPiece('cinematic', this.context.store);
    this.world = await createPiece('village', this.context, steps[0]);
    this.context.world = this.world;
    const cinematic = await createPiece('cinematic', this.context, steps[1]);
    this.setStage(cinematic, profiles.cinematic);
    this.fadeTarget = 0;
    const start = await this.ui.title({ returning: this.save.dragons.length > 0, settings: this.save.settings });
    this.audio.unlock();

    CHARACTERS.forEach((name) => prefetchPiece(name, this.context.store));
    if (start === 'film') await this.#playCinematic(cinematic);

    const loading = await createPiece('loading', this.context, ignore);
    cinematic.leave?.();
    await this.#fadeTo(1);
    this.loading = loading;
    this.progress = new Progress();
    await loading.show();
    if (loading.scene || loading.render) {
      this.setStage(loading, profiles.loading);
      this.fadeTarget = 0;
      await this.#until(() => this.fade === 0);
    }
    await this.#enterVillage(this.#loadVillage(this.progress));
    cinematic.dispose();
  }

  /** The stage's own look is used as it is; `profile` is for pieces that only change parts of it. */
  setStage(stage, profile) {
    this.stage = stage;
    this.look = profile ? { ...profile, ...stage.look } : stage.look;
    this.view.setStage(stage);
  }

  /** Moves the game forward and draws one frame. */
  step(dt) {
    if (!this.paused) {
      this.time += dt;
      this.env.time.value = this.time;
      this.stage?.update(dt, this.time);
      this.fade += Math.sign(this.fadeTarget - this.fade)
        * Math.min(Math.abs(this.fadeTarget - this.fade), dt / FADE_SECONDS);
      this.loading?.setProgress(this.progress.value);
      if (this.loading && this.stage !== this.loading) this.loading.update(dt, this.time);
    }
    if (this.stage) this.view.render(this.stage, this.look, this.time, this.fade);
    this.onStep?.(dt);
  }

  /** Resolves when a condition checked after each frame becomes true. */
  #until(condition) {
    return new Promise((resolve) => {
      const previous = this.onStep;
      this.onStep = (dt) => {
        previous?.(dt);
        if (!condition(dt)) return;
        this.onStep = previous;
        resolve();
      };
    });
  }

  #fadeTo(value) {
    this.fadeTarget = value;
    return this.#until(() => this.fade === value);
  }

  async #playCinematic(cinematic) {
    cinematic.play();
    this.ui.showSkip(0);
    let held = 0;
    await this.#until((dt) => {
      const before = held;
      held = Math.max(0, held + (this.input.held.has('Space') ? dt : -2 * dt));
      if (held !== before) this.ui.showSkip(Math.min(1, held / SKIP_SECONDS));
      if (held >= SKIP_SECONDS) cinematic.skip();
      return cinematic.finished;
    });
    this.ui.showSkip(null);
  }

  /** Loads the pieces of the village side by side and prepares them for drawing. */
  async #loadVillage(progress) {
    const names = this.world ? CHARACTERS : ['village', ...CHARACTERS];
    const setters = names.map((name) => progress.add(name, registry[name].weight));
    const prepared = progress.add('prepare', 2);
    const pieces = await Promise.all(names.map((name, i) => createPiece(name, this.context, setters[i])));
    if (!this.world) this.world = pieces.shift();
    const [hero, dragons] = pieces;
    return { world: this.world, hero, dragons, prepared };
  }

  async #enterVillage(loadingPieces) {
    const { prepared, ...pieces } = await loadingPieces;
    const stage = await VillageStage.create({
      ...pieces,
      context: this.context,
      look: profiles.village,
      input: this.input,
      ui: this.ui,
      save: this.save,
      onSave: () => storeSave(this.save),
    });
    prepared(0.3);
    this.view.renderer.setRenderTarget(this.view.target); // shaders depend on where they draw
    await this.view.renderer.compileAsync(stage.scene, stage.camera);
    prepared(1);

    if (this.loading) {
      await this.#until(() => this.progress.value >= 1);
      await this.loading.hide();
      if (this.stage === this.loading) await this.#fadeTo(1);
      this.loading.dispose();
      this.loading = null;
    }
    this.village = stage;
    this.door = openDoor(this.uiRoot, () => this.enterBattle());
    await this.changeStage(stage);
  }

  /** Fades from the stage on screen to another one that is ready to be drawn. */
  async changeStage(stage) {
    if (this.stage) {
      if (this.stage.leave) await this.#fadeTo(1);
      this.stage.leave?.();
    }
    const inVillage = stage === this.village;
    this.setStage(stage);
    this.governor.reset();
    this.ui.closeTitle();
    this.ui.showHud(inVillage);
    if (this.door) this.door.hidden = !inVillage;
    stage.enter();
    this.fadeTarget = 0;
  }

  /** The battle's code is only downloaded when someone first goes there. */
  async enterBattle() {
    if (this.changing) return;
    this.changing = true;
    try {
      const { BattleStage } = await import('../stages/battle.js');
      if (this.stage) {
        this.input.enabled = false;
        await this.#fadeTo(1);
      }
      const stage = await BattleStage.create({
        context: this.context,
        look: profiles.battle,
        input: this.input,
        ui: this.ui,
        save: this.save,
        onSave: () => storeSave(this.save),
        onLeave: () => this.#leaveBattle(),
      });
      await this.changeStage(stage);
    } finally {
      this.changing = false;
    }
  }

  async #leaveBattle() {
    if (this.changing) return;
    this.changing = true;
    try {
      if (this.village) await this.changeStage(this.village);
      else {
        await this.#fadeTo(1);
        await this.#enterVillage(this.#loadVillage(new Progress()));
      }
    } finally {
      this.changing = false;
    }
  }

  #toggleMenu() {
    if (!this.stage?.enter) return;
    this.paused = !this.paused;
    this.input.enabled = !this.paused;
    this.ui.menu(this.paused ? {
      settings: this.save.settings,
      onClose: () => this.#toggleMenu(),
    } : null);
  }

  #applySettings(settings) {
    const { quality } = this.save.settings;
    Object.assign(this.save.settings, settings);
    this.audio.setLevel('music', this.save.settings.music);
    this.audio.setLevel('effects', this.save.settings.effects);
    if (quality !== this.save.settings.quality) {
      this.governor = new ResolutionGovernor();
      this.view.setScale(1);
      this.world?.setDetail?.(1);
      this.view.setQuality(this.save.settings.quality);
    }
    storeSave(this.save);
  }

  #startClock() {
    let last = performance.now();
    this.view.renderer.setAnimationLoop((now) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      if (this.governor.frame(dt)) {
        if (this.view.scale !== this.governor.scale) this.view.setScale(this.governor.scale);
        this.world?.setDetail?.(this.governor.detail);
      }
      this.frameTime = dt;
      this.step(Math.min(dt, MAX_STEP));
    });
  }

  #showDebug() {
    const panel = document.createElement('pre');
    panel.style.cssText = 'position:fixed;right:8px;bottom:8px;margin:0;padding:6px 10px;background:#000a;color:#fff;font:12px/1.4 monospace;z-index:10';
    document.body.append(panel);
    setInterval(() => {
      const { render, memory } = this.view.renderer.info;
      panel.textContent = `${(1 / (this.frameTime || 1)).toFixed(0)} fps, scale ${this.view.scale.toFixed(2)}
${render.calls} draws, ${(render.triangles / 1e6).toFixed(2)}M triangles
${memory.textures} textures, ${memory.geometries} meshes`;
    }, 500);
  }
}
