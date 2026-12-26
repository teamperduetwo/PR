import { staves, withyHoop, rope } from '../parts.js';
import { lerp, clamp, turned, spline, limb } from '../sdf.js';
import { flat } from '../materials.js';
// Water pail. Flares like a cup, two staves grow into lobed ears that carry a rope.
const H = 0.33, radius = (t) => lerp(0.135, 0.19, t ** 0.8), ry = (y) => radius(clamp(y / H));
const wall = staves({ n: 10, height: H, radius, thick: 0.026, r: 0.007, seed: 11, y0: 0.0, uneven: 0.006, ears: { 1: { up: 0.115, hole: { down: 0.045, r: 0.015 } }, 6: { up: 0.115, hole: { down: 0.045, r: 0.015 } } } });
const [a, b] = [wall[1].mid, wall[6].mid], p = (m, r, y) => [Math.cos(m) * r, y, Math.sin(m) * r], y = H + 0.07, R = 0.178;
const water = { mat: flat('#3f7f86', '#2f6470', { rough: 0.08, scale: 6 }), sdf: turned(() => 0.166, 0.01, 0.006), box: [[-0.17, 0.17], [-0.012, 0.012], [-0.17, 0.17]], at: { pos: [0, 0.255, 0], m: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, wet: false, texel: 0.5 };
export default { texture: 1024, voxel: 0.006, error: 0.0016, collide: { circle: 0.2 }, parts: [...wall,
  ...withyHoop({ y: 0.07, radius: ry, r: 0.0115, seed: 4 }), ...withyHoop({ y: 0.25, radius: ry, r: 0.0115, seed: 6 }), water,
  rope(spline([p(a, R + 0.045, y - 0.05), p(a, R + 0.028, y - 0.005), p(a, R - 0.03, y + 0.015), p(a, R - 0.06, y + 0.1), [0.02, y + 0.17, 0.05], p(b, R - 0.06, y + 0.09), p(b, R - 0.03, y + 0.012), p(b, R + 0.028, y - 0.005), p(b, R + 0.04, y - 0.055)], 34), 0.0125, { part: { sides: 8, keep: true } }),
  ...[[a, 0.045, -0.052], [b, 0.04, -0.056]].map(([m, dr, dy]) => rope(spline([p(m, R + dr - 0.012, y + dy + 0.03), p(m + 0.09, R + dr + 0.004, y + dy + 0.012), p(m, R + dr + 0.012, y + dy + 0.002), p(m - 0.09, R + dr + 0.002, y + dy + 0.014), p(m, R + dr - 0.006, y + dy + 0.03)], 14), 0.011, { part: { keep: true } }))] };
