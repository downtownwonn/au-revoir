// Au revoir - the mobile dog camera (design: docs/camera-design.md).
// Fixed pitch / yaw / lens; only the distance changes. The dog fills 20 % (default) .. 30 % (max zoom) of the frame
// height, measured once on its STANDING pose (pose changes never re-frame). Pinch (or wheel) sets a target; distance
// and the followed focus ease toward their targets frame-rate independently.
import * as THREE from 'three';

export function createDogCamera(H, dog, { minFrac = 0.2, maxFrac = 0.3, zoomTau = 0.18, followTau = 0.35, deadZone = 0.6, aimFrac = 0.5, input = window } = {}) {
  const pc = window.__papercraft, cam = H.camera, v = new THREE.Vector3();
  // the standing pose, sampled once in the dog's own frame
  dog.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(dog.matrixWorld).invert(), local = [];
  dog.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 4000));
    for (let i = 0; i < P.count; i += step) local.push(new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); });
  let y0 = Infinity, y1 = -Infinity; for (const p of local) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const standH = (y1 - y0) * dog.scale.y, aimY = () => dog.position.y + standH * aimFrac;
  const rest = new THREE.Matrix4().copy(dog.matrixWorld);   // measured on this placement, used only for calibration
  const measure = () => { cam.updateMatrixWorld(); let a = 1e9, b = -1e9; for (const p of local) { v.copy(p).applyMatrix4(rest).project(cam); a = Math.min(a, v.y); b = Math.max(b, v.y); } return (b - a) / 2; };
  const distFor = (f) => { let d = 30; for (let i = 0; i < 6; i++) { pc.look(dog.position.x, dog.position.z, d, aimY()); d *= measure() / f; } return d; };
  const d20 = distFor(minFrac), d30 = distFor(maxFrac);
  const distAt = (f) => { const t = (f - minFrac) / (maxFrac - minFrac); return 1 / (1 / d20 + (1 / d30 - 1 / d20) * t); };

  const state = { frac: minFrac, target: minFrac, focus: new THREE.Vector3(dog.position.x, 0, dog.position.z) };
  const setTarget = (f) => { state.target = Math.min(maxFrac, Math.max(minFrac, f)); };
  // input: two-finger pinch; the wheel does the same for desktop testing
  const pts = new Map(); let pinch = null;
  const span = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  input.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) pinch = { s: span(), f: state.target }; });
  input.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch && pts.size === 2) setTarget(pinch.f * span() / pinch.s); });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  input.addEventListener('pointerup', up); input.addEventListener('pointercancel', up);
  input.addEventListener('wheel', (e) => { e.preventDefault(); setTarget(state.target * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

  function update(dt) {
    state.frac += (state.target - state.frac) * (1 - Math.exp(-dt / zoomTau));
    // follow: ease the focus toward the dog once it leaves a small dead zone (ready for walking; idle poses stay still)
    const dx = dog.position.x - state.focus.x, dz = dog.position.z - state.focus.z, dist = Math.hypot(dx, dz);
    if (dist > deadZone) { const k = (1 - Math.exp(-dt / followTau)) * (dist - deadZone * 0.5) / dist; state.focus.x += dx * k; state.focus.z += dz * k; }
    pc.look(state.focus.x, state.focus.z, distAt(state.frac), aimY());
  }
  update(1e3);   // start framed at the default
  return { update, state, setTarget, distAt, measure, calibration: { d20, d30, standH } };
}
