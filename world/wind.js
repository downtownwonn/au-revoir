import * as THREE from 'three';
// Au revoir - gentle wind for chosen plants (garden-light-experiment).
// Each plant part is a group whose origin is its own base (a flower's stem foot, a reed blade's foot): the wind only
// ROTATES that group a few degrees, so the base stays planted and the tip moves. A flower head gets a little extra,
// delayed tilt so the stem reads as bending, not as a stiff stick.
// "Now and then, each to its own beat": a slow gust envelope travels across the garden (calm stretches, then a
// breath of wind), and every stem has its own frequency and phase, so neighbours never swing in step.
//   const W = createWind(); W.add(group, { kind: 'flower' | 'reed', x, z }); W.update(t, dt); W.enabled = false
// Turning the wind off eases every stem back to its exact rest pose (it is never left half-tilted).

const TAU = Math.PI * 2;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function createWind({ strength = 1 } = {}) {
  const stems = [];   // { obj, head, rest: {x, z}, headRest, f, ph, dir, amp, x, z, kind }
  const W = { enabled: true, strength, level: 1, stems, gust: 0 };

  /** a plant: its parts are rotated about their own origin (the base) */
  W.add = (part, { kind = 'flower', x = 0, z = 0, head = null, amp = 1 } = {}) => {
    const i = stems.length, s = 1 + i * 0.37;
    stems.push({ obj: part, head, rest: { x: part.rotation.x, z: part.rotation.z }, headRest: head ? { x: head.rotation.x, z: head.rotation.z } : null,
      f: 0.55 + hash(s) * 0.6,                    // 0.55 .. 1.15 Hz: each stem its own beat
      ph: hash(s + 9) * TAU, dir: hash(s + 3) * TAU, amp: amp * (0.75 + hash(s + 5) * 0.5), x, z, kind });
  };

  // two layers of wind (feedback round 3: "the strongest sway now = when a strong gust blows"):
  //  breeze : the usual soft breath that drifts across the garden, ~35 % of the time near still
  //  strong : a rare strong gust (강풍) that sweeps across the garden for a few seconds: only then the sway reaches
  //           round-2's full strength (flowers ~10 deg). The breeze alone stays gentle (flowers ~1.5 .. 4 deg).
  const breezeAt = (t, x, z) => {
    const g = 0.5 + 0.5 * Math.sin(t * 0.21 + x * 0.09 - z * 0.05) * Math.sin(t * 0.13 + 1.7 + z * 0.07);
    return Math.pow(Math.max(0, (g - 0.35) / 0.65), 1.6);
  };
  const strongAt = (t, x, z) => {
    if (W.forceStrong != null) return W.forceStrong;   // test hook: 1 = a strong gust now, 0 = never, null = natural
    const tt = t - x * 0.12 + z * 0.05;      // the gust front crosses the garden (left -> right) in ~4 s
    const g = 0.5 + 0.5 * Math.sin(tt * 0.16 + 0.4) * Math.sin(tt * 0.105 + 2.3);
    return Math.pow(Math.max(0, (g - 0.8) / 0.2), 1.5);   // rare: see README for how often
  };
  W.forceStrong = null;
  W.breezeAt = breezeAt; W.strongAt = strongAt;

  // ---- the dog pushing through (world rules: 'soft' ground) ----------------------------------------------------------
  // A stem within reach of the dog's body leans away from it (its foot stays put), held while the dog is there; after
  // the dog has gone it waits 1.2 s and rises over ~0.8 s: upright again about 2 s later. Works on top of the wind.
  const PUSH = { reach: 0.45, max: 0.5, hold: 1.2, rise: 0.8, inTau: 0.08 };   // lean in fast; hold 1.2 s, stand up over 0.8 s = upright 2 s after
  let pusher = null;   // () => { x, z, yaw, half, r } the dog's capsule, or null
  W.setPusher = (fn) => { pusher = fn; };
  const up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion();
  const prep = (S) => {   // the stem's foot in the world and its parent's world rotation (axes are given in parent space)
    S.obj.updateWorldMatrix(true, false); const w = new THREE.Vector3(); S.obj.getWorldPosition(w); S.wx = w.x; S.wz = w.z;
    S.obj.parent.getWorldQuaternion(wq); S.pInv = wq.clone().invert(); S.push = 0; S.pTarget = 0; S.touch = -1e9; S.px = 0; S.pz = 0; };
  function pushStep(S, t, dt, D) {
    if (S.pInv === undefined) prep(S);
    if (D) {
      // nearest point on the dog's spine to the stem's foot
      const fx = Math.sin(D.yaw), fz = Math.cos(D.yaw), rx = S.wx - D.x, rz = S.wz - D.z, u = Math.max(-D.half, Math.min(D.half, rx * fx + rz * fz));
      let awx = rx - fx * u, awz = rz - fz * u; const d = Math.hypot(awx, awz), R = D.r + PUSH.reach;
      if (d < R) {
        if (d < 1e-3) { awx = fz; awz = -fx; } else { awx /= d; awz /= d; }   // right on the spine: to the dog's side
        S.px = awx; S.pz = awz; S.pTarget = PUSH.max * Math.min(1, (R - d) / (PUSH.reach + 0.25)); S.touch = t;
      }
    }
    const since = t - S.touch;
    if (since <= 0) { S.peak = 0; S.push += (S.pTarget - S.push) * (1 - Math.exp(-dt / PUSH.inTau)); }   // being pushed: lean toward the target
    else if (since <= PUSH.hold) { S.peak = Math.max(S.peak || 0, S.push); }                     // the dog has passed: stay down
    else { const k = Math.min(1, (since - PUSH.hold) / PUSH.rise), e = k * k * (3 - 2 * k);    // then stand up, done at hold + rise
      S.push = (S.peak ?? S.push) * (1 - e); if (k >= 1) { S.push = 0; S.peak = 0; S.pTarget = 0; } }
    if (S.push > 0) { ax.set(S.pz, 0, -S.px).applyQuaternion(S.pInv); pq.setFromAxisAngle(ax.normalize(), S.push); S.obj.quaternion.premultiply(pq); }
  }

  W.update = (t, dt) => {
    const D = pusher ? pusher() : null;
    W.time = t;
    // fade the whole effect in / out over 0.6 s (eased) so switching never snaps; off ends EXACTLY at rest
    W.level = Math.min(1, Math.max(0, W.level + (W.enabled ? 1 : -1) * dt / 0.6));
    const L = W.level * W.level * (3 - 2 * W.level) * W.strength;
    W.gust = breezeAt(t, 0, 0); W.strong = strongAt(t, 0, 0);
    for (const S of stems) {
      const g = breezeAt(t, S.x, S.z), st = strongAt(t, S.x, S.z), reed = S.kind === 'reed';
      // breeze: flowers ~1 .. 5 deg, reeds ~1 .. 4 deg; a strong gust brings them up to round-2's strongest (~11 deg)
      const amp = (reed ? 0.02 + 0.03 * g + 0.05 * st : 0.02 + 0.035 * g + 0.06 * st);
      const a = L * S.amp * amp * (Math.sin(TAU * S.f * t + S.ph) + 0.25 * Math.sin(TAU * S.f * 2.3 * t + S.ph * 1.7));
      const lean = L * S.amp * (0.015 * g + 0.035 * st);   // gusts also lean everything downwind
      S.obj.rotation.x = S.rest.x + Math.cos(S.dir) * a + lean * 0.6;
      S.obj.rotation.z = S.rest.z + Math.sin(S.dir) * a + lean * 0.3;
      S.obj.rotation.y = S.restY ?? (S.restY = S.obj.rotation.y);   // keep y: the push below writes the whole rotation
      pushStep(S, t, dt, D);
      if (S.head) {   // the head follows a beat later: the stem bends
        const b = L * S.amp * amp * 0.9 * Math.sin(TAU * S.f * t + S.ph - 0.9);
        S.head.rotation.x = S.headRest.x + Math.cos(S.dir) * b; S.head.rotation.z = S.headRest.z + Math.sin(S.dir) * b;
      }
    }
  };
  /** max tilt from rest right now, radians (for checks) */
  /** the largest push (radians) and how many stems are being pushed (checks) */
  W.pushStats = () => { let m = 0, n = 0; for (const S of stems) if (S.push > 0.01) { n++; m = Math.max(m, S.push); } return { max: m, n }; };
  W.maxTilt = () => stems.reduce((m, S) => Math.max(m, Math.abs(S.obj.rotation.x - S.rest.x), Math.abs(S.obj.rotation.z - S.rest.z)), 0);
  return W;
}
