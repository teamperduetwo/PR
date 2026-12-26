import { DirectionalLight, HemisphereLight, Vector3 } from 'three';

const DISTANCE = 120;

/** The sun and sky light for a scene, driven by the shared environment. Shadows follow the player. */
export class SunRig {
  constructor(scene, env, { shadowSize, radius = 32 }) {
    this.env = env;
    this.sun = new DirectionalLight();
    this.sky = new HemisphereLight();
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.set(shadowSize, shadowSize);
    shadow.camera.near = 1;
    shadow.camera.far = DISTANCE * 2;
    shadow.camera.left = shadow.camera.bottom = -radius;
    shadow.camera.right = shadow.camera.top = radius;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.04;
    this.texel = (radius * 2) / shadowSize;
    this.focus = new Vector3();
    this.right = new Vector3();
    this.up = new Vector3();
    scene.add(this.sun, this.sun.target, this.sky);
  }

  update(focus) {
    const { sun, sky, env } = this;
    // Moving in whole shadow pixels keeps the shadow edges from shimmering while walking.
    this.right.set(0, 1, 0).cross(env.sunDirection).normalize();
    this.up.copy(env.sunDirection).cross(this.right);
    const x = Math.round(focus.dot(this.right) / this.texel) * this.texel;
    const y = Math.round(focus.dot(this.up) / this.texel) * this.texel;
    this.focus.copy(env.sunDirection).multiplyScalar(focus.dot(env.sunDirection))
      .addScaledVector(this.right, x).addScaledVector(this.up, y);
    sun.target.position.copy(this.focus);
    sun.position.copy(this.focus).addScaledVector(env.sunDirection, DISTANCE);
    sun.color.copy(env.sunColor);
    sun.intensity = env.sunIntensity;
    sky.color.copy(env.skyColor);
    sky.groundColor.copy(env.groundColor);
    sky.intensity = env.ambientIntensity;
  }
}
