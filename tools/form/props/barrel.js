import { staves, withyHoop } from '../parts.js';
import { swell, turned, timber, join, carve, place, limb, spline, lerp, clamp, box, at, sphere, wobble } from '../sdf.js';
// Storage barrel. Low belly, willow hoops in pairs, lid with a two-lobed grip.
const H = 0.86, radius = (t) => lerp(swell(0.262, 0.352, t * 2 - 1, -0.22), 0.3, 0);
const ry = (y) => radius(clamp(y / H));
const lid = [-1, 0, 1].map((i) => ({ // three lid boards, uneven widths
  mat: 'pine', at: place([0, H - 0.028 + (i === 0 ? 0.004 : 0), 0], [90, 24, 0]), tint: [0.92, 1.03, 0.97][i + 1],
  box: [[-0.25, 0.25], [-0.25, 0.25], [-0.03, 0.03]],
  sdf: (() => { const a = [-0.076, 0.062][0], lo = [-0.3, -0.076, 0.066][i + 1], hi = [-0.08, 0.062, 0.3][i + 1]; return (x, y, z) => { const r = 0.007, U = Math.max(lo - x, x - hi, Math.hypot(x, y) - 0.232), V = Math.abs(z) - 0.016, A = Math.max(U + r, 0), B = Math.max(V + r, 0); return (Math.hypot(A, B) + Math.min(Math.max(U, V) + r, 0) - r) * 0.95; }; })(),
}));
const grip = { mat: 'oak', at: place([0, H + 0.0, 0], [0, 66, 0]), box: [[-0.2, 0.2], [-0.03, 0.085], [-0.04, 0.04]], grain: (x, y, z, G) => { G[0] = y; G[1] = x; G[2] = z; G[3] = 1; G[4] = 0; G[5] = 0; },
  sdf: carve(0.012, join(0.03, limb(spline([[-0.15, 0.0, 0], [-0.105, 0.035, 0], [0, 0.052, 0], [0.105, 0.035, 0], [0.15, 0.0, 0]], 16), (t) => 0.021 + 0.007 * Math.sin(t * Math.PI)), at(sphere(0.034), [-0.152, 0.004, 0]), at(sphere(0.034), [0.152, 0.004, 0]))) };
export default { texture: 1024, voxel: 0.0085, collide: { circle: 0.36 }, parts: [
  ...staves({ n: 13, height: H, radius, thick: 0.034, r: 0.009, seed: 5, uneven: 0.009 }),
  ...withyHoop({ y: 0.115, radius: ry, seed: 2, r: 0.017 }), ...withyHoop({ y: 0.5, radius: ry, seed: 3, r: 0.017, passes: 3 }), ...withyHoop({ y: 0.755, radius: ry, seed: 9, r: 0.017 }),
  ...lid, grip] };
