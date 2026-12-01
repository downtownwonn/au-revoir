// Au revoir - INTERACTION ANCHORS: places on REAL world objects where something can happen (a butterfly lands on this
// flower head, a bird perches on this fence top, a ladybug walks on this leaf, later: the dog sniffs this flower, pees
// at this tree, rests by this bench). Anchors are measured on the built meshes (after the pop-up has risen), so they sit
// on the object's outer surface, never inside a bush or a crown, and they follow the object if the layout changes.
//   const A = createAnchors();  A.register('flowers', obj, { kind: 'daisy' })  ...  A.build()   (after the scene is built)
//   A.list('flowerHead')  A.nearest('perch', p)  A.byOwner(id)   anchor = { id, type, pos:[x,y,z], normal, owner, uses }
// Samplers per object kind are plain functions (SAMPLERS below): a forest / park / beach map registers its own objects
// with these kinds or adds a sampler; the creatures and (later) the dog only read anchors by type / use.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
// world-space vertices of an object (optionally only meshes passing a filter)
function worldVerts(obj, step = 1, filter = null) {
  const out = []; obj.updateMatrixWorld(true);
  obj.traverse((m) => { if (!m.isMesh || (filter && !filter(m))) return; const P = m.geometry.attributes.position; if (!P) return;
    for (let i = 0; i < P.count; i += step) out.push(V().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); });
  return out;
}
// the top edge of an object: vertices in the top `frac` of its height, spread out (farthest-point sampling, minSep apart)
export function topEdge(obj, { frac = 0.1, count = 1, minSep = 0.3, step = 1, filter = null, verts = null } = {}) {
  const vs = verts || worldVerts(obj, step, filter); if (!vs.length) return [];
  let y0 = Infinity, y1 = -Infinity; for (const v of vs) { y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const top = vs.filter((v) => v.y >= y1 - frac * (y1 - y0)); if (!top.length) return [];
  if (count === 1) { const c = top.reduce((a, v) => a.add(v), V()).divideScalar(top.length); c.y = y1; return [c]; }
  const out = [top.reduce((b, v) => (v.y > b.y ? v : b), top[0])];
  while (out.length < count) { let best = null, bd = -1; for (const v of top) { const d = Math.min(...out.map((o) => Math.hypot(o.x - v.x, o.z - v.z))); if (d > bd) { bd = d; best = v; } } if (!best || bd < minSep) break; out.push(best); }
  return out.map((v) => v.clone());
}
// upward-facing surface points from straight-down rays (a leaf you can stand on, seen from above)
const ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
export function topSurface(obj, { n = 12, inset = 0.7, minUp = 0.45, rnd = Math.random } = {}) {
  const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(V()), s = bb.getSize(V()), out = [];
  for (let k = 0; k < n * 3 && out.length < n; k++) {
    const x = c.x + (rnd() - 0.5) * s.x * inset, z = c.z + (rnd() - 0.5) * s.z * inset; ray.set(new THREE.Vector3(x, bb.max.y + 1, z), DOWN);
    const h = ray.intersectObject(obj, true)[0]; if (!h || !h.face) continue;
    const nrm = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (nrm.y < 0) nrm.negate(); if (nrm.y < minUp) continue;
    out.push({ p: h.point.clone(), n: nrm }); }
  return out;
}

// per kind: object -> anchors. `uses` = who may use the anchor (creatures now, the dog later: data only, no behaviour)
const SAMPLERS = {
  flowers: (obj, meta, rnd) => {   // one anchor per flower head: the top of each stem group (the base leaves are skipped)
    const out = [];
    for (const ch of obj.children) { const vs = worldVerts(ch); if (vs.length < 4) continue; let y0 = Infinity, y1 = -Infinity; for (const v of vs) { y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      if (y1 - y0 < 0.5) continue;   // a base leaf, not a flower
      const [h] = topEdge(ch, { frac: 0.12, verts: vs }); out.push({ type: 'flowerHead', pos: h, normal: [0, 1, 0], uses: ['butterfly.land', 'bee.visit', 'dog.sniff'], tags: { kind: meta.kind } }); }
    // a sniffing spot for the dog in front of the clump (on the ground)
    const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(V()); out.push({ type: 'groundSpot', pos: new THREE.Vector3(c.x, bb.min.y, c.z), uses: ['dog.sniff'], tags: { kind: meta.kind, radius: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 } });
    return out; },
  bush: (obj, meta, rnd) => topSurface(obj, { n: 6, inset: 0.6, rnd }).map(({ p, n }) => ({ type: 'leaf', pos: p, normal: n.toArray(), uses: ['ladybug.walk', 'butterfly.rest'] })),
  tree: (obj, meta, rnd) => {   // perches on the crown's top edge (the outside of the crossed crown cards), a trunk spot on the ground
    const vs = worldVerts(obj, 1); if (!vs.length) return []; let y0 = Infinity, y1 = -Infinity; for (const v of vs) { y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const crown = vs.filter((v) => v.y > y0 + 0.55 * (y1 - y0)), bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(V());
    const out = topEdge(null, { verts: crown, frac: 0.22, count: 6, minSep: 0.55 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'tree' } }));
    out.push({ type: 'trunkBase', pos: new THREE.Vector3(c.x, y0, c.z), uses: ['dog.pee', 'dog.sniff'] });
    return out; },
  fence: (obj) => topEdge(obj, { frac: 0.04, count: 7, minSep: 0.5 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'fence' } })),
  cottage: (obj) => topEdge(obj, { frac: 0.015, count: 7, minSep: 0.7 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'roof' } })),
  bench: (obj) => { const out = topEdge(obj, { frac: 0.06, count: 5, minSep: 0.45 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'bench' } }));
    const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(V()); out.push({ type: 'restSpot', pos: new THREE.Vector3(c.x, bb.min.y, c.z), uses: ['dog.rest'] }); return out; },
  lantern: (obj) => topEdge(obj, { frac: 0.05 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'lantern', single: true } })),
  birdhouse: (obj) => topEdge(obj, { frac: 0.05 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'birdhouse', single: true } })),
  mailbox: (obj) => topEdge(obj, { frac: 0.05 }).map((p) => ({ type: 'perch', pos: p, uses: ['bird.perch'], tags: { site: 'mailbox', single: true } })),
  stone: () => [],
};

export function createAnchors({ seed = 5 } = {}) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const objects = [], anchors = []; let built = false;
  const api = {
    objects, anchors, samplers: SAMPLERS,
    register(kind, obj, meta = {}) { if (obj) objects.push({ id: `${kind}#${objects.filter((o) => o.kind === kind).length}`, kind, obj, meta }); return obj; },
    // wrap a piece kit so every piece it builds is registered (kit.flowers(...) -> register('flowers', result))
    wrapKit(kit, kinds) { for (const k of kinds) { const f = kit[k]; if (typeof f !== 'function') continue; kit[k] = (...a) => api.register(k, f(...a), k === 'flowers' ? { kind: a[0], x: a[1], z: a[2] } : { x: a[0], z: a[1] }); } return kit; },
    build() { anchors.length = 0;
      for (const o of objects) { const fn = SAMPLERS[o.kind]; if (!fn) continue; for (const a of fn(o.obj, o.meta, rnd)) { const p = a.pos.isVector3 ? a.pos : new THREE.Vector3(...a.pos);
        anchors.push({ ...a, id: `${o.id}/${anchors.length}`, pos: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)], owner: { id: o.id, kind: o.kind }, bbox: o.bbox || (o.bbox = new THREE.Box3().setFromObject(o.obj)) }); } }
      built = true; return api; },
    list(type, filter = null) { return anchors.filter((a) => (!type || a.type === type) && (!filter || filter(a))); },
    withUse(use) { return anchors.filter((a) => a.uses?.includes(use)); },
    byOwner(id) { return anchors.filter((a) => a.owner.id === id); },
    nearest(type, p) { let b = null, bd = Infinity; for (const a of anchors) { if (a.type !== type) continue; const d = Math.hypot(a.pos[0] - p.x, a.pos[2] - p.z); if (d < bd) { bd = d; b = a; } } return b; },
    // is a ground point inside a solid object's footprint (bush / stone / flower clump / tree)? used to keep paths clear
    blocked(x, z, kinds = ['bush', 'stone', 'flowers', 'tree'], pad = 0) { return objects.some((o) => kinds.includes(o.kind) && (o.bbox ||= new THREE.Box3().setFromObject(o.obj)) && x > o.bbox.min.x - pad && x < o.bbox.max.x + pad && z > o.bbox.min.z - pad && z < o.bbox.max.z + pad && (o.kind !== 'tree' || Math.hypot(x - (o.bbox.min.x + o.bbox.max.x) / 2, z - (o.bbox.min.z + o.bbox.max.z) / 2) < 0.6)); },
    summary() { const t = {}; for (const a of anchors) t[a.type] = (t[a.type] || 0) + 1; return { objects: objects.length, anchors: anchors.length, byType: t }; },
    get built() { return built; },
  };
  return api;
}
