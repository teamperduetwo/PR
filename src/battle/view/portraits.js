import {
  AmbientLight, Box3, Color, DirectionalLight, Mesh, MeshToonMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderTarget,
} from 'three';
import { DRAGONS } from '../rules/dragons.js';
import { lightRamp } from './style.js';

const WIDTH = 224;
const HEIGHT = 160;

/** Draws every dragon from the side, once, and returns { id: image address } for the interface. */
export async function drawPortraits(renderer, beasts, breathe) {
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { samples: 4 });
  const scene = new Scene();
  const sun = new DirectionalLight('#ffe2b8', 3.4);
  sun.position.set(-2, 4, 2.5);
  scene.add(sun, new AmbientLight('#9fb0bd', 1.5));
  const hide = new MeshToonMaterial({ vertexColors: true, gradientMap: lightRamp() });
  const camera = new OrthographicCamera();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  const image = context.createImageData(WIDTH, HEIGHT);
  const clearColor = renderer.getClearColor(new Color());
  const clearAlpha = renderer.getClearAlpha();
  const portraits = {};

  for (const kind of DRAGONS) {
    const shape = beasts.shape(kind);
    const body = new Mesh(shape.body, hide);
    const parts = [body];
    if (shape.wing) {
      for (const side of [1, -1]) {
        const wing = new Mesh(shape.wing, beasts.wingMaterial);
        wing.position.set(shape.shoulder[0] * side, shape.shoulder[1], shape.shoulder[2]);
        wing.scale.x = side;
        wing.rotation.z = side * 0.95;
        parts.push(wing);
      }
    }
    scene.add(...parts);
    scene.updateMatrixWorld();
    const box = new Box3();
    parts.forEach((part) => box.expandByObject(part));
    const middle = box.getCenter(new Vector3());
    camera.position.set(9, 3.2, 5.5).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    // Fit the frame around the dragon as this camera sees it.
    const seen = new Box3();
    for (const part of parts) {
      const { position } = part.geometry.attributes;
      const point = new Vector3();
      for (let i = 0; i < position.count; i += 3) {
        seen.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
      }
    }
    const size = seen.getSize(new Vector3());
    const centre = seen.getCenter(new Vector3());
    const tall = Math.max(size.y, (size.x * HEIGHT) / WIDTH) * 0.54;
    const wide = (tall * WIDTH) / HEIGHT;
    Object.assign(camera, {
      left: centre.x - wide, right: centre.x + wide, top: centre.y + tall, bottom: centre.y - tall, near: 0.1, far: 40,
    });
    camera.updateProjectionMatrix();

    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.setClearColor('#000000', 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
    renderer.setRenderTarget(before);
    for (let y = 0; y < HEIGHT; y += 1) {
      const from = (HEIGHT - 1 - y) * WIDTH * 4;
      for (let x = 0; x < WIDTH * 4; x += 4) {
        for (let c = 0; c < 3; c += 1) image.data[y * WIDTH * 4 + x + c] = 255 * (pixels[from + x + c] / 255) ** (1 / 2.2);
        image.data[y * WIDTH * 4 + x + 3] = pixels[from + x + 3];
      }
    }
    context.putImageData(image, 0, 0);
    portraits[kind.id] = canvas.toDataURL('image/png');
    scene.remove(...parts);
    await breathe?.();
  }
  renderer.setClearColor(clearColor, clearAlpha);
  target.dispose();
  hide.dispose();
  return portraits;
}
