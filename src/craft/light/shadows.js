// One sun, several shadow maps: fine near the camera, coarser further out.
// The shader half lives in atmosphere.js.
import { DirectionalLight, Matrix4, Object3D, Vector3 } from 'three';

const SETTINGS = {
  low: { ends: [22, 110], size: 1536, every: [1, 3] },
  medium: { ends: [16, 60, 210], size: 1536, every: [1, 2, 4] },
  high: { ends: [16, 60, 240], size: 2048, every: [1, 2, 4] },
};
// For worlds whose scenery also casts near the camera, with that sun map shading what is further out.
export const NEAR_SCENERY = {
  low: { ends: [14, 45], size: 1536, every: [1, 3] },
  medium: { ends: [16, 66], size: 2048, every: [1, 2] },
  high: { ends: [18, 48, 100], size: 2048, every: [1, 2, 3] },
};
// For worlds that bring a sun map of all their scenery: only characters are drawn here.
export const CHARACTERS_ONLY = {
  low: { ends: [12, 45], size: 1024, every: [1, 2] },
  medium: { ends: [12, 45], size: 1536, every: [1, 2] },
  high: { ends: [12, 45], size: 2048, every: [1, 1] },
};
const PULLBACK = 260; // metres towards the sun that can still cast into view

export class SunCascades extends Object3D {
  constructor(quality = 'high', settings = SETTINGS[quality]) {
    super();
    this.name = 'sun';
    this.settings = settings;
    this.frame = 0;
    this.direction = new Vector3(0, 1, 0);
    this.lights = settings.ends.map((end, i) => {
      const light = new DirectionalLight(0xffffff, 1);
      light.name = `sun-${i}`;
      light.castShadow = true;
      light.shadow.mapSize.set(settings.size, settings.size);
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true;
      light.userData.centre = new Vector3();
      this.add(light, light.target);
      return light;
    });
    this._view = new Matrix4();
    this._right = new Vector3(); this._up = new Vector3(); this._fwd = new Vector3();
    this._p = new Vector3();
  }

  setSun(direction, color, intensity) {
    const moved = direction.distanceToSquared(this.direction) > 1e-10;
    this.direction.copy(direction);
    for (const l of this.fixed ? [...this.lights, this.fixed] : this.lights) {
      l.color.copy(color);
      l.intensity = intensity;
    }
    if (moved) this.refresh();
  }

  /** Adds shade from a depth map that the world drew once: { texture, matrix, size }. */
  setFixedMap({ texture, matrix, size }) {
    const light = new DirectionalLight(0xffffff, 1);
    light.name = 'sun-fixed';
    light.castShadow = true;
    light.shadow.autoUpdate = false; // three never draws into it
    light.shadow.map = { texture, dispose() {} };
    light.shadow.matrix.copy(matrix);
    light.shadow.mapSize.set(size, size);
    light.position.copy(this.lights[0].position);
    this.fixed = light;
    this.add(light, light.target); // after the cascades, which the shader relies on
  }

  // Redraw all maps on the next frame, for example after a camera cut.
  refresh() { this.stale = true; }

  update(camera) {
    const { ends, size, every } = this.settings;
    const n = this.lights.length;
    camera.updateMatrixWorld();
    this._fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    this._p.setFromMatrixPosition(camera.matrixWorld);
    const jumped = this._last ? this._last.distanceToSquared(this._p) > 100 : true;
    (this._last ||= new Vector3()).copy(this._p);
    const turned = this._lastFwd ? this._lastFwd.dot(this._fwd) < 0.9 : true;
    (this._lastFwd ||= new Vector3()).copy(this._fwd);

    // Basis of the shadow plane. Depends on the sun only, never on the camera.
    const d = this.direction;
    this._right.set(0, 1, 0).cross(d);
    if (this._right.lengthSq() < 1e-6) this._right.set(1, 0, 0);
    this._right.normalize();
    this._up.crossVectors(d, this._right);

    const tanY = Math.tan((camera.isPerspectiveCamera ? camera.fov : 50) * Math.PI / 360) / (camera.zoom || 1);
    const k2 = tanY * tanY * (1 + (camera.aspect || 1.78) ** 2);

    for (let i = 0; i < n; i++) {
      const light = this.lights[i];
      if (!(this.stale || jumped || turned || (this.frame + i) % every[i] === 0)) continue;

      // Smallest sphere around this slice of the view. A sphere keeps its size
      // when the camera turns, so shadow texels never change scale.
      const near = i ? ends[i - 1] * 0.75 : 0, far = ends[i];
      const mid = Math.min((near + far) * 0.5 * (1 + k2), far);
      let radius = Math.max(
        Math.hypot(far - mid, far * Math.sqrt(k2)),
        Math.hypot(near - mid, near * Math.sqrt(k2)));
      radius = Math.ceil(radius * 1.12 * 4) / 4; // margin for the blend and skipped frames

      // Slide in whole texels only. This is what stops edges from shimmering.
      const texel = 2 * radius / size;
      const c = light.userData.centre.copy(this._p).addScaledVector(this._fwd, mid);
      const x = Math.round(c.dot(this._right) / texel) * texel;
      const y = Math.round(c.dot(this._up) / texel) * texel;
      const z = Math.round(c.dot(d) / 4) * 4;
      c.set(0, 0, 0).addScaledVector(this._right, x).addScaledVector(this._up, y).addScaledVector(d, z);

      light.target.position.copy(c);
      light.position.copy(c).addScaledVector(d, radius + PULLBACK);
      light.shadow.camera.up.copy(this._up);
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -radius;
      cam.right = cam.top = radius;
      cam.near = 0.5;
      cam.far = 2 * radius + PULLBACK + 40;
      cam.updateProjectionMatrix();
      light.shadow.normalBias = texel * 2.2;
      light.shadow.bias = -(texel * 1.2) / (cam.far - cam.near);
      light.shadow.needsUpdate = true;
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
    }
    this.stale = false;
    this.frame++;
  }

  dispose() { for (const l of this.lights) l.dispose(); }
}
