// Au revoir app - the slot for the owner's coat colour on the breed's existing material.
//   look = loadLook(breedId)           the owner's saved look for this dog, or null (localStorage 'au-revoir-look-<id>')
//   await applyCustomLook(pet, look)   called once right after loadDog(), before the dog is added to the scene
//   The coat colour / markings engine is app/look/coat.js (one extra shader layer on the dog material); the saved look is
//   made at first-run setup (app/look/setup-look.js). Old saves ({ coatColor } only) become { base: coatColor }.
//
// TEST ONLY (2026-12-08): ?model=meshy-poodle shows the new Meshy WhitePoodle (meshy-poodle-experiment/) in place of the
// dog, playing its own clips picked from what the app's animator is doing. Without the URL option nothing changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeFeltMaterial, feltBaseTexture } from '../dog-library/runtime/felt-adaptive.js';
import { applyCoat } from './look/coat.js';
import { normalizeLook } from './look/look.js';

const TEST_MODELS = {
  'meshy-poodle': { glb: '../meshy-poodle-experiment/whitepoodle-meshy-jrt-grounded.glb', speeds: '../meshy-poodle-experiment/whitepoodle-meshy-jrt-grounded-speeds.json' },
};

export function loadLook(breedId) {
  try { const v = localStorage.getItem('au-revoir-look-' + breedId); return v ? JSON.parse(v) : null; } catch { return null; }
}
export async function applyCustomLook(pet, look) {
  const q = new URLSearchParams(location.search), test = q.get('model');
  if (test && TEST_MODELS[test]) swapTestModel(pet, TEST_MODELS[test]);
  // the owner's coat (?coat=0 = the breed's own coat, for comparisons)
  const lk = q.get('coat') === '0' ? null : normalizeLook(look);
  if (lk && pet.breed) {
    try {
      const rig = await fetch(`../dog-library/breeds/${pet.breed.folder}/${pet.breed.files.rig}`).then((r) => r.json());
      pet.coat = applyCoat(pet, rig, lk);
    } catch (e) { console.warn('custom look: coat not applied', e); }
  }
  return pet;
}

// posture of the app's animator -> clip of the test model
const POSE_CLIP = (p) => /doze|curl/.test(p) ? 'Lie_Sleep_loop' : /lie/.test(p) ? 'Lie_loop_1' : /sit/.test(p) ? 'Sitting_loop_1' : p === 'pee' ? 'Pissing' : 'Idle_1';
// walking uses the Meshy-native walk (made for this body: the retargeted JRT walk has a longer front stride than hind, so
// one speed cannot keep all four feet still); faster gaits stay JRT. [clip, from this speed up (model units / s)]
const GAITS = [['Walking', 0], ['Trot_F_IP', 2.6], ['Run_F_IP', 5.2]];
// foot locking: [upper, lower, ankle, toe] per leg (sanitised glTF names). While a toe is on the floor and the dog walks,
// it is held where it landed; the upper / lower leg bones turn (two-bone IK) to reach it, the paw keeps its own angle.
const LEGS = [['frontUprL', 'frontLwrL', 'frontHorselinkL', 'frontToeL'], ['frontUprR', 'frontLwrR', 'frontHorselinkR', 'frontToeR'],
  ['rearUprL', 'rearLwrL', 'rearHorselinkL', 'rearToeL'], ['rearUprR', 'rearLwrR', 'rearHorselinkR', 'rearToeR']];
function footLock(model, groundY, height) {
  const V = THREE.Vector3, Qt = THREE.Quaternion;
  const legs = LEGS.map((n) => ({ b: n.map((x) => model.getObjectByName(x)), lock: null, w: 0 })).filter((l) => l.b.every(Boolean));
  const wq = (o) => o.getWorldQuaternion(new Qt()), wp = (o) => o.getWorldPosition(new V());
  const setWorldQuat = (o, q) => { const pq = wq(o.parent); o.quaternion.copy(pq.invert().multiply(q)); o.updateMatrixWorld(true); };
  const turn = (o, from, to) => { const r = new Qt().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()); setWorldQuat(o, r.multiply(wq(o))); };
  return (dt, moving) => {
    model.updateMatrixWorld(true);
    for (const L of legs) {
      const [up, lo, ank, toe] = L.b, T = wp(toe), on = moving && T.y - groundY() < 0.035 * height;
      if (on && !L.lock) L.lock = T.clone();
      if (L.lock && T.clone().sub(L.lock).setY(0).length() > 0.3 * height) L.lock = null;   // never drag a leg too far
      L.w = Math.max(0, Math.min(1, L.w + (on && L.lock ? 1 : -1) * dt / 0.08));
      if (!on && L.w === 0) L.lock = null;
      if (!L.lock || L.w === 0) continue;
      const want = T.clone().lerp(new V(L.lock.x, T.y, L.lock.z), L.w), delta = want.sub(T);
      const ankQ = wq(ank), S = wp(up), E = wp(lo), A = wp(ank), At = A.clone().add(delta);
      const a = E.distanceTo(S), b = A.distanceTo(E), st = At.clone().sub(S), d = Math.min(Math.max(st.length(), 1e-4), a + b - 1e-4);
      const u = st.clone().normalize(), bend = E.clone().sub(S); bend.addScaledVector(u, -bend.dot(u));
      if (bend.lengthSq() < 1e-10) continue; bend.normalize();
      const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)), E2 = S.clone().addScaledVector(u, x).addScaledVector(bend, h);
      turn(up, E.clone().sub(S), E2.clone().sub(S));
      const E3 = wp(lo), A3 = wp(ank); turn(lo, A3.clone().sub(E3), At.clone().sub(E3));
      setWorldQuat(ank, ankQ);
    }
  };
}

async function swapTestModel(pet, cfg) {
  const [gl, speeds] = await Promise.all([new GLTFLoader().loadAsync(cfg.glb), fetch(cfg.speeds).then((r) => r.json()).catch(() => ({}))]);
  // same standing height as the dog it replaces
  const sk = pet.skinned; sk.geometry.computeBoundingBox();
  const wantH = (sk.geometry.boundingBox.max.y - sk.geometry.boundingBox.min.y) * pet.worldScale;
  const box = new THREE.Box3().setFromObject(gl.scene), k = wantH / (box.max.y - box.min.y);
  const model = gl.scene; model.scale.setScalar(k); model.position.y = -box.min.y * k;
  // the same felt surface the library dogs get (character.js): whitened base colour, soft sculpt normals, fibre bumps, sheen
  const env = sk.material.envMap, tone = sk.material.color.r;
  const feltOf = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const src = o.material; if (!src?.map) return;
    let m = feltOf.get(src);
    if (!m) {
      const base = feltBaseTexture(src.map, { felt: '#f8f3ec', amount: 0.78 });
      m = makeFeltMaterial(src, { base, normalScale: 0.16, featureByLuminance: true, sheen: 1.0, sheenColor: '#fff6ee', fibreBump: 0.4 });
      if (env) { m.envMap = env; m.envMapIntensity = 0.32; } m.color.setScalar(tone); feltOf.set(src, m);
    }
    o.material = m;
  });
  sk.visible = false; pet.root.traverse((o) => { if (o.isMesh && o !== sk && !model.getObjectById(o.id)) o.visible = false; });
  pet.root.add(model);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gl.animations.map((c) => [c.name, c]));
  let cur = null;
  const play = (name, scale = 1) => {
    const c = clips[name]; if (!c) return;
    const a = mixer.clipAction(c); a.timeScale = scale;
    if (cur === a) return; a.reset().play(); if (cur) a.crossFadeFrom(cur, 0.3, false); cur = a;
  };
  // follow the app's animator every frame: posture -> resting clip, speed -> gait clip at a speed that matches the feet
  const an = pet.animator, up = an.update, dbg = {};
  const lockFeet = footLock(model, () => pet.root.position.y, wantH);
  an.update = (dt) => {
    const r = up(dt), v = Math.abs(r?.velocity ?? an.velocity ?? 0) * pet.worldScale;   // world units / s, as the app moves the dog
    if (v > 0.15) {
      let g = GAITS[0]; for (const x of GAITS) if (v / k >= x[1]) g = x;
      const foot = (speeds[g[0]] || 1) * k; play(g[0], Math.min(2.5, Math.max(0.3, v / foot)));
      dbg.v = v; dbg.clip = g[0]; dbg.foot = foot; dbg.ts = cur?.timeScale;
    } else { play(POSE_CLIP(an.posture || 'stand')); dbg.v = v; dbg.clip = cur?.getClip().name; }
    mixer.update(dt); lockFeet(dt, v > 0.15); return r;
  };
  window.__testModel = { model, mixer, clips: Object.keys(clips), dbg, k, pet };
}
