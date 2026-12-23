// Au revoir - interaction: TURNING. The scene moves the dog along its own heading (dog.rotation.y) and has no turn on the
// spot, so the dog's BODY (the children of pet.root: model + its shadow) carries a yaw offset on top: the visible facing V.
//   standing        V stays (the dog keeps facing where it turned)
//   pivot(yaw)      V turns toward yaw with real steps ([turn-step], below): the paws stay planted on the ground while
//                   the body turns over them and are lifted and set down one by one (no sliding on ice)
//   walking         V leads toward the path's direction for the first moments (the scene's heading is still swinging
//                   round from where it stood), then follows the real heading; the offset fades to 0 while walking
//   drive(a, b)     a straight run a -> b (crossing a bridge): its own steering onto the line and its own steps, so the
//                   map's look-ahead swerve (rails, a lantern at the bridge end) can't make it weave; the scene's heading
//                   is pointed past b meanwhile so it lines up too
// No scene / model change: only the children of pet.root get the extra yaw. facing() is what look / ripples should use.
//
// [turn-step] (2026-12-13, user: "제자리에서 회전할 때 미끄러지듯이 되는 거 이상한데"). Before: the body spun on still
// legs (a slow walk gait whose feet stayed in the body frame, so every planted paw was dragged round). Now a turn on the
// spot steps through the dog-library animator's own leg IK (opt-in an.footShift, a model-space offset per paw):
//   - every paw is held where it stands in the world while the body turns over it (the leg angles, the paw does not move)
//   - the paws step one at a time in the walk's order (inside fore, outside hind, outside fore, inside hind), each landing
//     where it will stand under the body a little later; ~80 deg of turn per round of four steps (90 deg = 4-5 steps)
//   - small turns (< 25 deg): the body turns about its hindquarters, so the fore paws take a step and the hind ones only
//     if they are out of place (a short shuffle at the end)
//   - big turns (> 100 deg): the body walks a small tight arc (out along the mid direction and back), ending on its spot
//   - after the turn every paw still out of place takes one settling step; what is left (tiny) blends out
//   - the scene's own heading changes while standing (setHeading: the opening, the unlock look) are turned the same way;
//     moving without a path (the opening's run, the drink approach) the body follows the scene's heading
// Timing and the final facing are as before (90 deg ~0.9 s, 180 deg ~1.8 s); routes are untouched (walking, drive).
import * as THREE from 'three';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LEGS = ['FL', 'FR', 'BL', 'BR'];   // [turn-step]
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };   // [turn-step]

export function createTurn(pet, { an, walk, groundY = null, rate = 2.2 } = {}) {
  const root = pet.root, up = new THREE.Vector3(0, 1, 0), dq = new THREE.Quaternion();
  let drv = null, V = root.rotation.y, psi = 0, pivot = null, startT = 0, lastMode = walk.mode, stepping = false, anchor = null;   // anchor: the spot it turns on (no-step fallback)
  // [turn-step] the stepping state
  const legs = an.legs || {}, arm = pet.skinned?.skeleton?.bones?.find((b) => b.name === 'hips')?.parent || null;
  const canStep = !!(arm && LEGS.every((k) => legs[k]?.toe) && 'footShift' in an);
  const GW = an.gaits?.walk || {}, TC = Math.max(0.5, Math.min(0.9, 0.72 * 1.15 / (GW.freq || 1.15)));   // one round of four steps (s)
  const SLOT = TC / 4, TS = Math.min(0.3 * TC, SLOT * 1.2), OMEGA = 1.4 / TC, LIFT = (GW.lift || 0.07) * 0.85;   // a step every SLOT, each TS long; turn rate; paw lift (model units)
  const raw = Object.fromEntries(LEGS.map((k) => [k, new THREE.Vector3()])), out = Object.fromEntries(LEGS.map((k) => [k, new THREE.Vector3()]));
  const inv = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let S = null, shiftW = 0, lastM = root.rotation.y, follow = false, waitStand = 0;   // follow: the pivot chases the scene's own heading
  const rotY = (v, a) => v.applyAxisAngle(up, a);
  const order = (sgn) => (sgn > 0 ? ['FL', 'BR', 'FR', 'BL'] : ['FR', 'BL', 'FL', 'BR']);   // +yaw = toward +x = the dog's left (legs with x > 0)
  function startSteps() {   // the paws where they stand now (world), the rest pose relative to the body, the turn's plan
    arm.updateWorldMatrix(true, false);
    const P = root.position, Yvis = wrap(root.rotation.y + psi), feet = {}, rest = {};
    for (const k of LEGS) { const L = legs[k];
      feet[k] = { w: (L.target || L.toe).clone().applyMatrix4(arm.matrixWorld), sw: null };
      rest[k] = rotY(L.toe.clone().applyMatrix4(arm.matrixWorld).sub(P), -Yvis); }
    const span = Math.max(0.2, Math.abs((rest.FL.z + rest.FR.z) - (rest.BL.z + rest.BR.z)) / 2), total = wrap(pivot - V), a = Math.abs(total);
    const leg = Math.min(...LEGS.map((k) => legs[k].hip.clone().applyMatrix4(arm.matrixWorld).y - legs[k].toe.clone().applyMatrix4(arm.matrixWorld).y));   // the shortest leg's height (world)
    const small = a < 0.44, big = a > 1.75;
    const hip = new THREE.Vector3((rest.BL.x + rest.BR.x) / 2, 0, (rest.BL.z + rest.BR.z) / 2);
    const C = small ? rotY(hip.multiplyScalar(0.6), Yvis).add(P) : P.clone(); C.y = 0;
    S = { t: 0, next: 0, i: 0, feet, rest, span, Y0: V, P0: P.clone(), C, total, sgn: Math.sign(total) || 1, small, big,
      reach: Math.min(0.32 * span, 0.45 * Math.max(0.1, leg)), mid: V + total / 2, bulge: big ? 0.12 * span : 0, dY: 0, dP: new THREE.Vector3(), lastP: P.clone(), done: false };
    S.order = order(S.sgn); if (small) S.order = [S.order[0], S.order[2], S.order[1], S.order[3]];   // small: both fore paws first
    shiftW = 1;
  }
  const endSteps = () => { S = null; };   // the offsets left fade out (update)
  function poseAt(Y, outP) {   // where the root stands when the body faces Y (turned about C, plus the big turn's arc)
    const d = wrap(Y - S.Y0), u = Math.min(1, Math.abs(d) / (Math.abs(S.total) || 1));
    outP.copy(S.P0).sub(S.C).applyAxisAngle(up, d).add(S.C);
    if (S.bulge) { const b = S.bulge * Math.sin(Math.PI * u); outP.x += Math.sin(S.mid) * b; outP.z += Math.cos(S.mid) * b; }
    outP.y = root.position.y; return outP;
  }
  function restAt(k, tau, outW) {   // the paw's rest spot (world) under the body as it will stand tau s from now
    let Y = V; if (pivot != null) { const e = wrap(pivot - V); Y = V + Math.sign(e) * Math.min(Math.abs(e), OMEGA * 0.85 * tau); }
    const P = poseAt(Y, v2); return rotY(outW.copy(S.rest[k]), Y).add(P);
  }
  const devOf = (k, tau) => { const f = S.feet[k], r = restAt(k, tau, v1); return Math.hypot(r.x - f.w.x, r.z - f.w.z); };
  function stepFeet(dt) {   // the scheduler: one paw lifts every SLOT (if it is out of place), a far-out paw lifts at once
    S.t += dt; S.next -= dt;
    const thrOf = (k) => (S.small && k[0] === 'B' ? 0.035 : S.done ? 0.03 : 0.02) * S.span; let swinging = LEGS.filter((k) => S.feet[k].sw).length;   // at most two paws in the air
    if (S.next <= 0 && swinging < 2) { S.next += SLOT;
      for (let j = 0; j < 4; j++) { const k = S.order[(S.i + j) % 4], f = S.feet[k]; if (f.sw) continue;
        if (devOf(k, TS + 0.4 * TC) > thrOf(k)) { f.sw = { t: 0, from: f.w.clone() }; swinging++; S.i = (S.i + j + 1) % 4; break; } } }
    for (const k of LEGS) { const f = S.feet[k];   // a paw left far behind (a fast outside turn, short legs) steps now
      if (!f.sw && swinging < 2 && devOf(k, 0) > S.reach) { f.sw = { t: 0, from: f.w.clone() }; swinging++; } }
    for (const k of LEGS) { const f = S.feet[k], sw = f.sw; if (!sw) continue;
      sw.t += dt; const s = Math.min(1, sw.t / TS), tgt = restAt(k, Math.max(0, TS - sw.t) + (S.done ? 0 : 0.4 * TC), v1);
      f.w.x = sw.from.x + (tgt.x - sw.from.x) * smooth(s); f.w.z = sw.from.z + (tgt.z - sw.from.z) * smooth(s); sw.lift = LIFT * Math.sin(Math.PI * Math.pow(s, 0.85));
      if (s >= 1) { f.sw = null; } }
    if (S.done && !LEGS.some((k) => S.feet[k].sw) && LEGS.every((k) => devOf(k, 0) < thrOf(k))) endSteps();
    else if (S.t > 8) endSteps();
  }
  function writeShift() {   // the paws' world spots -> the animator's per-paw offsets, for the body pose of the NEXT frame
    arm.updateWorldMatrix(true, false); inv.copy(arm.matrixWorld).invert();
    const P = root.position;
    for (const k of LEGS) { const f = S.feet[k];
      const nY = pivot != null ? S.dY : 0, nP = pivot != null ? S.dP : v2.set(0, 0, 0);   // the next frame's body motion (none once the turn is done)
      v1.set(f.w.x - P.x - nP.x, 0, f.w.z - P.z - nP.z); rotY(v1, -nY); v1.x += P.x; v1.z += P.z; v1.y = P.y;
      v1.applyMatrix4(inv); raw[k].set(v1.x - legs[k].toe.x, (f.sw?.lift || 0), v1.z - legs[k].toe.z); }
  }
  const api = {
    facing: () => V,
    get turning() { return !!pivot; }, get driving() { return !!drv; },
    get stepping() { return !!S; },   // [turn-step] paws stepping on the spot (a turn or its settling steps)
    /** walk the straight line a -> b ([x, z]) in its own steps (walk.mode must be 'go'); returns a predicate (true at b) */
    drive(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      drv = { a, ux, uz, L, p: [root.position.x, root.position.z] }; pivot = null; anchor = null; follow = false; endSteps();   // [turn-step]
      walk.path = [[root.position.x, root.position.z], [b[0] + ux * 3, b[1] + uz * 3]]; walk.k = 1; walk.best = Infinity; walk.since = 0;
      return () => drv == null; },
    endDrive() { drv = null; },
    /** drop a turn in progress (something else takes over): the stepping feet stop now, not after the next action began */
    cancel() { drv = null; pivot = null; anchor = null; follow = false; endSteps(); if (stepping) { an.setGait('stand'); stepping = false; } },   // [turn-step]
    /** turn the body to face yaw (world); returns a predicate for a brain (true when done) */
    pivot(yaw) { pivot = wrap(yaw); follow = false; if (S && !S.done && Math.sign(wrap(pivot - V)) !== S.sgn) endSteps(); if (S?.done) endSteps();   // [turn-step] a new turn plans its own steps
      if (walk.mode !== 'go') anchor ||= [root.position.x, root.position.z]; return () => pivot == null; },
    pivotToward(x, z) { return api.pivot(Math.atan2(x - root.position.x, z - root.position.z)); },
    angleTo(x, z) { return wrap(Math.atan2(x - root.position.x, z - root.position.z) - V); },
    update(dt) {
      const M = root.rotation.y;
      if (S) { S.dY = 0; S.dP.set(0, 0, 0); }   // [turn-step] this frame's body motion (set by the pivot below)
      if (walk.mode === 'go' && lastMode !== 'go') startT = 0; lastMode = walk.mode;
      if (drv && walk.mode !== 'go') drv = null;
      // [turn-step] the scene turned the dog itself (setHeading) while it stands: turn there with steps; moving with no
      // path (the opening's run, the drink approach): the body follows the scene's heading
      const extTurn = Math.abs(wrap(M - lastM)) > 1e-4; lastM = M;
      if (walk.mode !== 'go' && !drv) {
        if (an.velocity > 0.05 && !S) { if (follow) { pivot = null; follow = false; } if (pivot == null) V = wrap(V + wrap(M - V) * (1 - Math.exp(-dt * 6))); }
        else if (extTurn && (pivot == null || follow) && Math.abs(wrap(M - V)) > 0.02) { pivot = wrap(M); follow = true; anchor ||= [root.position.x, root.position.z]; }
      }
      if (S && (walk.mode === 'go' || drv || an.posture !== 'stand' || an.event)) endSteps();   // [turn-step] something else moves the dog now
      if (S && Math.hypot(root.position.x - S.lastP.x, root.position.z - S.lastP.z) > 0.05) endSteps();   // moved from outside (teleport, the opening)
      if (drv) {   // carrot 1.6 ahead on the line; the body turns toward it and steps along its own facing
        const d = drv, along = (d.p[0] - d.a[0]) * d.ux + (d.p[1] - d.a[1]) * d.uz;
        if (along >= d.L - 0.05) { drv = null; startT = 0; }
        else { const c = Math.min(d.L, Math.max(0, along) + 1.6), cx = d.a[0] + d.ux * c, cz = d.a[1] + d.uz * c;
          const want = Math.atan2(cx - d.p[0], cz - d.p[1]); V = wrap(V + wrap(want - V) * (1 - Math.exp(-dt * 4)));
          const v = an.velocity * (pet.worldScale || 1) * dt; d.p[0] += Math.sin(V) * v; d.p[1] += Math.cos(V) * v;
          root.position.x = d.p[0]; root.position.z = d.p[1]; if (groundY) root.position.y = groundY(d.p[0], d.p[1]);
          walk.since = 0; apply(wrap(V - M)); fadeShift(dt); return; }
      }
      if (pivot != null) {
        if (walk.mode === 'go') { pivot = null; follow = false; }
        else if (canStep) {   // [turn-step] stand first (a sitting / lying dog gets up), then turn over planted paws
          const ready = an.posture === 'stand' && !an.event && (S || an.velocity < 0.03 || waitStand > 0.35);   // up, and a walk's last step died away
          if (!ready && waitStand < 3) { if (waitStand === 0 && an.posture !== 'stand') an.standUp(); waitStand += dt; }
          else {
            if (!S && ready) { if (an.velocity > 0.02 && walk.mode !== 'go') an.setGait('stand'); startSteps(); }
            const e = wrap(pivot - V), ramp = S ? Math.min(1, 0.3 + S.t / 0.22) : 1;
            const s = Math.sign(e) * Math.min(Math.abs(e), dt * OMEGA * ramp * (0.4 + 0.6 * Math.min(1, Math.abs(e) / 0.45)));
            V = wrap(V + s);
            if (S) { S.dY = s; const P = poseAt(V, v2); S.dP.set(P.x - root.position.x, 0, P.z - root.position.z); root.position.x = P.x; root.position.z = P.z; S.lastP.copy(root.position); }
            if (Math.abs(wrap(pivot - V)) < 0.03) { pivot = null; follow = false; waitStand = 0; if (S) S.done = true; } } }
        else { const e = wrap(pivot - V), s = Math.sign(e) * Math.min(Math.abs(e), dt * rate * (0.35 + 0.65 * Math.min(1, Math.abs(e) / 0.6)));   // no stepping option: the old slow-walk pivot
          V = wrap(V + s); if (!stepping && Math.abs(e) > 0.35) { an.setGait('walk', { speed: 0.15 }); stepping = true; }
          if (Math.abs(e) < 0.04) { pivot = null; follow = false; } }
      } else waitStand = 0;
      if (pivot == null && stepping && walk.mode !== 'go') { an.setGait('stand'); stepping = false; }
      if (walk.mode === 'go') {
        stepping = false; startT += dt;
        const p = walk.path?.[walk.k], dir = p ? Math.atan2(p[0] - root.position.x, p[1] - root.position.z) : M;
        const lead = startT < 1.4 && Math.abs(wrap(M - dir)) > 0.25;   // the scene's heading still swinging round: face the way
        const goal = lead ? dir : M, e = wrap(goal - V); V = wrap(V + e * (1 - Math.exp(-dt * (lead ? 4 : 5))));
      }   // standing or walking with no goal: V holds (a turn it made stays made)
      if (S) { if (pivot == null) S.done = true; stepFeet(dt); }   // [turn-step]
      if (S) { anchor = null; S.lastP.copy(root.position); }
      // the stepping feet must not carry it off: on the spot while turning and while the steps die away
      else if (anchor) { if (walk.mode === 'go' || (pivot == null && !stepping && an.velocity < 0.01)) anchor = null; else { root.position.x = anchor[0]; root.position.z = anchor[1]; } }
      apply(wrap(V - M));
      if (S) writeShift(); fadeShift(dt);   // [turn-step]
    },
  };
  const apply = (next) => { const d = wrap(next - psi); if (Math.abs(d) < 1e-5) return; dq.setFromAxisAngle(up, d); psi = next;
    for (const c of root.children) { c.quaternion.premultiply(dq); c.position.applyQuaternion(dq); } };
  function fadeShift(dt) {   // [turn-step] while stepping the offsets are the paws' world spots; after, what is left blends out
    if (!canStep) return;
    if (S) shiftW = 1; else shiftW = Math.max(0, shiftW - dt / 0.3);
    if (shiftW <= 0) { an.footShift = null; return; }
    for (const k of LEGS) out[k].copy(raw[k]).multiplyScalar(shiftW);
    an.footShift = out;
  }
  return api;
}
