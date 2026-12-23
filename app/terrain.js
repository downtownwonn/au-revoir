// AU REVOIR - WORLD MAP LAYOUT (map expansion). One continuous world round the garden; agreed overview:
// docs/world-plan/overview.png (drawn at the first size; the world is now 0.8 of it). World units as the garden
// (x right / east, z toward the camera = south). The garden (world/base/layout.js) sits unchanged at the centre.
// Everything here is data + pure functions, so chunks and unlock zones are cut from it.
import * as P2 from '../world/base/papercraft/lib/paperkit-2d.js';
import * as L from '../world/base/layout.js';

// 2026-11-29: the world beyond the garden and the house is 0.8 of the first blockout (user). Garden points stay put.
export const WORLD_SCALE = 0.8;
const S = WORLD_SCALE, inGardenBox = (x, z) => x > -32 && x < 36 && z > -28 && z < 26;
const sp = ([x, z]) => (inGardenBox(x, z) ? [x, z] : [x * S, z * S]);
const spl = (pts) => pts.map(sp);

export const BOUNDS = { x0: -108, x1: 108, z0: -117, z1: 86 };
export const CHUNK = 32;   // chunk size: groups are built, shown and baked per zone x chunk

// ---- terrain: stacked contour sheets (the garden's way). [cx, cz, rx, rz, levels, shiftX, shiftZ per level]
// a level shift toward one side keeps that side steep (cliff) and the other gentle; heights stay (levels x STEP)
export const STEP = L.STEP;
const WORLD_TERRAIN = [
  [75, -112, 50, 30, 14, 0.6, -0.45],     // NE hill: lookout, gazebo, pinwheels (the highest place)
  [-90, -142, 62, 13, 6, 0, -0.5], [0, -144, 60, 13, 5, 0, -0.5], [100, -144, 48, 14, 7, 0, -0.5],   // north ridge (world edge)
  [-105, -95, 24, 18, 4, 0.2, -0.3], [-40, -110, 24, 12, 3, 0, -0.3],   // forest rises
  [70, -50, 12, 7, 2, 0.25, -0.2],        // flower-field knoll
  [90, 8, 18, 11, 2, 0.25, -0.2],         // a soft mound in the big lawn
  [104, 36, 22, 18, 11, 0.9, 1.2],        // SE headland: steep to the sea, gentle from the lawn (lighthouse on top)
  [-146, -40, 16, 70, 6, 0.6, 0], [146, -50, 16, 60, 6, -0.6, 0],   // west / east edge hills
].map(([cx, cz, rx, rz, n, sx, sz]) => [cx * S, cz * S, rx * S, rz * S, n, sx * S, sz * S]);
export const TERRAIN = [...L.TERRAIN.map(([cx, cz, rx, rz, n]) => [cx, cz, rx, rz, n, 0.25, -0.2]), ...WORLD_TERRAIN];   // the garden's first, unchanged
export const GARDEN_TERRAIN = L.TERRAIN.length;
const wob = (i, a) => 1 + 0.07 * Math.sin(3 * a + i * 1.7) + 0.045 * Math.sin(5 * a + i * 0.9) + 0.03 * Math.sin(8 * a + i);
export const levelScale = (k, n) => 1 - k / (n + 0.7);
export function contour(i, k) {
  const [cx, cz, rx, rz, n, sx, sz] = TERRAIN[i], s = levelScale(k, n), out = [];
  for (let j = 0; j < 64; j++) { const a = j / 64 * Math.PI * 2, w = wob(i * 3 + k, a); out.push([cx + Math.cos(a) * rx * s * w + k * sx, cz + Math.sin(a) * rz * s * w + k * sz]); }
  return out;
}
// the marsh (2026-11-30): ground a little lower where the reeds grow; the walks across it keep their level and the
// ground slopes down gently from them, from the marsh's edge and from the open water (initMarsh(wetAt) once, early)
let MARSH = null;
export function initMarsh(wetAt, depth = 0.55) {
  const P = ZONES.marsh, xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1, c = 0.5;
  const nx = Math.ceil((x1 - x0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, D = new Float32Array(nx * nz);
  const inP = (x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) k = !k; } return k; };
  const edge = (x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u)); } return d; };
  const near = WALKS.flatMap((pts) => pts.filter(([x, z]) => x > x0 - 4 && x < x1 + 4 && z > z0 - 4 && z < z1 + 4));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * c, z = z0 + j * c; if (!inP(x, z)) continue;
    let dw = 1e9; for (const [px, pz] of near) dw = Math.min(dw, Math.hypot(px - x, pz - z));
    const dd = Math.min(edge(x, z), dw - 1.6, -wetAt(x, z) - 1.2); if (dd <= 0.9) continue; const t = Math.min(1, (dd - 0.9) / 2.2); D[j * nx + i] = depth * t * t * (3 - 2 * t); }   // narrow strips stay level (painted mud only): no thin, flickering trenches
  MARSH = { x0, z0, c, nx, nz, D };
}
export function marshDepth(x, z) {
  if (!MARSH) return 0; const M = MARSH, fx = (x - M.x0) / M.c, fz = (z - M.z0) / M.c, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= M.nx - 1 || j >= M.nz - 1) return 0;
  const u = fx - i, v = fz - j, d = (a, b) => M.D[(j + b) * M.nx + i + a]; return d(0, 0) * (1 - u) * (1 - v) + d(1, 0) * u * (1 - v) + d(0, 1) * (1 - u) * v + d(1, 1) * u * v;
}
export const MARSH_BOX = () => MARSH && { x0: MARSH.x0, z0: MARSH.z0, x1: MARSH.x0 + (MARSH.nx - 1) * MARSH.c, z1: MARSH.z0 + (MARSH.nz - 1) * MARSH.c };
export function heightAt(x, z) {
  let h = 0;
  TERRAIN.forEach(([cx, cz, rx, rz, n, sx, sz], i) => {
    if (Math.abs(x - cx) > rx * 1.2 + n * Math.abs(sx) || Math.abs(z - cz) > rz * 1.2 + n * Math.abs(sz)) return;
    for (let k = n - 1; k >= 0; k--) {
      const s = levelScale(k, n), dx = x - (cx + k * sx), dz = z - (cz + k * sz), a = Math.atan2(dz / rz, dx / rx);
      if (Math.hypot(dx / (rx * s), dz / (rz * s)) < wob(i * 3 + k, a)) { h = Math.max(h, (k + 1) * STEP); break; }
    }
  });
  return h > 0 ? h : -marshDepth(x, z);
}

// ---- water (official water module bodies): spring -> river (through the garden's stream) -> lake -> sea; pond -> lake
const ell = (cx, cz, rx, rz, n = 12, j = 0.08) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, w = 1 + j * Math.sin(a * 3 + cx); return [cx + Math.cos(a) * rx * w, cz + Math.sin(a) * rz * w]; });
export const WATERS = {
  river: { preset: 'stream', style: 'carved', shape: { kind: 'stream', line: [...spl([[58, -79], [50, -60], [44, -40]]), [36, -22], [34, -7], [18, -3.5], [9, 1.2], [1.5, 3.4], [-6, 2.6], [-14, 6], [-24, 8.5], [-36, 12], [-42, 11], [-50, 9]],   // runs on into the lake: the two overlap, so the print is cut open between them
    half: (t) => 1.65 + 0.3 * Math.sin(t * 40) + 0.15 * Math.sin(t * 97 + 1) } },
  lake: { preset: 'lake', style: 'carved', params: { waveHeight: 0.25 }, shape: { kind: 'pond', outline: ell(-82 * S, 8 * S, 29 * S, 17 * S, 14) } },   // 2026-11-30: narrower, off the west path
  outflow: { preset: 'stream', style: 'carved', shape: { kind: 'stream', line: [[-57, 10], ...spl([[-62, 22], [-59, 36], [-56, 48], [-53, 62]])], half: 1.4 } },
  pond: { preset: 'pond', style: 'carved', shape: { kind: 'pond', outline: ell(-85 * S, -48 * S, 12 * S, 8 * S, 10) } },
  brook: { preset: 'stream', style: 'shallow', shape: { kind: 'stream', line: [[-68, -39], ...spl([[-85, -42], [-88, -27], [-85, -9]]), [-67, -1]], half: 1.0 } },
  sea: { preset: 'sea', style: 'carved', shape: { kind: 'shore', line: spl([[135, 64], [110, 66], [96, 61], [60, 57], [20, 59], [-20, 57], [-60, 55], [-100, 58], [-135, 56]]), far: 125, xLimit: 140 } },   // past the world's edge (2026-11-30)
};
// crossings: [x, z, water, span] (stone bridges; the garden's own bridge is built by the garden)
export const BRIDGES = [[46, -45, 'river', 7.4], [-57.5, 42, 'outflow', 6.2], [-87.25, -30.9, 'brook', 5]].map(([x, z, id, span]) => [...sp([x, z]), id, span]);

// ---- ground zones (printed) and walks -------------------------------------------------------------------------------
const chaikin = (pts, n) => { let p = pts; for (let k = 0; k < n; k++) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } p = o; } return p; };
const grow = (pts, k) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]); };
export const ZONES = {
  forest: spl([[-130, -126], [-10, -124], [5, -70], [-20, -40], [-60, -27], [-130, -22]]),
  birch: grow(spl([[-40, -78], [0, -76], [2, -60], [-12, -40], [-25, -36], [-40, -50]]), Math.sqrt(1.5)),   // 2026-11-29: area x 1.5 (user)
  flowers: spl([[15, -70], [60, -72], [85, -50], [80, -30], [52, -26], [18, -30]]),
  lawn: spl([[35, -22], [120, -27], [128, 30], [95, 36], [40, 42], [30, 20]]),
  marsh: chaikin(spl([[-126, 28], [-110, 48], [-70, 52], [-45, 40], [-30, 28], [-60, 24], [-100, 24]]), 4),   // smooth (2026-11-30)
  picnic: ell(43, 2, 9, 5, 12, 0.05), // [map6]
};
export const WALKS = [   // printed paths (the main loop + the forest path + the cliff path + the lake deck path)
  [[-8, -24], [-30, -45], [-55, -55], [-78, -62], [-100, -80], [-80, -105], [-55, -100], [-45, -110], [-10, -100], [20, -108], [50, -112], [66, -110], [80, -110]],
  [[7, 26], [8, 32], [9.5, 35.5], [12.5, 38.5], [18, 41.5], [30, 44], [70, 40], [100, 30], [110, 0], [95, -20], [84, -17], [80, -40], [70, -60], [66, -90], [72, -104], [80, -110]],
  [[7, 26], [8, 32], [7.2, 35.2], [4.5, 38], [-1, 40.2], [-9, 41], [-20, 40], [-45, 44], [-57.5, 42], [-75, 44], [-95, 40], [-110, 25], [-118, 0], [-108, -25], [-92, -30], [-87.25, -30.9], [-81, -32], [-71, -41], [-70, -52], [-78, -62]],   // over the brook bridge, up the pond's east side to the forest path
  [[70, 40], [96, 40], [104, 44], [110, 49]],
  [[-46, -4.5], [-50.5, -2.6], [-53.1, -2]],   // to the boardwalk's east end
].map((c) => P2.pathLine(spl(c)).pts);
// a path round the giant ginkgo (outside its roots), joined to the forest path (2026-11-29, user)
{ const [gx, gz] = sp([-55, -88]), R = 18, ring = Array.from({ length: 23 }, (_, i) => { const a = i / 22 * Math.PI; return [gx + Math.cos(a) * R, gz + Math.sin(a) * R * 0.92]; });   // the front half only (2026-11-30: behind the tree the dog is out of sight)
  WALKS.push(P2.pathLine(ring).pts, P2.pathLine([[gx, gz + R * 0.92], [gx + 0.5, gz + R * 0.92 + 6], sp([-55, -55])]).pts,
    P2.pathLine([[gx - R, gz], [gx - R - 1.5, gz + 9], sp([-78, -62])]).pts, P2.pathLine([[gx - R, gz], [gx - R - 1, gz - 4.1], [-66.9, -80.4]]).pts, P2.pathLine([[gx + R, gz], [gx + R + 2, gz + 12], sp([-30, -45])]).pts); }
// the garden's side trail runs on into the flower field (it used to stop in the meadow)
WALKS.push(P2.pathLine([[15, -9], [18, -15], [22, -21], [25, -28], [27, -36], [28, -44]]).pts);
// the pond path joins the forest path round the pond's west side (no dead end)
WALKS.push(P2.pathLine([sp([-92, -30]), [-78.5, -29.5], [-81.5, -38], [-77.5, -46.5], [-68, -50], sp([-78, -62])]).pts);   // and up its west side: the two make a loop round the pond

// ---- places (placeholders; real paper pieces are designed zone by zone) ------------------------------------------------
export const PLACES = {
  start: [3.6, -3.3],
  ginkgo: sp([-55, -88]), lookout: sp([82, -116]), gazebo: sp([89, -112]), picnic: [43, 2] /* [map6] */, lighthouse: sp([110, 49]), lakeDeck: sp([-50, -2]),
  // 2026-11-30: off the hill path - a railing behind the lookout (the view), pinwheels at its two ends
  // wind turbines (2026-11-30): the two on the left stay, the three on the right stand on the hill behind
  pinwheels: [[51.5, -96.8], [58.2, -90.8], [70, -105.5], [78, -108], [86, -105]],
  hillFence: [[57.6, -97, 0.04], [60.6, -97.2, 0], [63.6, -97.3, 0], [66.6, -97.2, 0], [69.6, -97, -0.04]],
};

// ---- unlock zones (agreed order). zoneAt: the garden box, else the nearest seed ------------------------------------------
export const UNLOCK = ['garden', 'lawn', 'flowers', 'hill', 'forest', 'lake', 'coast'];
export const ZONE_NAMES = { garden: '정원과 집', lawn: '넓은 잔디밭·피크닉', flowers: '꽃밭', hill: '언덕·전망대', forest: '숲·숲길·연못', lake: '호수·갈대밭', coast: '모래사장·바다·등대' };
const SEEDS = Object.entries({
  lawn: [[85, 10], [60, 25], [115, -5], [70, -14], [40, 30]], flowers: [[50, -50], [30, -45], [75, -45]], hill: [[75, -105], [55, -90], [100, -110], [90, -85], [55, -115], [45, -100]],
  forest: [[-60, -80], [-100, -60], [-20, -60], [-90, -110], [0, -100], [-40, -40], [15, -118]],   // (2026-11-30: off the hill's west slope)
  lake: [[-82, 8], [-80, 40], [-110, 20], [-45, 30], [-115, -15]], coast: [[0, 62], [100, 58], [-60, 62], [60, 58], [-110, 62], [-30, 60], [30, 60], [115, 45]],
}).flatMap(([id, pts]) => spl(pts).map(([x, z]) => [x, z, id]));
export function zoneAt(x, z) {
  if (inGardenBox(x, z)) return 'garden';
  let best = null, bd = Infinity; for (const [sx, sz, id] of SEEDS) { const d = (x - sx) ** 2 + (z - sz) ** 2; if (d < bd) { bd = d; best = id; } }
  return best;
}
export const chunkOf = (x, z) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
