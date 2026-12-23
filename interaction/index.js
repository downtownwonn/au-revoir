// Au revoir - interaction library (2026-11-29). One entry point for any map + any dog-library dog:
//
//   import { createInteraction } from '../interaction/index.js';
//   const ia = createInteraction({ THREE, scene, camera, canvas, pet, dog: pet.root, act, goTo, walk, rules, eco,
//                                  waterSd, rulesWaterSd, heightAt, getEnv, breedId, profile, body, onSay, onState });
//   every frame AFTER the dog's animator: ia.update(dt)     (H.onStep order: the scene's dog step first)
//   ia.onTouch = () => show the choice menu;  ia.choose('pet' | 'praise' | 'play' | 'sleep');  ia.callName();
//
// No direct steering: the dog lives by itself (brain.js); a touch makes it notice the user and look, the user offers
// something, and the dog answers by its own state and character. Every motion is the animator's (no rig / model change);
// the gaze is an additive bone overlay (look.js). Map knowledge comes only from world-rules kinds (affordances.js).
import { createLook } from './look.js';
import { createBrain } from './brain.js';
import { createAffordances } from './affordances.js';
import { createRipples } from './ripples.js';
import { createTurn } from './turn.js';
import { loadProfile, normalizeProfile } from './profile.js';
export { PRESETS, DEFAULT_NAMES, HABIT_NAMES, BREED_TRAITS, traitsFor } from './traits.js';
export { AFFORD } from './affordances.js';
export * from './profile.js';

export function createInteraction(o) {
  // body: the dog's world-rules capsule { half, r } (dogBody)
  const { THREE, scene, camera, canvas, pet, dog, rules, eco = null, isOut = null, waterSd = null, heightAt, breedId, profile = null, onSay = () => {}, onState = () => {} } = o;
  // profile: the dog's life profile (profile.js); default = the one saved for this breed / dog, else the breed's defaults
  const turn = createTurn(pet, { an: pet.animator, walk: o.walk, groundY: rules.groundY });
  const look = createLook(pet, { facing: turn.facing });
  // creatures: eco.agents() if the map's ecosystem has it, else read the sets ({ name, inst: { agents: [{ pos, state }] } })
  const agentsOf = () => (typeof eco.agents === 'function' ? eco.agents() : (eco.sets || []).flatMap((s) => (s.inst?.agents || []).map((a) => ({ kind: s.name, pos: a.pos, state: a.state }))));
  const aff = createAffordances({ rules, eco: eco && { group: eco.group, agents: () => agentsOf().filter((a) => a.pos && (!isOut || isOut(a.kind))) } });
  aff.scan();
  const ripples = waterSd ? createRipples(scene, { waterSd, heightAt }) : null;
  const brain = createBrain({ ...o, an: pet.animator, look, aff, ripples, turn, profile: profile ? normalizeProfile(profile, breedId) : loadProfile(breedId), say: (e, text = '') => onSay(e, text), onState: () => onState(brain.name) });
  const ia = { look, aff, ripples, brain, turn, an: pet.animator, onTouch: null,   // [tilt-limit] an: the dog's animator (tests, callers that wait for a tilt)
    choose: (k) => brain.choose(k), callName: () => brain.callName(), closeMenu: () => brain.closeMenu(),
    setProfile: (p) => brain.setProfile(normalizeProfile(p, breedId)),
    update(dt) { brain.update(dt); turn.update(dt); look.update(dt); },
    /** is the screen point (client px) on the dog? (ray vs its posed box; a little generous for fingers) */
    hitDog(cx, cy) {
      const r = canvas.getBoundingClientRect(), ndc = new THREE.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const sk = pet.skinned; if (!sk.geometry.boundingBox) sk.geometry.computeBoundingBox();
      const box = sk.geometry.boundingBox.clone().applyMatrix4(sk.matrixWorld); box.expandByScalar(0.35);
      return ray.ray.intersectsBox(box);
    },
  };
  // a short single-finger tap on the dog (captured first, so nothing else reads it as a tap on the ground)
  const downs = new Map();
  canvas.addEventListener('pointerdown', (e) => downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), n: downs.size + 1 }));
  canvas.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId); if (!d || d.n > 1 || downs.size) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || performance.now() - d.t > 500) return;
    if (ia.hitDog(e.clientX, e.clientY) && brain.touch()) ia.onTouch?.();
  });
  canvas.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
  return ia;
}
