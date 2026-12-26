import {
  BasicDepthPacking, DepthTexture, DoubleSide, MeshDepthMaterial, NearestFilter, OrthographicCamera, UnsignedIntType,
  WebGLRenderTarget,
} from 'three';

const LAYER = 5;
const HALF_WIDTH = 14; // metres around the hero
const REACH = 30;
const SIZE = 1024;

/**
 * Shadows of the things that move, for worlds whose own shadow map is drawn only once.
 * The world gets a depth texture and the matrix that leads into it, from 0 to 1.
 */
export class MovingShadow {
  constructor({ renderer, scene, env, movers, world }) {
    Object.assign(this, { renderer, scene, env });
    this.camera = new OrthographicCamera(-HALF_WIDTH, HALF_WIDTH, HALF_WIDTH, -HALF_WIDTH, 0, REACH * 2);
    this.camera.layers.set(LAYER);
    this.material = new MeshDepthMaterial({ depthPacking: BasicDepthPacking, side: DoubleSide, colorWrite: false });
    const depth = new DepthTexture(SIZE, SIZE, UnsignedIntType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.target = new WebGLRenderTarget(SIZE, SIZE, { depthTexture: depth });
    for (const mover of movers) {
      mover.traverse((part) => { if (part.isMesh && part.castShadow) part.layers.enable(LAYER); });
    }
    world.setMovingShadow(depth, this.matrix = this.camera.matrixWorld.clone());
  }

  update(focus) {
    const { renderer, scene, camera, env, matrix } = this;
    camera.position.copy(focus).addScaledVector(env.sunDirection, REACH);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    const { background, overrideMaterial } = scene;
    const { autoUpdate } = renderer.shadowMap;
    scene.background = null;
    scene.overrideMaterial = this.material;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    scene.overrideMaterial = overrideMaterial;
    scene.background = background;
  }

  dispose() {
    this.target.depthTexture.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
