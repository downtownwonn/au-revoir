// Au revoir - interaction: GAZE. Turns the dog's chest / neck / head toward a target after the animator has posed them
// (the animator re-sets these bones from rest every frame, so this is an additive overlay; no rig or model change).
// Works for any breed of dog-library (bones: chest, neck, head). target: THREE.Vector3 | () => Vector3 | null.
import * as THREE from 'three';

export function createLook(pet, { maxYaw = 1.35, maxUp = 0.55, maxDown = 0.7, speed = 4, facing = null } = {}) {
  // facing(): the body's visible yaw (turn.js adds an offset on top of root.rotation.y)
  const bones = Object.fromEntries(pet.skinned.skeleton.bones.map((b) => [b.name, b]));
  const head = bones.head, chain = [[bones.chest, 0.2, 0.1], [bones.neck, 0.35, 0.4], [head, 0.45, 0.5]].filter((c) => c[0]);
  // [tilt-limit] each bone's own forward (the model's +z through its bind pose), for a nod that adds no roll
  { const sk = pet.skinned.skeleton, m = new THREE.Matrix4(), qi = new THREE.Quaternion(), pp = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const c of chain) { const i = sk.bones.indexOf(c[0]); if (i < 0) continue; m.copy(sk.boneInverses[i]); m.decompose(pp, qi, sc); c.push(new THREE.Vector3(0, 0, 1).applyQuaternion(qi).normalize()); } }
  const qb = new THREE.Quaternion(), fb = new THREE.Vector3();
  // [tilt-limit] the head's sideways lean (bank about its own nose axis) never goes past the breed's own tilt amount, whatever
  // stacks up (the tilt, the sniff scan, the gaze, the walk's sway): checked last, after every other head motion of the frame
  const LIM = pet.animator?.params?.tiltAmount ?? 0.19, hi = pet.skinned.skeleton.bones.indexOf(head), latL = new THREE.Vector3(1, 0, 0), fwdL = new THREE.Vector3(0, 0, 1);
  { const m = new THREE.Matrix4().copy(pet.skinned.skeleton.boneInverses[hi]), qi = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), qi, new THREE.Vector3()); latL.applyQuaternion(qi).normalize(); fwdL.applyQuaternion(qi).normalize(); }
  const lw = new THREE.Vector3(), fw = new THREE.Vector3(), hz = new THREE.Vector3(), vz = new THREE.Vector3(), qh = new THREE.Quaternion();
  function bankOf() { head.getWorldQuaternion(qh); lw.copy(latL).applyQuaternion(qh); fw.copy(fwdL).applyQuaternion(qh);
    hz.crossVectors(up, fw); const n = hz.length(); if (n < 0.64) return null; hz.divideScalar(n); vz.crossVectors(fw, hz);   // nose steeply up / down: no bank
    return Math.atan2(lw.dot(vz), lw.dot(hz)); }
  function limitRoll() { if (hi < 0) return; let b = bankOf(); if (b == null) return;
    if (b > Math.PI / 2) b -= Math.PI; else if (b < -Math.PI / 2) b += Math.PI;   // the lateral axis may point either way
    const d = Math.max(-LIM, Math.min(LIM, b)) - b; if (Math.abs(d) < 1e-4) return;
    head.parent.getWorldQuaternion(pq); pqi.copy(pq).invert(); head.quaternion.premultiply(pqi.clone().multiply(qa.setFromAxisAngle(fw, d)).multiply(pq)); head.updateMatrixWorld(true); }
  const root = pet.root, F = facing || (() => root.rotation.y), hp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), ax = new THREE.Vector3();
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), pqi = new THREE.Quaternion(), qa = new THREE.Quaternion();
  let target = null, w = 0, yaw = 0, pitch = 0;
  const api = {
    set(t) { target = t || null; }, get target() { return target; }, get weight() { return w; },
    headPos: (out = new THREE.Vector3()) => head.getWorldPosition(out),
    /** yaw of the target relative to the body (radians, + = to the dog's left) */
    yawTo(p) { const dx = p.x - root.position.x, dz = p.z - root.position.z; const a = Math.atan2(dx, dz) - F(); return Math.atan2(Math.sin(a), Math.cos(a)); },
    update(dt, asleep = false) {
      const t = typeof target === 'function' ? target() : target, on = t && !asleep;
      w += ((on ? 1 : 0) - w) * (1 - Math.exp(-dt * 3));
      if (on) {
        head.getWorldPosition(hp);
        const dx = t.x - hp.x, dy = t.y - hp.y, dz = t.z - hp.z, hz = Math.hypot(dx, dz);
        let wy = Math.atan2(dx, dz) - F(); wy = Math.atan2(Math.sin(wy), Math.cos(wy));
        const wp = Math.max(-maxDown, Math.min(maxUp, Math.atan2(dy, hz)));
        const k = 1 - Math.exp(-dt * speed); yaw += (Math.max(-maxYaw, Math.min(maxYaw, wy)) - yaw) * k; pitch += (wp - pitch) * k;
      }
      if (w < 1e-3) { limitRoll(); return; }   // [tilt-limit]
      f.set(Math.sin(F() + yaw), 0, Math.cos(F() + yaw)); ax.crossVectors(f, up).normalize();
      for (const [b, ky, kp, fl] of chain) {   // rotate about WORLD axes through the bone's pivot (independent of bone frames)
        b.parent.getWorldQuaternion(pq); pqi.copy(pq).invert();
        // [tilt-limit] (2026-12-13) the nod axis is horizontal and square to where THIS bone points right now (it was square to
        // the whole gaze's direction): a nod about a skewed axis rolled the neck / head sideways, a tilt on top of the tilt
        if (fl) { b.getWorldQuaternion(qb); fb.copy(fl).applyQuaternion(qb); fb.y = 0; if (fb.lengthSq() > 1e-4) ax.crossVectors(fb.normalize(), up).normalize(); }
        q.setFromAxisAngle(up, yaw * ky * w).multiply(qa.setFromAxisAngle(ax, pitch * kp * w));   // axis = forward x up: + turns the nose up
        b.quaternion.premultiply(pqi.clone().multiply(q).multiply(pq));
        b.updateMatrixWorld(true);
      }
      limitRoll();   // [tilt-limit]
    },
  };
  return api;
}
