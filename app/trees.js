// AU REVOIR - new trees for the wider world (paper pieces):
//   dressWillow(g)       a weeping willow by the lake: a leaning, gnarled trunk, arching limbs and long hanging strands
//                        of narrow leaf strips (instanced); dressed onto a K.tree so the world rules measure it
//   metasequoiaGeometry  a dawn redwood for the forest: a straight reddish trunk and tiers of feathery, serrated sprays
//                        narrowing to a spire (one geometry with vertex colours, for one instanced draw per zone);
//                        setMetaSeason recolours its foliage (fresh green / deep green / copper / bare)
import * as THREE from 'three';
import * as P2 from '../world/base/papercraft/lib/paperkit-2d.js';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';

function taper(points, r0, r1, segs = 14, radial = 7, rf = null) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), geo = new THREE.TubeGeometry(curve, segs, 1, radial, false), P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) { const c = curve.getPointAt(i / segs), r = (r0 + (r1 - r0) * Math.pow(i / segs, 0.8)) * (rf ? rf(i / segs) : 1);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return geo;
}

export const willowColors = (C, season) => ({
  spring: [P2.mix(C.mint, '#e6f2c4', 0.4), P2.mix(C.sageLt, C.mint, 0.5), P2.mix(C.sageLt, '#d8eab0', 0.3)],
  summer: [P2.mix(C.sageLt, '#cfe2a8', 0.3), P2.mix(C.sage, C.mint, 0.4), P2.mix(C.sage, C.sageLt, 0.5)],
  autumn: [P2.mix('#ecdf9a', C.butter, 0.4), P2.mix('#e0d68e', C.mint, 0.35), P2.mix('#f2e6b0', C.butter, 0.3)],
}[season] ?? null);

export function dressWillow(g, C, { season = 'spring', seed = 1 } = {}) {
  g.userData.treeKind = 'willow';
  for (const c of [...g.children]) g.remove(c);
  const r = P2.rng(seed * 13 + 3), barkC = P2.mix(C.woodDk, C.stoneDk, 0.4), bark = paperMaterial({ color: barkC });
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const lean = [(r() - 0.5) * 1.0, (r() - 0.5) * 1.0], F = [lean[0], 2.6 + r() * 0.7, lean[1]];   // the fork
  const core = add(new THREE.CylinderGeometry(0.5, 0.75, 3, 9), bark); core.position.y = 1.5; core.visible = false; core.userData.dynamic = true;   // the rules' trunk
  add(taper([[0, -0.2, 0], [lean[0] * 0.2 + 0.15, 1.0, lean[1] * 0.2 - 0.1], [lean[0] * 0.65 - 0.1, 2.0, lean[1] * 0.65 + 0.12], F], 0.72, 0.5, 14, 10, (t) => 1 + 0.05 * Math.sin(t * 19 + seed)), bark);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + r(); add(taper([[Math.cos(a) * 0.45, 0.4, Math.sin(a) * 0.45], [Math.cos(a) * 1.0, 0.05, Math.sin(a) * 1.0], [Math.cos(a) * 1.6, -0.35, Math.sin(a) * 1.6]], 0.36, 0.12, 8, 6), bark); }
  { const knot = add(new THREE.SphereGeometry(0.56, 12, 9), bark); knot.position.set(F[0], F[1] + 0.05, F[2]); knot.scale.set(1, 0.8, 1); }   // the fork closed (no seam)
  const anchors = [], P = (v) => new THREE.Vector3(...v);
  const nLead = 2 + Math.floor(r() * 2);
  for (let i = 0; i < nLead; i++) { const a = i / nLead * Math.PI * 2 + r() * 0.8, d = [Math.cos(a), Math.sin(a)];
    const lead = [F, [F[0] + d[0] * 0.6, F[1] + 1.5, F[2] + d[1] * 0.6], [F[0] + d[0] * 1.3, F[1] + 3.0, F[2] + d[1] * 1.3], [F[0] + d[0] * 1.7, F[1] + 4.2, F[2] + d[1] * 1.7]];
    add(taper(lead, 0.34, 0.1, 12, 7), bark); const lc = new THREE.CatmullRomCurve3(lead.map(P));
    for (const t of [0.35, 0.55, 0.72, 0.88, 1]) for (let j = 0; j < 2 + (r() < 0.5 ? 1 : 0); j++) {   // branches: out, arching over, drooping at the tips
      const s0 = lc.getPointAt(t), b = a + (r() - 0.5) * 2.6, db = [Math.cos(b), Math.sin(b)], len = 2.2 + r() * 2.2, lift = 0.6 + r() * 0.8;
      const br = [[s0.x, s0.y, s0.z], [s0.x + db[0] * len * 0.35, s0.y + lift, s0.z + db[1] * len * 0.35], [s0.x + db[0] * len * 0.7, s0.y + lift * 0.9, s0.z + db[1] * len * 0.7], [s0.x + db[0] * len, s0.y + lift * 0.2 - 0.4, s0.z + db[1] * len]];
      const branch = taper(br, 0.08, 0.02, 10, 5);
      add(branch, bark);
      const { path, tubularSegments } = branch.parameters;
      for (let k = 0; k < 7; k++) { const t = 0.35 + 0.65 * r(), q = path.getPointAt(t); if (Math.hypot(q.x - F[0], q.z - F[2]) > 1.7) anchors.push({ path, tubularSegments, t, y: q.y }); } } }   // never a strand down the trunk
  // a strand: a thin hanging twig set with narrow lance-shaped willow leaves, alternating, pointing down and out
  // (three lengths, one instanced draw each)
  const strandGeo = (len) => { const pos = [], idx = [], add2 = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; }, rr = P2.rng(Math.round(len * 10));
    { const a = add2(-0.012, 0, 0), b = add2(0.012, 0, 0), c = add2(0.006, -len, 0), d = add2(-0.006, -len, 0); idx.push(a, b, c, a, c, d); }   // the twig
    for (let y = 0.12, i = 0; y < len - 0.05; y += 0.13, i++) {
      const L = 0.34 + rr() * 0.12, W = 0.05 + rr() * 0.015, side = i % 2 ? 1 : -1, tilt = side * (0.35 + rr() * 0.3), yaw = (rr() - 0.5) * 2.4, cs = Math.cos(tilt), sn = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
      const P = [[0, 0], [W, -0.22 * L], [0.65 * W, -0.65 * L], [0, -L], [-0.65 * W, -0.65 * L], [-W, -0.22 * L]].map(([x, yy]) => { const X = x * cs - yy * sn, Y = x * sn + yy * cs; return add2(X * cy, -y + Y, X * sy); });
      for (let k = 1; k < 5; k++) idx.push(P[0], P[k], P[k + 1]); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setIndex(idx); g2.computeVertexNormals(); return g2; };
  const strandMat = paperMaterial({ color: '#ffffff', side: THREE.DoubleSide }), o = new THREE.Object3D(), LENS = [2.4, 3.4, 4.6], lists = LENS.map(() => []);
  for (const { path, tubularSegments, t, y } of anchors) for (let j = 0; j < 3; j++) { const v = Math.min(2, Math.floor(r() * 3)), Lh = LENS[v]; if (Lh > y + 0.3) continue;
    // Stagger along the twig. Interpolate between the actual tube rings so the
    // strand starts inside the paper even on a curved section.
    const at = THREE.MathUtils.clamp(t + (r() - r()) * 0.1, 0, 1) * tubularSegments;
    const ring = Math.min(Math.floor(at), tubularSegments - 1);
    path.getPointAt(ring / tubularSegments, o.position).lerp(path.getPointAt((ring + 1) / tubularSegments), at - ring);
    o.rotation.set((r() - 0.5) * 0.2, r() * 6.28, (r() - 0.5) * 0.2, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); lists[v].push([o.matrix.clone(), Math.floor(r() * 3)]); }
  const meshes = LENS.map((len, v) => { const m = new THREE.InstancedMesh(strandGeo(len), strandMat, lists[v].length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.seasonal = true; lists[v].forEach(([mm], i) => m.setMatrixAt(i, mm)); g.add(m); return m; });
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial()); proxy.scale.set(5, 3.4, 5); proxy.position.set(lean[0], 5.6, lean[1]); proxy.visible = false; proxy.userData.dynamic = true; g.add(proxy);
  for (const m of meshes) m.userData.willowStrand = true;
  const api = { strands: meshes[0], meshes, setSeason(s) { const cols = willowColors(C, s); const c = new THREE.Color();
    meshes.forEach((m, v) => { m.visible = !!cols; if (!cols) return; lists[v].forEach(([, t], i) => m.setColorAt(i, c.set(cols[t]))); if (m.instanceColor) m.instanceColor.needsUpdate = true; }); } };
  api.setSeason(season); return api;
}

// ---- metasequoia (dawn redwood) -----------------------------------------------------------------------------------------
export const metaColors = (C, season) => ({ spring: P2.mix(C.sageLt, '#b4d79a', 0.35), summer: P2.mix(C.sage, '#8fbf88', 0.35), autumn: P2.mix('#d9a07a', C.peach, 0.45) }[season] ?? null);   // pastel (2026-11-29)
export function metasequoiaGeometry(C, { season = 'spring', seed = 7 } = {}) {
  const r = P2.rng(seed), pos = [], col = [], idx = [], trunkC = new THREE.Color(P2.mix(C.woodDk, C.peach, 0.3)), leafC = new THREE.Color(metaColors(C, season) ?? metaColors(C, 'spring'));
  const vert = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  // trunk: 8 sides, tapering, a little flare at the foot
  { const S = 8, rings = [[0.42, 0], [0.3, 0.6], [0.24, 3], [0.12, 9.6]], base = pos.length / 3;
    for (const [rad, y] of rings) for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2; vert(Math.cos(a) * rad, y, Math.sin(a) * rad, trunkC); }
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < S; i++) { const a = base + k * S + i, b = base + k * S + (i + 1) % S; idx.push(a, a + S, b, b, a + S, b + S); } }
  // foliage: tiers of shallow serrated cones (the feathery sprays), widest low, narrowing to a spire
  const tiers = 10, foliage = [];
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1), y = 2.0 + t * 7.6, R = 0.35 + 2.0 * Math.pow(1 - t, 1.05), n = 12, top = vert(0, y + 0.55, 0, leafC), ring = [], under = vert(0, y - 0.05, 0, leafC), rot = r() * 6.28;
    foliage.push(top, under);
    for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * Math.PI * 2, rr = R * (i % 2 ? 0.72 : 1) * (0.92 + r() * 0.16); const v = vert(Math.cos(a) * rr, y - (i % 2 ? 0.05 : 0.22), Math.sin(a) * rr, leafC); ring.push(v); foliage.push(v); }
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; idx.push(top, b, a, under, a, b); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  geo.computeVertexNormals(); geo.userData.foliage = foliage;
  return geo;
}
/** recolour the foliage of a metasequoia geometry (autumn copper); winter hides the foliage by folding it into the trunk */
export function metaRipe(C, rip) { const a = new THREE.Color(metaColors(C, 'autumn')), t = new THREE.Color(metaColors(C, 'summer')).lerp(a, rip); return new THREE.Color(t.r / Math.max(0.05, a.r), t.g / Math.max(0.05, a.g), t.b / Math.max(0.05, a.b)); }
export function setMetaSeason(geo, C, season) {
  const c = metaColors(C, season === 'winter' ? 'autumn' : season), colA = geo.attributes.color;   // winter: the needles stay (as in autumn)
  if (!geo.userData.pos0) geo.userData.pos0 = geo.attributes.position.array.slice();
  const P = geo.attributes.position, p0 = geo.userData.pos0;
  for (const v of geo.userData.foliage) { if (c) { const cc = new THREE.Color(c); colA.setXYZ(v, cc.r, cc.g, cc.b); P.setXYZ(v, p0[v * 3], p0[v * 3 + 1], p0[v * 3 + 2]); } else P.setXYZ(v, p0[v * 3] * 0.06, p0[v * 3 + 1], p0[v * 3 + 2] * 0.06); }
  colA.needsUpdate = true; P.needsUpdate = true; geo.computeVertexNormals();
}

// ---- waterside and meadow plants (2026-11-30): instanced clumps, swaying in the wind and parting round the dog in the
// vertex shader (shared uniforms U: uTime, uDog, uWind). Each kind = a few meshes (by colour) sharing one list of spots
// [x, y, z, scale, yaw]; season colours per mesh (null hides it).
//   reed     갈대  (Phragmites, the marsh): tall stems, the PLUME is the point - a big soft drooping panicle of fine feathers
//   silver   억새  (Miscanthus, the hill): shorter, an upright silky fan of a plume
//   cattail  부들  (ponds, stream edges): strap leaves, stalks with a brown velvet head and a thin spike
//   iris     붓꽃  (stream banks): sword leaves and a violet flower (spring / summer)
//   lotus    연꽃  (on the pads): a pink or white cup of petals (summer)
const tri = (a, b, c) => [...a, ...b, ...c];
const strip = (pts) => { const out = []; for (let i = 0; i + 2 < pts.length; i++) out.push(...(i % 2 ? tri(pts[i + 1], pts[i], pts[i + 2]) : tri(pts[i], pts[i + 1], pts[i + 2]))); return out; };
function geoOf(arr) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; }
// a feather / leaf: a tapering ribbon from p along dir, bending by droop (y), width w at the base
function ribbon(p, dir, len, w, droop = 0, n = 4) { const pts = [], side = [-dir[2], 0, dir[0]], sl = Math.hypot(side[0], side[2]) || 1;
  for (let i = 0; i <= n; i++) { const t = i / n, x = p[0] + dir[0] * len * t, y = p[1] + dir[1] * len * t - droop * len * t * t, z = p[2] + dir[2] * len * t, ww = w * (1 - t) * 0.5;
    pts.push([x - side[0] / sl * ww, y, z - side[2] / sl * ww], [x + side[0] / sl * ww, y, z + side[2] / sl * ww]); } return strip(pts); }
export const PLANT_COLORS = (C, kind, season) => {
  const mix = P2.mix, S = { spring: 0, summer: 1, autumn: 2, winter: 3 }[season] ?? 0;
  return ({
    reed: [[mix(C.sageLt, '#c4dca0', 0.4), mix(C.sage, '#b5cf92', 0.4), mix('#dccb98', C.butter, 0.3), mix('#e6dcc4', C.ivory, 0.4)][S], [mix('#c9b0b4', C.lavLt, 0.3), mix('#c4a9a6', C.lavLt, 0.25), mix('#f1e9de', C.blush, 0.3), mix('#efe8dc', C.ivory, 0.4)][S]],
    silver: [[mix(C.sageLt, '#c8dea6', 0.4), mix(C.sage, '#b9d296', 0.4), mix('#d8cfa0', C.butter, 0.3), mix('#e4dccb', C.ivory, 0.4)][S], [mix('#d9c9c6', C.lavLt, 0.3), mix('#e2d3cd', C.blush, 0.3), mix('#fbf7f2', C.ivory, 0.3), mix('#f2ede4', C.ivory, 0.5)][S]],
    cattail: [[mix(C.sage, '#a9cb8a', 0.4), mix(C.sageDk, '#9fc283', 0.4), mix('#d6c58e', C.butter, 0.3), mix('#ddd2b8', C.ivory, 0.3)][S], [mix(C.sage, '#b8d29a', 0.4), mix(C.woodDk, '#9b7a64', 0.4), mix(C.woodDk, '#8f6d58', 0.3), mix(C.woodDk, C.stoneDk, 0.4)][S]],
    iris: [[mix(C.sage, '#a7c98d', 0.4), mix(C.sageDk, '#a0c287', 0.4), mix('#cdc795', C.butter, 0.3), null][S], [mix('#9d8fd6', C.lav, 0.4), mix('#8f84d0', C.lav, 0.35), null, null][S]],
    lotus: [[null, mix('#f4b4c6', C.blush, 0.25), null, null][S], [null, mix('#f6d66a', C.butter, 0.25), null, null][S], [null, mix(C.sageDk, '#8fb47c', 0.3), null, null][S]],
    lilypad: [[mix(C.sage, '#a9cf8e', 0.35), mix(C.sage, '#9cc786', 0.35), mix('#c9c48a', C.sage, 0.35), null][S], [mix(C.sageDk, '#8fb47c', 0.3), mix(C.sageDk, '#86ad74', 0.3), mix('#b4ad78', C.sageDk, 0.3), null][S]],
    needles: [[mix(C.woodDk, C.sageLt, 0.5), mix(C.woodDk, C.sage, 0.45), mix('#d39a72', C.peach, 0.3), mix('#d39a72', C.peach, 0.3)][S], null],
    poppy: [[mix(C.sage, '#a9cf8e', 0.3), mix(C.sage, '#a3c98a', 0.3), mix('#c9c48a', C.sage, 0.4), null][S], [mix('#f6b39e', C.blush, 0.3), mix('#f4a894', C.peach, 0.3), null, null][S]],
    forgetmenot: [[mix(C.sageLt, '#b7d79c', 0.35), mix(C.sage, '#aacf92', 0.35), mix('#c9c48a', C.sage, 0.4), null][S], [mix('#b9d6f2', C.ivory, 0.25), mix('#aecff0', C.ivory, 0.2), null, null][S]],
    hydrangea: [[mix(C.sage, '#a6cc8c', 0.3), mix(C.sageDk, '#9cc484', 0.3), mix('#cfc08a', C.sage, 0.35), null][S], [mix('#b8d0f0', C.lavLt, 0.25), mix('#a9c4ee', C.lavLt, 0.25), mix('#c9c3d8', C.stone, 0.3), null][S]],
    hydrangeaP: [[mix(C.sage, '#a6cc8c', 0.3), mix(C.sageDk, '#9cc484', 0.3), mix('#cfc08a', C.sage, 0.35), null][S], [mix('#f4bcd2', C.blush, 0.25), mix('#efb0cc', C.blush, 0.25), mix('#dcc6cc', C.stone, 0.3), null][S]],
    foxtail: [[mix(C.sageLt, '#b6d69a', 0.3), mix(C.sage, '#a9cf8c', 0.3), mix('#dcc890', C.butter, 0.3), mix('#e2d6b6', C.ivory, 0.3)][S], [mix(C.sageLt, '#c4dfa4', 0.3), mix('#c9dc9a', C.sageLt, 0.3), mix('#ecd790', C.butter, 0.3), mix('#e6dcc0', C.ivory, 0.3)][S]],
    dandelion: [[mix(C.sage, '#a9cf8e', 0.3), mix(C.sage, '#a3c98a', 0.3), mix('#c9c48a', C.sage, 0.4), null][S], [mix('#f8dc6a', C.butter, 0.3), mix('#f6d460', C.butter, 0.3), '#fbf8f0', null][S]],
    clover: [[mix(C.sageLt, '#a9d08c', 0.3), mix(C.sage, '#9fc884', 0.3), mix('#c9c48a', C.sage, 0.4), null][S], [null, '#fbf7f2', null, null][S]],
    lotusleaf: [[mix(C.sage, '#a9cf8e', 0.35), mix(C.sage, '#9cc786', 0.35), mix('#c9c48a', C.sage, 0.35), null][S], [mix(C.sageDk, '#8fb47c', 0.3), mix(C.sageDk, '#86ad74', 0.3), mix('#b4ad78', C.sageDk, 0.3), null][S]],
    lotusbud: [[null, mix(C.sageDk, '#8fb47c', 0.3), null, null][S], [null, mix('#f0b6c4', C.blush, 0.3), null, null][S]],
  })[kind];
};
function plantGeos(kind, r) {
  const A = [], B = [], C3 = [];   // A = leaves / stems, B = plumes / heads / flowers
  if (kind === 'reed' || kind === 'silver') {
    const tall = kind === 'reed', n = tall ? 5 : 4;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r() * 0.8, lean = 0.05 + r() * 0.1, h = (tall ? 2.3 : 1.45) + r() * (tall ? 0.8 : 0.5), o = [Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], top = [o[0] + Math.cos(a) * lean * h, h, o[2] + Math.sin(a) * lean * h];
      A.push(...ribbon(o, [top[0] - o[0], h, top[2] - o[2]].map((v) => v / h), h, 0.05, 0, 3));   // the stem
      { const la = a + (r() < 0.5 ? 1.3 : -1.3), L = (tall ? 0.8 : 0.9) + r() * 0.3; A.push(...ribbon([o[0], 0.35 + r() * 0.4, o[2]], [Math.cos(la) * 0.6, 0.8, Math.sin(la) * 0.6], L, 0.09, 0.6)); }   // one leaf
      const nf = tall ? 13 : 10, pl = tall ? 0.85 : 0.55;   // the plume: many fine feathers
      for (let f = 0; f < nf; f++) { const fa = a + (r() - 0.5) * (tall ? 1.8 : 1.1), up = tall ? 0.1 + r() * 0.5 : 0.75 + r() * 0.25, L = pl * (0.6 + r() * 0.5), d = [Math.cos(fa) * (1 - up * 0.6), up, Math.sin(fa) * (1 - up * 0.6)];
        B.push(...ribbon([top[0], top[1] - (tall ? r() * 0.35 : r() * 0.15), top[2]], d, L, tall ? 0.11 : 0.08, tall ? 0.9 : 0.15, 3)); } } }
  else if (kind === 'cattail') {
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + r() * 0.5, L = 1.5 + r() * 0.8; A.push(...ribbon([Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25], L, 0.12, 0.25, 4)); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + r(), x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 1.7 + r() * 0.6;
      A.push(...ribbon([x, 0, z], [0, 1, 0], h, 0.04, 0, 2));
      const head = new THREE.CylinderGeometry(0.05, 0.05, 0.42, 7).toNonIndexed(); head.translate(x, h - 0.32, z); B.push(...head.attributes.position.array);
      A.push(...ribbon([x, h - 0.1, z], [0, 1, 0], 0.32, 0.025, 0, 2)); } }
  else if (kind === 'iris') {
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + r() * 0.5, L = 0.9 + r() * 0.4; A.push(...ribbon([0, 0, 0], [Math.cos(a) * 0.18, 1, Math.sin(a) * 0.18], L, 0.1, 0.05, 3)); }
    const h = 1.05; A.push(...ribbon([0, 0, 0], [0, 1, 0], h, 0.03, 0, 2));
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28; B.push(...ribbon([0, h, 0], [Math.cos(a) * 0.9, -0.2, Math.sin(a) * 0.9], 0.34, 0.2, 0.6, 3)); B.push(...ribbon([0, h, 0], [Math.cos(a + 1.05) * 0.35, 1, Math.sin(a + 1.05) * 0.35], 0.28, 0.14, 0, 2)); } }
  else if (kind === 'lilypad') {   // A: the pad (a disc with a V notch, its rim a touch raised), B: the stalk into the water
    const n = 26, notch = 0.35; let prev = null; const c0 = [0, 0.03, 0];
    for (let i = 0; i <= n; i++) { const a = notch / 2 + i / n * (Math.PI * 2 - notch), rr = 0.5 * (1 + 0.03 * Math.sin(a * 7)), p = [Math.cos(a) * rr, 0.05, Math.sin(a) * rr]; if (prev) A.push(...c0, ...p, ...prev); prev = p; }
    for (let k = 0; k < 6; k++) { const a = notch + k / 6 * (Math.PI * 2 - notch * 2); A.push(...ribbon([0, 0.032, 0], [Math.cos(a), 0, Math.sin(a)], 0.44, 0.025, 0, 1)); }   // the veins (a shade apart on the light side)
    const stalk = new THREE.CylinderGeometry(0.03, 0.035, 1.6, 5).toNonIndexed(); stalk.translate(0.05, -0.78, 0.02); B.push(...stalk.attributes.position.array); }
  else if (kind === 'poppy') {   // a few slender stems with nodding-up cups of four soft petals
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + r(), h = 0.75 + r() * 0.4, o = [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], top = [o[0] + Math.cos(a) * 0.08, h, o[2] + Math.sin(a) * 0.08];
      A.push(...ribbon(o, [0.08 * Math.cos(a), 1, 0.08 * Math.sin(a)], h, 0.035, 0, 2)); A.push(...ribbon([o[0], 0.15, o[2]], [Math.cos(a + 1) * 0.7, 0.5, Math.sin(a + 1) * 0.7], 0.4, 0.1, 0.4, 2));
      for (let k = 0; k < 4; k++) { const pa = k / 4 * 6.28 + a; B.push(...ribbon(top, [Math.cos(pa) * 0.7, 0.75, Math.sin(pa) * 0.7], 0.2, 0.22, -0.1, 2)); } } }
  else if (kind === 'forgetmenot') {   // a low mound of leaves sprinkled with tiny five-petal flowers
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + r(); A.push(...ribbon([0, 0, 0], [Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7], 0.62, 0.17, 0.3, 2)); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + r(); A.push(...ribbon([Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15], 0.6, 0.03, 0, 2)); }   // flower stalks
    for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.45, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = 0.45 + r() * 0.22;
      for (let p = 0; p < 5; p++) { const pa = p / 5 * 6.28; B.push(...ribbon([cx, cy, cz], [Math.cos(pa), 0.2, Math.sin(pa)], 0.09, 0.085, 0, 1)); } } }
  else if (kind.startsWith('hydrangea')) {   // a mound of broad leaves, three or four big round mophead balls of four-petal florets
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + r(), y = 0.1 + r() * 0.5; A.push(...ribbon([Math.cos(a) * 0.15, y, Math.sin(a) * 0.15], [Math.cos(a) * 0.85, 0.3, Math.sin(a) * 0.85], 0.55, 0.38, 0.45, 2)); }
    const heads = 3 + Math.floor(r() * 2);
    for (let h = 0; h < heads; h++) { const a = h / heads * 6.28 + r() * 0.5, cx = Math.cos(a) * 0.32, cz = Math.sin(a) * 0.32, cy = 0.78 + r() * 0.18, R0 = 0.27 + r() * 0.05;
      for (let f = 0; f < 70; f++) { const v = Math.acos(1 - 1.6 * (f + 0.5) / 70), u = f * 2.39996, nx = Math.sin(v) * Math.cos(u), ny = Math.cos(v), nz = Math.sin(v) * Math.sin(u);
        const px = cx + nx * R0, py = cy + ny * R0 * 0.9, pz = cz + nz * R0, tx = -Math.sin(u), tz = Math.cos(u);
        for (let p = 0; p < 4; p++) { const pa = p / 4 * 6.28 + f * 0.7, ca = Math.cos(pa), sa = Math.sin(pa), bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx;
          const d = [ca * tx + sa * bx + nx * 0.25, sa * by + ny * 0.25, ca * tz + sa * bz + nz * 0.25]; B.push(...ribbon([px, py, pz], d, 0.085, 0.085, 0, 1)); } } } }
  else if (kind === 'foxtail') {   // 강아지풀: slender arching stems, each with a soft bristly drooping head
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + r(), h = 0.55 + r() * 0.35, o = [Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06], tip = [o[0] + Math.cos(a) * 0.22, h, o[2] + Math.sin(a) * 0.22];
      A.push(...ribbon(o, [Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25], h, 0.025, 0.1, 3)); A.push(...ribbon([o[0], 0.05, o[2]], [Math.cos(a + 0.8) * 0.8, 0.6, Math.sin(a + 0.8) * 0.8], 0.35, 0.05, 0.4, 2));
      for (let b = 0; b < 16; b++) { const t = b / 16, hx = tip[0] + Math.cos(a) * t * 0.22, hy = tip[1] - t * 0.12, hz = tip[2] + Math.sin(a) * t * 0.22, ba = b * 2.4; B.push(...ribbon([hx, hy, hz], [Math.cos(ba), 0.4, Math.sin(ba)], 0.07, 0.035, 0, 1)); } } }
  else if (kind === 'dandelion') {   // a flat rosette of toothed leaves, a stalk with a yellow flower (or a seed clock)
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + r(); A.push(...ribbon([0, 0.01, 0], [Math.cos(a), 0.12, Math.sin(a)], 0.3, 0.08, 0, 3)); }
    const h = 0.3 + r() * 0.12; A.push(...ribbon([0, 0, 0], [0.05, 1, 0.02], h, 0.022, 0, 2));
    for (let p = 0; p < 16; p++) { const pa = p / 16 * 6.28; B.push(...ribbon([0.015, h, 0.006], [Math.cos(pa), 0.3 + (p % 2) * 0.25, Math.sin(pa)], 0.07, 0.03, 0, 1)); } }
  else if (kind === 'clover') {   // a low patch of three-lobed leaves with a few white pompom flowers
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.32, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = 0.06 + r() * 0.06;
      for (let l = 0; l < 3; l++) { const la = l / 3 * 6.28 + a; A.push(...ribbon([cx, cy, cz], [Math.cos(la), 0.08, Math.sin(la)], 0.08, 0.08, 0, 1)); } }
    for (let f = 0; f < 3; f++) { const a = r() * 6.28, d = r() * 0.25, cx = Math.cos(a) * d, cz = Math.sin(a) * d, h = 0.16 + r() * 0.06; A.push(...ribbon([cx, 0, cz], [0, 1, 0], h, 0.015, 0, 1));
      for (let p = 0; p < 10; p++) { const pa = p * 2.4, v = p / 10; B.push(...ribbon([cx, h + v * 0.04, cz], [Math.cos(pa), 0.5 - v, Math.sin(pa)], 0.04, 0.03, 0, 1)); } } }
  else if (kind === 'lotusleaf') {   // A: a round leaf cupped like a bowl, rim waving, tilted; B: its stalk rising out of the water
    const h = 0.95, n = 28, ctr = [0.04, h - 0.06, 0]; let prev = null;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = 0.55 * (1 + 0.04 * Math.sin(a * 6)), p = [Math.cos(a) * rr + 0.04, h + 0.05 + 0.05 * Math.sin(a * 3) + Math.cos(a) * 0.12, Math.sin(a) * rr]; if (prev) A.push(...ctr, ...p, ...prev); prev = p; }
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; A.push(...ribbon([0.04, h - 0.05, 0], [Math.cos(a), 0.16 + Math.cos(a) * 0.2, Math.sin(a)], 0.5, 0.02, 0, 1)); }
    const st = new THREE.CylinderGeometry(0.03, 0.04, h + 1.3, 5).toNonIndexed(); st.translate(0, (h - 1.3) / 2, 0); B.push(...st.attributes.position.array); }
  else if (kind === 'lotusbud') {   // A: a stalk standing out of the water, B: a closed pointed bud
    const st = new THREE.CylinderGeometry(0.025, 0.03, 1.1, 5).toNonIndexed(); st.translate(0, 0.45, 0); A.push(...st.attributes.position.array);
    const bud = new THREE.SphereGeometry(0.13, 8, 6).toNonIndexed(); bud.scale(1, 1.6, 1); bud.translate(0, 1.08, 0); B.push(...bud.attributes.position.array); }
  else if (kind === 'needles') {   // fallen metasequoia sprigs: a fine midrib with short flat needles both sides (flat on the ground)
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(), cx = (r() - 0.5) * 0.8, cz = (r() - 0.5) * 0.8, d = [Math.cos(a), 0, Math.sin(a)];
      A.push(...ribbon([cx, 0.02, cz], d, 0.45, 0.02, 0, 1));
      for (let j = 1; j < 9; j++) for (const sd of [1, -1]) { const t = j / 9 * 0.45, bx = cx + d[0] * t, bz = cz + d[2] * t, na = a + sd * 1.15; A.push(...ribbon([bx, 0.02, bz], [Math.cos(na), 0, Math.sin(na)], 0.09, 0.022, 0, 1)); } } }
  else if (kind === 'lotus') {   // A: petals, B: the seed pod and stamens, C: the stalk out of the water
    const hS = 0.7, petal = (az, e0, e1, len, W) => { const pts = []; let x = Math.cos(az) * 0.05, y = hS, z = Math.sin(az) * 0.05; const n = 7, sx = -Math.sin(az), sz = Math.cos(az);
      for (let i = 0; i <= n; i++) { const t = i / n, e = e0 + (e1 - e0) * t, w = W * Math.pow(Math.sin(Math.PI * (0.06 + 0.94 * t)), 0.75) * (1 - 0.25 * t) * 0.5;
        pts.push([x - sx * w, y, z - sz * w], [x + sx * w, y, z + sz * w]); x += Math.cos(az) * Math.cos(e) * len / n; y += Math.sin(e) * len / n; z += Math.sin(az) * Math.cos(e) * len / n; } return strip(pts); };
    for (let k = 0; k < 8; k++) A.push(...petal(k / 8 * 6.28 + r() * 0.15, 0.25, 0.95, 0.62, 0.36));
    for (let k = 0; k < 8; k++) A.push(...petal(k / 8 * 6.28 + 0.39 + r() * 0.15, 0.75, 1.3, 0.55, 0.32));
    for (let k = 0; k < 6; k++) A.push(...petal(k / 6 * 6.28 + 0.2, 1.15, 1.48, 0.42, 0.26));
    const py = hS + 0.2, pr = 0.13; for (let k = 0; k < 12; k++) { const a0 = k / 12 * 6.28, a1 = (k + 1) / 12 * 6.28, c0 = [Math.cos(a0) * pr, Math.sin(a0) * pr], c1 = [Math.cos(a1) * pr, Math.sin(a1) * pr];
      B.push(0, py, 0, c1[0], py, c1[1], c0[0], py, c0[1], c0[0], py, c0[1], c1[0], py, c1[1], c1[0] * 0.7, hS + 0.02, c1[1] * 0.7, c0[0], py, c0[1], c1[0] * 0.7, hS + 0.02, c1[1] * 0.7, c0[0] * 0.7, hS + 0.02, c0[1] * 0.7); }
    for (let k = 0; k < 28; k++) { const a = k / 28 * 6.28; B.push(...ribbon([Math.cos(a) * 0.12, hS + 0.06, Math.sin(a) * 0.12], [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8], 0.17, 0.035, 0.2, 2)); }
    C3.push(...ribbon([0, -0.6, 0], [0.04, 1, 0], hS + 0.62, 0.07, 0, 3), ...ribbon([0, -0.6, 0], [-0.04, 1, 0.02], hS + 0.62, 0.07, 0, 3).map((v, i) => (i % 3 === 0 ? v + 0.01 : v))); }
  return C3.length ? [A, B, C3] : [A, B];
}
const PLANT_H = { reed: 2.8, silver: 1.9, cattail: 2.4, iris: 1.2, lotus: 1.3, lilypad: 0.3, lotusleaf: 1.1, lotusbud: 1.2, needles: 0.2, poppy: 1.0, forgetmenot: 0.75, hydrangea: 1.0, hydrangeaP: 1.0, foxtail: 0.9, dandelion: 0.45, clover: 0.25 };
const PLANT_CACHE = {};
export function createPlants(kind, C, list, { season = 'spring', U, seed = 17, shadows = true } = {}) {
  const r = P2.rng(seed + kind.length * 31), cache = PLANT_CACHE[kind], parts = cache ? null : plantGeos(kind, r), geos = cache ? cache.geos : parts.map(geoOf), cols = PLANT_COLORS(C, kind, season);
  const mats = cache ? cache.mats : geos.map((_, i) => { const m = paperMaterial({ color: cols[i] ?? '#ffffff', side: THREE.DoubleSide }), prev = m.onBeforeCompile;
    const own = { uH: { value: PLANT_H[kind] ?? 1 } };
    m.onBeforeCompile = (sh, rr) => { prev(sh, rr); Object.assign(sh.uniforms, U, own);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime, uWind, uH; uniform vec3 uDog;`).replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { vec3 ip = vec3(instanceMatrix[3]); float hh = clamp(position.y / uH, 0., 1.), k = hh * hh;
    vec2 sw = vec2(sin(uTime * 1.3 + ip.x * 0.4 + ip.z * 0.3), cos(uTime * 1.1 + ip.z * 0.5)) * 0.2 * uWind;
    vec2 dv = ip.xz - uDog.xz; float dd = length(dv); vec2 push = dd > 0.01 ? normalize(dv) * smoothstep(2.4, 0.5, dd) * 0.9 : vec2(0.);
    vec3 wv = vec3(sw.x + push.x, 0., sw.y + push.y) * k; float s2 = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
    transformed += transpose(mat3(instanceMatrix)) * wv / s2 * (0.9 * uH + 0.35); transformed.y -= 0.35 * uH * dot(wv.xz, wv.xz) * hh; }
  #endif`); };
    m.customProgramCacheKey = () => 'plants'; return m; }); PLANT_CACHE[kind] = { geos, mats };
  const o = new THREE.Object3D(), c = new THREE.Color();
  const meshes = geos.map((g, i) => { const m = new THREE.InstancedMesh(g, mats[i], list.length); m.castShadow = shadows; m.receiveShadow = true; m.frustumCulled = false;
    list.forEach(([x, y, z, s, yaw], j) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(j, o.matrix); m.setColorAt(j, c.setScalar(0.9 + r() * 0.2)); });
    m.visible = !!cols[i]; return m; });
  return { kind, meshes, mats, setSeason(sn) { const cc = PLANT_COLORS(C, kind, sn); meshes.forEach((m, i) => { m.visible = !!cc[i]; if (cc[i]) mats[i].color.set(cc[i]); }); } };
}
export const createReeds = (THREE_, C, list, o = {}) => createPlants('reed', C, list, o);

// ---- broadleaf trees for the wider world (2026-11-30), each dressed onto a K.tree group (the world rules measure an
// invisible trunk core and crown volume): a branching skeleton of tapered tubes with knuckled joints, and a crown of
// small instanced cards (leaves / blossom) clustered round the twig ends. setSeason(s) recolours / hides the crown.
function skeleton(g, r, mats, { stems, fork = 2.2, spread = 1, up = 0.75, levels = 3, len = 2.4, rad = 0.3, lean = [0, 0], sinuous = 0 }) {
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const tips = [], tmp = new THREE.Vector3();
  const grow = (p, d, L, R, lv) => { const pts = [p.clone()]; let q = p.clone(), dd = d.clone();
    for (let k = 1; k <= 3; k++) { dd.add(new THREE.Vector3((r() - 0.5) * (0.3 + sinuous), (r() - 0.5) * 0.15, (r() - 0.5) * (0.3 + sinuous))).normalize(); q = q.clone().addScaledVector(dd, L / 3); pts.push(q); }
    add(taper(pts.map((v) => [v.x, v.y, v.z]), R, R * 0.65, lv > 1 ? 10 : 5, lv > 1 ? 7 : 5), mats[lv % mats.length]);
    const kn = add(new THREE.SphereGeometry(R * 0.66, 6, 5), mats[0]); kn.position.copy(q);
    if (lv === 0) { tips.push([q.x, q.y, q.z]); return; }
    const n = 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) { const ax = tmp.set(r() - 0.5, 0, r() - 0.5).cross(dd).normalize(), nd = dd.clone().applyAxisAngle(ax, (0.4 + r() * 0.5) * spread); nd.y = Math.max(nd.y, 0.05); nd.normalize(); grow(q, nd, L * 0.72, R * 0.62, lv - 1); }
    if (lv <= 1) tips.push([q.x, q.y, q.z]); };
  for (const s of stems) grow(new THREE.Vector3(...s.at), new THREE.Vector3(...s.dir).normalize(), s.len ?? len, s.rad ?? rad, s.levels ?? levels);
  return tips;
}
// instanced cards round the tips: returns { mesh, list } (list = [matrix, colourIndex])
function crownCards(g, r, geo, tips, { per = 20, spread = 0.9, drop = 0.3, size = [0.7, 1.2], seasonal = true, up = 0 }) {
  const o = new THREE.Object3D(), list = [];
  for (const [x, y, z] of tips) for (let k = 0; k < per; k++) { o.position.set(x + (r() - 0.5) * 2 * spread, y + (r() - 0.5) * spread * 1.2 - drop * r() + up, z + (r() - 0.5) * 2 * spread); o.rotation.set(r() * 3.1, r() * 6.28, r() * 3.1); o.scale.setScalar(size[0] + r() * (size[1] - size[0])); o.updateMatrix(); list.push([o.matrix.clone(), Math.floor(r() * 3), r()]); }
  const mesh = new THREE.InstancedMesh(geo, paperMaterial({ color: '#ffffff', side: THREE.DoubleSide }), Math.max(1, list.length)); list.forEach(([m], i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.seasonal = seasonal; mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1; g.add(mesh); return { mesh, list };
}
const recolor = (c, cols) => { const k = new THREE.Color(); c.mesh.visible = !!cols; if (!cols) return; c.list.forEach(([, t], i) => c.mesh.setColorAt(i, k.set(cols[t % cols.length]))); c.mesh.instanceColor.needsUpdate = true; };
const invisibleCore = (g, r0, h) => { const core = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 * 1.2, h, 8), new THREE.MeshBasicMaterial()); core.position.y = h / 2; core.visible = false; core.userData.dynamic = true; g.add(core); };
const invisibleCrown = (g, rx, ry, y) => { const p = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial()); p.scale.set(rx, ry, rx); p.position.y = y; p.visible = false; p.userData.dynamic = true; g.add(p); };
const ovalLeaf = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.1, 0.13, 0, 0.28); s.quadraticCurveTo(-0.1, 0.13, 0, 0); return new THREE.ShapeGeometry(s, 3); })();
const BLOSSOM = (() => { const pts = []; for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, rr = 0.13 * (0.75 + 0.25 * Math.abs(Math.cos(a * 2.5))) * (Math.abs(Math.cos(a * 2.5)) > 0.97 ? 0.85 : 1); pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr)); } return new THREE.ShapeGeometry(new THREE.Shape(pts)); })();
const starLeaf = (() => { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.09 : 0.21; pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr + 0.05)); } return new THREE.ShapeGeometry(new THREE.Shape(pts)); })();
const frill = (() => { const out = []; for (let k = 0; k < 14; k++) { const t = k / 14, a = k * 2.4, rad = 0.3 * (1 - t), cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, cy = t * 0.5;
  for (let p = 0; p < 6; p++) { const pa = p / 6 * 6.28 + k; out.push(...ribbon([cx, cy, cz], [Math.cos(pa), 0.35, Math.sin(pa)], 0.1, 0.1, 0, 1)); } } return geoOf(out); })();

// crape myrtle (배롱나무), three kinds (the user's reference photo: a single sinuous leaning trunk under a wide umbrella of
// pink blossom): 0 = single sinuous trunk, umbrella crown; 1 = several stems in a vase; 2 = two trunks splitting low
export const myrtleColors = (C, season) => ({
  spring: [[P2.mix(C.sageLt, '#cfe3a8', 0.4), P2.mix(C.sage, '#c6dd9e', 0.4), P2.mix(C.mint, '#d3e6b0', 0.4)], null],
  summer: [[P2.mix(C.sage, '#b4d394', 0.35), P2.mix(C.sageDk, '#a9cc8c', 0.35), P2.mix(C.sage, '#bcd89c', 0.3)], [P2.mix('#f39ab8', C.blush, 0.22), P2.mix('#f5aac4', C.blush, 0.3), P2.mix('#ee8fb0', C.rose, 0.25)]],
  autumn: [[P2.mix('#ef9f7a', C.peach, 0.35), P2.mix('#f0b07a', C.butter, 0.3), P2.mix('#e88c78', C.rose, 0.3)], null], winter: [null, null] }[season]);
export function dressMyrtle(g, C, { season = 'summer', seed = 1, type = 0 } = {}) {
  g.userData.treeKind = 'myrtle';
  for (const c of [...g.children]) g.remove(c);
  const r = P2.rng(seed * 7 + 11), barkA = paperMaterial({ color: P2.mix('#d8b9a0', C.peach, 0.35) }), barkB = paperMaterial({ color: P2.mix('#c4a48c', C.woodDk, 0.25) });
  invisibleCore(g, 0.3, 2);
  const lean = [(r() - 0.5) * 0.6, (r() - 0.5) * 0.6];
  const stems = type === 0 ? [{ at: [0, 0, 0], dir: [lean[0] + 0.25, 1, lean[1]], len: 3.6, rad: 0.34, levels: 3 }]
    : type === 1 ? Array.from({ length: 4 }, (_, i) => { const a = i / 4 * 6.28 + r() * 0.5; return { at: [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], dir: [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], len: 2.6, rad: 0.18, levels: 2 }; })
    : [{ at: [0.15, 0, 0], dir: [0.5, 1, 0.15], len: 2.6, rad: 0.24, levels: 3 }, { at: [-0.15, 0, 0], dir: [-0.45, 1, -0.2], len: 2.9, rad: 0.26, levels: 3 }];
  const tips = skeleton(g, r, [barkA, barkB, barkA], { stems, spread: type === 0 ? 1.3 : 1, sinuous: type === 0 ? 0.5 : 0.2 });
  // the umbrella / dome: tips spread wide and level; blossom clusters cover the top, leaves underneath
  const leaves = crownCards(g, r, ovalLeaf, tips, { per: 22, spread: 0.85, drop: 0.5 });
  const bl = crownCards(g, r, frill, tips, { per: type === 0 ? 7 : 5, spread: 0.75, drop: -0.25, size: [0.8, 1.25], up: 0.2 });
  let top = 0, sp = 0; for (const [x, y, z] of tips) { top = Math.max(top, y); sp = Math.max(sp, Math.hypot(x, z)); } invisibleCrown(g, sp + 0.6, 1.4, top - 0.4);
  const rip = 0.2 + r() * 0.8, api = { type, setSeason(s) { const [lc, bc] = myrtleColors(C, s); if (s === 'autumn') recolorRipe(leaves, myrtleColors(C, 'summer')[0], lc, rip); else recolor(leaves, lc); recolor(bl, bc); } };
  api.setSeason(season); return api;
}

// cherry (벚나무): a dark banded trunk spreading into wide, slightly drooping limbs; clouds of pale pink blossom in
// spring (petals on the ground beneath), green in summer, orange-red in autumn, bare in winter
export const cherryColors = (C, season) => ({ spring: [null, [P2.mix('#fbd7e2', C.blush, 0.3), P2.mix('#f8c6d6', C.blush, 0.3), '#fff1f4']], summer: [[P2.mix(C.sage, '#a9cf8e', 0.35), P2.mix(C.sageDk, '#9fc486', 0.3), P2.mix(C.sage, '#b6d698', 0.3)], null],
  autumn: [[P2.mix('#f08a6e', C.peach, 0.3), P2.mix('#f4a65e', C.butter, 0.3), P2.mix('#e7786c', C.rose, 0.3)], null], winter: [null, null] }[season]);
let CHERRY_BARK = null;
function balanced(g, r, mats, { trunkH = 2.1, limbs = 5, rad = 0.34, L1 = 2.3, el = [0.62, 0.9], twin = false, sub = 0.1 } = {}) {
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, V = THREE.Vector3, tips = [];
  const tops = []; const az0 = r() * 6.28;
  for (const k of twin ? [-1, 1] : [0]) { const lx = Math.cos(az0) * 0.55 * k, lz = Math.sin(az0) * 0.55 * k, tp = [[k * Math.cos(az0) * 0.12, 0, k * Math.sin(az0) * 0.12], [lx * 0.4 + (r() - 0.5) * 0.12, trunkH * 0.5, lz * 0.4 + (r() - 0.5) * 0.12], [lx, trunkH * (k ? 0.95 + r() * 0.1 : 1), lz]];
    add(taper(tp, twin ? rad * 0.75 : rad, rad * 0.6, 10, 9), mats[0]); tops.push(new V(...tp[2])); }
  const branch = (p, az, elv, L, R, lv) => { const d = new V(Math.cos(elv) * Math.cos(az), Math.sin(elv), Math.cos(elv) * Math.sin(az)), end = p.clone().addScaledVector(d, L), mid = p.clone().addScaledVector(d, L * 0.5).add(new V(0, L * 0.07, 0));
    add(taper([p, mid, end].map((v) => [v.x, v.y, v.z]), R, R * 0.66, 6, lv ? 7 : 5), mats[lv % mats.length]); const kn = add(new THREE.SphereGeometry(R * 0.95, 7, 5), mats[0]); kn.position.copy(p);
    if (lv === 0) { tips.push([end.x, end.y, end.z]); return; } if (lv === 1) tips.push([end.x, end.y, end.z]);
    for (const sd of [-1, 1]) branch(end, az + sd * (0.32 + r() * 0.3), Math.max(0.15, Math.min(1.3, elv + (lv === 1 ? -0.15 : sub) + (r() - 0.5) * 0.3)), L * 0.66, R * 0.62, lv - 1); };
  tops.forEach((top, ti) => { const n = twin ? Math.ceil(limbs / 2) + 1 : limbs, half = twin ? (ti ? 0 : Math.PI) + az0 : 0;
    for (let i = 0; i < n; i++) { const a = twin ? half + (i / (n - 1) - 0.5) * 2.6 : i / limbs * 6.28 + (r() - 0.5) * 0.5; branch(top, a, el[0] + r() * (el[1] - el[0]), L1 * (0.88 + r() * 0.24), rad * (twin ? 0.5 : 0.62), 2); } });
  return tips;
}
// autumn colours spread from green to red: each tree has its own ripeness, each leaf a little either side of it
const RIPE = new THREE.Color(), RIPE2 = new THREE.Color();
const recolorRipe = (c, greens, autos, rip) => { c.mesh.visible = true; c.list.forEach(([, t, u], i) => { const k = Math.max(0, Math.min(1, rip + ((u ?? 0.5) - 0.5) * 0.45));
  c.mesh.setColorAt(i, RIPE.set(greens[t % greens.length]).lerp(RIPE2.set(autos[t % autos.length]), k)); }); c.mesh.instanceColor.needsUpdate = true; };
export function dressCherry(g, C, { season = 'spring', seed = 1, blossom = true } = {}) {
  g.userData.treeKind = 'cherry';
  for (const c of [...g.children]) g.remove(c);
  const r = P2.rng(seed * 13 + 5);
  if (!CHERRY_BARK) { const r2 = P2.rng(3), bc = document.createElement('canvas'); bc.width = 32; bc.height = 128; const bg = bc.getContext('2d'); bg.fillStyle = P2.mix(C.woodDk, '#7a6a72', 0.45); bg.fillRect(0, 0, 32, 128);
  bg.fillStyle = P2.mix(C.woodDk, '#d8c2b8', 0.5); for (let i = 0; i < 18; i++) bg.fillRect(0, r2() * 128, 32, 1.5);   // the cherry's horizontal bands
    const tex = new THREE.CanvasTexture(bc); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    CHERRY_BARK = [paperMaterial({ map: tex }), paperMaterial({ color: P2.mix(C.woodDk, '#7a6a72', 0.4) })]; }
  const [bark, barkB] = CHERRY_BARK;
  invisibleCore(g, 0.32, 2);
  const type = (seed * 7 + Math.floor(r() * 4)) % 4, T = [{ limbs: 4 + Math.floor(r() * 3), trunkH: 1.9 + r() * 0.5 }, { limbs: 4, trunkH: 2.5 + r() * 0.4, el: [0.95, 1.15], L1: 2.0, sub: 0.15 },
    { limbs: 6, trunkH: 1.5 + r() * 0.3, el: [0.32, 0.55], L1: 2.7, sub: 0.02 }, { limbs: 5, trunkH: 1.6 + r() * 0.3, twin: true, el: [0.6, 0.85] }][type];
  const tips = balanced(g, r, [bark, barkB, bark], T), rip = 0.15 + r() * 0.85;
  const leaves = crownCards(g, r, ovalLeaf, tips, { per: blossom ? 30 : 40, spread: 1.05, drop: 0.5, size: [0.9, 1.5] });
  const flowers = crownCards(g, r, BLOSSOM, tips, { per: blossom ? 42 : 1, spread: 1.1, drop: 0.6, size: [0.85, 1.35] });
  // fallen petals (spring)
  const o = new THREE.Object3D(), petals = new THREE.InstancedMesh(BLOSSOM, paperMaterial({ color: '#fde3ea', side: THREE.DoubleSide }), 260); petals.frustumCulled = false; petals.receiveShadow = true; petals.userData.seasonal = true;
  petals.userData.groundLitter = true;
  for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 4.2; o.position.set(Math.cos(a) * d, 0.03, Math.sin(a) * d); o.rotation.set(-Math.PI / 2, 0, r() * 6.28); o.scale.setScalar(0.45 + r() * 0.3); o.updateMatrix(); petals.setMatrixAt(i, o.matrix); } g.add(petals);
  let top = 0, sp = 0; for (const [x, y, z] of tips) { top = Math.max(top, y); sp = Math.max(sp, Math.hypot(x, z)); } invisibleCrown(g, sp + 0.6, 1.6, top - 0.5);
  const api = { setSeason(s) { let [lc, fc] = cherryColors(C, s); if (!blossom) { fc = null; if (s === 'spring') lc = cherryColors(C, 'summer')[0]; }
    if (s === 'autumn') recolorRipe(leaves, cherryColors(C, 'summer')[0], lc, rip); else recolor(leaves, lc); recolor(flowers, fc); petals.visible = blossom && s === 'spring'; } };
  api.setSeason(season); return api;
}

// maple (단풍나무): a grey trunk under a round crown of star-shaped leaves; each tree turns its own colour in autumn
export const MAPLE_AUTUMN = [['#f08070', '#e86f6a', '#f49a82'], ['#f4a35e', '#f6b672', '#ee915a'], ['#f6d270', '#f2c65a', '#f8dd8e'], ['#e88aa0', '#f09cb0', '#e0778f']];
export function dressMaple(g, C, { season = 'spring', seed = 1, hue = 0 } = {}) {
  g.userData.treeKind = 'maple';
  for (const c of [...g.children]) g.remove(c);
  const r = P2.rng(seed * 17 + 3), bark = paperMaterial({ color: P2.mix(C.stoneDk, C.woodDk, 0.5) });
  invisibleCore(g, 0.26, 2);
  const tips = skeleton(g, r, [bark], { stems: [{ at: [0, 0, 0], dir: [(r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2], len: 2.2, rad: 0.27, levels: 3 }], spread: 1.05, len: 2.2 });
  const leaves = crownCards(g, r, starLeaf, tips, { per: 30, spread: 0.95, drop: 0.3, size: [0.9, 1.4] }), rip = 0.1 + r() * 0.9;
  let top = 0, sp = 0; for (const [x, y, z] of tips) { top = Math.max(top, y); sp = Math.max(sp, Math.hypot(x, z)); } invisibleCrown(g, sp + 0.6, 1.8, top - 0.5);
  const cols = (s) => ({ spring: [P2.mix(C.sageLt, '#c8e29e', 0.4), P2.mix(C.mint, '#bfdc94', 0.4), P2.mix(C.sageLt, C.butter, 0.25)], summer: [P2.mix(C.sage, '#9fca86', 0.35), P2.mix(C.sageDk, '#94c07e', 0.3), P2.mix(C.sage, '#acd090', 0.3)],
    autumn: MAPLE_AUTUMN[hue % MAPLE_AUTUMN.length].map((c) => P2.mix(c, C.blush, 0.18)), winter: null }[s]);
  const api = { setSeason(s) { if (s === 'autumn') recolorRipe(leaves, cols('summer'), cols(s), rip); else recolor(leaves, cols(s)); } };
  api.setSeason(season); return api;
}
