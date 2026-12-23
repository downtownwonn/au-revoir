// AU REVOIR - rendering by area for big maps (2026-11-30, world-map Step 17). Use on every new map, after the pieces are
// built and baked (perfkit world/perf/ still does the static bake, sway batches and quality tiers):
//   chunked(bag)          { zone: [[x, z, ...]] } -> [[zone, list]] split into 24-unit squares (one InstancedMesh each)
//   cullable(mesh, pad)   an InstancedMesh skipped out of view; bounds from its instances (+pad for sway / parting);
//                         set mesh.boundingSphere = null after moving its instances
//   splitMesh(mesh)       one huge mesh (e.g. the world's water) drawn as 32-unit squares, same geometry and material;
//                         call again when the mesh gets a new geometry
//   shadowsInView(H, far) each frame: only pieces whose shadow can fall on the ground in view cast shadows (?trim=0 off);
//                         far = [d0, d1]: swaying flowers' shadows shrink from d0 to nothing at d1 from the view's centre
//                         (smoothly, in the shadow pass only), and their batches beyond d1 are left out (?far=0 off)
//   shadowEveryOther(H)   the shadow box follows the view in 2-unit steps; the shadow map is redrawn when the box steps,
//                         else every 2nd frame (?shadow2=0 off); never more than once per frame. Give the box +1 unit of
//                         margin (createQuality shadowHalf)
import * as THREE from 'three';
import { setSwayShadowFar } from '../world/perf/plant-batch.js';

export const chunked = (bag, xi = 0, zi = 1, size = 24) => { const out = []; for (const [zone, list] of Object.entries(bag)) { const m = new Map(); for (const p of list) { const k = Math.floor(p[xi] / size) + ',' + Math.floor(p[zi] / size); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } for (const l of m.values()) out.push([zone, l]); } return out; };

export const cullable = (m, pad = 3) => { m.frustumCulled = true; m.computeBoundingSphere = function () { THREE.InstancedMesh.prototype.computeBoundingSphere.call(this); this.boundingSphere.radius += pad; }; m.boundingSphere = null; };

export function splitMesh(mesh, size = 32) {
  for (const k of mesh.userData.splitKids ?? []) mesh.remove(k); const g = mesh.geometry, idx = g.index, pos = g.attributes.position; if (!idx) return;
  mesh.updateMatrixWorld(true); const v = new THREE.Vector3(), B = new Map();
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t); v.fromBufferAttribute(pos, a).applyMatrix4(mesh.matrixWorld); const k = Math.floor(v.x / size) + ',' + Math.floor(v.z / size); let b = B.get(k); if (!b) B.set(k, (b = [])); b.push(a, idx.getX(t + 1), idx.getX(t + 2)); }
  const kids = []; for (const arr of B.values()) { const sg = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) sg.setAttribute(n, at); sg.setIndex(arr); sg.computeBoundingSphere(); sg.boundingSphere.radius += 1;
    const sm = new THREE.Mesh(sg, mesh.material); sm.renderOrder = mesh.renderOrder; sm.receiveShadow = mesh.receiveShadow; sm.castShadow = false; sm.userData.dynamic = true;
    sm.onBeforeRender = () => { if (sm.material !== mesh.material) sm.material = mesh.material; }; mesh.add(sm); kids.push(sm); }
  mesh.userData.splitKids = kids; g.setDrawRange(0, 0);
}

const Q = new URLSearchParams(location.search);
export function shadowsInView(H, far = [18, 30]) {
  const useFar = Q.get('far') !== '0', C0 = new THREE.Vector3();
  const LT = H.scene.getObjectByProperty('isDirectionalLight', true), rc = new THREE.Raycaster(), GP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), V2 = new THREE.Vector2(), P = new THREE.Vector3(), SP = new THREE.Sphere(), CAST = new WeakMap();
  let list = [], frame = 0;
  H.onStep(() => { if (Q.get('trim') === '0' || window.__subStep) return;
    if (frame++ % 90 === 0) { list = []; H.scene.traverse((o) => { if (!o.isMesh || !o.frustumCulled) return; if (!CAST.has(o)) CAST.set(o, o.castShadow); if (CAST.get(o)) list.push(o); }); }
    const cam = H.camera, sc = LT.shadow.camera; cam.updateMatrixWorld(); sc.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { rc.setFromCamera(V2.set(x, y), cam); if (!rc.ray.intersectPlane(GP, P)) rc.ray.at(200, P); P.applyMatrix4(sc.matrixWorldInverse); x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y); }
    const m = 3; x0 -= m; x1 += m; y0 -= m; y1 += m;
    rc.setFromCamera(V2.set(0, 0), cam); if (!rc.ray.intersectPlane(GP, C0)) rc.ray.at(40, C0); if (useFar) setSwayShadowFar(C0.x, C0.z, far[0], far[1]); else setSwayShadowFar(0, 0, 1e9, 2e9);
    for (const o of list) { const bs = o.isInstancedMesh ? (o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere)) : (o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere));
      if (!bs) { o.castShadow = true; continue; } SP.copy(bs).applyMatrix4(o.matrixWorld); P.copy(SP.center).applyMatrix4(sc.matrixWorldInverse); const r = SP.radius;
      o.castShadow = P.x + r > x0 && P.x - r < x1 && P.y + r > y0 && P.y - r < y1 && !(useFar && o.name === 'sway-batch' && Math.hypot(SP.center.x - C0.x, SP.center.z - C0.z) - r > far[1]); } });
}

export function shadowEveryOther(H) {
  const sm = H.renderer.shadowMap, LT = H.scene.getObjectByProperty('isDirectionalLight', true), lights = H.scene.children.filter((o) => o.isDirectionalLight);
  const prev = new THREE.Vector3(1e9, 0, 0), c = new THREE.Vector3(); let n = 0;
  sm.autoUpdate = false; sm.needsUpdate = true;
  H.onStep(() => { const cam = LT.shadow.camera, texel = (cam.right - cam.left) / LT.shadow.mapSize.x, S = Math.max(texel, Math.round(2 / texel) * texel);
    c.copy(LT.target.position); const sx = Math.round(c.x / S) * S, sz = Math.round(c.z / S) * S, dx = sx - c.x, dz = sz - c.z;   // the box steps every 2 units (texel aligned)
    for (const L of lights) { L.position.x += dx; L.position.z += dz; L.target.position.x += dx; L.target.position.z += dz; L.target.updateMatrixWorld(); }
    const stepped = sx !== prev.x || sz !== prev.z; prev.set(sx, 0, sz);
    sm.needsUpdate = stepped || window.__shadow2 === false || Q.get('shadow2') === '0' || (n++ % 2 === 0); });
}
