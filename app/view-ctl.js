// AU REVOIR - where the user looks (2026-12-09, user). Three ways:
//   free view (the default): one finger drags the map (the ground stays under the finger, a flick glides on); two fingers
//     still zoom (dog-camera, 20-30 % of the frame as before); the view stays over the open zones
//   🐕 follow the dog: a smooth flight to the dog, then the camera follows it; a drag hands it back to the free view
//   🏠 home: a smooth flight to the cottage and its garden (free view there)
// A small chevron points toward the off-screen dog in free view (tap to follow).
// The camera itself is world/base/dog-camera.js (follow / panBy / flyTo).
import * as THREE from 'three';

const lineIcon = (path, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const homeIcon = (cls) => lineIcon('m3 11 9-7.5 9 7.5M5.5 9.5v10h13v-10M10 19.5V14h4v5.5', cls);
const dogIcon = lineIcon('M7.5 7.5c2-2 7-2 9 0M7.5 7.5c-2-2-5 .9-5 5a2 2 0 0 0 4 .5l1-5.5Zm9 0c2-2 5 .9 5 5a2 2 0 0 1-4 .5l-1-5.5ZM6.5 13c0 4 2 6 5.5 6s5.5-2 5.5-6M9 12h.1m5.8 0h.1m-4.5 3.5h3L12 17l-1.5-1.5Z');

// [home] away() (2026-12-13): the dog is inside the cottage. 🐕 then flies to the cottage (a small 🏠 on the button) and the
// off-screen chevron points to the cottage with a little house mark.
export function createViewControl({ H, cam: C, dog, canvas, home, inside = () => true, startHome = true, locked = () => false, away = () => false, door = null, beforeFlight = () => {} }) {
  const camera = H.camera, rc = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), hit = new THREE.Vector3();
  const css = document.createElement('style');
  css.textContent = `
.vc-btns { position: fixed; right: 12px; bottom: calc(max(12px, env(safe-area-inset-bottom)) + 58px); z-index: 31; display: flex; flex-direction: column; gap: 10px; }
.vc-btn { width: 44px; height: 44px; border: 0; background: transparent; color: #fff6e7; display: grid; place-items: center; padding: 0; cursor: pointer; transition: transform .2s; }
.vc-btn svg { width: 27px; height: 27px; filter: drop-shadow(0 1px 3px #30251e); }
.vc-btn.on { transform: scale(1.1); }
.vc-pointer { position: fixed; z-index: 30; width: 44px; height: 44px; margin: -22px 0 0 -22px; border: 0; background: transparent; color: #fff6d8; display: none; padding: 0; place-items: center; }
.vc-pointer svg { width: 26px; height: 26px; filter: drop-shadow(0 1px 2px #372c348c); }
.vc-btn.vc-dog { position: relative; }
.vc-btn .vc-away { display: none; position: absolute; right: 1px; bottom: 1px; width: 13px; height: 13px; }
.vc-btn.away .vc-away { display: block; }
.vc-pointer .vc-house { position: absolute; width: 18px; height: 18px; display: none; filter: drop-shadow(0 1px 2px #372c348c); }
.vc-pointer.away .vc-house { display: block; }`;   /* [home] */
  document.head.appendChild(css);
  const box = document.createElement('div'); box.className = 'vc-btns';
  box.innerHTML = `<button type="button" class="vc-btn vc-dog" aria-label="강아지 따라가기" title="강아지 따라가기">${dogIcon}${homeIcon('vc-away')}</button><button type="button" class="vc-btn vc-home" aria-label="집으로" title="집으로">${homeIcon()}</button>`;
  (document.getElementById('map-hud') || document.body).appendChild(box);   // [mobile] in the 9:16 frame like the other buttons: on tall phones 🏠 straddled the frame edge and covered ⓘ
  const pointer = document.createElement('button');
  pointer.type = 'button';
  pointer.className = 'vc-pointer';
  pointer.setAttribute('aria-label', '강아지 쪽으로');
  pointer.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m5.5 2.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    + homeIcon('vc-house');   // [home]
  document.body.appendChild(pointer);
  const chevron = pointer.firstElementChild, house = pointer.querySelector('.vc-house');
  const bDog = box.querySelector('.vc-dog'), bHome = box.querySelector('.vc-home');
  for (const el of [box, pointer]) for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) el.addEventListener(ev, (e) => e.stopPropagation());

  const followDog = () => { beforeFlight(); if (locked()) return; if (away()) { const d = door?.() ?? home; C.flyTo(d[0], d[1], { dur: 1.1 }); return; } C.flyTo(0, 0, { dur: 0.9, toDog: true }); };   // [home] at home: to the cottage
  const goHome = () => { beforeFlight(); if (!locked()) C.flyTo(home[0], home[1], { dur: 1.1 }); };
  bDog.addEventListener('click', followDog); bHome.addEventListener('click', goHome); pointer.addEventListener('click', followDog);

  // ---- drag: the ground point under the finger stays under it ------------------------------------------------------
  const groundAt = (cx, cy) => { const r = canvas.getBoundingClientRect(); v2.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); camera.updateMatrixWorld(); rc.setFromCamera(v2, camera);
    plane.constant = -C.state.focus.y; return rc.ray.intersectPlane(plane, hit) ? [hit.x, hit.z] : null; };
  const downs = new Map(); let drag = null, vel = [0, 0];
  const moveFocus = (dx, dz) => {   // stays over open ground: slides along the edge (x only, z only) instead of crossing it
    const f = C.state.focus; if (inside(f.x + dx, f.z + dz)) return C.panBy(dx, dz);
    if (inside(f.x + dx, f.z)) return C.panBy(dx, 0); if (inside(f.x, f.z + dz)) return C.panBy(0, dz); C.panBy(0, 0); };
  const endMouse = (id) => {
    downs.delete(id);
    if (drag?.id === id) { drag = null; vel = [0, 0]; }
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  };
  let mouseId = null;
  const releaseMouse = () => {
    if (mouseId === null) return;
    const id = mouseId;
    mouseId = null;
    endMouse(id);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (locked() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.pointerType === 'mouse') {
      mouseId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
    }
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (downs.size > 1) drag = null;
    else { drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, t: performance.now() }; vel = [0, 0]; }
  });
  // the camera shows the focus of its last update (camF); the drag keeps the start's ground point (A0) under the finger
  const camF = [0, 0];
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === mouseId && (!(e.buttons & 1) || e.clientX < 0 || e.clientY < 0
        || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight)) releaseMouse();
    if (locked() || !drag || e.pointerId !== drag.id || downs.size > 1) return;
    if (!drag.on) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 9) return; const a = groundAt(e.clientX, e.clientY); if (!a) return;
      drag.on = true; drag.F0 = [camF[0], camF[1]]; drag.A0 = a; drag.prev = [C.state.focus.x, C.state.focus.z]; return; }
    const p = groundAt(e.clientX, e.clientY); if (!p) return;
    const px = p[0] + drag.F0[0] - camF[0], pz = p[1] + drag.F0[1] - camF[1];   // where the finger is, seen from the start's camera
    const fx = drag.F0[0] + drag.A0[0] - px, fz = drag.F0[1] + drag.A0[1] - pz, f = C.state.focus;
    const now = performance.now(), dt = Math.max(0.008, (now - drag.t) / 1000); drag.t = now;
    const bx = f.x, bz = f.z; moveFocus(fx - f.x, fz - f.z); vel = [vel[0] * 0.4 + (f.x - bx) / dt * 0.6, vel[1] * 0.4 + (f.z - bz) / dt * 0.6];
  });
  const up = (e) => { if (e.pointerId === mouseId) { releaseMouse(); return; } downs.delete(e.pointerId); if (drag && e.pointerId === drag.id) { if (!drag.on || performance.now() - drag.t > 120) vel = [0, 0]; drag = null; } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', (e) => { if (e.pointerId === mouseId) releaseMouse(); });
  window.addEventListener('pointerup', (e) => { if (e.pointerId === mouseId) releaseMouse(); }, true);
  window.addEventListener('pointercancel', (e) => { if (e.pointerId === mouseId) releaseMouse(); }, true);
  window.addEventListener('blur', releaseMouse);
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerId === mouseId) releaseMouse(); });

  if (startHome) { C.state.follow = false; C.state.focus.x = home[0]; C.state.focus.z = home[1]; }
  const v3 = new THREE.Vector3();
  return {
    hold() { releaseMouse(); drag = null; downs.clear(); vel = [0, 0]; pointer.style.display = 'none'; },
    followDog, goHome, get following() { return C.state.follow || !!C.state.fly?.follow; },
    /** every frame, after the camera update: the glide after a flick, the buttons' state, the pointer pointing to the dog */
    update(dt) {
      camF[0] = C.state.focus.x; camF[1] = C.state.focus.z;
      const out = away();   // [home]
      bDog.classList.toggle('on', this.following && !out);
      if (bDog.classList.contains('away') !== out) { bDog.classList.toggle('away', out); const l = out ? '강아지는 집에 있어요 (집 보기)' : '강아지 따라가기'; bDog.setAttribute('aria-label', l); bDog.title = l;
        pointer.classList.toggle('away', out); pointer.setAttribute('aria-label', out ? '강아지는 집에 있어요' : '강아지 쪽으로'); }
      if (locked()) return;
      if (!drag && (vel[0] || vel[1]) && !C.state.follow && !C.state.fly) { moveFocus(vel[0] * dt, vel[1] * dt); const k = Math.exp(-dt * 4); vel = [vel[0] * k, vel[1] * k]; if (Math.hypot(...vel) < 0.3) vel = [0, 0]; }
      if (this.following && !out) { pointer.style.display = 'none'; return; }
      camera.updateMatrixWorld(); v3.set(dog.position.x, dog.position.y + 1.6, dog.position.z).project(camera);
      const off = v3.z > 1 || Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1;
      if (!off) { pointer.style.display = 'none'; return; }
      const rect = canvas.getBoundingClientRect(), W = rect.width, Hh = rect.height;
      const sx = (v3.x + 1) / 2 * W, sy = (1 - v3.y) / 2 * Hh;
      // to the edge along the line from the centre, inside a margin clear of the top pills and the bottom bar
      const cx = W / 2, cy = Hh / 2, dx = (v3.z > 1 ? -1 : 1) * (sx - cx), dy = (v3.z > 1 ? -1 : 1) * (sy - cy), mx = 34, top = 70, bot = 80;
      const k = Math.min(dx ? ((dx > 0 ? W - mx : mx) - cx) / dx : Infinity, dy ? ((dy > 0 ? Hh - bot : top) - cy) / dy : Infinity);
      pointer.style.display = 'grid'; pointer.style.left = `${rect.left + cx + dx * k}px`; pointer.style.top = `${rect.top + cy + dy * k}px`;
      chevron.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      if (out) { const a = Math.atan2(dy, dx); house.style.transform = `translate(${-Math.cos(a) * 17}px, ${-Math.sin(a) * 17}px)`; }   // [home] the house mark on the inner side
    },
  };
}
