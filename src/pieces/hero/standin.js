import { CapsuleGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';

/** A 1.6 m figure without detail, for testing movement. */
export async function create() {
  const object = new Group();
  const body = new Group();
  object.add(body);
  const part = (geometry, color, x, y, z = 0) => {
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.9 }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    body.add(mesh);
    return mesh;
  };
  part(new CapsuleGeometry(0.2, 0.32, 6, 16), 0xcbb892, 0, 0.78);
  part(new SphereGeometry(0.24, 24, 16), 0xd9a27c, 0, 1.34);
  part(new SphereGeometry(0.045, 12, 8), 0xc98a66, 0, 1.32, 0.24);
  const legs = [-0.11, 0.11].map((x) => part(new CapsuleGeometry(0.085, 0.3, 4, 10).translate(0, -0.2, 0), 0x6a4a34, x, 0.48));
  let stride = 0;
  let speed = 0;
  return {
    object,
    setMotion(motion) { speed = motion.speed; },
    play() {},
    setSlot() {},
    update(dt) {
      stride += speed * dt * 2.6;
      const swing = Math.min(1, speed / 4) * 0.8;
      legs[0].rotation.x = Math.sin(stride) * swing;
      legs[1].rotation.x = -Math.sin(stride) * swing;
      body.position.y = Math.abs(Math.cos(stride)) * swing * 0.06;
    },
    dispose() {},
  };
}
