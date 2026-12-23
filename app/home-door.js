// Au revoir app - the dog goes home and comes out again (2026-12-13, user). The schedule is app/home-time.js.
//
// Going home: when its outside stretch is over and it is free (no touch / menu / unlock / outing / opening), it walks to the
// cottage's front door by the map's own routes, turns to the door, the door swings open (the opening's hinge and warm
// doorway, opening.js cottageDoor), it walks up to the doorway and gently fades into a soft white glow there ([house4]
// 2026-12-14, user: no shrinking; it is never cut by a clipping plane), and the door closes.
// While it is home the map has no dog: it waits inside, hidden, its brain held; the room shows it asleep on its cushion.
// Coming out ([house4] 2026-12-14, user: "too much jumping"): the door opens, a "뿅", it appears in front of the door out of
// the same soft white glow at almost its own size, with one small bounce, walks a few calm steps onto the path, turns to us,
// wags and sends a paper heart when it is in view; the door closes, then its brain.
// An unlock that is due, the time-lapse, or ?demo=1's "밖에 나가기" bring it out at once; it never goes home during them.
import * as THREE from 'three';
import { cottageDoor, greetingStop, heart } from './opening.js';
import { pop } from './pop-sound.js';
import { createHomeTime } from './home-time.js';
import { currentPhase } from './progress.js';

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const S0 = 0.9;   // [house4] coming out: from 0.9 of its size, a light ease-out with a ~2 % overshoot (was 0.42 + a big ease-out-back)
const popScale = (u) => { if (u >= 1) return 1; const c = 0.6, k = u - 1; return S0 + (1 - S0) * (1 + (c + 1) * k * k * k + c * k * k); };
// [house4] the soft white glow (2026-12-14, user): the dog's own materials take on a warm white (emissive, a uniform only: no
// shader change) and a round soft glow sprite just in front of it veils it; at the glow's peak the dog is hidden / shown.
const WHITE = new THREE.Color('#fff8ec');
let glowTex = null;
function glowSprite() {
  if (!glowTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,251,242,1)'); gr.addColorStop(0.35, 'rgba(255,248,232,.85)'); gr.addColorStop(0.7, 'rgba(255,244,222,.3)'); gr.addColorStop(1, 'rgba(255,244,222,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(cv); glowTex.colorSpace = THREE.SRGBColorSpace; }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  s.visible = false; s.renderOrder = 5; s.userData.dynamic = true; return s;
}

export function mountHomeDoor({ H, Q, cottage, dog, an, pet, LEAD, walk, leadTo, stopWalk, drive, setHeading, groundY, BODY, wagMax,
  camCtl, house, free, phase, night, opening = () => false, pendingUnlock = () => false, unfolding = () => false, say = null, demoPanel = null }) {
  const door = cottageDoor(cottage);
  if (!door) { console.warn('home: the cottage door was not found; the dog stays outside'); return null; }
  const fast = Q.get('home') === 'fast';
  const phaseNow = () => { const p = phase(); try { return p >= 7 && currentPhase() >= 8 ? 8 : p; } catch { return p; } };   // all zones open + phase 8 reached
  const T = createHomeTime({ phase: phaseNow, night, scale: fast ? 20 : 1, start: Q.get('home') === 'in' ? 'home' : Q.get('home') === 'out' ? 'out' : null });
  const base = dog.scale.x;
  const fwd = new THREE.Vector3(), doorAt = new THREE.Vector3(); let yaw = 0;
  const INSIDE = BODY.half * 1.25 + 0.4;   // the dog's centre this far behind the door while it is home
  const REAR = BODY.half * 1.5 + 0.12;     // centre -> tail end (+ the glow sheet), at its own size
  const FRONT = BODY.half * 2 + 1.3;       // where it stands to go in, in front of the door
  function measure() {
    cottage.updateWorldMatrix(true, false);
    fwd.set(0, 0, 1).transformDirection(cottage.matrixWorld).setY(0).normalize();
    doorAt.set(1.35, 0, 0.17).applyMatrix4(cottage.matrixWorld); doorAt.y = 0; yaw = Math.atan2(fwd.x, fwd.z);
  }
  const at = (d) => new THREE.Vector3(doorAt.x + fwd.x * d, 0, doorAt.z + fwd.z * d);
  const ahead = (p) => (p.x - doorAt.x) * fwd.x + (p.z - doorAt.z) * fwd.z;
  const hold = () => { LEAD.on = true; LEAD.t = 0; };
  const place = (p) => { dog.position.set(p.x, 0, p.z); dog.position.y = groundY(p.x, p.z); };
  const still = () => {};   // drive.f while the scene must not move the dog
  const S = { phase: 'out', t: 0, tries: 0 };
  const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
  // [house4] white fade: w = 0 (its own colours) .. 1 (white); g = the glow sprite's strength 0..1
  const tints = new Map(), glow = glowSprite(), boxS = new THREE.Box3(), cen = new THREE.Vector3(), toCam = new THREE.Vector3();
  H.scene.add(glow);
  function whiten(w) {
    if (w > 0) dog.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m?.emissive) continue;
      let s = tints.get(m); if (!s) { s = { c: m.emissive.clone(), i: m.emissiveIntensity }; tints.set(m, s); }
      m.emissive.copy(s.c).lerp(WHITE, w); m.emissiveIntensity = s.i + (1 - s.i) * w; } });
    else { for (const [m, s] of tints) { m.emissive.copy(s.c); m.emissiveIntensity = s.i; } tints.clear(); }
  }
  let glowSize = 0;
  function veil(g) {
    if (g <= 0.001) { glow.visible = false; return; }
    if (!glowSize) { const v = dog.visible; dog.visible = true; boxS.setFromObject(dog); dog.visible = v; const sz = boxS.getSize(cen); glowSize = Math.max(sz.x, sz.y, sz.z) * 1.2; }
    cen.set(dog.position.x, dog.position.y + glowSize * 0.3, dog.position.z);
    toCam.copy(H.camera.position).sub(cen).normalize().multiplyScalar(glowSize * 0.4);   // just in front of the dog, so it veils it
    glow.position.copy(cen).add(toCam); glow.scale.setScalar(glowSize * (0.85 + 0.15 * g)); glow.material.opacity = 0.85 * g; glow.visible = true;
  }
  const onScreen = () => { const v = dog.position.clone().setY(dog.position.y + 1.4).project(H.camera); return Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9 && v.z < 1; };

  // ---- the states ------------------------------------------------------------------------------------------------------
  function beHome() {   // inside, hidden, held
    measure(); drive.f = still; dog.visible = false; dog.scale.setScalar(base); whiten(0); veil(0); place(at(-INSIDE)); setHeading(yaw); an.setGait('stand'); an.setWag(0);
    door.set(0); S.phase = 'home'; S.t = 0; hold(); house?.setDogHome(true);
  }
  function goIn() {
    if (S.phase !== 'out') return false;
    measure(); S.phase = 'walk'; S.t = 0; S.tries = 0; hold(); an.setWag(0);
    const p = at(FRONT); if (!leadTo(p.x, p.z)) { S.phase = 'approach'; an.setGait('walk'); }
    return true;
  }
  function comeOut() {
    if (S.phase !== 'home') return false;
    measure(); S.phase = 'open'; S.t = 0; S.d = 0; S.walking = false; hold();
    const P0 = at(BODY.half * 0.3), P1 = at(1.8), P2 = greetingStop(P1);
    S.route = [P0, P1, P2]; S.len = [0, P0.distanceTo(P1), P0.distanceTo(P1) + P1.distanceTo(P2)];
    return true;
  }
  const routeAt = (d) => { const R = S.route, L = S.len; d = Math.max(0, Math.min(L[2], d)); const i = d <= L[1] ? 1 : 2; return R[i - 1].clone().lerp(R[i], (d - L[i - 1]) / (L[i] - L[i - 1] || 1)); };

  H.onStep((t, dt) => {
    S.t += dt;
    const tl = window.__timelapse?.active;
    if (S.phase === 'out') {
      if (opening()) return;
      if (tl) { if (T.where !== 'out') T.set('out'); return; }
      if (T.due() && free()) { if (!goIn()) T.flip(); }
      return;
    }
    if (S.phase === 'home') {
      hold(); drive.f = still; dog.visible = false;
      if (!unfolding() && (tl || pendingUnlock() || T.due())) { if (tl || pendingUnlock()) T.set('home'); comeOut(); }   // never while the cottage is still unfolding
      return;
    }
    if (S.phase === 'walk' || S.phase === 'approach') {   // to the spot in front of the door
      hold();
      const p = at(FRONT), dist = Math.hypot(p.x - dog.position.x, p.z - dog.position.z);
      if (tl || pendingUnlock()) { stopWalk(); drive.f = null; S.phase = 'out'; LEAD.t = 0; T.set('out'); return; }   // never during an unlock / the time-lapse
      if (S.phase === 'approach') {   // no route: straight there (short, by the cottage)
        drive.f = (v, dt2) => { const h = Math.atan2(p.x - dog.position.x, p.z - dog.position.z); setHeading(turnTo(dog.rotation.y, h, 1 - Math.exp(-dt2 * 6)));
          const step = Math.min(dist, Math.max(1.4, v) * dt2); dog.position.x += Math.sin(h) * step; dog.position.z += Math.cos(h) * step; };
        if (dist < 0.35) { drive.f = still; an.setGait('stand'); S.phase = 'face'; S.t = 0; S.h0 = dog.rotation.y; }
        return;
      }
      if (walk.mode === 'idle') {
        if (dist < 1.2) { S.phase = 'face'; S.t = 0; S.h0 = dog.rotation.y; drive.f = still; an.setGait('stand'); }
        else if (++S.tries > 2 || !leadTo(p.x, p.z)) { S.phase = 'approach'; an.setGait('walk'); }
      } else if (S.t > 40) { stopWalk(); S.phase = 'approach'; an.setGait('walk'); }
      return;
    }
    if (S.phase === 'face') {   // turn to the door, the door swings open
      hold(); drive.f = still;
      const inward = yaw + Math.PI, here = new THREE.Vector3(dog.position.x, 0, dog.position.z);
      setHeading(turnTo(S.h0, inward, ease(S.t / 0.8)));
      door.set(1.72 * ease((S.t - 0.25) / 1.2));
      if (S.t > 1.45) { S.phase = 'enter'; S.t = 0; S.d0 = ahead(here); S.side = (here.x - doorAt.x) * fwd.z - (here.z - doorAt.z) * fwd.x; an.setGait('walk'); an.setWag(0); }   // no wag: its reaction doodle would linger over the shut door
      return;
    }
    if (S.phase === 'enter') {   // [house4] it walks up to the doorway (its own size) and fades into a soft white glow there
      hold();
      const END = BODY.half * 1.15;   // its nose at the doorway: never into the wall
      const u = Math.min(1, S.t / 1.6), d = S.d0 + (Math.min(S.d0, END) - S.d0) * (1 - (1 - u) * (1 - u)), side = S.side * (1 - ease(Math.min(1, u * 1.6)));
      drive.f = () => { const p = at(d); dog.position.set(p.x + fwd.z * side, 0, p.z - fwd.x * side); dog.position.y = groundY(dog.position.x, dog.position.z); };
      setHeading(yaw + Math.PI);
      const w = ease((u - 0.3) / 0.6); whiten(w); veil(ease((u - 0.45) / 0.55));
      if (u >= 1) { dog.visible = false; whiten(0); S.phase = 'shut'; S.t = 0; drive.f = still; an.setGait('stand'); }
      return;
    }
    if (S.phase === 'shut') {   // the glow fades out where it was, the door closes behind it
      hold(); drive.f = still;
      veil(1 - ease(S.t / 0.8));
      door.set(1.72 * (1 - ease(S.t / 1.3)));
      if (S.t > 1.4) { T.where === 'out' ? T.flip() : T.set('home'); if (camCtl.state.follow) camCtl.follow(false); beHome(); }
      return;
    }
    if (S.phase === 'open') {   // the opening's pop-out: the door swings out, the dog hops out small and springs to size
      hold();
      const u = S.t / 1.5; door.set(1.72 * ease(u) + (u > 1 ? 0.05 * Math.sin((u - 1) * 9) * Math.exp(-(u - 1) * 5) : 0));
      if (S.t > 0.9 && !S.walking) { S.walking = true; S.pop = 0; S.h = yaw; pop(); an.setWag(Math.min(wagMax - 1, 2)); an.setGait('walk');   // [house4] a calm walk (was a run)
        drive.f = (v, dt2) => { S.d += Math.max(1.3, v) * dt2 * (0.35 + 0.65 * ease(S.pop / 0.8));
          const need = REAR * dog.scale.x / base; while (S.d < S.len[2] && ahead(routeAt(S.d)) < need) S.d += 0.02;   // all of it in front of the door
          const p = routeAt(S.d), q = routeAt(S.d + 1.1); dog.visible = true;
          dog.position.set(p.x, 0, p.z); dog.position.y = groundY(p.x, p.z);
          const want = Math.atan2(q.x - p.x, q.z - p.z); if (S.d < S.len[2] - 0.05) S.h = turnTo(S.h, want, 1 - Math.exp(-dt2 * 7)); setHeading(S.h); }; }
      if (S.walking) { S.pop = Math.min(1, S.pop + dt / 0.8); dog.scale.setScalar(base * popScale(S.pop)); if (S.pop < 0.6) dog.position.y += 0.12 * Math.sin(Math.PI * S.pop / 0.6);   // [house4] one small bounce (was 0.9 up)
        whiten(1 - ease(S.pop / 0.75)); veil(1 - ease(S.pop / 0.6)); }
      if (S.walking && S.d >= S.len[2]) { drive.f = null; dog.scale.setScalar(base); an.setGait('stand'); S.phase = 'look'; S.t = 0; S.yaw = S.h;
        const c = H.camera.position, toCam = Math.atan2(c.x - dog.position.x, c.z - dog.position.z), dd = Math.atan2(Math.sin(toCam - S.h), Math.cos(toCam - S.h));
        S.lookYaw = S.h + Math.max(-1.5, Math.min(1.5, dd * 0.9)); house?.setDogHome(false); }
      return;
    }
    if (S.phase === 'look') {   // it turns to us, tilts its head and wags; the door closes behind it
      hold();
      if (S.pop < 1) { S.pop = Math.min(1, S.pop + dt / 0.8); whiten(1 - ease(S.pop / 0.75)); veil(1 - ease(S.pop / 0.6)); }   // [house4] a short walk: the fade finishes here
      setHeading(S.yaw + (S.lookYaw - S.yaw) * ease(Math.min(1, S.t / 0.9)));
      if (S.t > 0.9 && !S.tilted) { S.tilted = true; an.tilt(); an.setWag(wagMax - 1); }
      if (S.t > 1.15 && !S.hearted) { S.hearted = true; if (onScreen() && !document.documentElement.classList.contains('in-house')) heart(H, dog.position.clone().setY(dog.position.y + BODY.half * 2.4)); }
      if (S.t > 0.5) door.set(1.72 * (1 - ease((S.t - 0.5) / 1.3)));
      if (S.t > 2.2) { door.set(0); an.setWag(0); whiten(0); veil(0); S.tilted = S.hearted = false; S.phase = 'out'; S.t = 0; LEAD.t = 0;   // the usual rule hands it back to its brain 2 s later
        if (T.where === 'home') T.flip(); }
    }
  });

  // ---- start: where the saved schedule says (the opening and the time-lapse always start outside) -------------------------
  if (opening() || window.__timelapse?.active) { if (T.where !== 'out') T.set('out'); house?.setDogHome(false); }
  else if (T.where === 'home') beHome();
  else house?.setDogHome(false);

  // ---- ?demo=1: "집에 들어가기 / 밖에 나가기" in the ⏱ panel -------------------------------------------------------------------
  if (demoPanel) {
    const box = document.createElement('div');
    box.className = 'pg-home';
    box.innerHTML = '<div class="pg-s pg-home-s"></div><button type="button" data-home="in">집에 들어가기</button><button type="button" data-home="out">밖에 나가기</button>';
    demoPanel.append(box);
    const line = box.querySelector('.pg-home-s');
    const show = () => { const left = Math.max(0, T.until - Date.now()), m = Math.floor(left / 60e3), s = Math.round(left % 60e3 / 1e3);
      line.textContent = `${S.phase === 'home' ? '집 안' : S.phase === 'out' || S.phase === 'look' ? '밖' : S.phase === 'open' ? '나오는 중' : '들어가는 중'} · 다음 바뀜 ${m}분 ${s}초`; };
    setInterval(() => { if (!demoPanel.hidden) show(); }, 1000); show();
    box.addEventListener('click', (e) => {
      const k = e.target.closest('[data-home]')?.dataset.home; if (!k) return;
      if (k === 'in' && S.phase === 'out' && !window.__timelapse?.active) { if (walk.mode !== 'idle') stopWalk(); if (!goIn()) say?.('', '지금은 바빠요'); }
      if (k === 'out' && S.phase === 'home') comeOut();
      show();
    });
  }

  const api = {
    state: S, schedule: T, goIn, comeOut,
    /** the dog is inside (the map shows no dog): the 🐕 button and the chevron point to the cottage */
    get away() { return S.phase === 'home' || S.phase === 'shut' || (S.phase === 'open' && !dog.visible); },
    /** an unlock waits while the dog is going in, inside, or coming out */
    blocking() { return S.phase !== 'out' && S.phase !== 'look'; },
  };
  window.__home = api;
  return api;
}
