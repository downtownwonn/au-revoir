// Au revoir - dog-pipeline runtime: one call turns a rigged GLB + its rig report + its character profile into a living
// dog (material, eyelids, body details, animator), with nothing tied to Milk:
//   const dog = createCharacter({ gltf, rig, profile, env })  ->  { root, skinned, animator, eyes, details, worldScale }
// The garden places root (a Group: x/z position, heading) and scales it by worldScale, then calls dog.update(dt).
// dog-library (2026-11-29 integration): base = dog-breed-experiment/runtime, plus the dog-pipeline/runtime-only parts
// (clearEyeFur, fillEye / eyeColor, soleFur). The legacy eye detector is a copy in ./legacy/ (was ../../newmodel-pipeline/anim/).
import * as THREE from 'three';
import { makeFeltMaterial, feltBaseTexture } from './felt-adaptive.js';
import { createEyes } from './eyes.js';
import { createEyes as legacyEyes } from './legacy/eyes-v2.js';   // v1.0 detector (fallback)
import { createDetails } from './details.js';
import { createAnimator } from './animator-generic.js';
import { createMouth } from './mouth.js';

// world size: the real standing height (floor to head top) in metres -> garden units. Milk (v1.0) = 3.6 units at 150 %.
// A dog without a known height keeps v1.0's 3.6 units (the profile flags it as "default").
export const MILK_HEIGHT_M = 0.40;   // ASSUMPTION (not measured): Milk's standing height; replace with the real value
export const GARDEN_UNITS_PER_METRE = 3.6 / MILK_HEIGHT_M;

export function createCharacter({ gltf, rig, profile, env = null, seed = 1, standHeight = 3.6, animOpts = {} }) {
  let sk = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh && (!sk || o.geometry.attributes.position.count > sk.geometry.attributes.position.count)) sk = o; });
  const pr = profile.processing, ap = profile.appearance;
  const fw = pr.feltWhitening.value;
  const base = fw.amount > 0 ? feltBaseTexture(sk.material.map, { felt: fw.felt, amount: fw.amount }) : sk.material.map;   // coloured coats keep their own colour
  // sheen: v1.0's near-white velvet sheen greys a dark coat; dark / coloured coats get a weaker sheen in their own colour
  const fur = ap.fur?.value, tone = fur?.tone ?? 'white', sheenColor = tone === 'white' || !fur ? '#fff6ee' : '#' + new THREE.Color(fur.color).multiplyScalar(1.6).getHexString();
  const sheen = tone === 'white' ? 1.0 : tone === 'light' ? 0.6 : 0.3;
  // run 5: on a dark coat the felt fibre bump (0.4) catches the warm garden key light as thin bright strokes that read as
  // ORANGE lines on dark brown fur (found by switching the garden's material parts one by one); dark / black coats use
  // a weak bump. The texture (tan markings, brows) is untouched.
  const fibreBump = pr.fibreBump?.value ?? (tone === 'dark' || tone === 'black' ? 0.12 : 0.4);   // breed-experiment: profile override
  const mat = makeFeltMaterial(sk.material, { base, normalScale: 0.16, featureByLuminance: pr.featureByLuminance.value, sheen, sheenColor, fibreBump });
  if (env) { mat.envMap = env; mat.envMapIntensity = 0.32; }
  mat.color.setScalar(pr.gardenTone.value);
  sk.material = mat; sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false;
  // eyes: a character with VERIFIED eyes (profile.appearance.eyesVerified, checked by eye) uses them directly; else the v4
  // detector runs and falls back to the verified eyes per side when its confidence is low
  const ev = ap.eyesVerified?.value, useVerified = ev?.length && !animOpts.detectEyes;
  let eyeOpts = useVerified ? { manual: ev, manualSource: 'verified (' + (ap.eyesVerified.source || 'character data') + ')' } : { verified: ev || null };
  // no verified eyes and the v4 detector would fail (both sides) on a light face: fall back to the v1.0 detector (eyes-v2,
  // dark texels on a light head: it worked on Milk), run on a throw-away copy; its centres then drive the v4 lids
  const probeOf = () => { const pm = new THREE.SkinnedMesh(sk.geometry.clone(), sk.material.clone()); pm.bind(sk.skeleton, sk.bindMatrix); return pm; };
  let v4fails = false; if (!useVerified) { const pm = probeOf(), t4 = createEyes(pm, pm.material, rig, eyeOpts); v4fails = !(t4.info.eyes || []).length; pm.geometry.dispose(); }
  if (!useVerified && v4fails && tone !== 'dark' && tone !== 'black') {
    const probe = probeOf();
    const hl = rig.n2.headLandmarks, hlen = hl.zNose - hl.zBack, test = legacyEyes(probe, probe.material, rig), list = (test.info?.eyes || []).filter((e) => e.r > 0 && e.r < 0.09 * hlen);   // only eye-sized results
    if (list.length) eyeOpts = { manual: list.map((e) => ({ side: e.side, centre: e.centre, r: e.r })), manualSource: 'legacy detector (eyes v1.0) - check by eye', detectedV4: null };
    probe.geometry.dispose(); }
  // [dog-pipeline] clearEyeFur (character data): fur shards of the mesh hanging IN FRONT of an eye opening are pushed back behind the eye
  // surface (only vertices inside the opening and clearly in front of it; the fur round the eye stays)
  if (ap.clearEyeFur?.value && eyeOpts.manual?.length) clearEyeFur(sk, eyeOpts.manual);
  const eyes = createEyes(sk, mat, rig, { ...eyeOpts, fillEye: !!ap.fillEye?.value, eyeColor: ap.eyeColor?.value });   // [dog-pipeline] fillEye: repaint fur texels inside the eye opening
  // [dog-pipeline] soleFur (character data, pom): the texture paints the whole sole dark -> repaint dark sole texels in the coat colour, pads on top
  const soleFur = ap.soleFur?.value ? (ap.fur?.value?.color || '#e8d2b8') : null;
  const details = createDetails(sk, mat, rig, { belly: { color: ap.bellySkin.value }, pads: { color: ap.padColor.value, soleFur } });
  const animator = createAnimator(sk, rig, { seed, eyes, profile, ...animOpts });   // animOpts: bodyPresetName / bodyPreset (lab)
  // breed-experiment: jaw / tongue (add-mouth.mjs) - closes in sleep, or on demand (mouth.setClosed)
  const mouth = createMouth(sk, { ...(rig.mouth?.params || {}), region: rig.mouth });
  if (mouth.available) { const up = animator.update; animator.update = (dt) => { const r = up(dt); mouth.update(dt, animator); return r; }; animator.mouth = mouth; }
  // size in the garden: real height if known, else v1.0's 3.6 units
  sk.geometry.computeBoundingBox(); const bb = sk.geometry.boundingBox, hModel = bb.max.y - bb.min.y;
  const hm = profile.world?.heightMeters?.value, worldH = hm ? hm * GARDEN_UNITS_PER_METRE : standHeight;
  const worldScale = worldH / hModel;
  const root = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(worldScale); root.add(body);
  gltf.scene.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); body.add(gltf.scene);
  return { root, skinned: sk, animator, eyes, details, mouth, worldScale, update: (dt) => animator.update(dt) };
}

// [dog-pipeline] push mesh pieces that cover an eye opening behind the eye surface (bind pose; skinning follows)
export function clearEyeFur(sk, eyeList, { inner = 0.95, lift = 0.12 } = {}) {
  const P = sk.geometry.attributes.position, N = sk.geometry.attributes.normal, p = new THREE.Vector3(), out = [];
  for (const e of eyeList) { const c = new THREE.Vector3(...e.centre), r = e.r, n = new THREE.Vector3(); let k = 0;
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); if (p.distanceTo(c) < 1.8 * r) { n.x += N.getX(i); n.y += N.getY(i); n.z += N.getZ(i); k++; } }
    if (!k) continue; n.normalize(); let surf = 0;   /* the centre is a surface point (raycast); denser meshes may raise it */ for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const h = p.clone().sub(c).dot(n), lat = p.clone().sub(c).addScaledVector(n, -h).length(); if (lat < 0.5 * r && h < 0.6 * r) surf = Math.max(surf, h); }
    let moved = 0; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const d = p.clone().sub(c), h = d.dot(n), lat = d.clone().addScaledVector(n, -h).length();
      if (lat < inner * r && h > surf + lift * r && h < surf + 2.5 * r) { p.addScaledVector(n, -(h - surf) - 0.08 * r); P.setXYZ(i, p.x, p.y, p.z); moved++; } }
    out.push({ side: e.side, moved }); }
  P.needsUpdate = true; sk.geometry.computeBoundingSphere(); return out;
}
