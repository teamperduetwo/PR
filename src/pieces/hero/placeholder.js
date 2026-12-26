import {
  BufferAttribute, Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, SplineCurve, TorusGeometry, Vector2,
} from 'three';

/** Half of the outline, from the ground up: a turned wooden peg with a neck and a round head. */
const OUTLINE = [
  [0.02, 0], [0.27, 0.005], [0.305, 0.06], [0.285, 0.2], [0.225, 0.48], [0.165, 0.8], [0.145, 1.0],
  [0.15, 1.1], [0.205, 1.18], [0.245, 1.32], [0.225, 1.47], [0.13, 1.575], [0, 1.6],
];
const OAK = [new Color(0x7d4c2c), new Color(0xb98350)];
const CREAM = new Color(0xf0dcb0);
const CORAL = 0xe2603c;
const HEAD_FROM = 1.12;

function turnedWood() {
  const curve = new SplineCurve(OUTLINE.map(([x, y]) => new Vector2(x, y)));
  const geometry = new LatheGeometry(curve.getPoints(56), 40);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    if (y > HEAD_FROM) color.copy(CREAM);
    else color.lerpColors(OAK[0], OAK[1], Math.min(1, y / 0.9));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Stands in for the hero until the real one is ready: a carved peg, like the figures on a board,
 * 1.6 m tall. A coral scarf with its ends at the back shows which way it faces.
 */
export async function create() {
  const object = new Group();
  const body = new Group();
  object.add(body);
  const wood = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const cloth = new MeshStandardMaterial({ color: CORAL, roughness: 0.95 });
  const add = (geometry, material, parent = body) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  add(turnedWood(), wood);
  const scarf = add(new TorusGeometry(0.155, 0.055, 14, 36).rotateX(Math.PI / 2), cloth);
  scarf.position.y = 1.06;
  const ends = [[-0.05, 0.4, 0.14], [0.06, 0.3, -0.16]].map(([x, length, turn]) => {
    const end = add(new CylinderGeometry(0.035, 0.065, length, 14).scale(1, 1, 0.42).translate(0, -length / 2, 0), cloth);
    end.position.set(x, 1.05, -0.185);
    end.rotation.z = turn;
    return end;
  });

  let speed = 0;
  let turning = 0;
  let grounded = true;
  let stride = 0;
  let lean = 0;
  let sway = 0;
  let stretch = 0;
  let stretchSpeed = 0;
  return {
    object,
    setMotion(motion) {
      if (!grounded && motion.grounded) stretchSpeed = -1.6;
      if (grounded && !motion.grounded) stretchSpeed = 1.4;
      ({ speed = 0, turning = 0, grounded = true } = motion);
    },
    play() {},
    setSlot() {},
    update(dt, t) {
      const follow = 1 - Math.exp(-dt * 8);
      const pace = Math.min(1, speed / 4.5);
      stride += dt * (3 + speed * 1.7) * (speed > 0.1 && grounded ? 1 : 0);
      lean += (pace * 0.2 - lean) * follow;
      sway += ((speed > 0.1 ? 0.075 : 0) - sway) * follow;
      // A spring: it stretches as it leaves the ground and squashes as it lands.
      stretchSpeed += (-stretch * 190 - stretchSpeed * 15) * dt;
      stretch += stretchSpeed * dt;
      const breath = Math.sin(t * 1.7) * 0.006 * (1 - pace);
      const tall = 1 + Math.max(-0.2, Math.min(0.2, stretch)) + breath;
      body.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
      body.rotation.set(lean, 0, Math.sin(stride) * sway - Math.max(-0.12, Math.min(0.12, turning * 0.03 * pace)));
      body.position.y = Math.abs(Math.sin(stride)) * sway * 0.9;
      ends.forEach((end, i) => {
        end.rotation.x = 0.12 + pace * 0.95 + Math.sin(t * (2 + pace * 7) + i * 1.3) * (0.05 + pace * 0.12);
      });
    },
    dispose() {
      object.traverse((node) => node.geometry?.dispose());
      wood.dispose();
      cloth.dispose();
    },
  };
}
