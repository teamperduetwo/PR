import { CapsuleGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';

/** A rough dragon shape in the Marigale's colors, for testing movement. */
export async function create() {
  const spawn = () => {
    const object = new Group();
    const body = new Group();
    object.add(body);
    const part = (geometry, color, x, y, z) => {
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.8 }));
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      body.add(mesh);
      return mesh;
    };
    part(new CapsuleGeometry(0.34, 0.7, 6, 18).rotateX(Math.PI / 2), 0xd9705a, 0, 0.75, 0);
    part(new SphereGeometry(0.3, 20, 14), 0xe07f66, 0, 1.2, 0.72);
    part(new ConeGeometry(0.2, 1.2, 14).rotateX(-Math.PI / 2), 0xd9705a, 0, 0.72, -1.1);
    for (const x of [-0.24, 0.24]) {
      for (const z of [-0.34, 0.34]) part(new CapsuleGeometry(0.1, 0.4, 4, 10), 0xc25e4c, x, 0.3, z);
    }
    const wings = [-1, 1].map((side) => {
      const wing = part(new SphereGeometry(0.5, 16, 10).scale(1, 0.08, 0.6).translate(side * 0.5, 0, 0), 0x3f9a94, side * 0.25, 1, -0.05);
      wing.userData.side = side;
      return wing;
    });
    let speed = 0;
    let joy = 0;
    return {
      object,
      setMotion(motion) { speed = motion.speed; },
      play(clip) { if (clip === 'happy') joy = 1.8; },
      update(dt, t) {
        joy = Math.max(0, joy - dt);
        const beat = joy > 0 ? 0.7 : 0.12;
        for (const wing of wings) wing.rotation.z = wing.userData.side * (0.35 + Math.sin(t * (joy > 0 ? 14 : 2)) * beat);
        body.position.y = Math.abs(Math.sin(t * 9)) * (joy > 0 ? 0.25 : Math.min(speed, 4) * 0.015);
      },
      dispose() {},
    };
  };
  return { spawn };
}
