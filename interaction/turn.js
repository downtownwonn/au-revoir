// Au revoir - interaction: TURNING. The scene moves the dog along its own heading (dog.rotation.y) and has no turn on the
// spot, so the dog's BODY (the children of pet.root: model + its shadow) carries a yaw offset on top: the visible facing V.
//   standing        V stays (the dog keeps facing where it turned)
//   pivot(yaw)      V turns toward yaw with small slow steps (walk gait at low speed: feet step, the body barely moves)
//   walking         V leads toward the path's direction for the first moments (the scene's heading is still swinging
//                   round from where it stood), then follows the real heading; the offset fades to 0 while walking
//   drive(a, b)     a straight run a -> b (crossing a bridge): its own steering onto the line and its own steps, so the
//                   map's look-ahead swerve (rails, a lantern at the bridge end) can't make it weave; the scene's heading
//                   is pointed past b meanwhile so it lines up too
// No scene / model change: only the children of pet.root get the extra yaw. facing() is what look / ripples should use.
import * as THREE from 'three';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createTurn(pet, { an, walk, groundY = null, rate = 2.2 } = {}) {
  const root = pet.root, up = new THREE.Vector3(0, 1, 0), dq = new THREE.Quaternion();
  let drv = null, V = root.rotation.y, psi = 0, pivot = null, startT = 0, lastMode = walk.mode, stepping = false, anchor = null;   // anchor: the spot it turns on
  const apply = (next) => { const d = wrap(next - psi); if (Math.abs(d) < 1e-5) return; dq.setFromAxisAngle(up, d); psi = next;
    for (const c of root.children) { c.quaternion.premultiply(dq); c.position.applyQuaternion(dq); } };
  const api = {
    facing: () => V,
    get turning() { return !!pivot; }, get driving() { return !!drv; },
    /** walk the straight line a -> b ([x, z]) in its own steps (walk.mode must be 'go'); returns a predicate (true at b) */
    drive(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      drv = { a, ux, uz, L, p: [root.position.x, root.position.z] }; pivot = null; anchor = null;
      walk.path = [[root.position.x, root.position.z], [b[0] + ux * 3, b[1] + uz * 3]]; walk.k = 1; walk.best = Infinity; walk.since = 0;
      return () => drv == null; },
    endDrive() { drv = null; },
    /** drop a turn in progress (something else takes over): the stepping feet stop now, not after the next action began */
    cancel() { drv = null; pivot = null; anchor = null; if (stepping) { an.setGait('stand'); stepping = false; } },
    /** turn the body to face yaw (world); returns a predicate for a brain (true when done) */
    pivot(yaw) { pivot = wrap(yaw); if (walk.mode !== 'go') anchor ||= [root.position.x, root.position.z]; return () => pivot == null; },
    pivotToward(x, z) { return api.pivot(Math.atan2(x - root.position.x, z - root.position.z)); },
    angleTo(x, z) { return wrap(Math.atan2(x - root.position.x, z - root.position.z) - V); },
    update(dt) {
      const M = root.rotation.y;
      if (walk.mode === 'go' && lastMode !== 'go') startT = 0; lastMode = walk.mode;
      if (drv && walk.mode !== 'go') drv = null;
      if (drv) {   // carrot 1.6 ahead on the line; the body turns toward it and steps along its own facing
        const d = drv, along = (d.p[0] - d.a[0]) * d.ux + (d.p[1] - d.a[1]) * d.uz;
        if (along >= d.L - 0.05) { drv = null; startT = 0; }
        else { const c = Math.min(d.L, Math.max(0, along) + 1.6), cx = d.a[0] + d.ux * c, cz = d.a[1] + d.uz * c;
          const want = Math.atan2(cx - d.p[0], cz - d.p[1]); V = wrap(V + wrap(want - V) * (1 - Math.exp(-dt * 4)));
          const v = an.velocity * (pet.worldScale || 1) * dt; d.p[0] += Math.sin(V) * v; d.p[1] += Math.cos(V) * v;
          root.position.x = d.p[0]; root.position.z = d.p[1]; if (groundY) root.position.y = groundY(d.p[0], d.p[1]);
          walk.since = 0; apply(wrap(V - M)); return; }
      }
      if (pivot != null) {
        if (walk.mode === 'go') pivot = null;
        else { const e = wrap(pivot - V), s = Math.sign(e) * Math.min(Math.abs(e), dt * rate * (0.35 + 0.65 * Math.min(1, Math.abs(e) / 0.6)));
          V = wrap(V + s); if (!stepping && Math.abs(e) > 0.35) { an.setGait('walk', { speed: 0.15 }); stepping = true; }
          if (Math.abs(e) < 0.04) { pivot = null; } }
      }
      if (pivot == null && stepping && walk.mode !== 'go') { an.setGait('stand'); stepping = false; }
      if (walk.mode === 'go') {
        stepping = false; startT += dt;
        const p = walk.path?.[walk.k], dir = p ? Math.atan2(p[0] - root.position.x, p[1] - root.position.z) : M;
        const lead = startT < 1.4 && Math.abs(wrap(M - dir)) > 0.25;   // the scene's heading still swinging round: face the way
        const goal = lead ? dir : M, e = wrap(goal - V); V = wrap(V + e * (1 - Math.exp(-dt * (lead ? 4 : 5))));
      }   // standing or walking with no goal: V holds (a turn it made stays made)
      // the stepping feet must not carry it off: on the spot while turning and while the steps die away
      if (anchor) { if (walk.mode === 'go' || (pivot == null && !stepping && an.velocity < 0.01)) anchor = null; else { root.position.x = anchor[0]; root.position.z = anchor[1]; } }
      apply(wrap(V - M));
    },
  };
  return api;
}
