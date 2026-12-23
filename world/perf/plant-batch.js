// Au revoir - perfkit extension (world/, 2026-11-29): batching for LIVE plants, reusable on any map.
//
// 1) createSwayBatch: plants that move (wind sway, the dog parting them) without one draw call per part.
//    The motion stays computed exactly as before on the CPU (wind.js rotates each stem / head group); this module merges
//    every mesh under the plant roots into a few batches (material look x 12-unit cell) and, each frame, writes each moving
//    node's world motion (now x bake^-1, a 3x4 matrix) into a float texture. A copy of each material moves the vertices
//    by their node's matrix in the vertex shader, and a matching depth material moves them in the SHADOW pass too.
//      const sway = createSwayBatch(THREE, scene, { roots: [plantGroup, ...], nodes: [stemGroup, headGroup, ...] });
//      every frame (after wind.update): sway.update();
//    nodes: groups the wind rotates, parents before children (a head after its stem). Meshes under a root that belong to
//    no node (base leaves) are baked static in the same batches. The roots are detached from the scene (kept for the
//    wind / anchors / measurements, which keep working on them).
//
// 2) createToggleBatch: static meshes that only SHOW / HIDE together (seasonal tree crowns, snow pieces ...).
//    Meshes with the same key (e.g. the list of seasons they are visible in) are merged per material look x cell; each
//    batch follows its first member's .visible every frame (the season code keeps toggling the original meshes, which
//    stay in place on layer 31: never drawn, still measured).
//      const tog = createToggleBatch(THREE, scene, { meshes, keyOf: (m) => signature });   every frame: tog.update();
//
// Colours: paper pieces mostly differ only by colour (one material per colour token). Batches group by the material's
// LOOK (type, side, flat shading, emissive, maps) and read each part's colour from a small float texture that is
// refreshed from the original materials every frame - themes, seasons and weather keep recolouring the originals.
// Multi-material meshes (paper face + cut edge) are split per geometry group.
//
// Run both AFTER perfkit's bakeStatic (flag their meshes 'sway' / 'seasonal' so bakeStatic leaves them) and after
// anything that measures the plants (world rules, creature anchors, snow caps).

const TEXW = 1024;
const texAt = (id) => `ivec2(${id} % ${TEXW}, ${id} / ${TEXW})`;

// ---- colour table: one texel per original material ------------------------------------------------------------------
export function makeTints(THREE) {
  const mats = [], ids = new Map(); let data = null, tex = null; const U = { uTintTex: { value: null } };
  return { U, mats,
    idOf(m) { let i = ids.get(m); if (i === undefined) { i = mats.length; ids.set(m, i); mats.push(m); } return i; },
    build() { const rows = Math.max(1, Math.ceil(mats.length / TEXW)); data = new Float32Array(TEXW * rows * 4);
      tex = new THREE.DataTexture(data, TEXW, rows, THREE.RGBAFormat, THREE.FloatType); U.uTintTex.value = tex; this.update(true); },
    update(force) { let ch = force; for (let i = 0; i < mats.length; i++) { const c = mats[i].color, k = i * 4;
        if (data[k] !== c.r || data[k + 1] !== c.g || data[k + 2] !== c.b) { data[k] = c.r; data[k + 1] = c.g; data[k + 2] = c.b; data[k + 3] = 1; ch = true; } }
      if (ch) tex.needsUpdate = true; } };
}
// can a material be drawn as white x a colour from the table? (built-in mesh materials; glowing ones stay as they are:
// lighting.js finds and dims them in the scene)
export const tintable = (m) => !!m.color && /^Mesh(Lambert|Phong|Standard|Physical|Basic|Toon|Matcap)Material$/.test(m.type) && !(m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex());
const lookKey = (m) => [m.type, m.side, m.shadowSide, m.flatShading, m.vertexColors, m.emissive ? m.emissive.getHexString() + m.emissiveIntensity : '', m.map?.uuid, m.normalMap?.uuid,
  m.customProgramCacheKey ? m.customProgramCacheKey() : ''].join('|');

function mergeInto(THREE, list, { withNode, uv, color }) {   // list: [{ mesh, node, tint, start, count }] -> one non-indexed world-space geometry
  let n = 0; for (const { count } of list) n += count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = withNode ? new Float32Array(n) : null, T = new Float32Array(n), U = uv ? new Float32Array(n * 2) : null, C = color ? new Float32Array(n * 3) : null;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let w = 0;
  for (const { mesh, node = 0, tint, start, count: cnt } of list) {
    const g = mesh.geometry, ix = g.index, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, ca = g.attributes.color;
    const M = mesh.matrixWorld; nm.getNormalMatrix(M);
    for (let k = 0; k < cnt; k++) { const s = ix ? ix.getX(start + k) : start + k, d = w + k;
      v.fromBufferAttribute(pa, s).applyMatrix4(M); P[d * 3] = v.x; P[d * 3 + 1] = v.y; P[d * 3 + 2] = v.z;
      if (na) { v.fromBufferAttribute(na, s).applyMatrix3(nm).normalize(); N[d * 3] = v.x; N[d * 3 + 1] = v.y; N[d * 3 + 2] = v.z; }
      if (S) S[d] = node; T[d] = tint;
      if (U && ua) { U[d * 2] = ua.getX(s); U[d * 2 + 1] = ua.getY(s); }
      if (C) { if (ca) { C[d * 3] = ca.getX(s); C[d * 3 + 1] = ca.getY(s); C[d * 3 + 2] = ca.getZ(s); } else C.fill(1, d * 3, d * 3 + 3); } }
    w += cnt; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('aTint', new THREE.BufferAttribute(T, 1));
  if (S) geo.setAttribute('aSway', new THREE.BufferAttribute(S, 1)); if (U) geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}
const liveOK = (o) => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return false; const ms = Array.isArray(o.material) ? o.material : [o.material];
  return ms.every((m) => m && !m.transparent && !(m.alphaTest > 0) && m.color) && o.onBeforeRender === o.constructor.prototype.onBeforeRender && !!o.geometry.attributes.normal; };
// a mesh -> its parts, one per material (multi-material paper pieces: face + cut edge are geometry groups)
const partsOf = (m) => { const g = m.geometry, all = g.index ? g.index.count : g.attributes.position.count;
  if (!Array.isArray(m.material)) return [{ mat: m.material, start: 0, count: all }];
  return g.groups.map((gr) => ({ mat: m.material[gr.materialIndex], start: gr.start, count: Math.min(gr.count, all - gr.start) })).filter((p) => p.mat && p.count > 0); };
const cellOf = (THREE, m, cell) => { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center.clone().applyMatrix4(m.matrixWorld); return `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`; };

// ---- shaders: per-part colour (texture) and the node's 3x4 matrix (texture, node 0 = rest) ----------------------------
const SWAY_PARS = `attribute float aSway; uniform highp sampler2D uSwayTex;
mat4 swayMat(float id) { int i = int(id + 0.5) * 3; if (i == 0) return mat4(1.0);
  vec4 r0 = texelFetch(uSwayTex, ${texAt('i')}, 0), r1 = texelFetch(uSwayTex, ${texAt('(i + 1)')}, 0), r2 = texelFetch(uSwayTex, ${texAt('(i + 2)')}, 0);
  return mat4(vec4(r0.x, r1.x, r2.x, 0.0), vec4(r0.y, r1.y, r2.y, 0.0), vec4(r0.z, r1.z, r2.z, 0.0), vec4(r0.w, r1.w, r2.w, 1.0)); }
`;
// far shadows (2026-12-01, world-map): in the shadow pass only, flowers farther than d0 from a focus point (x, z) cast a
// shrinking shadow, gone at d1 (no pop: it fades out with distance). Off unless setSwayShadowFar() is called.
let FAR = null;
export function setSwayShadowFar(x, z, d0, d1) { if (FAR) FAR.value.set(x, z, d0, d1); }
function injectFar(sh) { sh.uniforms.uSwayFar = FAR;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform vec4 uSwayFar;`)
    .replace('#include <project_vertex>', `{ float fd = distance(transformed.xz, uSwayFar.xy); transformed.y *= 1.0 - smoothstep(uSwayFar.z, uSwayFar.w, fd); }
#include <project_vertex>`); }
function injectSway(sh, U, withNormal) {
  sh.uniforms.uSwayTex = U.uSwayTex;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY_PARS);
  if (withNormal && sh.vertexShader.includes('#include <beginnormal_vertex>')) {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 swayM = swayMat(aSway); objectNormal = mat3(swayM) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (swayM * vec4(transformed, 1.0)).xyz;');
  } else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (swayMat(aSway) * vec4(transformed, 1.0)).xyz;');
}
function injectTint(sh, U) {
  sh.uniforms.uTintTex = U.uTintTex;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint; uniform highp sampler2D uTintTex; varying vec3 vTint;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ int ti = int(aTint + 0.5); vTint = texelFetch(uTintTex, ${texAt('ti')}, 0).rgb; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;');
}
// one shader copy per material look: white base colour x the part's colour from the table; follows its first original's
// emissive / visibility (same look = same emissive)
export function makeLooks(THREE, tints, swayU) {
  const looks = new Map();
  const copyOf = (m) => { const key = lookKey(m); let L = looks.get(key); if (L) return L.c;
    const c = m.clone(), prev = m.onBeforeCompile, pk = m.customProgramCacheKey; c.color.set(1, 1, 1);
    c.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); injectTint(sh, tints.U); if (swayU) injectSway(sh, swayU, true); };
    c.customProgramCacheKey = () => (pk ? pk.call(m) : '') + (swayU ? '+sway' : '') + '+tint';
    looks.set(key, (L = { m, c })); return c; };
  const update = () => { for (const { m, c } of looks.values()) { if (m.emissive) { c.emissive.copy(m.emissive); c.emissiveIntensity = m.emissiveIntensity; } c.visible = m.visible; } };
  return { looks, copyOf, update, keyOf: lookKey };
}

export function createSwayBatch(THREE, scene, { roots, nodes, cell = 12, pad = 2.5 } = {}) {
  const t0 = performance.now(); FAR ||= { value: new THREE.Vector4(0, 0, 1e9, 2e9) };
  scene.updateMatrixWorld(true); for (const r of roots) r.updateMatrixWorld(true);
  // nodes: index 1.. (0 = rest). Each keeps its bake-time world matrix (inverse) and how it hangs from its parent node
  const idx = new Map(); nodes.forEach((o, i) => idx.set(o, i + 1));
  const N = nodes.map((o) => { let p = o.parent; while (p && !idx.has(p)) p = p.parent;
    const parentNode = p || null, base = o.parent.matrixWorld.clone();   // static parent world (no parent node)
    const rel = parentNode ? parentNode.matrixWorld.clone().invert().multiply(o.parent.matrixWorld) : null;   // parent node -> this node's parent
    return { o, pi: parentNode ? idx.get(parentNode) : 0, base, rel, inv: o.matrixWorld.clone().invert(), W: new THREE.Matrix4() }; });
  const rows = Math.ceil(((nodes.length + 1) * 3) / TEXW), data = new Float32Array(TEXW * rows * 4);
  const tex = new THREE.DataTexture(data, TEXW, rows, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const U = { uSwayTex: { value: tex } }, tints = makeTints(THREE), L = makeLooks(THREE, tints, U);
  // the meshes: nearest node ancestor (head before stem), grouped by material look x cell x shadow flags
  const groups = new Map(), leftLive = [];
  for (const r of roots) r.traverse((m) => { if (!m.isMesh) return;
    let vis = true; for (let q = m; q && q !== r.parent; q = q.parent) if (!q.visible) vis = false;
    if (!vis) return; if (!liveOK(m)) { leftLive.push(m); return; }
    let p = m; while (p && !idx.has(p) && p !== r) p = p.parent; const node = idx.get(p) || 0;
    const at = '|' + cellOf(THREE, m, cell) + '|' + (m.castShadow ? 1 : 0) + (m.receiveShadow ? 1 : 0);
    for (const { mat, start, count } of partsOf(m)) { const key = L.keyOf(mat) + at;
      let e = groups.get(key); if (!e) groups.set(key, (e = { mat, cast: m.castShadow, recv: m.receiveShadow, list: [] })); e.list.push({ mesh: m, node, tint: tints.idOf(mat), start, count }); } });
  tints.build();
  const depthMats = new Map();
  const depthOf = (side) => { let d = depthMats.get(side); if (d) return d; d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
    d.onBeforeCompile = (sh) => { injectSway(sh, U, false); injectFar(sh); }; d.customProgramCacheKey = () => 'sway-depth'; depthMats.set(side, d); return d; };
  const root = new THREE.Group(); root.name = 'sway-batch'; root.matrixAutoUpdate = false;
  let tris = 0;
  for (const e of groups.values()) {
    const mat = L.copyOf(e.mat), geo = mergeInto(THREE, e.list, { withNode: true, uv: !!(e.mat.map || e.mat.normalMap), color: !!e.mat.vertexColors });
    geo.boundingSphere.radius += pad;   // the parts move: keep them inside the culling sphere
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = e.cast; mesh.receiveShadow = e.recv; mesh.matrixAutoUpdate = false; mesh.name = 'sway-batch';
    if (e.cast) mesh.customDepthMaterial = depthOf(e.mat.shadowSide ?? e.mat.side);
    root.add(mesh); tris += geo.attributes.position.count / 3; }
  // detach the roots (they keep being rotated by the wind and measured; they are just not drawn); unbatchable meshes stay live
  for (const m of leftLive) scene.attach(m);
  for (const r of roots) r.parent?.remove(r);
  root.updateMatrixWorld(true); scene.add(root);
  const tmp = new THREE.Matrix4();
  function update() {
    tints.update(); L.update();
    for (let i = 0; i < N.length; i++) { const n = N[i]; n.o.updateMatrix();
      if (n.pi) n.W.multiplyMatrices(N[n.pi - 1].W, n.rel).multiply(n.o.matrix); else n.W.multiplyMatrices(n.base, n.o.matrix);
      tmp.multiplyMatrices(n.W, n.inv); const e = tmp.elements, k = (i + 1) * 12;   // rows of the 3x4 (column-major elements)
      data[k] = e[0]; data[k + 1] = e[4]; data[k + 2] = e[8]; data[k + 3] = e[12];
      data[k + 4] = e[1]; data[k + 5] = e[5]; data[k + 6] = e[9]; data[k + 7] = e[13];
      data[k + 8] = e[2]; data[k + 9] = e[6]; data[k + 10] = e[10]; data[k + 11] = e[14]; }
    tex.needsUpdate = true; }
  update();
  return { root, update, stats: { nodes: nodes.length, batches: groups.size, looks: L.looks.size, colours: tints.mats.length, tris, leftLive: leftLive.length, ms: Math.round(performance.now() - t0) }, roots };
}

export function createToggleBatch(THREE, scene, { meshes, keyOf, cell = 12 } = {}) {
  const t0 = performance.now(); scene.updateMatrixWorld(true);
  const tints = makeTints(THREE), L = makeLooks(THREE, tints, null);
  const groups = new Map(), leftLive = [];
  for (const m of meshes) { if (!liveOK(m)) { leftLive.push(m); continue; }
    const at = '|' + cellOf(THREE, m, cell) + '|' + (m.castShadow ? 1 : 0) + (m.receiveShadow ? 1 : 0);
    for (const { mat, start, count } of partsOf(m)) { const key = keyOf(m) + '|' + L.keyOf(mat) + at;
      let e = groups.get(key); if (!e) groups.set(key, (e = { mat, cast: m.castShadow, recv: m.receiveShadow, list: [] })); e.list.push({ mesh: m, tint: tints.idOf(mat), start, count }); } }
  tints.build();
  const root = new THREE.Group(); root.name = 'toggle-batch'; root.matrixAutoUpdate = false; const B = [];
  for (const e of groups.values()) {
    const geo = mergeInto(THREE, e.list, { withNode: false, uv: !!(e.mat.map || e.mat.normalMap), color: !!e.mat.vertexColors });
    const mesh = new THREE.Mesh(geo, L.copyOf(e.mat)); mesh.castShadow = e.cast; mesh.receiveShadow = e.recv; mesh.matrixAutoUpdate = false; mesh.name = 'toggle-batch';
    root.add(mesh); B.push({ mesh, src: e.list[0].mesh }); }
  for (const m of meshes) if (!leftLive.includes(m)) m.layers.set(31);   // the originals stay in place (toggled and measured by their owner) but are never drawn (no camera / shadow sees layer 31)
  root.updateMatrixWorld(true); scene.add(root);
  const update = () => { tints.update(); L.update(); for (const b of B) b.mesh.visible = b.src.visible; };
  update();
  return { root, update, stats: { batches: B.length, looks: L.looks.size, colours: tints.mats.length, sources: meshes.length - leftLive.length, leftLive: leftLive.length, ms: Math.round(performance.now() - t0) } };
}
