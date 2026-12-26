import {
  BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3,
} from 'three';

const EDGE = 90;
const heightAt = (x, z) => Math.sin(x * 0.045) * 1.6 + Math.cos(z * 0.052 + x * 0.02) * 1.4;

/** Hills, plain houses and trees with the same calls as the finished village. */
export async function create() {
  const object = new Group();
  const blockers = [];

  const land = new PlaneGeometry(260, 260, 130, 130).rotateX(-Math.PI / 2);
  const points = land.attributes.position;
  for (let i = 0; i < points.count; i += 1) points.setY(i, heightAt(points.getX(i), points.getZ(i)));
  land.computeVertexNormals();
  const ground = new Mesh(land, new MeshStandardMaterial({ color: 0x9c9440, roughness: 1 }));
  ground.receiveShadow = true;
  object.add(ground);

  const wood = new MeshStandardMaterial({ color: 0x7a5538, roughness: 0.9 });
  const thatch = new MeshStandardMaterial({ color: 0xb08f4c, roughness: 1 });
  for (const [x, z] of [[-14, -10], [13, -14], [-16, 10], [17, 6]]) {
    const house = new Group();
    const walls = new Mesh(new BoxGeometry(6, 3.4, 7), wood);
    walls.position.y = 1.2;
    const roof = new Mesh(new CylinderGeometry(4.6, 4.6, 8.4, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.7, 1), thatch);
    roof.position.y = 4.1;
    for (const mesh of [walls, roof]) mesh.castShadow = mesh.receiveShadow = true;
    house.add(walls, roof);
    house.position.set(x, heightAt(x, z), z);
    object.add(house);
    blockers.push({ x, z, radius: 4.4 });
  }

  const count = 140;
  const trunks = new InstancedMesh(new CapsuleGeometry(0.22, 2, 4, 8), wood, count);
  const crowns = new InstancedMesh(new ConeGeometry(1.7, 6, 12), new MeshStandardMaterial({ color: 0x4f6f3a, roughness: 1 }), count);
  const matrix = new Matrix4();
  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.39996;
    const distance = 32 + (i / count) * 85;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const size = 0.8 + ((i * 37) % 10) * 0.05;
    const y = heightAt(x, z);
    const place = (mesh, height) => mesh.setMatrixAt(i, matrix.compose(new Vector3(x, y + height * size, z), new Quaternion(), new Vector3(size, size, size)));
    place(trunks, 0.9);
    place(crowns, 4.4);
    blockers.push({ x, z, radius: 0.35 });
  }
  crowns.castShadow = trunks.castShadow = true;
  object.add(trunks, crowns);

  return {
    isStandIn: true, // composed views made for the real village don't fit here
    object,
    heightAt,
    spawn: { position: { x: 0, z: 12 }, heading: Math.PI },
    anchors: { meet: { position: { x: 3, z: -4 }, heading: 0 } },
    walkable: () => true,
    collide(position, radius) {
      for (const blocker of blockers) {
        const dx = position.x - blocker.x;
        const dz = position.z - blocker.z;
        const reach = blocker.radius + radius;
        const distance = Math.hypot(dx, dz);
        if (distance >= reach) continue;
        const push = distance > 0 ? reach / distance : 0;
        position.x = blocker.x + (push ? dx * push : reach);
        position.z = blocker.z + dz * push;
      }
      const fromCentre = Math.hypot(position.x, position.z);
      if (fromCentre > EDGE) {
        position.x *= EDGE / fromCentre;
        position.z *= EDGE / fromCentre;
      }
    },
    update() {},
    dispose() {},
  };
}
