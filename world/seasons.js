// Au revoir - SEASONS on a clear day (garden-season-experiment): 봄 / 여름 / 가을 / 겨울.
// Two parts, both switchable live without touching the dog or the camera:
//  1 COLOUR: a palette LAYER on top of the player's garden theme (themes.js setLayer('season', fn)). It mixes the
//    theme's own colours toward each season, so any theme gets its season (tuned on 기본 정원).
//    Tree crowns have their own keys (crown0a.., see pieces-themed.js CROWN_FALLBACK) so crowns can turn green / red
//    without repainting the flowers that share the old keys.
//  2 SHAPES (built once, shown per season; instanced = one draw call per kind):
//    봄   little flowers along the path edges
//    가을 fallen leaves piled along the path edges and under the trees (the path itself stays mostly clear)
//    겨울 (round 2: "no leaves at all is too bleak") the green trees stay green as evergreens; the others keep ~30 % of
//         their leaves, dried russet, over a merged set of bare twigs; sparse dry grass tufts
//    겨울 snow (round 3: "snow is winter's mark"): a light dusting by default (soft patches here and there on the lawn,
//         thin caps on the evergreens, shrubs and stones). setSnow(0..1) piles it up (for the snowfall of the next
//         experiment; preview with ?snow=1). The walking band of the path is always left clear.
// Falling rain / snow are for the next experiment.
import * as THREE from 'three';
import * as P2 from './base/papercraft/lib/paperkit-2d.js';
import { paperMaterial } from './base/papercraft/lib/paperkit-3d.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SEASONS = [
  { id: 'spring', name: '봄' },
  { id: 'summer', name: '여름' },
  { id: 'autumn', name: '가을' },
  { id: 'winter', name: '겨울' },
];
const mix = P2.mix;
const toward = (C, keys, target, t) => Object.fromEntries(keys.map((k) => [k, mix(C[k], target, t)]));
const crowns = (i, cols) => ({ [`crown${i}a`]: cols[0], [`crown${i}b`]: cols[1], [`crown${i}c`]: cols[2], [`crown${i}d`]: cols[3] });
const FLOWER_KEYS = ['pink', 'rose', 'roseDk', 'blush', 'peach', 'lav', 'lavDk', 'lavLt'];
/** how much snow lies in winter: 0.25 = the usual light dusting, 1 = after a heavy snowfall (setSnow keeps it in sync) */
export const SNOW = { amount: 0.25 };

// round 5: "patches of snow on green grass look dirty: except the path, let the lawn simply be snow-covered".
// The printed lawn, meadow, banks and the terrain sheets blend to snow as the amount grows past the light dusting:
// 0.25 = still a dormant lawn with patches, 1 = a white lawn (only the trodden path, water, plants and the house show).
const SNOW_COL = '#f1f3f6';
const snowOver = (C, W, a) => {   // C: the theme's colours, W: winter's own overrides
  // weather round 2: the WHOLE ground turns from grass to snow evenly from the light dusting (0.25) up to ~0.9
  // (no more patches multiplying into blotches on the way)
  const f = Math.max(0, Math.min(1, (a - 0.25) / 0.65)), e = f;
  if (!e) return W;
  const B = { ...C, ...W }, o = { ...W };
  for (const k of ['lawn', 'lawn2', 'lawn3', 'lawn4', 'meadow', 'page', 'ground']) o[k] = mix(B[k], SNOW_COL, 0.94 * e);
  o.mint = mix(B.mint, SNOW_COL, 0.8 * e);   // the terrain's upper steps (lawn2 -> mint) and the lightest shrub tone
  o.waterRim = mix(B.waterRim, SNOW_COL, e);
  return o;
};

/** the colour layer: (theme colours) -> overrides */
export const SEASON_LAYER = {
  spring: (C) => ({   // fresh yellow-green new leaves; the blossom trees stay in blossom
    sage: mix(C.sage, '#a2d06c', 0.55), sageDk: mix(C.sageDk, '#82b850', 0.5), sageLt: mix(C.sageLt, '#c8e690', 0.6), mint: mix(C.mint, '#e4f2bc', 0.5),
    lawn: mix(C.lawn, '#d4eaa8', 0.5), lawn2: mix(C.lawn2, '#c2e090', 0.5), meadow: mix(C.meadow, '#e8f0c4', 0.4),
    ...crowns(1, ['#8cc45a', '#a8d46c', '#c6e48c', '#e0f0b4'].map((c, i) => mix([C.sageDk, C.sage, C.sageLt, C.mint][i], c, 0.65))),
  }),
  summer: (C) => ({   // deep, lush green everywhere, every crown in full leaf
    sage: mix(C.sage, '#6cae58', 0.55), sageDk: mix(C.sageDk, '#4c9244', 0.55), sageLt: mix(C.sageLt, '#8cc272', 0.5), mint: mix(C.mint, '#bcdca0', 0.5),
    lawn: mix(C.lawn, '#bcda9a', 0.55), lawn2: mix(C.lawn2, '#a6cf88', 0.55), meadow: mix(C.meadow, '#d2e4b0', 0.4),
    ...crowns(0, ['#4c9244', '#62a852', '#80bc66', '#a4d088']), ...crowns(1, ['#468a48', '#5aa056', '#78b46a', '#9cc888']), ...crowns(2, ['#548e56', '#6aa262', '#88b878', '#a8cc94']),
    spark0: '#e8f2d8', spark1: '#f4e6a0', spark2: '#eef2dc',
  }),
  autumn: (C) => ({   // maples: red / orange / gold crowns; russet shrubs; a golden, drying lawn
    sage: mix(C.sage, '#b48a4c', 0.5), sageDk: mix(C.sageDk, '#946a3c', 0.5), sageLt: mix(C.sageLt, '#c8a862', 0.5), mint: mix(C.mint, '#e2cc94', 0.5),
    lawn: mix(C.lawn, '#cfc488', 0.6), lawn2: mix(C.lawn2, '#c2b678', 0.6), meadow: mix(C.meadow, '#e0d2a2', 0.55),
    ...crowns(0, ['#c4502e', '#d86834', '#ea8a42', '#f2ae60']), ...crowns(1, ['#d4962e', '#e6b03e', '#f0c65e', '#f6da8e']), ...crowns(2, ['#a44438', '#c05a3e', '#d6764a', '#eaa070']),
    spark0: '#f4c86a', spark1: '#e88a3a', spark2: '#f4c86a',
  }),
  winter: (C) => snowOver(C, {   // evergreens + trees holding dried leaves (shapes), soft evergreen shrubs, a dormant lawn, dried seed heads
    sage: mix(C.sage, '#7a9a7c', 0.5), sageDk: mix(C.sageDk, '#567a60', 0.5), sageLt: mix(C.sageLt, '#a2b69c', 0.5), mint: mix(C.mint, '#cad0bc', 0.5),
    lawn: mix(C.lawn, '#c4c4a0', 0.6), lawn2: mix(C.lawn2, '#b6ba96', 0.6), meadow: mix(C.meadow, '#d0caae', 0.6), page: mix(C.page, '#c8c4a6', 0.5), ground: mix(C.ground, '#c8c4a6', 0.5),
    ...toward(C, FLOWER_KEYS, '#c0a488', 0.65), ivory: mix(C.ivory, '#e2d8c4', 0.4), butter: mix(C.butter, '#c0a262', 0.55),
    ...crowns(1, ['#3e6a52', '#4c7c5e', '#5e8e6c', '#7ea488']), spark1: '#e6ead8',                      // evergreens: deep green, a touch blue
    ...crowns(0, ['#9a5a34', '#b0703e', '#c48a50', '#d6a872']), spark0: '#c89058',                      // the few leaves left: dried oak / beech
    ...crowns(2, ['#8e5236', '#a66a42', '#bc8656', '#d0a276']), spark2: '#c89058',
    wood: mix(C.wood, '#a88a6c', 0.4), woodDk: mix(C.woodDk, '#8a6e56', 0.4), pad: mix(C.pad, '#9aa48a', 0.5),
    // the more snow, the more the cleared path shows as a warm, trodden track against the white
    // (light snow keeps the path as it is: it is already brighter than the straw lawn; under heavy snow it turns into a
    //  darker trodden track so it reads against the white)
    path: mix(C.path, '#c8b496', 0.75 * Math.max(0, SNOW.amount - 0.35) / 0.65), pathStone: mix(C.pathStone, '#b49e80', 0.75 * Math.max(0, SNOW.amount - 0.35) / 0.65),
  }, SNOW.amount),
};

/**
 * createSeasonDecor(H, { L, trees, palette }): builds every season's shapes once (hidden) and returns
 *   apply(season), recolor(palette) (the bare twigs take the theme's wood colour), stats()
 * trees: [{ g }] the tree groups as built (crowns = every mesh that is not a cylinder: trunk / branches are cylinders)
 */
export function createSeasonDecor(H, { L, trees, bushes = [], stones = [], palette }) {
  const { scene } = H, rnd = P2.rng(2024);
  const crownsOf = trees.map(({ g }) => g.children.filter((m) => m.isMesh && m.geometry.type !== 'CylinderGeometry'));
  const onLawn = (x, z, m = 0) => L.streamDist(x, z) > 2.2 + m;
  // points along a path's two edges: d = offset from the centre line (+/-)
  const alongEdges = (pl, n, dmin, dmax, inside = 0) => {
    const pts = pl.pts, out = [];
    for (let i = 0; i < n; i++) {
      const k = Math.floor(rnd() * (pts.length - 1)), f = rnd(), [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f, tl = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / tl, nz = (bx - ax) / tl;
      const d = rnd() < inside ? (rnd() - 0.5) * 2 * dmin * 0.8 : (rnd() < 0.5 ? -1 : 1) * (dmin + Math.pow(rnd(), 2.2) * (dmax - dmin));
      out.push([x + nx * d, z + nz * d]);
    }
    return out;
  };
  const inst = (geo, mat, spots, place) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length), o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach((s, i) => { place(o, s, i, c); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.receiveShadow = true; m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  };
  const flat = (shapePts) => { const g = new THREE.ShapeGeometry(new THREE.Shape(shapePts.map(([a, b]) => new THREE.Vector2(a, b)))); g.rotateX(-Math.PI / 2); return g; };
  const ring = (n, r, k = 1) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r * k, Math.sin(a) * r]; });

  // ---- 봄: little flowers along the path edges (a five-petal cut + a yellow centre) -----------------------------------
  const blossom = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, r = 0.24 * (0.55 + 0.45 * Math.abs(Math.cos(a * 2.5))); return [Math.cos(a) * r, Math.sin(a) * r]; });
  const SPRING_COLS = ['#ffffff', '#fff6d8', '#ffe08a', '#f8c8d4', '#d8c8f0'];
  const springSpots = [...alongEdges(L.PATH, 420, 1.4, 2.5), ...alongEdges(L.TRAIL, 220, 1.0, 1.9)].filter(([x, z]) => onLawn(x, z) && L.pathDist(x, z) > 1.35 && L.trailDist(x, z) > 0.95);
  const springPlace = (o, [x, z], i, c, lift = 0.09) => { o.position.set(x, L.heightAt(x, z) + lift, z); o.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4); o.scale.setScalar(0.8 + rnd() * 0.6); c.set(SPRING_COLS[i % SPRING_COLS.length]); };
  const springMat = paperMaterial({ color: '#ffffff' }); springMat.side = THREE.DoubleSide;
  const springFlowers = inst(flat(blossom), springMat, springSpots, springPlace);
  // the yellow centres sit on their flowers (read back each flower's matrix)
  const springCentres = (() => { const m = inst(flat(ring(10, 0.075)), paperMaterial({ color: '#f2c24a' }), springSpots, (o, s, i, c) => { const T = new THREE.Matrix4(); springFlowers.getMatrixAt(i, T); T.decompose(o.position, o.quaternion, o.scale); o.position.y += 0.012; c.set('#ffffff'); }); return m; })();

  // ---- 가을: fallen leaves along the path edges and under the trees --------------------------------------------------
  const leafPts = Array.from({ length: 24 }, (_, i) => { const t = i / 24 * Math.PI * 2; return [Math.cos(t) * 0.17 * (1 - 0.25 * Math.cos(2 * t)), Math.sin(t) * 0.1]; });
  const AUTUMN_COLS = ['#d9602e', '#e8903a', '#f0b848', '#b8562e', '#c98a3a', '#e4a040'];
  const treeSpots = [];
  for (const { g } of trees) { const p = new THREE.Vector3(); g.getWorldPosition(p); const s = g.scale.x; for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = (0.5 + Math.sqrt(rnd()) * 2.6) * s; treeSpots.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]); } }
  const leafSpots = [...alongEdges(L.PATH, 760, 1.3, 2.3, 0.025), ...alongEdges(L.TRAIL, 380, 0.92, 1.8, 0.025), ...treeSpots]
    .filter(([x, z]) => onLawn(x, z, -0.4) && (L.pathDist(x, z) > 1.2 || rnd() < 0.15) && (L.trailDist(x, z) > 0.85 || rnd() < 0.15));   // the walking band stays mostly clear
  const leafMat = paperMaterial({ color: '#ffffff' }); leafMat.side = THREE.DoubleSide;
  const leaves = inst(flat(leafPts), leafMat, leafSpots, (o, [x, z], i, c) => { o.position.set(x, L.heightAt(x, z) + 0.04 + rnd() * 0.03, z); o.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5); o.scale.setScalar(0.8 + rnd() * 0.7); c.set(AUTUMN_COLS[Math.floor(rnd() * AUTUMN_COLS.length)]); });

  // ---- 겨울: sparse dry grass tufts on the lawn (never on the path or in the water) -----------------------------------
  const blade = (h, lean) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, lean, h, 0], 3)); g.computeVertexNormals(); return g; };
  const tuftGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => { const b = blade(0.35 + (k % 3) * 0.12, (k - 2) * 0.06); b.rotateY(k * 1.26); return b; }));
  const grassSpots = []; for (let i = 0; i < 1400 && grassSpots.length < 340; i++) { const x = -22 + rnd() * 46, z = -16 + rnd() * 30; if (L.clear(x, z, 0.3) && Math.hypot(x - L.HOUSE.x, z - L.HOUSE.z) > 5) grassSpots.push([x, z]); }
  const grassMat = paperMaterial({ color: '#ffffff' }); grassMat.side = THREE.DoubleSide;
  const GRASS_COLS = ['#c2a874', '#b49a68', '#cdb888', '#a89060'];
  const grass = inst(tuftGeo, grassMat, grassSpots, (o, [x, z], i, c) => { o.position.set(x, L.heightAt(x, z), z); o.rotation.set(0, rnd() * 6.28, 0); o.scale.set(1, 0.7 + rnd() * 0.8, 1); c.set(GRASS_COLS[i % GRASS_COLS.length]); });

  // ---- 겨울: bare trees: crowns hidden, twigs (all trees merged into ONE mesh) shown ------------------------------------
  const EVERGREEN = 1;   // tree variant 1 (the green-crowned trees) stays in leaf all winter
  const KEEP = 0.6;      // the other trees keep this share of their outer leaf sheets in winter (dried leaves)
                         // (round 5: ~30 % read as 'not loaded yet' -> at least half, and the inner fillers always stay)
  const keepR = P2.rng(4711);
  // crown sheet order (pieces: tree -> discCluster): outer discs, then 4 inner fillers, then 12 small blossoms
  const winterShown = trees.map(({ variant }, i) => { const n = crownsOf[i].length;
    return crownsOf[i].map((m, j) => variant === EVERGREEN || (j >= n - 16 && j < n - 12) || keepR() < KEEP); });
  const bareTrees = trees.filter(({ variant }) => variant !== EVERGREEN);
  const twigGeos = [], up = new THREE.Vector3(0, 1, 0);
  const twig = (from, dir, len, r0, r1, M) => { const g = new THREE.CylinderGeometry(r1, r0, len, 5); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)); g.translate(from.x, from.y, from.z); g.applyMatrix4(M); twigGeos.push(g); };
  bareTrees.forEach(({ g }, ti) => {
    g.updateMatrixWorld(true); const M = g.matrixWorld, r = P2.rng(900 + ti * 17);
    const trunk = g.children.find((m) => m.isMesh && m.geometry.type === 'CylinderGeometry'), th = trunk.position.y * 2;
    const nLimb = 6 + Math.floor(r() * 2);
    for (let i = 0; i < nLimb; i++) {
      const a = i / nLimb * 6.28 + r() * 0.6, d = new THREE.Vector3(Math.cos(a) * (0.55 + r() * 0.35), 0.7 + r() * 0.5, Math.sin(a) * (0.55 + r() * 0.35)).normalize();
      const from = new THREE.Vector3(0, th - 0.35 - r() * 0.4, 0), len = 1.7 + r() * 0.9;
      twig(from, d, len, 0.11, 0.05, M);
      for (let j = 0; j < 2; j++) {   // two sub-twigs from along each limb
        const at = from.clone().addScaledVector(d, len * (0.45 + j * 0.25)), b = (j ? 1 : -1) * (0.5 + r() * 0.4);
        const d2 = d.clone().applyAxisAngle(up, b).add(new THREE.Vector3(0, 0.35, 0)).normalize();
        twig(at, d2, 0.7 + r() * 0.6, 0.045, 0.02, M);
      }
    }
  });
  const twigMat = paperMaterial({ color: palette.woodDk }); twigMat.flatShading = true;
  const twigs = new THREE.Mesh(mergeGeometries(twigGeos), twigMat); twigs.castShadow = twigs.receiveShadow = true; twigs.visible = false; scene.add(twigs);
  twigGeos.forEach((g) => g.dispose());

  // ---- 겨울 snow: soft cut-paper patches on the lawn + caps on the real tops of things ------------------------------------
  const snowMat = paperMaterial({ color: '#f7f9fc' }); snowMat.side = THREE.DoubleSide;
  const blobPts = (r0) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, k = 1 + 0.18 * Math.sin(3 * a + r0) + 0.1 * Math.sin(5 * a + 2 * r0); return [Math.cos(a) * 0.6 * k, Math.sin(a) * 0.42 * k]; });
  const patchSpots = [];
  for (let i = 0; i < 6000 && patchSpots.length < 700; i++) {
    const x = -26 + rnd() * 54, z = -20 + rnd() * 37;
    if (L.streamDist(x, z) > 2.4 && L.pathDist(x, z) > 1.55 && L.trailDist(x, z) > 1.15 && Math.hypot(x - L.HOUSE.x, z - L.HOUSE.z) > 4.6)
      patchSpots.push([x, z, 0.6 + rnd() * 1.1, 0.7 + rnd() * 0.6, rnd() * 6.28, Math.min(L.pathDist(x, z) - 1.3, L.trailDist(x, z) - 0.9, L.streamDist(x, z) - 1.9)]);   // last: room to the path / water
  }
  const patches = new THREE.InstancedMesh(flat(blobPts(1.3)), snowMat, patchSpots.length); patches.receiveShadow = true; patches.visible = false; patches.frustumCulled = false; scene.add(patches);
  // caps: the MEASURED top of each evergreen crown, shrub and stone (world bounding box), a flattened half-dome
  const capSpots = [], box = new THREE.Box3();
  const top = (objs, k) => { box.makeEmpty(); for (const o of objs) box.expandByObject(o); const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()); capSpots.push({ x: c.x, y: box.max.y, z: c.z, r: Math.min(sz.x, sz.z) * 0.36 * k, t: rnd() }); };
  trees.forEach(({ variant }, i) => { if (variant === EVERGREEN) top(crownsOf[i], 0.95); });
  for (const { g } of bushes) top([g], 0.95);
  for (const { g } of stones) top([g], 0.9);
  // round 4: snow is cut paper like the rest of the garden: a scalloped card on top + cards draped a little lower,
  // tilted outward (a smooth dome read as a white mushroom hat)
  const scallop = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * Math.PI * 2, k = 1 - 0.1 + 0.1 * Math.sqrt(Math.abs(Math.cos(a * 4))); return new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k); });
  const capGeo = new THREE.ExtrudeGeometry(new THREE.Shape(scallop), { depth: 0.05, bevelEnabled: false, curveSegments: 2 }); capGeo.rotateX(-Math.PI / 2);
  const PER = 5;   // card 0 on top, cards 1..4 draped round it (more of them show with more snow)
  const caps = new THREE.InstancedMesh(capGeo, snowMat, capSpots.length * PER);
  caps.castShadow = caps.receiveShadow = true; caps.visible = false; caps.frustumCulled = false; scene.add(caps);
  const o3 = new THREE.Object3D();
  function layoutSnow(a) {
    // patches: more of them and larger with more snow (their order is random, so fewer = sparser everywhere)
    // the patches stay as the light dusting made them (count and size); more snow whitens the whole ground instead
    const aP = Math.min(a, 0.25), n = Math.round(patchSpots.length * Math.pow(aP, 1.3)); patches.count = n;
    for (let i = 0; i < n; i++) {
      const [x, z, sz, asp, yaw, room] = patchSpots[i], k = Math.min(sz * (0.75 + 0.9 * aP), room / 0.72);   // its longest reach (0.6 x 1.18 lobes) stays off the path
      o3.position.set(x, L.heightAt(x, z) + 0.025 + i * 1e-5, z); o3.rotation.set(0, yaw, 0); o3.scale.set(k, 1, k * asp); o3.updateMatrix(); patches.setMatrixAt(i, o3.matrix);
    }
    patches.instanceMatrix.needsUpdate = true;
    // caps: a light dusting dresses about half the tops, thinly; heavy snow covers all of them, thicker
    capSpots.forEach((c, i) => {
      const on = c.t < 0.45 + 0.55 * a, r = c.r * (0.62 + 0.4 * a), drape = Math.round(1 + 3 * a);   // light: 1 drape card, heavy: 4
      for (let j = 0; j < PER; j++) {
        const show = on && (j === 0 || j <= drape);
        if (j === 0) { o3.position.set(c.x, c.y - r * 0.06, c.z); o3.rotation.set(0, c.t * 6.28, 0); o3.scale.setScalar(show ? r : 0); }
        else {   // round the top, a little lower, tilted outward and down
          const ang = c.t * 6.28 + j * 1.57, d = r * 0.72;
          o3.position.set(c.x + Math.cos(ang) * d, c.y - r * 0.32, c.z + Math.sin(ang) * d);
          o3.rotation.set(0, 0, 0); o3.rotateY(-ang); o3.rotateZ(-0.5); o3.scale.setScalar(show ? r * 0.62 : 0);
        }
        o3.updateMatrix(); caps.setMatrixAt(i * PER + j, o3.matrix);
      }
    });
    caps.instanceMatrix.needsUpdate = true;
  }
  // ---- heavy snow: banks of snow piled along both sides of the path (round 6: "give the snow beside the path height") --
  // a rounded mound beside each edge; rows of 7 vertices across, rebuilt in height only when the amount changes.
  // Left open where the path meets the trail, at the bridge / water, and at the cottage door.
  const bankRows = [], bankIdx = [];
  const ACROSS = 7;
  for (const [pl, half, other, otherHalf, own] of [[L.PATH, 1.25, L.trailDist, 0.85, L.pathDist], [L.TRAIL, 0.85, L.pathDist, 1.25, L.trailDist]]) {
    const pts = pl.pts;
    for (const side of [-1, 1]) {
      let run = [];
      const flush = () => { if (run.length >= 3) { for (let r = 0; r < run.length - 1; r++) for (let c = 0; c < ACROSS - 1; c++) { const a = run[r] * ACROSS + c, b = run[r + 1] * ACROSS + c; bankIdx.push(a, b, a + 1, a + 1, b, b + 1); } } run = []; };
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * side, nz = (bx - ax) / l * side;
        const cx = x + nx * (half + 0.6), cz = z + nz * (half + 0.6);
        const ok = L.streamDist(cx, cz) > 2.7 && other(cx, cz) > otherHalf + 1.1 && Math.hypot(cx - L.HOUSE.x, cz - L.HOUSE.z) > 4.4;
        if (!ok) { flush(); continue; }
        // on the inside of a bend the offset row folds back over the path: drop any row that would reach onto it
        let folds = false; for (let c = 0; c < ACROSS; c++) { const u = c / (ACROSS - 1) * 2 - 1, d = half + 0.6 + u * 0.62; if (own(x + nx * d, z + nz * d) < d - 0.25) { folds = true; break; } }   // much nearer the path than intended = folded
        if (folds) { flush(); continue; }
        const row = bankRows.length / ACROSS; run.push(row);
        const lump = 1 + 0.18 * Math.sin(i * 0.9 + side * 1.7) + 0.1 * Math.sin(i * 2.3);
        for (let c = 0; c < ACROSS; c++) { const u = c / (ACROSS - 1) * 2 - 1, d = half + 0.6 + u * 0.62, px = x + nx * d, pz = z + nz * d;
          bankRows.push({ x: px, z: pz, g: L.heightAt(px, pz), p: Math.pow(Math.cos(u * Math.PI / 2), u < 0 ? 0.45 : 1.3) * lump }); }   // steep on the path side, sloping away
      }
      flush();
    }
  }
  const bankPos = new Float32Array(bankRows.length * 3);
  bankRows.forEach((v, i) => { bankPos[i * 3] = v.x; bankPos[i * 3 + 2] = v.z; });
  const bankGeo = new THREE.BufferGeometry(); bankGeo.setAttribute('position', new THREE.BufferAttribute(bankPos, 3)); bankGeo.setIndex(bankIdx);
  const banks = new THREE.Mesh(bankGeo, snowMat); banks.castShadow = banks.receiveShadow = true; banks.visible = false; banks.frustumCulled = false; scene.add(banks);
  const bankHeight = (a) => { const f = Math.max(0, Math.min(1, (a - 0.55) / 0.4)); return 0.75 * f * f * (3 - 2 * f); };   // none until heavy snow, 0.75 at full
  function layoutBanks(a) {
    const h = bankHeight(a); bankRows.forEach((v, i) => { bankPos[i * 3 + 1] = v.g + 0.02 + v.p * h; });
    bankGeo.attributes.position.needsUpdate = true; bankGeo.computeVertexNormals(); banks.userData.height = h;
  }
  // is this spot under snow? (the footprints ask) heavy snow: everywhere; light snow: inside a lying snow patch
  function snowAt(x, z) {
    if (state.season !== 'winter') return false;
    if (SNOW.amount >= 0.5) return true;
    const a = SNOW.amount;
    for (let i = 0; i < patches.count; i++) { const [px, pz, sz, asp, yaw, room] = patchSpots[i], k = Math.min(sz * (0.75 + 0.9 * Math.min(a, 0.25)), room / 0.72), dx = x - px, dz = z - pz;
      const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      if ((lx / (0.6 * k)) ** 2 + (lz / (0.42 * k * asp)) ** 2 < 0.85) return true; }
    return false;
  }
  layoutSnow(SNOW.amount); layoutBanks(SNOW.amount);

  const state = { season: null };
  return {
    state,
    apply(season) {
      state.season = season;
      springFlowers.visible = springCentres.visible = season === 'spring';
      leaves.visible = season === 'autumn';
      grass.visible = season === 'winter'; twigs.visible = season === 'winter'; patches.visible = caps.visible = season === 'winter';
      banks.visible = season === 'winter' && banks.userData.height > 0;
      crownsOf.forEach((list, i) => list.forEach((m, j) => { m.visible = season !== 'winter' || winterShown[i][j]; }));
    },
    /** 0..1: how much snow lies (winter only). The caller repaints the palette so the path colour follows (SNOW.amount). */
    setSnow(a) { SNOW.amount = Math.min(1, Math.max(0, a)); layoutSnow(SNOW.amount); layoutBanks(SNOW.amount); banks.visible = state.season === 'winter' && banks.userData.height > 0; },
    snowAt, bankHeight: () => banks.userData.height,
    recolor(P) { twigMat.color.set(mix(P.woodDk, '#6e5a4a', 0.25)); },
    stats: () => ({ springFlowers: springSpots.length, leaves: leafSpots.length, grassTufts: grassSpots.length, evergreens: trees.length - bareTrees.length, leafyBareTrees: bareTrees.length, snowPatchesMax: patchSpots.length, snowPatchesNow: patches.count, snowCaps: capSpots.length, snowBankVertices: bankRows.length, snowBankHeight: +(banks.userData.height || 0).toFixed(2), twigTriangles: twigs.geometry.index ? twigs.geometry.index.count / 3 : 0 }),
  };
}
