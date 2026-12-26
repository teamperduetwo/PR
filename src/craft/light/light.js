import { Color, FogExp2, Group, MathUtils, Vector3 } from 'three';
import { SLOT, atm, setSlot } from './atmosphere.js';
import { CloudPanorama } from './clouds.js';
import { cloneMood, mixMoods, moods } from './moods.js';
import { stopMovingShadow, updateMovingShadow } from './painted.js';
import { LightShafts } from './shafts.js';
import { CHARACTERS_ONLY, SunCascades } from './shadows.js';
import { Sky } from './sky.js';

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const smooth = (t) => t * t * (3 - 2 * t);

/** Sun, sky, clouds, haze, shadows and fill for one scene. Writes the shared environment. */
export class WorldLight {
  constructor({ renderer, env, quality, scene, breathe, pieces, mood = 'golden' }) {
    this.env = env;
    this.scene = scene;
    this.breathe = breathe ?? (() => new Promise((resolve) => setTimeout(resolve)));
    this.mood = cloneMood(moods[mood]);
    this.sunColor = new Color();
    this.group = new Group();
    this.group.name = 'light';
    // A painted world draws its own sky and haze, and brings the sun map of its scenery.
    this.painted = pieces?.world?.drawsSky ? pieces.world : null;
    this.sun = new SunCascades(quality, this.painted ? CHARACTERS_ONLY[quality] : undefined);
    if (this.painted) this.sun.setFixedMap(this.painted.fixedSunMap);
    this.sky = new Sky(renderer, quality);
    this.clouds = new CloudPanorama(renderer, quality);
    this.group.add(this.sun, this.sky.probe);
    if (!this.painted) this.group.add(this.sky.dome);
    // Characters stand in the shade of trees and houses, so everything that casts also receives.
    for (const piece of [pieces?.hero, pieces?.dragon]) {
      piece?.object.traverse((part) => { if (part.isMesh && part.castShadow) part.receiveShadow = true; });
    }
    this.shafts = null;
    this.change = null;
    this.drift = 0;
    this.shade = 1;
    this.time = 0;

    scene.background = null;
    scene.fog = new FogExp2(0xffffff, 0.001); // turns haze on; its shape comes from atmosphere.js
    scene.add(this.group);
    // Using the camera that is about to draw keeps shadows in step with it, whoever moves it.
    this.before = scene.onBeforeRender;
    this.after = scene.onAfterRender;
    scene.onBeforeRender = (r, s, camera, target) => {
      this.before.call(scene, r, s, camera, target);
      this.#writeAtmosphere();
      atm[SLOT.SWITCH * 4] = 1;
      atm[SLOT.SWITCH * 4 + 1] = this.painted ? 1 : 0;
      this.sun.update(camera);
      if (this.painted) updateMovingShadow(this.sun);
    };
    scene.onAfterRender = (r, s, camera) => {
      atm[SLOT.SWITCH * 4] = 0;
      this.after.call(scene, r, s, camera);
    };
    this.#apply();
  }

  /** Bakes the clouds and reflections. Await it behind the loading screen. */
  async prepare() {
    await this.#bakeClouds(true);
    this.#reflect();
  }

  /** Changes to another mood, by name or as an object, over some seconds. */
  setMood(mood, seconds = 0) {
    const to = typeof mood === 'string' ? moods[mood] : mood;
    if (!to) throw new Error(`Unknown mood "${mood}". Known: ${Object.keys(moods).join(', ')}`);
    if (this.painted) return; // its own sky and baked light know one time of day
    this.change = { from: cloneMood(this.mood), to, seconds, t: 0 };
    if (!seconds) this.#advance(0);
  }

  /** Places soft sunbeams: [{ position, width, length, strength }]. An empty list removes them. */
  setShafts(places) {
    if (this.shafts) {
      this.group.remove(this.shafts);
      this.shafts.dispose();
      this.shafts = null;
    }
    if (!places.length) return;
    this.shafts = new LightShafts(places);
    this.shafts.set(this.env.sunDirection, this.sunColor, this.mood.shafts);
    this.group.add(this.shafts);
  }

  /** `focus` is where the hero stands. */
  update(dt, t, focus) {
    this.time = t;
    // The painted world's clouds are huge, so characters near each other share one shade.
    if (this.painted) this.shade = this.painted.cloudShadeAt(focus.x, focus.z);
    this.drift += dt;
    if (this.change) this.#advance(dt);
    const u = this.sky.uniforms;
    if (u.uCloudMix.value > 0) this.#blendClouds(dt);
    // The panorama sways a few degrees over minutes: clouds move, their lit side stays right.
    u.uCloudTurn.value = 0.028 * Math.sin(t * 0.009);
    this.shafts?.update(t);
  }

  #advance(dt) {
    const c = this.change;
    c.t += dt;
    const k = c.seconds > 0 ? Math.min(c.t / c.seconds, 1) : 1;
    mixMoods(this.mood, c.from, c.to, smooth(k));
    this.#apply();
    if (k < 1) return;
    this.change = null;
    this.#bakeClouds(false).then((done) => done && this.#reflect());
  }

  async #bakeClouds(first) {
    const target = await this.clouds.bake(this.env.sunDirection, this.mood.cover, this.breathe);
    if (!target || this.disposed) { target?.dispose(); return false; }
    const u = this.sky.uniforms;
    if (first || !this.cloudTarget) {
      this.cloudTarget = target;
      u.uClouds.value = u.uCloudsNext.value = target.texture;
      return true;
    }
    if (this.nextTarget) this.#finishBlend();
    this.nextTarget = target;
    u.uCloudsNext.value = target.texture;
    u.uCloudMix.value = 1e-4;
    return true;
  }

  #blendClouds(dt) {
    const mix = this.sky.uniforms.uCloudMix;
    mix.value = Math.min(1, mix.value + dt / 3);
    if (mix.value === 1) {
      this.#finishBlend();
      this.#reflect();
    }
  }

  #finishBlend() {
    this.cloudTarget.dispose();
    this.cloudTarget = this.nextTarget;
    this.nextTarget = null;
    this.sky.uniforms.uClouds.value = this.cloudTarget.texture;
    this.sky.uniforms.uCloudMix.value = 0;
  }

  #reflect() {
    this.#writeAtmosphere();
    this.scene.environment = this.sky.refreshEnvironment();
  }

  #apply() {
    const { env, mood: m } = this;
    env.sunDirection.setFromSphericalCoords(
      1, MathUtils.degToRad(90 - m.elevation), MathUtils.degToRad(m.azimuth));
    this.sunColor.fromArray(m.sun);
    env.sunColor.copy(this.sunColor);
    env.sunIntensity = m.sunIntensity;
    this.sun.setSun(env.sunDirection, this.sunColor, m.sunIntensity);
    this.#writeAtmosphere();
    this.sky.setMood(m, env.sunDirection);

    // The same light in simple form, for shaders that do their own.
    this.sky.fillAt(UP, env.skyColor);
    const strongest = Math.max(env.skyColor.r, env.skyColor.g, env.skyColor.b);
    env.ambientIntensity = strongest;
    env.skyColor.multiplyScalar(1 / strongest);
    this.sky.fillAt(DOWN, env.groundColor).multiplyScalar(1 / strongest);
    env.fogColor.fromArray(m.hazeFar);
    env.fogDensity = m.hazeDensity;
    this.scene.fog.color.copy(env.fogColor);
    this.scene.fog.density = m.hazeDensity;
    this.shafts?.set(env.sunDirection, this.sunColor, m.shafts);
  }

  #writeAtmosphere() {
    const { mood: m, env, drift } = this;
    const d = env.sunDirection;
    setSlot(SLOT.SUN, d.x, d.y, d.z, m.glowTightness);
    setSlot(SLOT.GLOW, m.glow[0], m.glow[1], m.glow[2], m.hazeMax);
    setSlot(SLOT.FAR, m.hazeFar[0], m.hazeFar[1], m.hazeFar[2], m.hazeDensity);
    setSlot(SLOT.NEAR, m.hazeNear[0], m.hazeNear[1], m.hazeNear[2], m.hazeStart);
    setSlot(SLOT.WARM, m.hazeWarm[0], m.hazeWarm[1], m.hazeWarm[2], 0);
    setSlot(SLOT.HEIGHT, m.mist, m.mistFalloff, m.mistBase, m.mistWisps);
    setSlot(SLOT.CLOUD, drift * 3.2, drift * 1.5, 1 / 85, this.painted ? this.shade - 1 : m.cloudShadow);
    setSlot(SLOT.MISC, m.cover, 0.09, m.shadowWarmth, this.time);
  }

  dispose() {
    this.disposed = true;
    this.scene.onBeforeRender = this.before;
    this.scene.onAfterRender = this.after;
    this.scene.remove(this.group);
    this.scene.environment = null;
    this.scene.fog = null;
    this.setShafts([]);
    if (this.painted) stopMovingShadow();
    this.sun.dispose();
    this.sky.dispose();
    this.clouds.dispose();
    this.cloudTarget?.dispose();
    this.nextTarget?.dispose();
  }
}
