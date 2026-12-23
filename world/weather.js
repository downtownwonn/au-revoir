// Au revoir - WEATHER (garden-weather-experiment): 맑음 / 비 / 눈, each 약 (light) / 중 (medium) / 강 (heavy), and the low
// morning mist. Everything here lives IN THE GARDEN (world positions), not on a screen overlay: drops / flakes fall in a
// box round the dog (what the camera sees) and in a second, nearer box between the camera and the dog (they read bigger:
// depth). When the dog runs on, the ones left behind are moved ahead again (recycled), so the camera passes through them.
// Rain: pastel blue streaks of mixed length, splash rings near the dog, a wet ground (palette layer), puddles from 중 up,
//       an overcast sky (lighting.setWeather).
// Snow (round 2): soft round flakes that drift (no paper tumbling) + a few six-armed crystals turning slowly, all facing
//       the camera; in WINTER the lying snow builds up while it falls (the season experiment's snow amount).
// Mist (round 2): soft sheets lying low over the garden at dawn (thicker) and in the morning (thinner).
import * as THREE from 'three';
import * as P2 from './base/papercraft/lib/paperkit-2d.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const WEATHERS = [{ id: 'clear', name: '맑음' }, { id: 'rain', name: '비' }, { id: 'snow', name: '눈' }];
export const LEVELS = [{ id: 1, name: '약' }, { id: 2, name: '중' }, { id: 3, name: '강' }];
// round 5: 강 = round 4's 중, 약 unchanged, 중 halfway between (round 4's 강 was too much)
const V = { 1: 0.33, 2: 0.5, 3: 0.66 };
const RAIN = { count: { 1: 350, 2: 620, 3: 900 }, overcast: { 1: 0.35, 2: 0.47, 3: 0.6 }, puddles: { 1: 0, 2: 7, 3: 14 } };
const SNOWF = { count: { 1: 250, 2: 450, 3: 650 }, crystals: { 1: 8, 2: 13, 3: 18 }, overcast: { 1: 0.25, 2: 0.35, 3: 0.45 }, rate: { 1: 0.006, 2: 0.009, 3: 0.012 }, cap: { 1: 0.55, 2: 0.68, 3: 0.8 } };
const MIST = { dawn: { opacity: 0.28, color: '#ece8f6' }, morning: { opacity: 0.2, color: '#f8f6f0' } };   // round 3: dawn halved (was 0.55); morning kept thinner than dawn
const NEAR_SHARE = 0.16;   // share of drops / flakes in the near box (between the camera and the dog)

/** the wet-ground palette layer: darker, a touch more saturated grass, a dark wet path (r = 0..1) */
export const wetLayer = (r) => (C) => {
  const dk = (c, k) => P2.mix(c, P2.shade(c, -0.22), k);
  return {
    lawn: dk(C.lawn, 0.55 * r), lawn2: dk(C.lawn2, 0.55 * r), meadow: dk(C.meadow, 0.5 * r), page: dk(C.page, 0.5 * r), ground: dk(C.ground, 0.5 * r), mint: dk(C.mint, 0.35 * r),
    path: P2.mix(C.path, '#bcae98', 0.5 * r), pathStone: P2.mix(C.pathStone, '#a8987e', 0.5 * r), water: P2.mix(C.water, '#98aac2', 0.3 * r), waterDk: P2.mix(C.waterDk, '#8094b0', 0.3 * r),
  };
};

// world rules: coverAt(x, z) = the height of a roof / leafy crown above that spot; rain and snow stop there (no splash below)
// focus (2026-12-09, optional): { position } the rain / snow / mist fall round (a free camera's view); absent = the dog
export function createWeather(H, { L, dog, store, lighting, getSeason, getSnow, setSnow, getWind, coverAt = () => -Infinity, focus = null }) {
  const F = focus || dog;
  const { scene } = H, cam = window.__papercraft.camera, rnd = P2.rng(4242), o3 = new THREE.Object3D();
  const state = { kind: 'clear', level: 0, accumulating: false, mist: 0 };
  // the two falling volumes: round the dog, and nearer the camera (40 % of the way from the camera to the dog)
  const FAR = { r: 16, h: 16 }, NEARB = { r: 7, h: 9 };
  const nearCentre = new THREE.Vector3();
  const boxOf = (p) => (p.near ? NEARB : FAR);
  const centre = (p) => (p.near ? nearCentre : F.position);
  function scatter(p, top) {
    const B = boxOf(p), c = centre(p);
    p.x = c.x + (rnd() - 0.5) * 2 * B.r; p.z = c.z + (rnd() - 0.5) * 2 * B.r;
    const base = p.near ? c.y - B.h * 0.5 : 0; p.y = top ? base + B.h * (0.85 + rnd() * 0.3) : base + rnd() * B.h;
  }
  const outside = (p) => { const B = boxOf(p), c = centre(p); return Math.abs(p.x - c.x) > B.r || Math.abs(p.z - c.z) > B.r; };
  const belowBox = (p) => p.near && p.y < nearCentre.y - NEARB.h * 0.5;

  // ---- rain: pastel sky-blue streaks, mixed lengths and widths --------------------------------------------------------
  // round 3: a rounded capsule (no box corners), ~40 % thinner and shorter than round 2
  const MAXR = 1800, dropGeo = new THREE.CapsuleGeometry(0.007, 0.25, 3, 6);   // round 4: half again (r 0.014 / 0.5 long in round 3)
  // round 3: unlit (the scene light greyed the drops into a muddy tone): a clear pastel sky blue of its own; a bit deeper at night
  // round 4: a bright, blue-tinged white, see-through
  const RAIN_DAY = new THREE.Color('#e6f4ff'), RAIN_NIGHT = new THREE.Color('#8fa8cc');
  // depthWrite on: the soft-focus pass blurs by depth; without it a drop took the depth of what lies behind it (often far =
  // fully blurred) and tiny drops vanished
  const dropMat = new THREE.MeshBasicMaterial({ color: RAIN_DAY.clone(), transparent: true, opacity: 0.2, depthWrite: true, fog: false });   // round 5: 20 %
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, MAXR); drops.frustumCulled = false; drops.count = 0; scene.add(drops);
  const D = Array.from({ length: MAXR }, (_, i) => ({ near: (i % 100) < NEAR_SHARE * 100, x: 0, y: 0, z: 0, s: 11 + rnd() * 6, len: 0.55 + rnd() * 0.9, w: 0.7 + rnd() * 0.7 }));
  const MAXS = 140, ringGeo = new THREE.RingGeometry(0.07, 0.11, 16); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshLambertMaterial({ color: '#eef6fc', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, MAXS); rings.frustumCulled = false; scene.add(rings);
  const S = Array.from({ length: MAXS }, () => null); let sNext = 0;
  const blob = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, k = 1 + 0.15 * Math.sin(3 * a) + 0.08 * Math.sin(5 * a + 1); return new THREE.Vector2(Math.cos(a) * 0.55 * k, Math.sin(a) * 0.32 * k); });
  const puddleGeo = new THREE.ShapeGeometry(new THREE.Shape(blob)); puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshLambertMaterial({ color: '#9cb0c8', transparent: true, opacity: 0.55, depthWrite: false });
  const puddleSpots = [];
  for (const [pl, half] of [[L.PATH, 1.25], [L.TRAIL, 0.85]]) for (let i = 0; i < 40; i++) {
    const P = pl.pts, k = Math.floor(rnd() * (P.length - 1)), f = rnd(), [ax, az] = P[k], [bx, bz] = P[k + 1], l = Math.hypot(bx - ax, bz - az) || 1;
    const d = (rnd() - 0.5) * half * 1.1, x = ax + (bx - ax) * f - (bz - az) / l * d, z = az + (bz - az) * f + (bx - ax) / l * d;
    if (L.streamDist(x, z) > 3) puddleSpots.push({ x, z, yaw: Math.atan2(bx - ax, bz - az) + (rnd() - 0.5) * 0.6, s: 0.8 + rnd() * 1.0 });
  }
  const puddles = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleSpots.length); puddles.frustumCulled = false; puddles.renderOrder = 2; puddles.count = 0; scene.add(puddles);
  let puddleGrow = 0;

  // ---- snow: soft round flakes + a few crystals, facing the camera (billboards), drifting -----------------------------
  const MAXF = 1400, MAXC = 32;
  // round 3: unlit pure white (small lit flakes went grey and vanished into the pale garden after the soft-focus pass)
  // round 5: 50 % see-through (still writes depth: sharp at its own distance)
  const flakeMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, fog: false, transparent: true, opacity: 0.5 });
  // round 3: smaller on average by ~1/3 and the biggest by ~1/2 (round 2: r 0.075 x 0.5..1.6, near x1.5); a 0.048 radius
  // went under ~5 px and the soft-focus pass wiped it out, so the small end stays readable
  // round 4: half again (0.062 in round 3)
  const flakes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.031, 10), flakeMat, MAXF); flakes.frustumCulled = false; flakes.count = 0; scene.add(flakes);
  const arm = (a) => { const parts = [new THREE.PlaneGeometry(0.026, 0.3).translate(0, 0.15, 0)];
    for (const [y, l] of [[0.13, 0.09], [0.21, 0.065]]) for (const s of [-1, 1]) parts.push(new THREE.PlaneGeometry(0.018, l).translate(0, l / 2, 0).rotateZ(s * 0.9).translate(0, y, 0));
    return mergeGeometries(parts).rotateZ(a); };
  const crystalGeo = mergeGeometries([0, 1, 2, 3, 4, 5].map((i) => arm(i * Math.PI / 3)).concat([new THREE.CircleGeometry(0.035, 8)])).scale(0.165, 0.165, 1);   // round 4: half again   // round 3: ~35 % smaller again (round 2b: 0.5)
  const crystals = new THREE.InstancedMesh(crystalGeo, flakeMat, MAXC); crystals.frustumCulled = false; crystals.count = 0; scene.add(crystals);
  const Fk = Array.from({ length: MAXF }, (_, i) => ({ near: (i % 100) < NEAR_SHARE * 100, x: 0, y: 0, z: 0, s: 0.8 + rnd() * 0.7, ph: rnd() * 6.28, sw: 0.25 + rnd() * 0.4, sz: 0.65 + rnd() * 0.5 }));
  const Ck = Array.from({ length: MAXC }, (_, i) => ({ near: i % 8 === 0, x: 0, y: 0, z: 0, s: 0.6 + rnd() * 0.4, ph: rnd() * 6.28, sw: 0.3 + rnd() * 0.3, sz: 0.9 + rnd() * 0.6, spin: (rnd() - 0.5) * 1.2 }));

  // ---- mist: soft sheets lying low over the garden (dawn / morning) ---------------------------------------------------
  const mc = document.createElement('canvas'); mc.width = mc.height = 128; { const g = mc.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const mistMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mc), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const mistGeo = new THREE.PlaneGeometry(1, 1); mistGeo.rotateX(-Math.PI / 2);
  const MAXM = 46, mist = new THREE.InstancedMesh(mistGeo, mistMat, MAXM); mist.frustumCulled = false; mist.renderOrder = 4; mist.visible = false; scene.add(mist);
  const M = Array.from({ length: MAXM }, () => ({ x: 0, y: 0, z: 0, sx: 7 + rnd() * 10, sz: 3.5 + rnd() * 5, yaw: (rnd() - 0.5) * 0.6, v: 0.15 + rnd() * 0.25 }));
  const placeMist = (m, anywhere) => { m.x = F.position.x + (anywhere ? (rnd() - 0.5) * 56 : -28 - rnd() * 4); m.z = F.position.z + (rnd() - 0.5) * 50; m.y = 0.35 + rnd() * 1.4; };
  M.forEach((m) => placeMist(m, true));

  // ---- switching ----------------------------------------------------------------------------------------------------
  function set(kind, level = 2) {
    state.kind = kind; state.level = kind === 'clear' ? 0 : level; if (kind !== 'rain') S.fill(null);
    const lv = state.level;
    drops.count = kind === 'rain' ? RAIN.count[lv] : 0;
    flakes.count = kind === 'snow' ? SNOWF.count[lv] : 0; crystals.count = kind === 'snow' ? SNOWF.crystals[lv] : 0;
    puddles.count = kind === 'rain' ? RAIN.puddles[lv] : 0;
    if (puddles.count === 0) puddleGrow = 0;
    lighting.setWeather(kind, kind === 'rain' ? RAIN.overcast[lv] : kind === 'snow' ? SNOWF.overcast[lv] : 0);
    store.setLayer('weather', kind === 'rain' ? wetLayer(V[lv]) : null);   // repaint: wet ground (only rain changes colours)
  }

  let snowAcc = getSnow(), lastPainted = getSnow();
  const camQ = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0);
  // round 4: a floor on the ON-SCREEN size: halved flakes / drops came out at 1.5-2.6 px and under 1 px and simply
  // vanished; whatever is nearer keeps the smaller size, only the far, too-small ones are raised to the floor
  const MIN_FLAKE_PX = 3.0, MIN_DROP_PX = 1.0, bufSize = new THREE.Vector2(); let perPx = 0.01;   // world units per pixel at 1 unit away
  const floorScale = (x, y, z, base, worldSize, minPx) => { const d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z); return Math.max(base, minPx * d * perPx / worldSize); };
  function update(t, dt) {
    const wind = getWind(), dx = F.position.x, dz = F.position.z;
    H.renderer.getDrawingBufferSize(bufSize); perPx = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.max(1, bufSize.y);
    cam.getWorldQuaternion(camQ);
    nearCentre.copy(cam.position).lerp(new THREE.Vector3(dx, F.position.y + 1.5, dz), 0.4);
    // rain
    if (drops.count) {
      dropMat.color.copy(RAIN_DAY).lerp(RAIN_NIGHT, lighting.state.time === 'night' ? 1 : lighting.state.time === 'dusk' ? 0.35 : 0);
      const slant = 0.6 + wind * 2.5;
      for (let i = 0; i < drops.count; i++) {
        const p = D[i]; p.y -= p.s * dt; p.x += slant * dt;
        if (outside(p)) scatter(p, false);
        const gy = L.heightAt(p.x, p.z);
        const roof = coverAt(p.x, p.z);
        if (p.y <= gy || p.y <= roof || belowBox(p)) {
          if (roof === -Infinity && p.y <= gy && !p.near && Math.abs(p.x - dx) < 9 && Math.abs(p.z - dz) < 9 && rnd() < 0.5 && L.streamDist(p.x, p.z) > 1.2) { S[sNext] = { x: p.x, y: gy + 0.04, z: p.z, born: t }; sNext = (sNext + 1) % MAXS; }
          scatter(p, true);
        }
        o3.position.set(p.x, p.y + 0.25, p.z); o3.rotation.set(0, 0, -Math.atan2(slant, p.s)); { const w = floorScale(p.x, p.y, p.z, p.w, 0.014, MIN_DROP_PX); o3.scale.set(w, p.len, w); } o3.updateMatrix(); drops.setMatrixAt(i, o3.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < MAXS; i++) {
      const s = S[i]; let k = 0;
      if (s && drops.count) { const age = t - s.born; if (age < 0.35) k = 0.4 + age / 0.35 * 1.4; else S[i] = null; o3.position.set(s.x, s.y, s.z); }
      o3.rotation.set(0, 0, 0); o3.scale.setScalar(k); o3.updateMatrix(); rings.setMatrixAt(i, o3.matrix);
    }
    rings.instanceMatrix.needsUpdate = true; rings.visible = drops.count > 0;
    if (puddles.count) {
      puddleGrow = Math.min(1, puddleGrow + dt / 4);
      for (let i = 0; i < puddles.count; i++) { const q = puddleSpots[i]; o3.position.set(q.x, L.heightAt(q.x, q.z) + 0.035, q.z); o3.rotation.set(0, q.yaw, 0); o3.scale.setScalar(q.s * puddleGrow * (0.7 + 0.3 * V[state.level])); o3.updateMatrix(); puddles.setMatrixAt(i, o3.matrix); }
      puddles.instanceMatrix.needsUpdate = true;
    }
    // snow: drift down with a gentle side-to-side sway; flakes always face the camera, crystals turn slowly in that plane
    const fall = (p, mesh, i, spin) => {
      p.y -= p.s * dt; p.x += (Math.sin(t * 0.9 + p.ph) * p.sw + wind * 1.0) * dt; p.z += Math.cos(t * 0.7 + p.ph) * p.sw * 0.4 * dt;
      if (outside(p)) scatter(p, false);
      if (p.y <= L.heightAt(p.x, p.z) || p.y <= coverAt(p.x, p.z) || belowBox(p)) scatter(p, true);
      o3.position.set(p.x, p.y, p.z); o3.quaternion.copy(camQ); if (spin) o3.quaternion.multiply(tmpQ.setFromAxisAngle(zAxis, p.ph + t * p.spin));
      o3.scale.setScalar(floorScale(p.x, p.y, p.z, p.sz, spin ? 0.1 : 0.062, MIN_FLAKE_PX)); o3.updateMatrix(); mesh.setMatrixAt(i, o3.matrix);   // world size: diameter
    };
    // crystals (round 5): flutter like a falling leaf - a wide side-to-side swing, slowing at each end of the swing and
    // falling fastest through the middle, now and then lifted by the air; tilted with the swing and turning slowly
    const flutter = (p, i) => {
      const w = 0.9 + (p.ph % 0.6), sw = Math.sin(t * w + p.ph), lift = Math.max(0, Math.sin(t * 0.23 + p.ph * 3) - 0.85) * 4;
      p.y -= (p.s * 0.55 * (0.25 + 0.75 * Math.abs(Math.cos(t * w + p.ph))) - lift * 0.6) * dt;
      p.x += (Math.cos(t * w + p.ph) * 1.4 * w + wind * 1.4) * dt; p.z += Math.sin(t * 0.5 * w + p.ph) * 0.5 * dt;
      if (outside(p)) scatter(p, false);
      if (p.y <= L.heightAt(p.x, p.z) || p.y <= coverAt(p.x, p.z) || belowBox(p)) scatter(p, true);
      o3.position.set(p.x, p.y, p.z); o3.quaternion.copy(camQ);
      o3.quaternion.multiply(tmpQ.setFromAxisAngle(zAxis, p.ph + t * p.spin * 0.6 + sw * 0.9));   // rocks with the swing, slowly turns
      o3.quaternion.multiply(tmpQ.setFromAxisAngle(xAxis, sw * 0.8));                             // tips over and back like a leaf
      o3.scale.setScalar(floorScale(p.x, p.y, p.z, p.sz, 0.1, MIN_FLAKE_PX)); o3.updateMatrix(); crystals.setMatrixAt(i, o3.matrix);
    };
    if (flakes.count) {
      for (let i = 0; i < flakes.count; i++) fall(Fk[i], flakes, i, false);
      for (let i = 0; i < crystals.count; i++) flutter(Ck[i], i);
      flakes.instanceMatrix.needsUpdate = true; crystals.instanceMatrix.needsUpdate = true;
      // in winter the lying snow builds up while it falls (small steps: each step repaints the ground evenly)
      state.accumulating = getSeason() === 'winter' && snowAcc < SNOWF.cap[state.level];
      if (state.accumulating) {
        snowAcc = Math.min(SNOWF.cap[state.level], Math.max(snowAcc, getSnow()) + SNOWF.rate[state.level] * dt);
        if (snowAcc - lastPainted >= 0.05 || snowAcc >= SNOWF.cap[state.level] && snowAcc > lastPainted) { setSnow(snowAcc); lastPainted = snowAcc; }
      }
    } else { state.accumulating = false; snowAcc = getSnow(); lastPainted = snowAcc; }
    // mist: target by the time of day, eased over ~2 s; the sheets drift slowly downwind and are recycled round the dog
    const want = MIST[lighting.state.time];
    state.mist += ((want ? want.opacity : 0) - state.mist) * (1 - Math.exp(-dt / 0.7));
    mistMat.opacity = state.mist; mist.visible = state.mist > 0.01;
    if (want) mistMat.color.set(want.color);
    if (mist.visible) {
      for (let i = 0; i < MAXM; i++) {
        const m = M[i]; m.x += (m.v + wind * 0.6) * dt;
        if (m.x - dx > 30 || Math.abs(m.z - dz) > 28 || dx - m.x > 34) placeMist(m, Math.abs(m.z - dz) > 28 || dx - m.x > 34);
        o3.position.set(m.x, L.heightAt(m.x, m.z) + m.y, m.z); o3.rotation.set(0, m.yaw, 0); o3.scale.set(m.sx, 1, m.sz); o3.updateMatrix(); mist.setMatrixAt(i, o3.matrix);
      }
      mist.instanceMatrix.needsUpdate = true;
    }
  }
  return { state, set, update, WEATHERS, LEVELS,
    stats: () => ({ kind: state.kind, level: state.level, drops: drops.count, flakes: flakes.count, crystals: crystals.count, puddles: puddles.count, splashesNow: S.filter(Boolean).length,
      snow: +getSnow().toFixed(2), accumulating: state.accumulating, mist: +state.mist.toFixed(2), nearShare: NEAR_SHARE }) };
}
