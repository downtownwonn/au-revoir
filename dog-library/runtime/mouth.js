// Au revoir - dog-breed-experiment: mouth for a model generated open-mouthed (add-mouth.mjs adds 'jaw' + 'tongue').
//   const m = createMouth(skinned, { closeAngle, tongueScale, region });  m.setClosed(0..1) (manual) / m.auto() (default)
// auto: closed while sleeping or with the eyes mostly shut, open (as modelled: panting) otherwise.
// Closing = the tongue pulls back along its length toward its root inside the mouth, then the jaw rotates up to the upper lip.
// Round 3: the mouth INSIDE is dark. The Meshy mouth is an open shell (single-sided), so with the jaw closed the gaps at the
// mouth corners showed the background through the head. A second skinned mesh draws the BACK faces of the mouth region in
// near-black: whatever is seen through a gap is the dark inside of the mouth (shares the skinned attributes: moves with it).
import * as THREE from 'three';
// dog-library (2026-11-29 integration): TWO mouth-inside methods are kept exactly as each session left them; the rig picks one.
//   rig.mouth.params.cavity set   -> createMouthCavity (dog-pipeline: corgi, pom - dark back faces seen through the mouth, plugs)
//   otherwise                     -> createMouthRegion (dog-breed-experiment: jindo, border collie - dark inside mesh, corner plugs, mid blade)
// No jaw / tongue bones (milk, dachshund): available = false, nothing changes.
export function createMouth(sk, opts = {}) { return opts && opts.cavity ? createMouthCavity(sk, opts) : createMouthRegion(sk, opts); }

function createMouthRegion(sk, { closeAngle = 0.42, tongueScale = 0.25, speed = 4, region = null } = {}) {
  const jaw = sk.skeleton.bones.find((b) => b.name === 'jaw'), tongue = sk.skeleton.bones.find((b) => b.name === 'tongue');
  if (!jaw || !tongue) return { available: false, setClosed() {}, auto() {}, update() {}, get closed() { return 0; } };
  const inside = mouthInside(sk, region), plug = cornerPlugs(sk, region, arguments[1]?.plug), block = midBlock(sk, region, arguments[1]?.block);
  const X = new THREE.Vector3(1, 0, 0), sm = (t) => t * t * (3 - 2 * t);
  let target = 0, cur = 0, manual = false;
  return { available: true, inside, plug, block, get closed() { return cur; },
    setClosed(k) { target = Math.max(0, Math.min(1, k)); manual = true; }, auto() { manual = false; },
    update(dt, an) { if (!manual && an) target = an.posture === 'doze' || (an.eyeClose || 0) > 0.6 ? 1 : 0;
      cur += (target - cur) * (1 - Math.exp(-dt * speed));
      const tj = sm(Math.max(0, Math.min(1, (cur - 0.15) / 0.85))), tt = sm(Math.min(1, cur * 1.6));   // tongue in first, then the jaw
      jaw.quaternion.setFromAxisAngle(X, -closeAngle * tj);   // -X: the chin comes UP
      tongue.scale.set(1 - 0.45 * tt, 1 - 0.6 * tt, 1 - (1 - tongueScale) * tt);   // round 4: narrower / thinner too (its edges stayed on the lip line)
      if (plug) plug.group.visible = tj > 0.5 && !plug.group.userData.hideForBones; if (block) block.group.visible = tj > 0.5 && !block.group.userData.hideForBones; } };   // tongue: retracted along its length (a point-shrink tore the lips); corner plugs only with the mouth (nearly) closed
}

// back faces of the mouth region (triangles touching the jaw / tongue skin, or head skin in front of the hinge and below
// the upper lip) drawn dark; the ears / eyes are outside the box, so no other back face turns black
function mouthInside(sk, region) {
  const g = sk.geometry, bones = sk.skeleton.bones, jI = bones.findIndex((b) => b.name === 'jaw'), tI = bones.findIndex((b) => b.name === 'tongue'), hI = bones.findIndex((b) => b.name === 'head');
  const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, idx = g.index.array;
  const hz = region?.hinge?.[2] ?? -Infinity, yMax = (region?.lipY ?? Infinity) + 0.06;
  const share = (v, j) => { let s = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(v, k) === j) s += SW.getComponent(v, k); return s; };
  const inV = (v) => share(v, jI) + share(v, tI) > 0.01 || (share(v, hI) > 0.5 && P.getZ(v) > hz - 0.03 && P.getY(v) < yMax);
  const memo = new Int8Array(P.count).fill(-1), test = (v) => (memo[v] < 0 ? (memo[v] = inV(v) ? 1 : 0) : memo[v]);
  const out = []; for (let t = 0; t < idx.length; t += 3) if (test(idx[t]) || test(idx[t + 1]) || test(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!out.length) return null;
  const geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) if (g.attributes[k]) geo.setAttribute(k, g.attributes[k]);
  geo.setIndex(out); geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox;
  const m = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x140b0b, side: THREE.BackSide }));
  m.name = 'mouthInside'; m.frustumCulled = false; m.bind(sk.skeleton, sk.bindMatrix); m.bindMode = sk.bindMode;
  sk.parent.add(m); m.position.copy(sk.position); m.quaternion.copy(sk.quaternion); m.scale.copy(sk.scale);
  return { mesh: m, triangles: out.length / 3 };
}

// round 4: the mouth CORNERS. With the jaw closed a gap stays at each corner (the lower lip corner sits behind / below the
// upper one) and the teeth / gums / background showed through ("fill it black"). The INSIDE surfaces at the corners
// (teeth, gums, inner lips: recessed from the cheek outline or facing toward the mid-line) get a dark copy drawn over them
// (front faces, pulled forward a little) while the mouth is closed; when it opens they are shown as modelled.
function cornerPlugs(sk, region, o = {}) {
  if (!region?.hinge) return null;
  const { len = 0.12, back = 0.03, up = 0.06, down = 0.02, recess = 0.004, outN = 0.45, color = 0x120a0a } = o || {};
  const g = sk.geometry, P = g.attributes.position, N = g.attributes.normal, idx = g.index.array, y0 = region.lipY - down, y1 = region.lipY + up, z0 = region.hinge[2] - back, z1 = region.hinge[2] + len;
  const XM = region.xMax ?? 0.12, inBox = (v) => P.getY(v) > y0 && P.getY(v) < y1 && P.getZ(v) > z0 && P.getZ(v) < z1 && Math.abs(P.getX(v)) < XM;
  // outline half-width per (y, z) cell (all skin in the box, 5 mm cells)
  const key = (y, z) => Math.round(y / 0.005) + ',' + Math.round(z / 0.005), W = new Map();
  for (let v = 0; v < P.count; v++) if (inBox(v)) { const k = key(P.getY(v), P.getZ(v)), x = Math.abs(P.getX(v)); if (!(W.get(k) >= x)) W.set(k, x); }
  const wAt = (y, z) => { let m = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, W.get(Math.round(y / 0.005) + a + ',' + (Math.round(z / 0.005) + b)) || 0); return m; };
  const inner = new Uint8Array(P.count);
  for (let v = 0; v < P.count; v++) if (inBox(v)) { const x = P.getX(v), sx = Math.sign(x) || 1;
    inner[v] = Math.abs(x) >= wAt(P.getY(v), P.getZ(v)) - recess && N && N.getX(v) * sx > outN ? 0 : 1; }   // dark unless it is the outer cheek skin (on the outline, facing out)
  const d2 = (a, b) => (P.getX(a) - P.getX(b)) ** 2 + (P.getY(a) - P.getY(b)) ** 2 + (P.getZ(a) - P.getZ(b)) ** 2, short = (a, b, c) => Math.max(d2(a, b), d2(b, c), d2(c, a)) < 0.03 * 0.03;   // no long fur / flap triangles
  const out = []; for (let t = 0; t < idx.length; t += 3) if (inner[idx[t]] + inner[idx[t + 1]] + inner[idx[t + 2]] >= 2 && inBox(idx[t]) && inBox(idx[t + 1]) && inBox(idx[t + 2]) && short(idx[t], idx[t + 1], idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!out.length) return null;
  const geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) if (g.attributes[k]) geo.setAttribute(k, g.attributes[k]);
  geo.setIndex(out); geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox;
  const m = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.name = 'mouthCornerDark'; m.frustumCulled = false; m.bind(sk.skeleton, sk.bindMatrix); m.bindMode = sk.bindMode;
  sk.parent.add(m); m.position.copy(sk.position); m.quaternion.copy(sk.quaternion); m.scale.copy(sk.scale); m.visible = false;
  return { group: m, triangles: out.length / 3 };
}

// round 4: a line of sight through BOTH corner gaps (side view) went through the head to the background ("transparent").
// A dark blade along the mid-line of the closed mouth (narrow: half the snout width, so it never reaches the skin) stops it.
function midBlock(sk, region, o = {}) {
  if (!region?.hinge) return null; const head = sk.skeleton.bones.find((b) => b.name === 'head'); if (!head) return null;
  const { len = 0.1, back = 0.06, dy = 0.025, hy = 0.022, frac = 0.35, color = 0x120a0a } = o || {};
  const P = sk.geometry.attributes.position, y = region.lipY + dy;
  const half = (z) => { let w = 0; for (let v = 0; v < P.count; v++) if (Math.abs(P.getY(v) - y) < hy && Math.abs(P.getZ(v) - z) < 0.01) w = Math.max(w, Math.abs(P.getX(v))); return w; };
  const hp = new THREE.Vector3(); for (let b = head; b && b.isBone; b = b.parent) hp.add(b.position);
  const grp = new THREE.Group(); grp.name = 'mouthMidBlock'; const mat = new THREE.MeshBasicMaterial({ color }), geo = new THREE.SphereGeometry(1, 16, 10); let n = 0;
  for (let z = region.hinge[2] - back; z <= region.hinge[2] + len; z += 0.008) { const w = half(z); if (w < 0.01) continue;
    const m = new THREE.Mesh(geo, mat); m.scale.set(frac * w, hy, 0.012); m.position.set(0, y, z).sub(hp); grp.add(m); n++; }
  head.add(grp); grp.visible = false; return { group: grp, parts: n };
}

// ===== [dog-pipeline] cavity method (dog-pipeline/runtime/mouth.js, unchanged body) =====
// // Au revoir - dog-breed-experiment: mouth for a model generated open-mouthed (add-mouth.mjs adds 'jaw' + 'tongue').
//   const m = createMouth(skinned, { closeAngle, tongueScale });  m.setClosed(0..1) (manual) / m.auto() (default)
// auto: closed while sleeping or with the eyes mostly shut, open (as modelled: panting) otherwise.
// Closing = the tongue pulls back along its length toward its root inside the mouth, then the jaw rotates up to the upper lip.
function createMouthCavity(sk, { closeAngle = 0.42, tongueScale = 0.25, speed = 4, cavity = null, plugs = [] } = {}) {
  const jaw = sk.skeleton.bones.find((b) => b.name === 'jaw'), tongue = sk.skeleton.bones.find((b) => b.name === 'tongue');
  if (!jaw || !tongue) return { available: false, setClosed() {}, auto() {}, update() {}, get closed() { return 0; } };
  const X = new THREE.Vector3(1, 0, 0), sm = (t) => t * t * (3 - 2 * t);
  let target = 0, cur = 0, manual = false;
  // dog-pipeline: MOUTH INSIDE. The modelled mouth has no back (the tongue filled it) and small gaps at the corners: once
  // the tongue pulls in, the background / the inside of the body showed through. The material is drawn double-sided; a
  // BACK face is painted dark only when the line from the camera to it passes through the mouth (a sphere round the mouth,
  // following the head), and dropped everywhere else, so back faces elsewhere (folds when lying) stay as before.
  // cavity = [cx, cy, cz, r] in model space (rig.json mouth.params.cavity, add-mouth.mjs --cavity)
  const UM = { uMouthW: { value: new THREE.Vector3() }, uMouthRW: { value: 0 } };
  if (cavity) { const mat = sk.material, prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat), hb = jaw.parent;
    const Mc = new THREE.Matrix4().multiplyMatrices(sk.skeleton.boneInverses[sk.skeleton.bones.indexOf(hb)], sk.bindMatrix), c0 = new THREE.Vector3(cavity[0], cavity[1], cavity[2]), c1 = c0.clone().add(new THREE.Vector3(cavity[3], 0, 0)), tmp = new THREE.Vector3();
    const prevBR = sk.onBeforeRender;
    sk.onBeforeRender = function (...a) { prevBR?.apply(this, a); UM.uMouthW.value.copy(c0).applyMatrix4(Mc).applyMatrix4(hb.matrixWorld); UM.uMouthRW.value = tmp.copy(c1).applyMatrix4(Mc).applyMatrix4(hb.matrixWorld).distanceTo(UM.uMouthW.value); };
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (sh, r) => { prev?.(sh, r); Object.assign(sh.uniforms, UM);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMouthWP;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvMouthWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMouthWP; uniform vec3 uMouthW; uniform float uMouthRW;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          if (!gl_FrontFacing) { vec3 sv = vMouthWP - cameraPosition; float st = clamp(dot(uMouthW - cameraPosition, sv) / dot(sv, sv), 0.0, 1.0);
            if (length(cameraPosition + sv * st - uMouthW) > uMouthRW) discard; gl_FragColor = vec4(0.035, 0.016, 0.012, 1.0); }`); };
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '+mouthInside'; mat.needsUpdate = true; }
  // plugs = [[x, y, z, r], ...]: small dark balls on the head bone behind real GAPS in the mesh (pom: mouth corner), where
  // the inside of the body would show through; they grow only as the tongue pulls in (open + tongue out: none)
  const plugMeshes = plugs.map(([x, y, z, r, ry = r, rz = r]) => { /* [x,y,z,r] ball or [x,y,z,rx,ry,rz] ellipsoid */ const hb = jaw.parent, inv = sk.skeleton.boneInverses[sk.skeleton.bones.indexOf(hb)];
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x090403 })); m.matrixAutoUpdate = false; m.name = 'mouthPlug'; hb.add(m);
    return { m, M0: new THREE.Matrix4().multiplyMatrices(inv, sk.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(x, y, z)), r: [r, ry, rz] }; });
  const setLining = (g) => { for (const p of plugMeshes) { p.m.matrix.copy(p.M0).multiply(new THREE.Matrix4().makeScale(p.r[0] * g, p.r[1] * g, p.r[2] * g)); p.m.visible = g > 0.02; } };
  setLining(0);
  return { available: true, get closed() { return cur; },
    setClosed(k) { target = Math.max(0, Math.min(1, k)); manual = true; }, auto() { manual = false; },
    update(dt, an) { if (!manual && an) target = an.posture === 'doze' || (an.eyeClose || 0) > 0.6 ? 1 : 0;
      cur += (target - cur) * (1 - Math.exp(-dt * speed));
      const tj = sm(Math.max(0, Math.min(1, (cur - 0.15) / 0.85))), tt = sm(Math.min(1, cur * 1.6));   // tongue in first, then the jaw
      jaw.quaternion.setFromAxisAngle(X, -closeAngle * tj);   // -X: the chin comes UP
      setLining(Math.min(1, tt * 2.5) * (1 - tj * tj));
      tongue.scale.set(1 - 0.15 * tt, 1 - 0.4 * tt, 1 - (1 - tongueScale) * tt); } };   // retracted along its length toward the root (a point-shrink tore the lips)
}
