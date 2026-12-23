// Au revoir app - the opening after the first-run setup (2026-12-11, user): the garden unfolds without the dog, the camera
// settles on the cottage, the front door swings open on its hinge (warm light inside), the dog walks out of the doorway down
// the path, stops, looks round at us and wags, the door closes, and normal life starts (the brain takes over).
//   when: the first map visit after a setup (localStorage 'au-revoir-opening' = the setup's startedAt once played),
//         ?opening=1 forces it (demo), ?opening=0 skips it; test links (?dog= ?intro=0 ?unlock= ?x=) skip it.
//   how:  the cottage's own door sheet, paw relief and knob move into a hinge group (the cottage is a dynamic piece, never
//         baked). The dog waits hidden (visible = false) until it pops out in front of the open door.
//   [opening2] 2026-12-13 (user): the doorway clipping plane is gone. Its switch-off had slipped into a comment, so the
//         plane stayed on the dog's materials for the whole visit: the dog looked sliced at the door, cut in front of the
//         house and vanished entirely west of the bridge (only its shadow). Now no clipping plane is ever set on the dog;
//         it is kept fully in front of the door while it springs to size, so nothing of it is ever behind the wall.
//         When it is out it turns to us, looks at the camera and sends one paper heart (heart() below), and a moment after
//         the opening it trots into the garden by itself (flower beds, the lawn by the stream, the bridge foot).
import * as THREE from 'three';
import { pop } from './pop-sound.js';   // the soft "뿅" (Web Audio, 2026-12-12)
import { sound } from './sound/index.js';   // [door-sound] the cottage door creaks open and clicks shut (2026-12-14, user)

const KEY = 'au-revoir-opening';
const DOOR = { x: 1.35, w: 1.35, h: 2.55, z: 0.17 };   // world/pieces-themed.js cottage(): doorX, doorW, doorH, the door sheet's z
const PATH_BEND = new THREE.Vector3(-2.6, 0, -4.2);
// Both greetings stop on the cottage side of the rose arch.
export const greetingStop = (doorStep) => doorStep.clone().lerp(PATH_BEND, 0.32);
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export function openingWanted(Q, setup) {
  if (Q.get('opening') === '1') return true;
  if (Q.get('opening') === '0' || !setup || ['dog', 'intro', 'unlock', 'x'].some((k) => Q.has(k))) return false;
  try { return localStorage.getItem(KEY) !== String(setup.startedAt); } catch { return false; }
}

export function mountOpening({ H, Q, setup, dog, an, pet, cottage, camCtl, LEAD, busy, drive, setHeading, BODY, wagMax, groundY, renderer, look = null, stroll = null, done = () => {} }) {
  if (!openingWanted(Q, setup)) return null;
  // ---- the hinge ([home] 2026-12-13: built once by cottageDoor() below, shared with going home / coming out) -------------
  const door = cottageDoor(cottage);
  if (!door) { console.warn('opening: the cottage door was not found; skipped'); return null; }

  // ---- the dog waits inside, hidden, facing out (no clipping plane: [opening2]) ----------------------------------------------
  // [opening2] measured again once the garden's unfold has stood the cottage up: at mount it still lies folded toward the
  // camera, so its "front" came out as +x (the old clip plane then cut the dog along a north-south line through the door:
  // sliced in front of the door, gone west of the bridge), and the dog popped out sideways by the bush
  const fwd = new THREE.Vector3(), doorAt = new THREE.Vector3(); let yaw = 0;
  const inside = BODY.half * 1.25 + 0.4;   // centre this far behind / in front of the door
  const REAR = BODY.half * 1.5 + 0.12;   // the dog's centre -> tail end (+ the glow sheet), at its own size: kept in front of the door
  const ahead = (p) => (p.x - doorAt.x) * fwd.x + (p.z - doorAt.z) * fwd.z;
  dog.visible = false;
  const place = (d) => { dog.position.set(doorAt.x + fwd.x * d, 0, doorAt.z + fwd.z * d); dog.position.y = groundY(dog.position.x, dog.position.z); };
  place(-inside); setHeading(yaw); an.setGait('stand');

  const S = { phase: 'wait', t: 0, d: -inside, door: 0, lookYaw: yaw, start: performance.now() };
  const hold = () => { LEAD.on = true; LEAD.t = 0; };
  hold();
  const setDoor = (a) => { S.door = a; door.set(a); };
  // the way out (2026-12-11, user): a short hop out of the doorway, then a run along the garden path (world/base/layout.js PATH:
  // it ends at the door, then (-2.6, -4.2) → (0.4, -1.6)) into the open, never toward the bushes in front of the house
  const ROUTE = [], LEN = [0];
  function measure() {
    cottage.updateWorldMatrix(true, false);
    fwd.set(0, 0, 1).transformDirection(cottage.matrixWorld).setY(0).normalize();
    doorAt.set(DOOR.x, 0, DOOR.z).applyMatrix4(cottage.matrixWorld); doorAt.y = 0; yaw = Math.atan2(fwd.x, fwd.z);
    const P0 = doorAt.clone().addScaledVector(fwd, BODY.half * 0.3), P1 = doorAt.clone().addScaledVector(fwd, 1.8);
    ROUTE.splice(0, ROUTE.length, P0, P1, greetingStop(P1)); LEN.length = 1; for (let i = 1; i < ROUTE.length; i++) LEN.push(LEN[i - 1] + ROUTE[i].distanceTo(ROUTE[i - 1]));
    S.route = ROUTE.map((v) => [+v.x.toFixed(2), +v.z.toFixed(2)]); S.doorAt = [+doorAt.x.toFixed(2), +doorAt.z.toFixed(2), +fwd.x.toFixed(2), +fwd.z.toFixed(2)];
  }
  measure();
  const at = (d) => { d = Math.max(0, Math.min(LEN[LEN.length - 1], d)); let i = 1; while (i < LEN.length - 1 && LEN[i] < d) i++;
    return ROUTE[i - 1].clone().lerp(ROUTE[i], (d - LEN[i - 1]) / (LEN[i] - LEN[i - 1] || 1)); };
  const zoomAt = (t) => S.frac0 + (ZOOM_IN - S.frac0) * ease(Math.min(1, t / 1.8));   // ease in and out over 1.8 s
  const ZOOM_IN = 0.3;   // the dog camera's closest framing (maxFrac)
  const S0 = 0.42, base = dog.scale.x;   // the dog comes through the door small, and springs to its own size as it lands ("뿅")
  const popScale = (u) => { if (u >= 1) return 1; const c = 2.2, k = u - 1; return S0 + (1 - S0) * (1 + (c + 1) * k * k * k + c * k * k); };   // ease-out-back

  const headBone = pet?.skinned?.skeleton?.bones.find((b) => /^head$/i.test(b.name)), hp = new THREE.Vector3();
  const headPoint = () => { if (headBone) { headBone.getWorldPosition(hp); hp.y += BODY.half * 0.55; } else hp.copy(dog.position).setY(dog.position.y + BODY.half * 2); return hp.clone(); };
  // the walk out: the scene's step hands us the animator's speed (drive.f), we move the dog straight out of the door
  const off = H.onStep((t, dt) => {
    if (S.phase === 'end') return;
    if ((S.clock || 0) > 60) { finish(); return; }   // [opening2] never stuck hidden (60 s of game time)
    hold(); S.t += dt; S.clock = (S.clock || 0) + dt; if ((S.logT = (S.logT || 0) + dt) > 0.2) { S.logT = 0; (S.zoomLog ||= []).push([+S.clock.toFixed(2), S.phase, +camCtl.state.frac.toFixed(3)]); }
    if (S.phase === 'wait') {   // the garden's own unfold first (the dog is not in the scene yet), then a short pause
      place(-inside); setHeading(yaw);
      if (busy()) S.t = 0; else if (S.t > 0.8) { S.phase = 'cam'; S.t = 0; measure(); place(-inside); setHeading(yaw); S.lookYaw = yaw;   // [opening2] the cottage stands now
        // (2026-12-12, user) the view locks on the dog (still inside, behind the door) and follows it out until normal life starts
        S.frac0 = camCtl.state.target; camCtl.flyTo(0, 0, { dur: 1.6, toDog: true }); }
    } else if (S.phase === 'cam') {
      if (S.t > 1.7) { S.phase = 'open'; S.t = 0; }
    } else if (S.phase === 'open') {   // the door swings out on its hinge: calm, a little settle at the end
      const u = S.t / 1.5; setDoor(1.72 * ease(u) + (u > 1 ? 0.05 * Math.sin((u - 1) * 9) * Math.exp(-(u - 1) * 5) : 0));
      if (S.t > 0.9 && !S.walking) { S.walking = true; S.zt = 0; pop(); S.d = 0; S.pop = 0; S.h = yaw; an.setWag(Math.min(wagMax - 1, 2)); an.setGait('run');
        drive.f = (v, dt2) => { S.d += Math.max(2.2, v) * dt2;
          const need = REAR * dog.scale.x / base; while (S.d < LEN[LEN.length - 1] && ahead(at(S.d)) < need) S.d += 0.02;   // [opening2] all of it in front of the door
          const p = at(S.d), q = at(S.d + 1.1);
          dog.visible = true;   // [opening2] shown on its first step out, already in front of the door
          dog.position.set(p.x, 0, p.z); dog.position.y = groundY(p.x, p.z);
          const want = Math.atan2(q.x - p.x, q.z - p.z); if (S.d < LEN[LEN.length - 1] - 0.05) S.h += Math.atan2(Math.sin(want - S.h), Math.cos(want - S.h)) * (1 - Math.exp(-dt2 * 7)); setHeading(S.h); }; }
      if (S.walking) { S.zt += dt; camCtl.state.target = zoomAt(S.zt);   // zoom in calmly as it pops out (20 % → 30 % of the screen)
        S.pop = Math.min(1, S.pop + dt / 0.6); dog.scale.setScalar(base * popScale(S.pop));
        if (S.pop < 0.75) dog.position.y += 0.9 * Math.sin(Math.PI * S.pop / 0.75); }   // the hop out (after the scene's own ground step)
      if (S.walking && S.d >= LEN[LEN.length - 1]) { drive.f = null; dog.scale.setScalar(base); an.setGait('stand'); S.phase = 'look'; S.t = 0; S.yaw = S.h;
        const c = H.camera.position, toCam = Math.atan2(c.x - dog.position.x, c.z - dog.position.z), d = Math.atan2(Math.sin(toCam - S.h), Math.cos(toCam - S.h));
        S.lookYaw = S.h + Math.max(-1.5, Math.min(1.5, d * 0.92));   // [opening2] it turns to us
      }
    } else if (S.phase === 'look') {   // it stops, turns a little toward us, tilts its head and wags; the door closes behind it
      const lookTime = Math.max(0, S.t - 1);   // [map9] let the dog settle after coming out before it notices us
      if (lookTime > 0 && !S.looking) { S.looking = true; look?.set(() => H.camera.position); }
      const k = ease(Math.min(1, lookTime / 0.9)); setHeading(S.yaw + (S.lookYaw - S.yaw) * k);
      if (lookTime > 0.9 && !S.tilted) { S.tilted = true; an.tilt(); an.setWag(wagMax - 1); }
      if (lookTime > 1.15 && !S.hearted) { S.hearted = true; heart(H, headPoint()); }   // [opening2] one paper heart to the owner
      if (S.t > 0.5) setDoor(1.72 * (1 - ease((S.t - 0.5) / 1.3)));
      if (lookTime <= 2.6) { S.zt += dt; camCtl.state.target = zoomAt(S.zt); }   // the zoom in carries on, then holds
      if (lookTime > 2.6) camCtl.state.target = ZOOM_IN + (S.frac0 - ZOOM_IN) * ease(Math.min(1, (lookTime - 2.6) / 1.4));   // back to the usual framing
      if (lookTime > 4.1) finish();
    }
  });
  function finish() {
    S.phase = 'end'; drive.f = null; dog.scale.setScalar(base); setDoor(0); if (S.frac0) camCtl.state.target = S.frac0; camCtl.follow(!!stroll);   // the usual free view, where the dog is ([opening2] after its walk into the garden)
    door.glow.visible = false; dog.visible = true; look?.set(null);   // [opening2] (these two had slipped into the comment above)
    an.setWag(0); LEAD.t = 0;   // the usual rule hands the dog back to its brain 2 s later
    if (stroll) { let w = 0; const hookStroll = H.onStep((t, dt) => { if (w < 0) return; w += dt; if (w < 0.6) { LEAD.t = 0; return; } w = -1; stroll(); }); }   // [opening2] into the garden
    try { if (setup) localStorage.setItem(KEY, String(setup.startedAt)); } catch {}
    window.__opening = { ms: Math.round(performance.now() - S.start) };
    if (typeof off === 'function') off();
    done();
  }
  window.__openingState = S;
  return { state: S, finish };
}

// ---- [home] the cottage's front door on a hinge (2026-12-13): the door sheet + its paw relief + knob in a group turning
// round the door's left edge, and the warm doorway glow behind it. Built once per cottage; the opening, going home and
// coming out (app/home-door.js) all use it. set(a) = the door angle in radians (0 shut, ~1.72 open).
const DOORS = new WeakMap();
export function cottageDoor(cottage) {
  if (DOORS.has(cottage)) return DOORS.get(cottage);
  const near = (o, x, y, z) => Math.abs(o.position.x - x) < 0.03 && Math.abs(o.position.y - y) < 0.03 && Math.abs(o.position.z - z) < 0.03;
  const parts = cottage.children.filter((o) => near(o, DOOR.x, 0, DOOR.z) || near(o, DOOR.x, 1.55, 0.24) || near(o, DOOR.x + 0.45, 1.05, 0.26));
  if (parts.length < 1) return null;
  const hinge = new THREE.Group(); hinge.name = 'opening-door'; hinge.userData.dynamic = true;
  hinge.position.set(DOOR.x - DOOR.w / 2, 0, DOOR.z); cottage.add(hinge);
  for (const o of parts) { o.position.sub(hinge.position); hinge.add(o); }
  // the doorway: warm lamplight inside, seen once the door opens (no lighting, so it glows softly)
  const arch = new THREE.Shape(); { const w = DOOR.w - 0.06, h = DOOR.h - 0.04; arch.moveTo(-w / 2, 0); arch.lineTo(w / 2, 0); for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; arch.lineTo(Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2); } }
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; { const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 110, 6, 32, 80, 90);
    gr.addColorStop(0, '#ffe2a6'); gr.addColorStop(0.45, '#e9a866'); gr.addColorStop(1, '#5e3a2a'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128); }
  const geo = new THREE.ShapeGeometry(arch); { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / DOOR.w + 0.5, p.getY(i) / DOOR.h); }
  const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthWrite: false }));
  glow.position.set(DOOR.x, 0.01, DOOR.z + 0.012);   // just in front of the stone frame (its front is at 0.16); faded in with the door angle
  glow.visible = false; glow.userData.dynamic = true; cottage.add(glow);

  // [door-sound] every swing of this door (the opening, the dog going home and coming out: app/home-door.js) sounds: a creak
  // as it starts to open, the latch as it comes back shut. Placed at the door, so it is quiet when the view is far away.
  const cue = (id) => { const p = hinge.getWorldPosition(new THREE.Vector3()); sound(id, { x: p.x, z: p.z }); };
  const door = { hinge, glow, angle: 0, open: false, set(a) {
    const was = door.angle; door.angle = a; hinge.rotation.y = -a; glow.visible = a > 0.01; glow.material.opacity = Math.min(1, a / 0.9);
    if (!door.open && was <= 0.03 && a > 0.03) { door.open = true; cue('doorOpen'); }
    else if (door.open && a < was && a <= 0.05) { door.open = false; cue('doorClose'); }
    else if (a <= 0.001) door.open = false;   // set shut at once (no swing heard)
  } };
  DOORS.set(cottage, door);
  return door;
}

// ---- [opening2] one paper heart (2026-12-13, user: "예쁜 하트") ----------------------------------------------------------------
// A small card heart cut from warm coral paper: a lighter cut edge round it, a soft contact shadow, a fold down the middle
// (the left half catches the light, the right half is a touch darker) and a little highlight. SVG in the map's HUD, so it is
// crisp at any DPR. It pops in from the dog's head with a small overshoot, rises ~70 px with a gentle sway and tilt, and
// fades over its last half second (1.6 s in all). It stays pinned to the world point where it was sent while it rises.
export const HEART_SVG = `<svg viewBox="-24 -24 48 48" width="100%" height="100%" aria-hidden="true">
  <defs>
    <linearGradient id="hp-l" x1="0" y1="-14" x2="0" y2="16" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffa9a4"/><stop offset="1" stop-color="#f27e80"/></linearGradient>
    <linearGradient id="hp-r" x1="0" y1="-14" x2="0" y2="16" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f6928f"/><stop offset="1" stop-color="#e2686f"/></linearGradient>
    <filter id="hp-sh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>
    <clipPath id="hp-cl"><rect x="-30" y="-30" width="30" height="60"/></clipPath>
  </defs>
  <path d="M0 17.5C-7 12.5-18 5.5-18-4.2-18-10.5-13.4-14.6-8.6-14.6-4.6-14.6-1.6-12.2 0-9 1.6-12.2 4.6-14.6 8.6-14.6 13.4-14.6 18-10.5 18-4.2 18 5.5 7 12.5 0 17.5Z" transform="translate(.8 2.4)" fill="#9c3f4a" opacity=".32" filter="url(#hp-sh)"/>
  <path d="M0 17.5C-7 12.5-18 5.5-18-4.2-18-10.5-13.4-14.6-8.6-14.6-4.6-14.6-1.6-12.2 0-9 1.6-12.2 4.6-14.6 8.6-14.6 13.4-14.6 18-10.5 18-4.2 18 5.5 7 12.5 0 17.5Z" fill="#fff1e8"/>
  <g transform="scale(.9)">
    <path d="M0 17.5C-7 12.5-18 5.5-18-4.2-18-10.5-13.4-14.6-8.6-14.6-4.6-14.6-1.6-12.2 0-9 1.6-12.2 4.6-14.6 8.6-14.6 13.4-14.6 18-10.5 18-4.2 18 5.5 7 12.5 0 17.5Z" fill="url(#hp-r)"/>
    <path d="M0 17.5C-7 12.5-18 5.5-18-4.2-18-10.5-13.4-14.6-8.6-14.6-4.6-14.6-1.6-12.2 0-9 1.6-12.2 4.6-14.6 8.6-14.6 13.4-14.6 18-10.5 18-4.2 18 5.5 7 12.5 0 17.5Z" fill="url(#hp-l)" clip-path="url(#hp-cl)"/>
    <path d="M0-9V17.5" stroke="#c9585f" stroke-width=".7" opacity=".45"/>
    <path d="M-12.5-8.2C-11-10.6-8.6-11.4-6.6-10.8" fill="none" stroke="#fff6f0" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>
  </g>
</svg>`;
export function heart(H, at, { size = 46, rise = 74, dur = 1.6 } = {}) {
  const hud = document.getElementById('map-hud'); if (!hud) return;
  const el = document.createElement('div'); el.className = 'opening-heart';
  el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;pointer-events:none;z-index:6;will-change:transform,opacity;filter:drop-shadow(0 1px 1px #5a2a2a22)`;
  el.innerHTML = HEART_SVG; hud.append(el);
  const v = new THREE.Vector3(), t0 = performance.now();
  const frame = () => {
    const t = (performance.now() - t0) / 1000 / (window.__heartSlow || 1), u = Math.min(1, t / dur);   // __heartSlow: a test hook for frame captures
    const r = H.renderer.domElement.getBoundingClientRect(), hr = hud.getBoundingClientRect();
    v.copy(at).project(H.camera);
    const x = (v.x * 0.5 + 0.5) * r.width + r.left - hr.left, y = (-v.y * 0.5 + 0.5) * r.height + r.top - hr.top;
    const k = Math.min(1, t / 0.32), pop = k >= 1 ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;   // scale in with a small overshoot
    const lift = rise * (1 - (1 - u) ** 2), sway = 6 * Math.sin(t * 4.2), tilt = 7 * Math.sin(t * 4.2 + 0.6);
    const fade = u < 0.68 ? 1 : 1 - (u - 0.68) / 0.32;
    el.style.opacity = String(Math.max(0, Math.min(1, fade, t / 0.12)));
    el.style.transform = `translate(${x - size / 2 + sway}px, ${y - size / 2 - lift}px) rotate(${tilt}deg) scale(${0.35 + 0.65 * pop})`;
    if (u < 1) requestAnimationFrame(frame); else el.remove();
  };
  frame();
  return el;
}
