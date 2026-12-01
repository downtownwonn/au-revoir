// Au revoir - interaction: GAZE. Turns the dog's chest / neck / head toward a target after the animator has posed them
// (the animator re-sets these bones from rest every frame, so this is an additive overlay; no rig or model change).
// Works for any breed of dog-library (bones: chest, neck, head). target: THREE.Vector3 | () => Vector3 | null.
import * as THREE from 'three';

export function createLook(pet, { maxYaw = 1.35, maxUp = 0.55, maxDown = 0.7, speed = 4, facing = null } = {}) {
  // facing(): the body's visible yaw (turn.js adds an offset on top of root.rotation.y)
  const bones = Object.fromEntries(pet.skinned.skeleton.bones.map((b) => [b.name, b]));
  const head = bones.head, chain = [[bones.chest, 0.2, 0.1], [bones.neck, 0.35, 0.4], [head, 0.45, 0.5]].filter((c) => c[0]);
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
      if (w < 1e-3) return;
      f.set(Math.sin(F() + yaw), 0, Math.cos(F() + yaw)); ax.crossVectors(f, up).normalize();
      for (const [b, ky, kp] of chain) {   // rotate about WORLD axes through the bone's pivot (independent of bone frames)
        b.parent.getWorldQuaternion(pq); pqi.copy(pq).invert();
        q.setFromAxisAngle(up, yaw * ky * w).multiply(qa.setFromAxisAngle(ax, pitch * kp * w));   // axis = forward x up: + turns the nose up
        b.quaternion.premultiply(pqi.clone().multiply(q).multiply(pq));
        b.updateMatrixWorld(true);
      }
    },
  };
  return api;
}
