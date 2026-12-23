// Au revoir - dog-pipeline runtime: BODY REGIONS for contact (run 5). The lowest point of the whole mesh cannot tell WHICH
// part touches the ground; these regions are identified once on the rest mesh from the rig (bones, landmarks) and then
// measured on the skinned mesh each frame:
//   rump   underside of the rump (behind the hips, between the hind legs, lowest third)
//   chest  underside of the chest (sternum, between the fore legs)
//   belly  underside between the leg pairs
//   chin   underside of the jaw (head skin below the mouth line, forward half of the head)
//   muzzle the front of the nose / muzzle (sniffing)
//   pad FL/FR/BL/BR  the paw PADS: paw-bone skin facing DOWN at rest (the big central pad + the toe pads), with their
//                    rest normals; a paw counts as standing on its pads only when the pads face the floor
// measureRegions() -> { rump: { low, contact, area, at }, ..., pads: { FL: { low, normalY, area, contact, at, n } } }
import * as THREE from 'three';

const TORSO = ['hips', 'spine1', 'spine2', 'chest'];
export function buildRegions(skinned, rig) {
  const G = skinned.geometry, P = G.attributes.position, N = G.attributes.normal, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
  const names = skinned.skeleton.bones.map((b) => b.name), R = Object.fromEntries(rig.bones.map((b) => [b.name, new THREE.Vector3(...b.pos)]));
  const ground = rig.n2.ground, Lb = rig.n2.bodyLength, hl = rig.n2.headLandmarks, top = (i) => { let b = -1, w = 0; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > w) { w = SW.getComponent(i, c); b = SI.getComponent(i, c); } return names[b]; };
  const hipHalf = Math.abs(R.legBL_upper.x), foreHalf = Math.abs(R.legFL_upper.x), hipsY = R.hips.y;
  const cand = { rump: [], chest: [], belly: [], chin: [], muzzle: [] }, pads = { FL: [], FR: [], BL: [], BR: [] };
  const zF = R.legFL_upper.z, zB = R.legBL_upper.z, headLen = hl.zNose - hl.zBack, headH = hl.yTop - hl.yJaw;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = top(i);
    if (n.startsWith('tail')) continue;
    if ((n === 'hips' || n === 'spine1') && z < R.hips.z && Math.abs(x) < 0.5 * hipHalf && y < hipsY) cand.rump.push(i);   // the rump itself (sitting bones), not the haunch / thigh
    if ((n === 'chest' || n === 'spine2' || /^legF._upper$/.test(n)) && Math.abs(z - zF) < 0.09 * Lb && Math.abs(x) < 0.7 * foreHalf && y < R.chest.y) cand.chest.push(i);
    if (TORSO.includes(n) && z > zB + 0.25 * (zF - zB) && z < zF - 0.25 * (zF - zB) && Math.abs(x) < 0.6 * hipHalf) cand.belly.push(i);
    if (n === 'head' && z > hl.zBack + 0.45 * headLen && y < hl.yJaw + 0.18 * headH && Math.abs(x) < 0.25 * headLen) cand.chin.push(i);
    if (n === 'head' && z > hl.zNose - 0.1 * headLen) cand.muzzle.push(i);
    const pm = /^leg(..)_paw$/.exec(n); if (pm && N.getY(i) < -0.55 && y < ground + 0.05 * (hipsY - ground)) pads[pm[1]].push(i);
  }
  const lowest = (list, frac) => { const s = list.slice().sort((a, b) => P.getY(a) - P.getY(b)); return s.slice(0, Math.max(6, Math.floor(s.length * frac))); };
  const regions = { rump: lowest(cand.rump, 0.3), chest: lowest(cand.chest, 0.3), belly: lowest(cand.belly, 0.25), chin: lowest(cand.chin, 0.4), muzzle: cand.muzzle };
  const padN = {}; for (const k in pads) padN[k] = pads[k].map((i) => new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i)));
  return { regions, pads, padN, ground, scaleH: hipsY - ground, counts: Object.fromEntries([...Object.entries(regions), ...Object.entries(pads).map(([k, v]) => ['pad' + k, v])].map(([k, v]) => [k, v.length])) };
}

// measure on the skinned mesh (armature / model space). tol: contact tolerance (x hip height)
export function measureRegions(skinned, reg, armature, { tol = 0.03, only = null } = {}) {
  armature.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(armature.matrixWorld).invert(), m = new THREE.Matrix4().multiplyMatrices(inv, skinned.matrixWorld);
  const v = new THREE.Vector3(), T = tol * reg.scaleH, out = { pads: {} };
  const one = (list) => { let low = Infinity, near = 0; const at = new THREE.Vector3(); for (const i of list) { skinned.getVertexPosition(i, v); v.applyMatrix4(m); if (v.y < low) { low = v.y; at.copy(v); } if (v.y - reg.ground < T) near++; }
    return { low: +((low - reg.ground) / reg.scaleH).toFixed(3), contact: low - reg.ground < T, area: +(near / Math.max(1, list.length)).toFixed(2), at }; };
  for (const [k, list] of Object.entries(reg.regions)) if (!only || only.includes(k)) out[k] = one(list);
  if (!only || only.includes('pads')) {
    const bones = Object.fromEntries(skinned.skeleton.bones.map((b) => [b.name, b])), aq = armature.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const [k, list] of Object.entries(reg.pads)) { if (!list.length) continue; const r = one(list), q = aq.clone().multiply(bones[`leg${k}_paw`].getWorldQuaternion(new THREE.Quaternion()));
      const n = new THREE.Vector3(); for (const nr of reg.padN[k]) n.add(nr.clone().applyQuaternion(q)); n.normalize();
      // a paw stands on its pads only if they face the floor: normal pointing down (y < -0.7)
      out.pads[k] = { ...r, normalY: +n.y.toFixed(2), n, contact: r.contact && n.y < -0.7, facingDown: n.y < -0.7 }; } }
  return out;
}
