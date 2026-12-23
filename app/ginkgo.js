// AU REVOIR - the giant ginkgo of the forest, after the user's reference photo of an ancient ginkgo (2026-11-30):
// a very thick, short trunk rising from a low mound of earth (no roots showing), splitting low into many stems that
// rise in a fan, each curving and forking again and again into thinner branches; a few long limbs reaching out almost
// level and low, held up by posts; a broad dome of small fan leaves hanging in clusters from every twig (kept from
// before: the user liked the leaves). Autumn: golden leaves and a carpet of fallen leaves round it. Dressed onto a
// K.tree group, so the world rules measure its trunk (the thickest CylinderGeometry) and crown (an invisible volume).
import * as THREE from 'three';
import * as P2 from '../world/base/papercraft/lib/paperkit-2d.js';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';

export const ginkgoColors = (C, season) => ({
  spring: [P2.mix(C.mint, '#e2efbf', 0.45), P2.mix(C.sageLt, '#d9ebb0', 0.4), P2.mix(C.mint, C.butter, 0.2), P2.mix(C.sageLt, C.ivory, 0.25)],
  summer: [P2.mix(C.sageLt, '#cfe3a6', 0.35), P2.mix(C.sage, C.mint, 0.45), P2.mix(C.sageLt, C.butter, 0.25), P2.mix(C.sage, C.ivory, 0.2)],
  autumn: ['#f7dc72', '#f3cd5e', '#f9e6a0', '#efc75a'].map((c) => P2.mix(c, C.butter, 0.45)),
}[season] ?? null);

function taper(points, r0, r1, segs = 12, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)))), geo = new THREE.TubeGeometry(curve, segs, 1, radial, false), P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) { const c = curve.getPointAt(i / segs), r = r0 + (r1 - r0) * Math.pow(i / segs, 0.9);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return geo;
}

export function dressGinkgo(g, C, { season = 'spring', seed = 41 } = {}) {
  g.userData.treeKind = 'ginkgo';
  for (const c of [...g.children]) g.remove(c);
  const r = P2.rng(seed), add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const barkC = P2.mix(C.woodDk, C.stoneDk, 0.35), bark = paperMaterial({ color: barkC }), barkDk = paperMaterial({ color: P2.shade(barkC, -0.1) });
  // the mound of earth and the trunk: a lathe flaring into the mound, round a cylinder core (the rules' trunk)
  const mound = add(new THREE.CylinderGeometry(4.2, 6.2, 0.55, 28), paperMaterial({ color: P2.mix(C.lawn2, C.woodDk, 0.4) }), false); mound.position.y = 0.2;
  const core = add(new THREE.CylinderGeometry(1.9, 2.3, 4.4, 14), bark); core.position.y = 2.2;
  mound.userData.treeBase = true;
  core.userData.treeBase = true;
  add(new THREE.LatheGeometry([[2.9, 0.3], [2.5, 0.7], [2.25, 1.6], [2.15, 2.8], [2.3, 3.6], [2.6, 4.3]].map(([x, y]) => new THREE.Vector2(x, y)), 22), bark);
  // branching: a curved, slightly wandering segment, then 2-3 children turned away from it; the ends are the twigs
  const TIPS = [], tmp = new THREE.Vector3();
  const turn = (d, ang) => { const axis = tmp.set(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).cross(d).normalize(); return d.clone().applyAxisAngle(axis, ang); };
  function grow(p, dir, len, rad, depth, droop = 0) {
    const pts = [p.clone()]; let d = dir.clone(), q = p.clone();
    for (let k = 1; k <= 3; k++) { d.add(new THREE.Vector3((r() - 0.5) * 0.35, (r() - 0.5) * 0.2 - droop, (r() - 0.5) * 0.35)).normalize(); q = q.clone().addScaledVector(d, len / 3); pts.push(q); }
    add(taper(pts, rad, rad * 0.62, depth > 1 ? 12 : 6, depth > 1 ? 8 : 5), depth > 2 ? barkDk : bark);
    { const kn = add(new THREE.SphereGeometry(rad * 1.02, 8, 6), depth > 2 ? barkDk : bark); kn.position.copy(p); const tip = add(new THREE.SphereGeometry(rad * 0.62, 7, 5), bark); tip.position.copy(q); }   // knuckles: the joints closed
    if (depth === 0 || rad < 0.09) { TIPS.push([q.x, q.y, q.z, d.clone()]); return; }
    const n = 2 + (r() < 0.45 ? 1 : 0);
    for (let i = 0; i < n; i++) { const nd = turn(d, 0.35 + r() * 0.45); if (nd.y < -0.1) nd.y = -0.1; nd.normalize(); grow(q, nd, len * (0.68 + r() * 0.12), rad * 0.62, depth - 1, droop * 0.6); }
    if (depth <= 2) TIPS.push([q.x, q.y, q.z, d.clone()]);
  }
  // the stems: many, from the top of the trunk, rising in a fan (inner ones steeper)
  const STEMS = 11;
  for (let i = 0; i < STEMS; i++) { const a = i / STEMS * Math.PI * 2 + (r() - 0.5) * 0.4, th = 0.3 + r() * 0.55, d = new THREE.Vector3(Math.cos(a) * Math.sin(th), Math.cos(th), Math.sin(a) * Math.sin(th));
    grow(new THREE.Vector3(Math.cos(a) * 1.3, 3.8 + r() * 0.6, Math.sin(a) * 1.3), d, 5.5 + r() * 2, 0.95 + r() * 0.25, 3); }
  // long low limbs, almost level, reaching far, each held up by a post
  const POSTS = [], postMat = paperMaterial({ color: P2.mix(C.woodDk, C.stoneDk, 0.6) });
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.6 + (r() - 0.5) * 0.5, d = [Math.cos(a), Math.sin(a)], L = 15 + r() * 3, y0 = 3.2 + r() * 0.6;
    const pts = [[d[0] * 1.6, y0, d[1] * 1.6], [d[0] * L * 0.3, y0 + 1.2, d[1] * L * 0.3], [d[0] * L * 0.62, y0 + 1.0, d[1] * L * 0.62], [d[0] * L * 0.85, y0 + 0.5, d[1] * L * 0.85], [d[0] * L, y0 + 0.4, d[1] * L]];
    add(taper(pts, 0.85, 0.3, 18, 8), bark); const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    for (const t of [0.4, 0.62, 0.82, 1]) { const q = cv.getPointAt(t), up = new THREE.Vector3(d[0] * 0.5 + (r() - 0.5) * 0.6, 0.85, d[1] * 0.5 + (r() - 0.5) * 0.6).normalize(); grow(q, up, 3.4 + r() * 1.6, 0.32, 2); }
    const pp = cv.getPointAt(0.72); POSTS.push([pp.x, pp.z]); const post = add(new THREE.CylinderGeometry(0.14, 0.16, pp.y, 8), postMat); post.position.set(pp.x, pp.y / 2, pp.z);
    const cap = add(new THREE.BoxGeometry(0.7, 0.12, 0.3), postMat); cap.position.set(pp.x, pp.y - 0.05, pp.z); cap.rotation.y = -a; }
  // leaves (as before): small fan leaves with stalks, in loose clusters hanging from every twig; a few fill the dome
  const leaf = []; for (let deg = 40; deg <= 140; deg += 8) { const rr = 1 - 0.16 * Math.exp(-(((deg - 90) / 5) ** 2)) + 0.03 * Math.sin(deg * 0.7), aa = deg * Math.PI / 180; leaf.push(new THREE.Vector2(Math.cos(aa) * rr * 0.62, 0.5 + Math.sin(aa) * rr * 0.62)); }
  const leafGeo = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.025, 0), new THREE.Vector2(0.025, 0.5), ...leaf, new THREE.Vector2(-0.025, 0.5), new THREE.Vector2(-0.025, 0)]));
  const leafMat = paperMaterial({ color: '#ffffff', side: THREE.DoubleSide }), clusters = [];
  for (const [x, y, z, d] of TIPS) { clusters.push([x, y, z]); clusters.push([x + d.x * 0.8 + (r() - 0.5), y - 0.9 - r() * 0.8, z + d.z * 0.8 + (r() - 0.5)]); }   // and a hanging one below
  let top = 0, spread = 0; for (const [x, y, z] of TIPS) { top = Math.max(top, y); spread = Math.max(spread, Math.hypot(x, z)); }
  for (let k = 0; k < 200; k++) { const a = r() * 6.28, u = r(), rad = spread * 0.85 * Math.sqrt(1 - u * u); clusters.push([Math.cos(a) * rad, 9 + u * (top - 9) + (r() - 0.5), Math.sin(a) * rad]); }
  const leaves = [], o = new THREE.Object3D();
  for (const [x, y, z] of clusters) { const n = 16 + Math.floor(r() * 12);
    for (let j = 0; j < n; j++) { o.position.set(x + (r() - 0.5) * 1.6, y + (r() - 0.6) * 1.0, z + (r() - 0.5) * 1.6);
      o.rotation.set(Math.PI * (0.35 + r() * 0.9), r() * 6.28, (r() - 0.5) * 1.2, 'YXZ'); o.scale.setScalar(0.42 + r() * 0.26); o.updateMatrix(); leaves.push([o.matrix.clone(), Math.floor(r() * 4)]); } }
  const crownMesh = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length); crownMesh.castShadow = true; crownMesh.receiveShadow = true; crownMesh.frustumCulled = false; crownMesh.userData.seasonal = true;
  leaves.forEach(([m], i) => crownMesh.setMatrixAt(i, m)); g.add(crownMesh);
  // autumn: a carpet of fallen leaves on the ground round the tree
  const fallen = new THREE.InstancedMesh(leafGeo, leafMat, 1600); fallen.receiveShadow = true; fallen.frustumCulled = false; fallen.userData.seasonal = true; const ft = [];
  fallen.userData.groundLitter = true;
  for (let i = 0; i < 1600; i++) { const a = r() * 6.28, rad = 3 + Math.pow(r(), 0.7) * (spread + 2); o.position.set(Math.cos(a) * rad, 0.04 + (rad < 6.2 ? 0.5 : 0), Math.sin(a) * rad); o.rotation.set(-Math.PI / 2, 0, r() * 6.28); o.scale.setScalar(0.4 + r() * 0.25); o.updateMatrix(); fallen.setMatrixAt(i, o.matrix); ft.push(Math.floor(r() * 4)); }
  g.add(fallen);
  // the world rules measure crowns from the meshes: an invisible canopy volume (never drawn or baked)
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial()); proxy.scale.set(spread, (top - 7) / 2, spread); proxy.position.y = (top + 7) / 2; proxy.visible = false; proxy.userData.dynamic = true; g.add(proxy);
  const api = {
    crown: [crownMesh], mats: [leafMat], posts: POSTS, spread, top, perches: TIPS.filter((t) => t[1] > 7).map(([x, y, z]) => [x, y + 0.05, z]),   // real twig ends (birds sit there)
    setSeason(s) { const cols = ginkgoColors(C, s), c = new THREE.Color(); crownMesh.visible = !!cols; fallen.visible = s === 'autumn';
      if (cols) { leaves.forEach(([, t], i) => crownMesh.setColorAt(i, c.set(cols[t]))); crownMesh.instanceColor.needsUpdate = true; }
      if (s === 'autumn') { ft.forEach((t, i) => fallen.setColorAt(i, c.set(cols[t]))); fallen.instanceColor.needsUpdate = true; } },
  };
  g.userData.ginkgo = api; api.setSeason(season); return api;
}
