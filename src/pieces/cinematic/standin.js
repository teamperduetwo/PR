import { Color, Fog, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three';

/** A short glide over plain hills. */
export async function create() {
  const scene = new Scene();
  scene.background = new Color(0xdcc9a0);
  scene.fog = new Fog(0xdcc9a0, 60, 420);
  const land = new PlaneGeometry(900, 900, 90, 90).rotateX(-Math.PI / 2);
  const points = land.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    const x = points.getX(i);
    const z = points.getZ(i);
    points.setY(i, Math.sin(x * 0.021) * 9 + Math.cos(z * 0.027 + x * 0.01) * 8);
  }
  land.computeVertexNormals();
  scene.add(new Mesh(land, new MeshStandardMaterial({ color: 0x9a9a42, roughness: 1 })));
  scene.add(new HemisphereLight(0xffe6bd, 0x5a5530, 3));

  const camera = new PerspectiveCamera(45, 1, 0.5, 900);
  const duration = 8;
  let time = 0;
  let playing = false;
  const piece = {
    scene,
    camera,
    duration,
    finished: false,
    play() { playing = true; },
    skip() { piece.finished = true; },
    update(dt) {
      if (playing) time += dt;
      if (time >= duration) piece.finished = true;
      camera.position.set(Math.sin(time * 0.3) * 30, 34 - time, 200 - time * 22);
      camera.lookAt(camera.position.x * 0.6, 14, camera.position.z - 90);
    },
    dispose() { land.dispose(); },
  };
  piece.update(0);
  return piece;
}
