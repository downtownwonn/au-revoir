// Au revoir - LAYOUT (map placement only; shared by A and B). World units: ~1 cm of card, x right, z toward camera.
import * as P2 from './papercraft/lib/paperkit-2d.js';

// the stream runs across the lower middle, bending twice in frame
export const STREAM = P2.pathLine([[34, -7], [18, -3.5], [9, 1.2], [1.5, 3.4], [-6, 2.6], [-14, 6], [-24, 8.5], [-36, 12]]);
export const streamHalf = (t) => 1.55 + 0.35 * Math.sin(t * 17) + 0.2 * Math.sin(t * 41 + 1);
// the main path: from the bottom edge, over the bridge, under the rose arch, to the cottage door
export const PATH = P2.pathLine([[7, 26], [6, 17], [3.6, 9.5], [1.6, 3.2], [0.4, -1.6], [-2.6, -4.2], [-5.4, -5.6]]);
// a side trail from the arch into the flower field
export const TRAIL = P2.pathLine([[0.4, -1.6], [3.5, -3.6], [7.5, -4.4], [11.5, -6.2], [15, -9]]);

export const HOUSE = { x: -6.6, z: -7.8, yaw: 0.18, w: 6.2, d: 4.6, wallH: 3.9, roofH: 2.9, scale: 1.25 };
export const ARCH = { x: 0.2, z: -1.2, yaw: 0.25 };

export const TREES = [   // x, z, scale, variant
  [-14.5, -11, 1.1, 0], [1.8, -13.5, 0.95, 1], [-19, -3.5, 0.9, 2], [19, -14, 1.0, 1], [21.5, -3, 0.85, 0],
  [-12, -19, 0.9, 2], [11, -20, 0.9, 0],
  [-17, 14, 1.6, 1], [17.5, 15.5, 1.55, 2],   // big, blurred, overlapping the bottom edge
];
export const HILLS = [[-6, -27, 1.0], [12, -28, 1.1], [-24, -24, 0.9], [27, -22, 0.85]];

// the garden round the cottage
export const GARDEN = {
  lawn: [[-16, -14], [-1, -15], [2.5, -8], [1, -3], [-3, -0.6], [-15, -0.2], [-18, -6]],
  bushes: [[-10.6, -5.4, 1.0], [-2.4, -6.3, 0.85], [-12.6, -8.6, 1.1], [-0.6, -10.2, 1.0], [-15.4, -5.2, 0.9], [-8.8, -12.6, 1.05]],
  beds: [[-9.2, -3.2, 'cosmos'], [-4.6, -3.0, 'daisy'], [-12.2, -2.6, 'lavender'], [-1.6, -3.6, 'tulip'], [-14.5, -3.4, 'cosmos']],
  fence: [[-13.8, -0.9, 0.05], [-8.6, -0.6, -0.04], [-4.0, -0.4, 0.08]],
  mailbox: [-1.9, -1.2], birdhouse: [-14.2, -7.2], lanterns: [[2.1, -0.4], [-3.6, -5.0]],
  stones: [[-1.6, 0.8], [-6.5, 1.0], [-16, 1.2]],
};

// the flower meadow (right, behind the stream) and the near meadow (front, blurred)
// bench + lantern on the far bank beside the bridge (as in the reference)
export const BENCH = { x: 7.2, z: -1.0, yaw: -0.2 };
export const BANK_STONES = [[-4, 5.3, 1.1], [4.6, 5.0, 0.9], [-9, 4.6, 1.2], [10.8, 3.6, 1.0], [-13.5, 8.9, 1.0], [6.4, 0.2, 0.8], [-1.5, 1.0, 0.9], [15, 0.6, 1.1]];
export const MEADOW = { x0: 4.5, x1: 19, z0: -13.5, z1: -1.5 };
export const MEADOW_POLY = [[4, -12], [10, -15], [19, -14], [22, -6], [19, -1], [12, 0.2], [5.5, -0.5], [3.4, -6]];
export const NEAR = [   // kind, x, z, scale
  ['bush', -7, 10.5, 1.2], ['cosmos', -3.5, 9.5, 1.1], ['stone', -10.5, 9.2, 1.2], ['daisy', 10.5, 9, 1.1],
  ['bush', 12.5, 11.2, 1.25], ['lavender', 9.4, 12.2, 1.2], ['tulip', -1.5, 12.5, 1.1], ['stone', 13.5, 7.2, 1.0],
  ['cosmos', -12.6, 10, 1.15], ['daisy', 0.6, 15.5, 1.3],
];
export const REEDS = [[-9.5, 6.2], [-2.5, 5.5], [5.6, 4.6], [12.5, -0.8], [-17.5, 9.6], [8, 4.6], [-4.8, 0.2], [14, -1.9]];

// keep pieces off the water and the paths
const distTo = (pl) => (x, z) => pl.dist(x, z);
export const streamDist = distTo(STREAM), pathDist = distTo(PATH), trailDist = distTo(TRAIL);
export const clear = (x, z, m = 0) => streamDist(x, z) > 2.6 + m && pathDist(x, z) > 1.6 + m && trailDist(x, z) > 1.3 + m;

// ---- A2: gentle terrain as stacked contour sheets of card (each level one sheet, STEP thick) ------------------------
// cx, cz, rx, rz, levels: kept off the stream, the paths and the cottage's footprint
export const STEP = 0.34;
export const TERRAIN = [
  [-8.5, -15.5, 9.5, 4.6, 3], [-18, -6.5, 4.2, 5.0, 2], [14.5, -14.5, 7.5, 4.2, 3], [-13.5, 13.2, 7.5, 3.4, 2],
  [15, 10.5, 6.0, 3.4, 2], [1, -25, 13, 4.5, 4], [23, -22, 8, 5, 3], [-25, -20, 9, 5, 3], [8.5, -9.8, 3.2, 2.3, 1],
];
const wob = (i, a) => 1 + 0.07 * Math.sin(3 * a + i * 1.7) + 0.045 * Math.sin(5 * a + i * 0.9) + 0.03 * Math.sin(8 * a + i);
export const levelScale = (k, n) => 1 - k / (n + 0.7);   // level k (0 = bottom) of n: its radius factor
export function contour(i, k) {   // the outline of terrain i, level k: [[x, z], ...]
  const [cx, cz, rx, rz, n] = TERRAIN[i], s = levelScale(k, n), out = [];
  for (let j = 0; j < 64; j++) { const a = j / 64 * Math.PI * 2, w = wob(i * 3 + k, a); out.push([cx + Math.cos(a) * rx * s * w + k * 0.25, cz + Math.sin(a) * rz * s * w - k * 0.2]); }
  return out;
}
export function heightAt(x, z) {
  let h = 0;
  TERRAIN.forEach(([cx, cz, rx, rz, n], i) => {
    for (let k = n - 1; k >= 0; k--) {
      const s = levelScale(k, n), dx = x - (cx + k * 0.25), dz = z - (cz - k * 0.2), a = Math.atan2(dz / rz, dx / rx);
      if (Math.hypot(dx / (rx * s), dz / (rz * s)) < wob(i * 3 + k, a)) { h = Math.max(h, (k + 1) * STEP); break; }
    }
  });
  return h;
}
