import { rock, moss } from '../rocks.js';
// Meadow boulders: one large, one medium leaning on it, small ones where frost broke them off.
const A = [[0, 0.33, 0], [0.62, 0.56, 0.5], 9, 20], B = [[0.66, 0.17, 0.26], [0.36, 0.29, 0.3], 7, 75];
export default { texture: 1024, voxel: 0.02, collide: { circle: 0.75 }, parts: [rock(...A), moss(...A, 0.5), rock(...B), moss(...B, 0.62), rock([-0.5, 0.07, 0.4], [0.2, 0.14, 0.16], 14, 10), rock([0.32, 0.045, 0.6], [0.12, 0.085, 0.1], 10, 100), rock([-0.26, 0.03, 0.62], [0.085, 0.055, 0.07], 11, 40)] };
