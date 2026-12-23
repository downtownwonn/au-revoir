// Au revoir - time of day: 낮 (day) / 노을 (dusk) / 밤 (night), switched live while walking (garden-light-experiment).
// Only light changes: the key (sun / moon) colour, strength and direction, the fill, the sky light, the paper shadow
// colour, the final grade (exposure, tint, haze, shadow tint) and the lamps. The map, the dog, the camera and the
// garden theme are untouched; any theme works under any time of day.
//   DAY   = the scene's own light, read at start (config.js LIGHT / LENS: the current look, unchanged)
//   DUSK  = warm low sun (~17 deg up) -> long shadows, warm grade, lanterns just lit
//   NIGHT = soft blue moonlight, lantern pools, glowing windows, and a soft light that follows the dog so the dog,
//           the path and the bridge's entrance stay readable
// The lamp lights are created once at start (intensity 0 by day): adding lights later would recompile every material.
import * as THREE from 'three';
import { PAPER_LIGHT } from './base/papercraft/lib/paperkit-3d.js';

const POST_KEYS = ['exposure', 'contrast', 'saturation', 'shadowLift', 'tint', 'shadowTint', 'aoTint', 'haze', 'hazeStart', 'hazeEnd', 'hazeAmount', 'vignette', 'vignetteColor'];

export const TIMES = [
  { id: 'dawn', name: '새벽' },
  { id: 'morning', name: '아침' },
  { id: 'day', name: '낮' },
  { id: 'dusk', name: '노을' },
  { id: 'night', name: '밤' },
];

const PRESETS = {
  // weather experiment: dawn and morning, both with a little mist (the post-pass haze = distance fog; near things stay clear)
  dawn: {   // before sunrise: cool lavender light from low in the east (right), a soft mist over the garden, lanterns still lit
    key: '#ffd8cc', ki: 1.3, dir: [0.85, 0.22, 0.4], fill: '#9aa4d8', fi: 0.55, sky: '#c8cce8', skyG: '#7a7c98', si: 0.8,
    leak: '#5a5a90', wrap: 0.4, trans: 0.25, transTint: '#c0a8d0',
    post: { exposure: 0.98, contrast: 1.0, saturation: 0.9, shadowLift: 0.1, tint: [0.98, 0.98, 1.04], shadowTint: '#3a3a6a', aoTint: '#4a4a7a',
      haze: '#dcdcee', hazeStart: 8, hazeEnd: 60, hazeAmount: 0.45, vignette: 0.06, vignetteColor: '#20203a' },
    lamps: 0.55, glow: 1.6, dogLight: 0.3, bridgeLight: 0.4, dogEnv: 0.12, dogTint: [0.9, 0.9, 0.98],
  },
  morning: {   // just after sunrise: fresh, bright, warm sun from the east, a light mist still lying in the distance
    key: '#fff0d6', ki: 2.5, dir: [0.8, 0.45, 0.42], fill: '#d8e2f4', fi: 0.75, sky: '#f2f2f4', skyG: '#c8ccb8', si: 0.55,
    leak: '#8a7aa8', wrap: 0.32, trans: 0.35, transTint: '#ffd0a0',
    post: { exposure: 0.95, contrast: 1.06, saturation: 1.04, shadowLift: 0.07, tint: [1.02, 1.0, 0.99], shadowTint: '#5c5688', aoTint: '#7c74b0',
      haze: '#f2f0ea', hazeStart: 12, hazeEnd: 70, hazeAmount: 0.36, vignette: 0, vignetteColor: '#3a3048' },
    lamps: 0, glow: 1, dogLight: 0, bridgeLight: 0, dogEnv: 0.28, dogTint: [1.0, 0.98, 0.95],
  },
  dusk: {   // warm, low (~14 deg) sun from the left: long soft shadows; lanterns just lit
    key: '#ffc28e', ki: 2.7, dir: [-0.86, 0.45, 0.32], fill: '#f2b8b0', fi: 0.8, sky: '#ffdcc4', skyG: '#a88a80', si: 0.75,
    leak: '#b8707a', wrap: 0.34, trans: 0.5, transTint: '#ffa070',
    post: { exposure: 0.95, contrast: 1.05, saturation: 1.06, shadowLift: 0.1, tint: [1.05, 0.975, 0.96], shadowTint: '#7a5070', aoTint: '#8a5a70',
      haze: '#f8c09c', hazeStart: 40, hazeEnd: 110, hazeAmount: 0.24, vignette: 0.04, vignetteColor: '#3a2030' },
    lamps: 0.3, glow: 1.3, dogLight: 0, bridgeLight: 0, dogEnv: 0.1, dogTint: [1.0, 0.9, 0.8],
  },
  night: {  // soft blue moon, warm lantern pools, lit windows; a soft light on the dog and the bridge's near entrance
    key: '#b4c4ff', ki: 0.75, dir: [-0.5, 0.85, 0.35], fill: '#5a70b8', fi: 0.35, sky: '#4c62b0', skyG: '#1c2034', si: 0.6,
    leak: '#20296a', wrap: 0.42, trans: 0.12, transTint: '#8090c0',
    post: { exposure: 0.98, contrast: 1.06, saturation: 0.95, shadowLift: 0.06, tint: [0.93, 0.96, 1.06], shadowTint: '#121a44', aoTint: '#1c2658',
      haze: '#141d44', hazeStart: 30, hazeEnd: 95, hazeAmount: 0.55, vignette: 0.14, vignetteColor: '#080a20' },
    lamps: 1, glow: 2.6, dogLight: 0.7, bridgeLight: 1, dogEnv: 0.05, dogTint: [0.74, 0.78, 0.92],
  },
};

/**
 * createLighting(H, { lamps: [[x, y, z, k, dist]], dog, dogMaterial, pool })
 *  lamps: warm lantern / window lights (k scales the strength), all created now, dark by day.
 *  pool (2026-12-09, optional): only that many lights, moved to the lamps nearest the dog (a big map's many lamps;
 *  the light count, so the shaders, never change; a light moving to another lamp fades out and in). Absent = every lamp lit.
 *  usable(x, z): only those lamps take a pool light (e.g. not in a locked zone). poolAt: { position } to light round (a free
 *  camera's view); absent = the dog.
 */
export function createLighting(H, { lamps = [], bridgeAt = null, dog = null, dogMaterial = null, duration = 1.2, pool = 0, usable = null, poolAt = null } = {}) {
  const { scene } = H, post = window.__papercraft.post;
  // the harness keeps its lights to itself: find them (the key casts the shadow)
  const dirs = scene.children.filter((o) => o.isDirectionalLight), key = dirs.find((l) => l.castShadow), fill = dirs.find((l) => l !== key);
  const sky = scene.children.find((o) => o.isHemisphereLight);
  const spots = lamps.map(([x, y, z, k = 1, d = 10]) => ({ x, y, z, k, d })), POOL = pool > 0 && spots.length > pool ? pool : 0;
  const lampLights = (POOL ? spots.slice(0, POOL) : spots).map(({ x, y, z, k, d }) => { const P = new THREE.PointLight('#ffb070', 0, d, 1.2); P.position.set(x, y, z); P.userData.k = k; P.userData.fade = 1; scene.add(P); return P; });
  let lampLevel = 0, poolT = 1;   // lampLevel: the time of day's lamp strength (put)
  const dogLight = new THREE.PointLight('#fff0dc', 0, 11, 1.0); scene.add(dogLight);   // follows the dog (night only)
  const bridgeLight = new THREE.PointLight('#ffe2bc', 0, 9, 1.2); if (bridgeAt) bridgeLight.position.set(...bridgeAt); scene.add(bridgeLight);   // the bridge's near entrance (no lamp model)
  const glows = [];   // emissive card: windows, lantern glass
  scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m?.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() && !glows.some((g) => g.m === m)) glows.push({ m, base: m.emissiveIntensity }); });

  // DAY: exactly what the scene starts with
  const dirOf = () => key.position.clone().sub(key.target.position).normalize();
  const hex = (c) => '#' + c.getHexString();
  const DAY = { key: hex(key.color), ki: key.intensity, dir: dirOf().toArray(), fill: hex(fill.color), fi: fill.intensity, sky: hex(sky.color), skyG: hex(sky.groundColor), si: sky.intensity,
    leak: hex(PAPER_LIGHT.leak.value), wrap: PAPER_LIGHT.wrap.value, trans: PAPER_LIGHT.trans.value, transTint: hex(PAPER_LIGHT.transTint.value),
    post: Object.fromEntries(POST_KEYS.map((k) => [k, Array.isArray(post.o[k]) ? [...post.o[k]] : post.o[k]])),
    lamps: 0, glow: 1, dogLight: 0, bridgeLight: 0, dogEnv: dogMaterial ? dogMaterial.envMapIntensity : 0, dogTint: [1, 1, 1] };
  const dogBase = dogMaterial ? dogMaterial.color.clone() : null;   // the scene sets 0.9 grey: tints multiply that
  // near a lamp (lanterns, the cottage's lit windows) the dog takes that warm light; in the dark it keeps the time's tint
  // (round 3: "at night, near the house or a street lamp the dog should brighten to match; in the dark it is right as is")
  const LAMP_TINT = [1.1, 1.0, 0.85], LAMP_ENV = 0.34, NEAR = 1.6, FAR = 6;   // world units: full warmth inside NEAR, none past FAR
  let lampNear = 0;   // smoothed 0..1
  const lampFactorAt = (x, z) => { let n = 0; for (const Lp of spots) { const d = Math.hypot(Lp.x - x, Lp.z - z), t = Math.min(1, Math.max(0, (FAR - d) / (FAR - NEAR))); n = Math.max(n, t * t * (3 - 2 * t) * Math.min(1, Lp.k)); } return n; };
  function applyDog(P) {
    if (!dogMaterial) return;
    const n = lampNear * P.lamps;   // lamps are off by day, faint at dusk, full at night
    const tint = P.dogTint.map((v, i) => v + (LAMP_TINT[i] - v) * n);
    dogMaterial.envMapIntensity = P.dogEnv + (Math.max(P.dogEnv, LAMP_ENV) - P.dogEnv) * n;
    dogMaterial.color.setRGB(dogBase.r * tint[0], dogBase.g * tint[1], dogBase.b * tint[2]);
  }
  const PRE = { day: DAY, ...PRESETS };
  for (const p of Object.values(PRESETS)) for (const k of POST_KEYS) if (p.post[k] === undefined) p.post[k] = DAY.post[k];

  // blending: every value is interpolated from where it is now to the target
  const cA = new THREE.Color(), cB = new THREE.Color();
  const mixC = (a, b, t) => '#' + cA.set(a).lerp(cB.set(b), t).getHexString();
  const mixV = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : mixC(a, b, t));
  const mixP = (A, B, t) => { const o = {}; for (const k of Object.keys(B)) o[k] = k === 'post' ? Object.fromEntries(POST_KEYS.map((q) => [q, mixV(A.post[q], B.post[q], t)])) : mixV(A[k], B[k], t); return o; };
  let cur = structuredClone(DAY), from = cur, to = cur, k = 1, dur = duration;   // [ob3] dur = this blend's length
  const state = { time: 'day', blend: 1, weather: { kind: 'clear', level: 0, overcast: 0 } };
  // ---- weather on top of the time of day: an overcast sky (dimmer key, softer and greyer light, more haze) ---------
  // overcast 0..1, eased over ~1.5 s; rain greys and darkens, snow brightens and whitens the haze
  let wTarget = 0, wNow = 0, wKind = 'clear';
  const WX = { rain: { haze: '#aeb8c6', tint: [0.97, 1.0, 1.04], expo: -0.05 }, snow: { haze: '#e6eaf2', tint: [0.99, 1.0, 1.03], expo: 0.03 } };
  function weathered(P) {
    const o = wNow; if (o <= 0.001 || wKind === 'clear') return P;
    const W = WX[wKind], Q = { ...P, post: { ...P.post } };
    Q.ki = P.ki * (1 - 0.6 * o); Q.key = mixC(P.key, '#dde2ea', o);
    Q.fi = P.fi * (1 + 0.3 * o); Q.fill = mixC(P.fill, '#c8cfdc', o);
    Q.si = P.si * (1 + 0.4 * o); Q.sky = mixC(P.sky, '#d8dde6', 0.8 * o); Q.skyG = mixC(P.skyG, '#8a909c', 0.6 * o);
    Q.leak = mixC(P.leak, '#5a6478', 0.7 * o);
    const q = Q.post;
    q.saturation = P.post.saturation * (1 - 0.3 * o); q.contrast = P.post.contrast * (1 - 0.08 * o); q.exposure = P.post.exposure * (1 + W.expo * o);
    q.haze = mixC(P.post.haze, W.haze, 0.65 * o); q.hazeAmount = Math.max(P.post.hazeAmount, 0.18 + 0.42 * o);
    q.hazeStart = Math.min(P.post.hazeStart, 40 - 26 * o); q.hazeEnd = Math.min(P.post.hazeEnd, 110 - 50 * o);
    q.tint = P.post.tint.map((v, i) => v + (W.tint[i] - v) * 0.6 * o);
    return Q;
  }

  function put(P0) {
    const P = weathered(P0);
    key.color.set(P.key); key.intensity = P.ki;
    const dist = key.position.distanceTo(key.target.position), d = new THREE.Vector3(...P.dir).normalize();
    key.position.copy(key.target.position).addScaledVector(d, dist);   // fitShadow keeps this offset as the view moves
    fill.color.set(P.fill); fill.intensity = P.fi;
    sky.color.set(P.sky); sky.groundColor.set(P.skyG); sky.intensity = P.si;
    PAPER_LIGHT.leak.value.set(P.leak); PAPER_LIGHT.wrap.value = P.wrap; PAPER_LIGHT.trans.value = P.trans; PAPER_LIGHT.transTint.value.set(P.transTint);
    Object.assign(post.o, P.post); post.apply();
    lampLevel = P.lamps; for (const L of lampLights) L.intensity = 12 * L.userData.k * P.lamps * L.userData.fade;
    for (const g of glows) g.m.emissiveIntensity = g.base * P.glow;
    dogLight.intensity = 3.6 * P.dogLight; bridgeLight.intensity = 4 * P.bridgeLight;
    // the dog's felt also takes a fixed white studio reflection (envMap): turn it down and tint the felt with the time of day,
    // or the dog stays day-bright at dusk and night while the garden darkens around it
    applyDog(P);
  }
  // the pool: every 0.4 s the lamps nearest the dog are wanted; a light on a lamp no longer wanted fades out, then moves to
  // a wanted lamp that has none and fades in (0.5 s each way)
  function poolStep(dt) {
    const p = (poolAt || dog).position;
    if ((poolT -= dt) <= 0) { poolT = 0.4; const want = spots.filter((s) => !usable || usable(s.x, s.z)).map((s) => [s, Math.hypot(s.x - p.x, s.z - p.z)]).sort((a, b) => a[1] - b[1]).slice(0, POOL).map(([s]) => s);
      for (const L of lampLights) L.userData.want = want.includes(L.userData.spot ?? (L.userData.spot = spots.find((s) => s.x === L.position.x && s.z === L.position.z))); 
      L.wanted = want; }
    for (const Lt of lampLights) {
      const ud = Lt.userData; if (ud.want === false) { ud.fade = Math.max(0, ud.fade - dt / 0.5);
        if (ud.fade === 0) { const free = (L.wanted || []).find((s) => !lampLights.some((o) => o.userData.spot === s)); if (free) { ud.spot = free; ud.k = free.k; Lt.distance = free.d; Lt.position.set(free.x, free.y, free.z); ud.want = true; } } }
      else ud.fade = Math.min(1, ud.fade + dt / 0.5);
      Lt.intensity = 12 * ud.k * lampLevel * ud.fade; }
  }
  const L = {
    state, TIMES, lampLights, dogLight, bridgeLight, get lampCount() { return spots.length; },
    // [ob3] 2026-12-13 (approved): optional per-call `duration` (s; default the createLighting option, 1.2 s). A set() during
    // a long blend starts from the blended state now (from = cur), so nothing jumps; lamps / glows / the dog follow it (put)
    set(time, { instant = false, duration: d = duration } = {}) {
      if (!PRE[time]) return; state.time = time; from = cur; to = PRE[time]; k = instant ? 1 : 0; dur = Math.max(0.05, d);
      if (instant) { cur = structuredClone(to); put(cur); }
    },
    update(dt) {
      if (POOL && dog && lampLevel > 0) poolStep(dt);
      if (dog) { const p = dog.position; dogLight.position.set(p.x - 1.2, p.y + 5.5, p.z + 2.6);
        lampNear += (lampFactorAt(p.x, p.z) - lampNear) * (1 - Math.exp(-dt / 0.35)); state.lampNear = lampNear; applyDog(cur); }
      if (Math.abs(wTarget - wNow) > 1e-4) {   // weather eases on its own clock, also while no time-of-day blend runs
        wNow += Math.sign(wTarget - wNow) * Math.min(Math.abs(wTarget - wNow), dt / 1.5); if (wNow <= 1e-4 && wTarget === 0) { wNow = 0; wKind = 'clear'; }
        state.weather.now = +wNow.toFixed(3); if (k >= 1) put(cur);
      }
      if (k >= 1) return;
      k = Math.min(1, k + dt / dur); const e = k * k * (3 - 2 * k);
      cur = mixP(from, to, e); put(cur); state.blend = k;
    },
    get current() { return cur; },
    /** weather on top of the time of day: kind 'clear' | 'rain' | 'snow', overcast 0..1 (eased) */
    setWeather(kind, overcast, { instant = false } = {}) { if (kind !== 'clear') wKind = kind; wTarget = kind === 'clear' ? 0 : overcast;
      state.weather = { kind, overcast }; if (instant) { wNow = wTarget; if (wTarget === 0) wKind = 'clear'; put(cur); } },
  };
  return L;
}
