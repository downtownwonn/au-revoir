// Au revoir - static batching for paper maps (perfkit, Performance v1.0; origin: performance-experiment/opt).
//
// bakeStatic(scene, opts) merges every STATIC mesh (the paper pieces, the terrain sheets, the printed ground) into
//   1. VISUAL batches: one mesh per (material, receiveShadow, world cell). Same materials, same normals, same
//      vertices in world space -> the picture is the same; draw calls drop from one per piece-and-material to one per
//      material per cell, and whole cells outside the view are culled.
//   2. SHADOW proxies: position-only, one mesh per (shadow side, larger cell), on layer 1, which only the key light's
//      shadow camera sees. The shadow pass draws a few dozen proxies instead of every piece.
// What is NOT merged (stays a separate, live object): anything marked userData.dynamic (future swaying flowers, things
// the dog pushes), skinned / instanced meshes, transparent materials (they need per-object sorting), renderOrder != 0,
// invisible meshes, and everything under opts.exclude (the dog, the creatures).
// The source meshes are detached, not destroyed: batch.restore() puts them back (e.g. to replay a pop-up with the
// individual pieces, then bakeStatic() again when it has settled). Interaction anchors are measured BEFORE baking,
// so they keep their positions (they are plain points, not mesh references).
import * as THREE from 'three';
import { makeTints, makeLooks, tintable } from './plant-batch.js';

export const SHADOW_LAYER = 1;

// Zero-length vertex normals (an ExtrudeGeometry outline with a repeated point gives its bevel a few) become NaN in the
// shader's normalize(): single black pixels that flicker as the view moves (the cottage roof's shingle strip had 72).
// fixZeroNormals(root) gives each such vertex its triangle's face normal, in place (shared geometries once). Returns
// the number of normals fixed. bakeStatic() runs it on everything it merges.
export function fixZeroNormals(root) {
  const seen = new Set(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(); let fixed = 0;
  root.traverse((o) => {
    const g = o.isMesh && o.geometry; if (!g || seen.has(g)) return; seen.add(g);
    const n = g.attributes.normal, p = g.attributes.position; if (!n?.array || !p?.array) return;
    const ix = g.index, T = (ix ? ix.count : p.count) / 3; let changed = false;
    for (let t = 0; t < T; t++) {
      const i0 = ix ? ix.getX(t * 3) : t * 3, i1 = ix ? ix.getX(t * 3 + 1) : t * 3 + 1, i2 = ix ? ix.getX(t * 3 + 2) : t * 3 + 2;
      let face = null;
      for (const i of [i0, i1, i2]) {
        const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
        if (l > 1e-4 && Number.isFinite(l)) continue;
        if (!face) { a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2); face = f.subVectors(c, b).cross(a.sub(b)); if (face.lengthSq() < 1e-20) face.set(0, 1, 0); face.normalize(); }
        n.setXYZ(i, face.x, face.y, face.z); fixed++; changed = true;
      }
    }
    if (changed) n.needsUpdate = true;
  });
  return fixed;
}

//   shadowCaps: an extruded card (ExtrudeGeometry: group 0 = the two faces, group 1 = the edge wall + bevel, ~3/4 of
//   its triangles) casts with its two faces only. The wall of a 0.06-thick sheet adds a sliver far narrower than the soft
//   penumbra (min 0.02, up to 1.2 units), so the shadow reads the same and the shadow pass draws ~1/4 of the triangles.
//   isDynamic(o): extra per-object test (return true = keep it live, do not merge). The default also honours
//   userData.dynamic / .sway / .seasonal / .interactive anywhere up the parent chain (see perfkit/README.md).
const LIVE_FLAGS = ['dynamic', 'sway', 'seasonal', 'interactive'];
//   tint: [world] pieces that differ only by colour share one batch (white material x each part's colour from a small
//   texture, refreshed every frame from the original materials: themes / seasons / weather keep recolouring those).
//   Call batch.update() every frame. Glowing (emissive) and custom-shader materials keep their own batches.
export function bakeStatic(scene, { exclude = [], cell = 12, shadowCell = 24, light = null, shadowCaps = true, isDynamic = null, tint = false } = {}) {
  const t0 = performance.now();
  const skip = new Set(); for (const e of exclude) e?.traverse((o) => skip.add(o));
  scene.updateMatrixWorld(true);
  const sources = [];
  scene.traverse((o) => {
    if (!o.isMesh || skip.has(o) || o.isSkinnedMesh || o.isInstancedMesh || o.isPoints || o.isLine) return;
    for (let q = o; q; q = q.parent) { if (!q.visible || LIVE_FLAGS.some((k) => q.userData[k])) return; }
    if (isDynamic && isDynamic(o)) return;
    if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;   // per-frame hooks (wind shaders etc.) need the live object
    if (o.renderOrder !== 0 || o.morphTargetInfluences) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m.transparent || m.alphaTest > 0 || m.alphaHash)) return;
    if (!o.geometry.attributes.position || !o.geometry.attributes.normal) return;
    sources.push(o);
  });

  let normalsFixed = 0; for (const o of sources) normalsFixed += fixZeroNormals(o);
  const tints = tint ? makeTints(THREE) : null, looks = tint ? makeLooks(THREE, tints, null) : null;
  const vis = new Map(), shd = new Map();   // key -> { tris: [[mesh, start, count, indexed]], n }
  const nm = new THREE.Matrix3(), c = new THREE.Vector3();
  const add = (map, key, base, piece) => { let e = map.get(key); if (!e) map.set(key, (e = { ...base, parts: [], n: 0 })); e.parts.push(piece); e.n += piece.count; };
  for (const o of sources) {
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const ck = `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`, sk = `${Math.floor(c.x / shadowCell)},${Math.floor(c.z / shadowCell)}`;
    const total = g.index ? g.index.count : g.attributes.position.count;
    const groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const gr of groups) {
      const m = Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material; if (!m || m.visible === false) continue;
      const count = Math.min(gr.count, total - gr.start); if (count <= 0) continue;
      const piece = { o, start: gr.start, count }, tt = tints && tintable(m);
      add(vis, `${tt ? looks.keyOf(m) : m.uuid}|${o.receiveShadow ? 1 : 0}|${ck}`, { mat: m, recv: o.receiveShadow, tt }, tt ? { ...piece, tint: tints.idOf(m) } : piece);
      const wall = shadowCaps && g.type === 'ExtrudeGeometry' && g.groups.length === 2 && gr.materialIndex === 1;
      if (o.castShadow && !wall) { const side = m.shadowSide ?? ({ [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide })[m.side]; add(shd, `${side}|${sk}`, { side }, piece); }
    }
  }

  const needUv = (m) => !!(m.map || m.normalMap || m.bumpMap || m.emissiveMap || m.alphaMap || m.aoMap || m.lightMap || m.specularMap);
  function build(entry, { normal, uv, color, tint }) {
    const T = tint ? new Float32Array(entry.n) : null, P = new Float32Array(entry.n * 3), N = normal ? new Float32Array(entry.n * 3) : null, U = uv ? new Float32Array(entry.n * 2) : null, C = color ? new Float32Array(entry.n * 3) : null;
    const v = new THREE.Vector3(); let w = 0;
    for (const { o, start, count, tint: ti } of entry.parts) {
      const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, ca = g.attributes.color, ix = g.index;
      const M = o.matrixWorld, flip = M.determinant() < 0; nm.getNormalMatrix(M);
      for (let t = 0; t < count; t += 3) for (let k = 0; k < 3; k++) {
        const kk = flip && k ? 3 - k : k, src = ix ? ix.getX(start + t + kk) : start + t + kk, d = w + t + k;
        v.fromBufferAttribute(pa, src).applyMatrix4(M); P[d * 3] = v.x; P[d * 3 + 1] = v.y; P[d * 3 + 2] = v.z;
        if (T) T[d] = ti;
        if (N) { v.fromBufferAttribute(na, src).applyMatrix3(nm).normalize(); N[d * 3] = v.x; N[d * 3 + 1] = v.y; N[d * 3 + 2] = v.z; }
        if (U) { if (ua) { U[d * 2] = ua.getX(src); U[d * 2 + 1] = ua.getY(src); } }
        if (C) { if (ca) { C[d * 3] = ca.getX(src); C[d * 3 + 1] = ca.getY(src); C[d * 3 + 2] = ca.getZ(src); } else C.fill(1, d * 3, d * 3 + 3); }
      }
      w += count;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    if (T) geo.setAttribute('aTint', new THREE.BufferAttribute(T, 1));
    if (N) geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (U) geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
  }

  const root = new THREE.Group(); root.name = 'static-batch'; root.matrixAutoUpdate = false;
  let bytes = 0; tints?.build();
  for (const e of vis.values()) {
    const geo = build(e, { normal: true, uv: needUv(e.mat), color: !!e.mat.vertexColors, tint: e.tt });
    const mesh = new THREE.Mesh(geo, e.tt ? looks.copyOf(e.mat) : e.mat); mesh.castShadow = false; mesh.receiveShadow = e.recv; mesh.matrixAutoUpdate = false; mesh.name = 'batch';
    root.add(mesh); bytes += Object.values(geo.attributes).reduce((s, a) => s + a.array.byteLength, 0);
  }
  const shadowMats = {};
  for (const e of shd.values()) {
    const m = shadowMats[e.side] ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: e.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide, shadowSide: e.side });
    const geo = build(e, {}), mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.layers.set(SHADOW_LAYER); mesh.matrixAutoUpdate = false; mesh.name = 'shadow-proxy';
    root.add(mesh); bytes += geo.attributes.position.array.byteLength;
  }
  root.updateMatrixWorld(true);

  // detach the sources (kept for restore), prune emptied groups, freeze what stays
  const detached = [];
  for (const o of sources) { detached.push([o, o.parent]); o.parent.remove(o); }
  const pruned = [];
  const prune = (o) => { for (const ch of [...o.children]) prune(ch); if (o !== scene && !o.isMesh && !o.isLight && !o.isCamera && o.children.length === 0 && o.parent && o.type !== 'Object3D' && !skip.has(o)) { pruned.push([o, o.parent]); o.parent.remove(o); } };
  for (const ch of [...scene.children]) if (!skip.has(ch)) prune(ch);
  scene.add(root);
  if (light) light.shadow.camera.layers.enable(SHADOW_LAYER);

  const stats = { normalsFixed, sources: sources.length, visualBatches: vis.size, colours: tints ? tints.mats.length : 0, shadowProxies: shd.size, mb: +(bytes / 1048576).toFixed(1), ms: Math.round(performance.now() - t0) };
  return {
    root, stats, sources,
    /** tint: every frame (copies the original materials' colours, emissive and visibility) */
    update() { if (tints) { tints.update(); looks.update(); } },
    /** put the individual pieces back (a pop-up replay, editing); bake again afterwards */
    restore() { scene.remove(root); for (const [o, p] of pruned.reverse()) p.add(o); for (const [o, p] of detached) p.add(o); root.traverse((m) => m.isMesh && m.geometry.dispose()); },
  };
}
