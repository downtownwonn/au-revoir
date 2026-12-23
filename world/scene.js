// AU REVOIR - OFFICIAL INTEGRATED WORLD (world/, integration 2026-11-29) = garden/ (map session, kept as is) +
//   dog-library/ (6 official breeds: ?dog=milk|dachshund|corgi|pom|jindo|border-collie) + Performance v1.1 (perfkit:
//   base/harness.js and base/papercraft/lib/paperkit-3d.js are the v1.1 files; perf/ = perfkit modules; ?q=high|medium|low|auto,
//   ?batch=0 ?caps=0 ?half=0 ?hao=0, ?hud=1 the measuring panel). Changes vs garden/scene.js are marked [world].
// (below: the garden/ header)
// AU REVOIR - the MAIN GARDEN (garden/). The default garden of the project from 2026-11-28.
// Integrates the map work of the garden experiments, each at its latest version (sources stay read-only):
//   garden-theme-experiment   6 garden themes, preview / apply / cancel, saved (localStorage 'aurevoir.gardenTheme.v1')
//   garden-light-experiment   wind on flowers and reeds (+ rare strong gusts), time of day, lanterns / lit windows, the dog
//                             taking the light (warmer near lamps at night)
//   garden-season-experiment  four seasons (colour layer + shapes), snow amount / banks, paw prints, falling leaves,
//                             autumn dragonflies (half size)
//   garden-weather-experiment clear / rain / snow x light / medium / heavy, wet ground, puddles, snow builds up in winter,
//                             dawn / morning mist, the 3-row settings menu (<= 25 % of the screen opened)
// URL options: ?season=spring|summer|autumn|winter  ?time=dawn|morning|day|dusk|night  ?weather=rain|snow&level=1..3
//              ?wind=0  ?snow=0..1 (lying snow, winter)  ?reset (forget the saved theme)  ?motion=stand
// Defaults: 기본 정원 theme (or the saved one), 봄, 낮, 맑음, wind on.
import * as P2 from './base/papercraft/lib/paperkit-2d.js';
import { createHarness } from './base/harness.js';
import { LIGHT, LENS, VIEW, STOCK, FOCUS } from './base/config.js';
import * as L from './base/layout.js';
import { makePieces } from './pieces-themed.js';
import { createDogCamera } from './base/dog-camera.js';
import { THEMES, createThemeStore } from './themes.js';
import { mountThemeUI } from './settings-ui.js';
import { createWind } from './wind.js';
import { createLighting, TIMES } from './lighting.js';
import { SEASONS, SEASON_LAYER, SNOW, createSeasonDecor } from './seasons.js';
import { createSeasonLife } from './season-life.js';
import { createWeather, WEATHERS, LEVELS } from './weather.js';
import { createAnchors } from './eco/anchors.js';
import { createEcosystem } from './eco/core.js';
import * as SP from './eco/species.js';
import { gardenMap } from './eco/maps/garden.js';
import { createWorldRules, dogBody } from './world-rules.js';
import { mountDogUI } from './dog-ui.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadDog, loadBreeds, WAG_LEVELS } from '../dog-library/index.js';   // [world] the official dog library
import { fixZeroNormals, bakeStatic } from './perf/static-batch.js';        // [world] perfkit
import { createShadowBox } from './perf/shadow-box.js';
import { createQuality } from './perf/quality.js';
import { createSwayBatch, createToggleBatch } from './perf/plant-batch.js';   // [world] live plants batched (wind in the shader, seasonal crowns)
import { mountDevUI } from './dev-ui.js';

const Qd = new URLSearchParams(location.search);
if (Qd.get('hud') === '1') import('./perf/hud.js');   // [world] perfkit measuring panel (test only, folded)
const STORE_KEY = 'aurevoir.gardenTheme.v1';
if (Qd.has('reset')) localStorage.removeItem(STORE_KEY);

// the theme store decides the first palette; painting is wired once the garden exists
let painter = null;
const store = createThemeStore({ key: STORE_KEY, apply: (C) => painter?.(C) });
// the season is a palette LAYER over the theme (set before the first build, so the garden is built in its season)
const SEASON0 = SEASONS.some((x) => x.id === Qd.get('season')) ? Qd.get('season') : 'spring';
if (Qd.has('snow')) SNOW.amount = Math.min(1, Math.max(0, Number(Qd.get('snow')) || 0));   // ?snow=1: preview after a heavy snowfall
store.setLayer('season', SEASON_LAYER[SEASON0]);
let seasonDecor = null;
const C0 = store.effective();

const H = createHarness({ ground: C0.ground, stock: STOCK, view: VIEW, light: LIGHT, lens: LENS, play: false, focus: FOCUS,
  bounds: { x0: -50, x1: 50, z0: -60, z1: 32 }, testView: { dist: 30, target: [-4, 1.5, -6] } });

// ---- the printed ground (same drawing as garden6), reprintable for a new palette ------------------------------------
const NEAR_LAWN = [[-50, 8], [-20, 9.5], [-8, 6.5], [2, 6.8], [12, 4.5], [24, 1], [50, -2], [50, 40], [-50, 40]];
const drawGround = (C) => ({ g, ppu, X, Z, rnd, bandOf }) => {
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); };
  g.fillStyle = C.page; g.fillRect(0, 0, g.canvas.width * 4, g.canvas.height * 4); poly(NEAR_LAWN, C.lawn); poly(L.GARDEN.lawn, C.lawn); poly(L.MEADOW_POLY, C.meadow);
  poly([[-50, -12], [50, -14], [50, -60], [-50, -60]], C.lawn);
  const half = (t) => L.streamHalf(t);
  poly(bandOf(L.STREAM.pts, (t) => half(t) + 0.5), C.waterRim);
  poly(bandOf(L.STREAM.pts, half), C.water);
  poly(bandOf(L.STREAM.pts, (t) => half(t) * 0.45), C.waterDk);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.09 * ppu; g.lineCap = 'round';
  for (let k = 0; k < 70; k++) { const i = Math.floor(rnd() * L.STREAM.pts.length), [x, z] = L.STREAM.pts[i], ox = (rnd() - 0.5) * 2, l = 0.5 + rnd() * 0.8; g.beginPath(); g.moveTo(X(x + ox - l / 2), Z(z + ox * 0.2)); g.lineTo(X(x + ox + l / 2), Z(z + ox * 0.2 - 0.15)); g.stroke(); }
  for (const [pl, w] of [[L.PATH, 1.25], [L.TRAIL, 0.85]]) {
    poly(bandOf(pl.pts, w), C.path);
    for (let i = 0; i < pl.pts.length; i += 1) { const [x, z] = pl.pts[i], s = (0.28 + rnd() * 0.12) * w; g.fillStyle = C.pathStone; g.beginPath(); g.ellipse(X(x + (rnd() - 0.5) * w), Z(z), s * ppu, s * 0.72 * ppu, rnd(), 0, 7); g.fill(); }
  }
};
// printGround adds two meshes (the printed sheet and the plain card beyond it): keep them to swap on a reprint
function printGround(C) {
  const before = new Set(H.scene.children); H.printGround(drawGround(C));
  const added = H.scene.children.filter((o) => !before.has(o));
  for (const o of added) if (o.geometry?.parameters?.width === 800) o.material.color.set(C.ground);   // the plain card beyond (harness gives it the start colour)
  return added;
}
let groundMeshes = printGround(C0);

const K = makePieces(H, C0, { heightAt: L.heightAt });
const PLANTS = { flowers: [], reeds: [], trees: [], bushes: [], stones: [] };
{ const kf = K.flowers, kr = K.reeds;
  K.flowers = (kind, x, z, o) => { const g = kf(kind, x, z, o); PLANTS.flowers.push({ g, x, z }); return g; };
  K.reeds = (x, z, o) => { const g = kr(x, z, o); PLANTS.reeds.push({ g, x, z }); return g; };
  const kb = K.bush, ks = K.stone;
  K.bush = (x, z, o) => { const g = kb(x, z, o); PLANTS.bushes.push({ g, x, z }); return g; };
  K.stone = (x, z, o) => { const g = ks(x, z, o); PLANTS.stones.push({ g, x, z }); return g; };
  const kt = K.tree; K.tree = (x, z, o) => { const g = kt(x, z, o); PLANTS.trees.push({ g, x, z, variant: o?.variant ?? 0 }); return g; }; }
// [world] perfkit flags: the cottage (its printed materials are swapped on a theme change) and the bridge (rebuilt) stay unbatched
{ const kc = K.cottage, kb = K.stoneBridge; K.cottage = (...a) => { const g = kc(...a); g.userData.dynamic = true; return g; }; K.stoneBridge = (...a) => { const g = kb(...a); g.userData.dynamic = true; return g; }; }
let BRIDGE = null;
// creatures' interaction anchors (ecosystem-experiment): register every piece as it is built, measure after
// world rules (garden/RULES.md): every piece the kit builds is registered by kind; shapes are measured after building
const RULES = createWorldRules({ heightAt: L.heightAt }); RULES.wrapKit(K);
// water: the stream is not walkable (its widest half is ~2.1 incl. the bank rim); crossed only on the bridge deck
RULES.setWater((x, z) => L.streamDist(x, z) - 2.0);
const ANCH = createAnchors(); ANCH.wrapKit(K, ['flowers', 'bush', 'tree', 'fence', 'cottage', 'bench', 'lantern', 'birdhouse', 'mailbox', 'stone']);
const C = K.C;   // colour tokens: the scene's own colour uses (terrain) recolour with the pieces
H.setHero(H.popup(null, null, { node: new H.THREE.Group(), height: 0.1, x: 0, z: 20 }));

// ---- terrain and pieces: verbatim from garden6 (same rng seeds and order -> same placement) --------------------------
L.TERRAIN.forEach(([, , , , n], i) => {
  for (let k = 0; k < n; k++) K.terrainSheet(L.contour(i, k), K.mix(C.lawn2, C.mint, k / Math.max(1, n) * 0.7), k * L.STEP, L.STEP);
});
const rnd = P2.rng(77);
L.TREES.forEach(([x, z, s, v], i) => K.tree(x, z, { scale: s, variant: v, seed: i }));
for (const [x, z, s, v] of [[-3, -24, 1.1, 0], [6, -26, 1.0, 2], [-15, -21, 1.0, 1], [16, -22, 1.1, 0], [27, -18, 1.0, 1], [-28, -16, 1.0, 2], [24, -9, 0.9, 2], [-21, -12, 0.9, 1]]) K.tree(x, z, { scale: s, variant: v, seed: 40 + x });
K.cottage(L.HOUSE.x, L.HOUSE.z, L.HOUSE);
for (const [x, z, s] of L.GARDEN.bushes) K.bush(x, z, { scale: s * 1.1, yaw: rnd() * 6.28 });
for (const [x, z, kind] of L.GARDEN.beds) { K.flowers(kind, x, z, { yaw: rnd() * 6.28 }); K.flowers(kind === 'daisy' ? 'cosmos' : 'daisy', x + 1.4, z + 0.8, { scale: 0.85, yaw: rnd() * 6.28 }); }
for (const [x, z, yaw] of L.GARDEN.fence) K.fence(x, z, yaw);
K.mailbox(...L.GARDEN.mailbox); K.birdhouse(...L.GARDEN.birdhouse);
for (const [x, z] of L.GARDEN.lanterns) K.lantern(x, z);
for (const [x, z] of L.GARDEN.stones) K.stone(x, z, { scale: 0.8 });
K.roseArch(L.ARCH.x, L.ARCH.z, L.ARCH.yaw);
{ let best = null; for (const [x, z] of L.PATH.pts) { const d = L.streamDist(x, z); if (!best || d < best.d) best = { x, z, d }; }
  const i = L.PATH.pts.findIndex(([x, z]) => x === best.x && z === best.z), a = L.PATH.pts[Math.max(0, i - 2)], b = L.PATH.pts[Math.min(L.PATH.pts.length - 1, i + 2)];
  K.stoneBridge(best.x, best.z, Math.atan2(b[0] - a[0], b[1] - a[1]), 7.4); BRIDGE = { x: best.x, z: best.z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), span: 7.4 }; }
K.bench(L.BENCH.x, L.BENCH.z, L.BENCH.yaw); K.lantern(L.BENCH.x + 2.1, L.BENCH.z + 0.2);
for (const [x, z, s] of L.BANK_STONES) K.stone(x, z, { scale: s, yaw: rnd() * 6.28 });
for (const [x, z] of L.REEDS) K.reeds(x, z, { scale: 0.8 + rnd() * 0.3 });
for (let k = 0; k < 12; k++) { const i = 10 + Math.floor(rnd() * (L.STREAM.pts.length - 20)), [x, z] = L.STREAM.pts[i]; if (L.pathDist(x, z) > 3) K.pad(x + (rnd() - 0.5) * 1.4, z + (rnd() - 0.5) * 0.6, 0.7 + rnd() * 0.5); }
const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const kindAt = (x, z) => { const n = x + Math.sin(z * 0.7) * 1.8 + (rnd() - 0.5) * 2.2; return L.trailDist(x, z) < 2.6 ? 'tulip' : n < 8.5 ? 'lavender' : n < 13 ? 'cosmos' : 'daisy'; };
for (let z = L.MEADOW.z0; z <= L.MEADOW.z1; z += 1.7) for (let x = L.MEADOW.x0; x <= L.MEADOW.x1; x += 1.8) {
  const px = x + (rnd() - 0.5) * 1.2, pz = z + (rnd() - 0.5) * 1.0;
  if (!inPoly(L.MEADOW_POLY, px, pz) || !L.clear(px, pz, 0.2) || rnd() < 0.12) continue;
  K.flowers(kindAt(px, pz), px, pz, { scale: 1.0 + rnd() * 0.3, yaw: rnd() * 6.28 });
}
for (const [x, z] of [[17.5, -10.5], [6, -12], [20, -5], [4.5, -15.5], [11, -16]]) K.bush(x, z, { scale: 1.1, yaw: rnd() * 6.28 });
for (let i = 0; i < L.NEAR.length; i++) {
  const [kind, , , s] = L.NEAR[i], p = H.groundAt(-1.05 + i / (L.NEAR.length - 1) * 2.1, -1); if (!p) continue;
  const x = p.x + (rnd() - 0.5) * 1.5, z = p.z - 2 + rnd() * 2.5;
  if (L.streamDist(x, z) < 2.4 || L.pathDist(x, z) < 1.6) continue;
  if (kind === 'bush') K.bush(x, z, { scale: s * 1.5 }); else if (kind === 'stone') K.stone(x, z, { scale: s * 1.4 });
  else K.flowers(kind, x, z, { scale: s * 1.8, yaw: rnd() * 6.28 });
}

H.start();
const pc = window.__papercraft;
pc.step(4);
RULES.build();   // measure the solids / air volumes / covers on the built pieces
// (garden6's resize hook called pc.step(), which STOPS the real-time loop: right for its static diorama, but it froze
// this live walk on any window resize / phone rotation. The harness already handles resize; the loop keeps running.)

// ---- the painter: the ONLY thing a theme change does --------------------------------------------------------------
painter = (P) => {
  const t0 = performance.now();
  const old = groundMeshes; groundMeshes = printGround(P);
  for (const o of old) { H.scene.remove(o); o.geometry.dispose(); o.material.map?.dispose(); o.material.normalMap?.dispose(); o.material.dispose(); }
  K.setPalette(P); seasonDecor?.recolor(P);
  H.scene.background.set(P.ground); document.documentElement.style.background = P.ground;
  window.__lastPaintMs = Math.round(performance.now() - t0);
};
document.documentElement.style.background = C0.ground;

// ---- [world] the dog: dog-library (6 official breeds), size from the breed's heightMeters (Milk 0.40 m = 3.6 = 150 %),
// garden6's spot and contact shadow. Default: milk. The material is the dog's own (never batched / shared).
const BREEDS = await loadBreeds(), DOG_ID = BREEDS.some((b) => b.id === Qd.get('dog')) ? Qd.get('dog') : 'milk';
const DOG = { x: Number(Qd.get('x') ?? 3.6), z: Number(Qd.get('z') ?? -3.3), yaw: Number(Qd.get('yaw') ?? 0.45) };
const DOG_ENV = new H.THREE.PMREMGenerator(H.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const pet = await loadDog(DOG_ID, { env: DOG_ENV, seed: 5 }); window.__pet = pet;
const src = pet.skinned, bb = src.geometry.boundingBox, k = pet.worldScale;
const BODY = dogBody((bb.max.z - bb.min.z) * k, (bb.max.x - bb.min.x) * k);   // world rules: the dog's capsule
const dog = pet.root;
dog.rotation.y = DOG.yaw; dog.position.set(DOG.x, L.heightAt(DOG.x, DOG.z), DOG.z); H.scene.add(dog); window.__dog = dog;
{ const blob = (size, r0, mid, a0, a1, rgb) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), h = size / 2, gr = g.createRadialGradient(h, h, r0, h, h, h);
    gr.addColorStop(0, `rgba(${rgb},${a0})`); gr.addColorStop(mid, `rgba(${rgb},${a1})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, size, size); return new H.THREE.CanvasTexture(c); };
  const fw = (bb.max.x - bb.min.x) * k * 1.25, fl = (bb.max.z - bb.min.z) * k * 1.05;
  const sh = new H.THREE.Mesh(new H.THREE.PlaneGeometry(fw, fl), new H.THREE.MeshBasicMaterial({ map: blob(256, 6, 0.45, 0.62, 0.32, '82,66,104'), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.03, 0); sh.renderOrder = 1; dog.add(sh);
  const cp = new H.THREE.Mesh(new H.THREE.PlaneGeometry(fw * 0.62, fl * 0.62), new H.THREE.MeshBasicMaterial({ map: blob(128, 2, 0.6, 0.7, 0.35, '70,52,88'), transparent: true, depthWrite: false }));
  cp.rotation.copy(sh.rotation); cp.position.set(0, 0.035, 0); cp.renderOrder = 2; dog.add(cp); }
pc.step(1 / 60);

// ---- the walk: garden6's play camera + shared animator (imported read-only from newmodel-pipeline/anim) -------------
const camCtl = createDogCamera(H, dog); window.__dogCamera = camCtl;
const an = pet.animator; window.__anim = an;   // [world] dog-library animator (same API as v5; eyes, body details and mouth come with it)
// ---- the walk: 자동 산책 (the trail, as before) / 이동 (where the player taps: a world-rules path round solids and water,
// over the bridge) / 멈춤; motions from the shared animator (called, never changed) ----------------------------------
const route = [[0.4, -1.6], [3.5, -3.6], [7.5, -4.4], [11.5, -6.2], [15, -9]]; let wp = 2, dir = 1, heading = dog.rotation.y;
const walk = { mode: Qd.get('motion') === 'stand' ? 'idle' : 'auto', gait: 'walk', path: null, k: 0, goal: null, best: Infinity, since: 0, wag: 0 };
function goTo(x, z) {
  const p = RULES.findPath(dog.position.x, dog.position.z, x, z, BODY.r); if (!p || p.length < 2) return false;
  walk.mode = 'go'; walk.path = p; walk.k = 1; walk.goal = p[p.length - 1]; walk.best = Infinity; walk.since = 0;
  an.standUp(); an.setGait(walk.gait); return true;
}
function stopWalk() { walk.mode = 'idle'; walk.path = null; an.setGait('stand'); }
const STILL = { sit: () => an.sit(), lie: () => an.lie(), sleep: () => an.sleep(), sniff: () => an.sniff({ duration: 4 }), sniffGround: () => an.sniffGround({ duration: 4 }),
  stretch: () => an.stretch(), tilt: () => an.tilt(), stand: () => an.standUp() };
const act = (a) => {
  if (a === 'walk' || a === 'run') { walk.gait = a; if (walk.mode !== 'idle') an.setGait(a); return; }   // the speed for moving
  if (a === 'auto') { walk.mode = 'auto'; walk.path = null; an.standUp(); an.setGait(walk.gait); return; }
  if (a === 'stop') { stopWalk(); return; }
  if (a === 'wake') { an.wake(); return; }
  if (a === 'wag') { walk.wag = (walk.wag + 1) % WAG_LEVELS.length; an.setWag(walk.wag); return; }
  if (a.startsWith('wag')) { walk.wag = +a.slice(3); an.setWag(walk.wag); return; }
  if (STILL[a]) { if (walk.mode !== 'idle') stopWalk(); else an.setGait('stand'); STILL[a](); }
};
window.__act = act; window.__goTo = goTo; window.__walk = walk;
{ const m = Qd.get('motion'); if (m && m !== 'walk') act(m === 'stand' ? 'stop' : m); else an.setGait('walk'); }
const kk = k;
H.onStep((t, dt) => {
  const v = an.update(dt).velocity * kk;
  let target = null;
  if (walk.mode === 'auto') {
    const [tx, tz] = route[wp]; if (Math.hypot(tx - dog.position.x, tz - dog.position.z) < 0.6) { if (wp + dir < 0 || wp + dir >= route.length) dir = -dir; wp += dir; }
    target = route[wp];
  } else if (walk.mode === 'go') {
    const [tx, tz] = walk.path[walk.k], last = walk.k === walk.path.length - 1, d = Math.hypot(tx - dog.position.x, tz - dog.position.z);
    if (d < (last ? 0.45 : 0.8)) { if (last) stopWalk(); else walk.k++; }
    else {   // stuck (pressed against something for 3 s without getting nearer): find a new path once, else stop
      if (d < walk.best - 0.05) { walk.best = d; walk.since = 0; } else if ((walk.since += dt) > 3) { const g = walk.goal; if (!goTo(g[0], g[1])) stopWalk(); }
    }
    target = walk.mode === 'go' ? walk.path[walk.k] : null;
  }
  if (v > 1e-3) {
    // world rules: the way ahead must be clear of solids and water; plants are soft (they part); decks set the height
    const want = target ? RULES.steerDog(dog.position.x, dog.position.z, Math.atan2(target[0] - dog.position.x, target[1] - dog.position.z), BODY) : heading;
    const dh = Math.atan2(Math.sin(want - heading), Math.cos(want - heading)); heading += dh * (1 - Math.exp(-dt * (v > 4 ? 2.5 : 3.5))); dog.rotation.y = heading;
    dog.position.x += Math.sin(heading) * v * dt; dog.position.z += Math.cos(heading) * v * dt; RULES.pushOut(dog.position, heading, BODY);
  }
  dog.position.y = RULES.groundY(dog.position.x, dog.position.z);
  camCtl.update(dt);
});
pc.resume();

// ---- wind: every flower in the garden (v1 had only those beside the bridge: the meadow by the dog stood still) and the
// small grass (reeds) at the water's edge
const wind = createWind();
// the dog pushes through flowers and reeds (they lean away and stand up again ~2 s after it has passed)
wind.setPusher(() => ({ x: dog.position.x, z: dog.position.z, yaw: dog.rotation.y, half: BODY.half, r: BODY.r }));
for (const { g, x, z } of PLANTS.flowers) {
  for (const f of g.children) {   // one flower = a group standing on its stem foot; its head is the highest child group
    if (!f.isGroup || !f.children.some((c) => c.isMesh && c.geometry.type === 'CylinderGeometry')) continue;   // skip the base leaves
    const head = f.children.filter((c) => c.isGroup).sort((a, b) => b.position.y - a.position.y)[0] || null;
    wind.add(f, { kind: 'flower', x, z, head });
  }
}
for (const { g, x, z } of PLANTS.reeds) for (const blade of g.children) wind.add(blade, { kind: 'reed', x, z });
wind.enabled = Qd.get('wind') !== '0';

// ---- [world] Performance v1.1 (perfkit/README.md order): fixZeroNormals -> anchors -> dynamic flags -> bakeStatic ->
// shadow box + quality tiers. Later-built things (season shapes, weather, prints, creatures, the dog) are never batched.
window.__zeroNormalsFixed = fixZeroNormals(H.scene);
ANCH.build();   // creatures' anchors are measured on the individual pieces BEFORE the bake
for (const { g } of PLANTS.flowers) g.userData.sway = true;            // wind + the dog parting them
for (const { g } of PLANTS.reeds) g.userData.sway = true;
const CROWNS = PLANTS.trees.flatMap(({ g }) => g.children.filter((m) => m.isMesh && m.geometry.type !== 'CylinderGeometry'));   // = seasons.js crownsOf
for (const m of CROWNS) m.userData.seasonal = true;                     // only the crowns hide in winter: trunks are baked
const TRUNKS = PLANTS.trees.map(({ g }) => [g, g.children.find((m) => m.isMesh && m.geometry.type === 'CylinderGeometry')]).filter(([, t]) => t);
for (const o of groundMeshes) o.userData.dynamic = true;               // reprinted on a theme / season change
const setShadowBox = createShadowBox(H, LIGHT);
H.shadowOffset = new H.THREE.Vector3(0, 0, -11);                        // the 9:16 garden view (same camera as v1.1)
const QUAL = createQuality({ post: pc.post, setShadowBox, nativeDPR: window.__perfNativeDPR ?? window.devicePixelRatio, initial: ['high', 'medium', 'low', 'auto'].includes(Qd.get('q')) ? Qd.get('q') : 'high' });
window.__quality = QUAL; window.__perfQuality = () => QUAL.label(); window.__perfSetQuality = (m) => QUAL.set(m);
if (Qd.get('batch') !== '0') {
  window.__staticBatch = bakeStatic(H.scene, { light: H.scene.getObjectByProperty('isDirectionalLight', true), shadowCell: 12, shadowCaps: Qd.get('caps') !== '0', exclude: [dog], tint: Qd.get('tint') !== '0' });
  H.onStep(() => window.__staticBatch.update());   // colour table (themes / seasons / weather recolour the originals)
  window.__staticBatch.root.traverse((m) => { if (m.isMesh) for (const a of Object.values(m.geometry.attributes)) a.onUpload(function () { this.array = null; }); });
  for (const [g, t] of TRUNKS) if (!t.parent) { g.add(t); t.layers.set(31); }   // baked trunks back in their tree, never drawn: seasons.js measures them
}
// [world] flowers + reeds: one batch per material x cell; wind.js still computes every stem / head (and the dog parting
// them), the shader moves the vertices and their shadows (perf/plant-batch.js). ?sway=0: the old live objects
const SWAY = Qd.get('batch') !== '0' && Qd.get('sway') !== '0' ? createSwayBatch(H.THREE, H.scene, { roots: [...PLANTS.flowers, ...PLANTS.reeds].map((p) => p.g), nodes: wind.stems.flatMap((S) => (S.head ? [S.obj, S.head] : [S.obj])) }) : null;
window.__swayBatch = SWAY;
addEventListener('resize', () => requestAnimationFrame(() => { pc.step(1 / 60); if (window.__ready) pc.resume(); }));   // perfkit: keep the live loop running after a resize / quality change

// ---- time of day: lantern / window lights (dark by day), a soft light on the dog at night ----------------------------
const lampAt = (x, z, y, k, d) => [x, L.heightAt(x, z) + y, z, k, d];
// just outside the cottage's front wall (wall at d/2 from the middle), at window height: a light placed where the dog
// stands would shine from inside the dog and leave its fur dark
const front = { x: L.HOUSE.x + Math.sin(L.HOUSE.yaw) * (L.HOUSE.d / 2 + 0.4), z: L.HOUSE.z + Math.cos(L.HOUSE.yaw) * (L.HOUSE.d / 2 + 0.4) };
// the bridge's near (camera-side) end: half a span back from its middle along the path
const bridgeNear = [BRIDGE.x - Math.sin(BRIDGE.yaw) * BRIDGE.span * 0.55, 0, BRIDGE.z - Math.cos(BRIDGE.yaw) * BRIDGE.span * 0.55];
bridgeNear[1] = L.heightAt(bridgeNear[0], bridgeNear[2]) + 2.2;
const lighting = createLighting(H, { dog, dogMaterial: src.material, bridgeAt: bridgeNear, lamps: [
  ...L.GARDEN.lanterns.map(([x, z]) => lampAt(x, z, 2.0, 1, 10)),
  lampAt(L.BENCH.x + 2.1, L.BENCH.z + 0.2, 2.0, 1, 10),
  lampAt(front.x, front.z, 2.2, 1.1, 10),                                     // the cottage's lit windows / door
] });
lighting.set(TIMES.some((t) => t.id === Qd.get('time')) ? Qd.get('time') : 'day', { instant: true });
H.onStep((t, dt) => { wind.update(t, dt); lighting.update(dt); SWAY?.update(); });

// ---- settings -> 정원 테마 / 시간대 / 바람 ------------------------------------------------------------------------------
// ---- seasons: shapes built once (hidden), the colour layer repaints the garden in place --------------------------------
seasonDecor = createSeasonDecor(H, { L, trees: PLANTS.trees, bushes: PLANTS.bushes, stones: PLANTS.stones, palette: store.effective() });
seasonDecor.recolor(store.effective()); seasonDecor.apply(SEASON0);
// [world] tree crowns: batched by the seasons they show in (sampled from seasonDecor.apply); each batch follows its
// crowns' visibility, which seasons.js keeps toggling
let TOG = null;
if (Qd.get('batch') !== '0' && Qd.get('sway') !== '0') { const sig = new Map(CROWNS.map((m) => [m, '']));
  for (const x of SEASONS) { seasonDecor.apply(x.id); for (const m of CROWNS) sig.set(m, sig.get(m) + (m.visible ? 1 : 0)); }
  seasonDecor.apply(SEASON0);
  TOG = createToggleBatch(H.THREE, H.scene, { meshes: CROWNS, keyOf: (m) => sig.get(m) }); H.onStep(() => TOG.update()); }
window.__toggleBatch = TOG;
const season = { id: SEASON0 };
// for the weather experiment: how much snow lies (0..1); repaints so the trodden path darkens against the snow
const setSnow = (a) => { seasonDecor.setSnow(a); if (season.id === 'winter') store.setLayer('season', SEASON_LAYER.winter); };
const setSeason = (id) => {
  if (!SEASON_LAYER[id] || id === season.id) return; const t0 = performance.now();
  season.id = id; seasonDecor.apply(id); store.setLayer('season', SEASON_LAYER[id]);   // repaint: ground reprint + material colours
  season.lastMs = Math.round(performance.now() - t0);
};
// moving things of the season: winter paw prints, autumn falling leaves and dragonflies
// prints and fallen leaves sit on the deck where there is one (world rules ground height)
const life = createSeasonLife(H, { L: { ...L, heightAt: (x, z) => RULES.groundY(x, z) }, dog, skinned: src, trees: PLANTS.trees, reeds: PLANTS.reeds, decor: seasonDecor,
  getSeason: () => season.id, getSnow: () => SNOW.amount, getWind: () => wind.level * (0.3 + wind.gust + 1.5 * (wind.strong || 0)),
  getRaining: () => window.__garden?.weather?.state.kind === 'rain',
  // dragonflies: autumn days without rain or snow (not at night)
  fliesAllowed: () => lighting.state.time !== 'night' && window.__garden?.weather?.state.kind === 'clear' });
H.onStep((t, dt) => life.update(t, dt, an.velocity * kk));
// weather: rain / snow falling round the dog, wet ground, overcast light; snow builds up in winter while it falls
const weather = createWeather(H, { L, dog, store, lighting, coverAt: (x, z) => RULES.coverAt(x, z), getSeason: () => season.id, getSnow: () => SNOW.amount, setSnow: (a) => setSnow(a),
  getWind: () => wind.level * (0.2 + wind.gust + 1.5 * (wind.strong || 0)) });
{ const k = Qd.get('weather'), lv = Number(Qd.get('level')) || 2; if (k === 'rain' || k === 'snow') weather.set(k, Math.min(3, Math.max(1, lv))); }
H.onStep((t, dt) => weather.update(t, dt));

// ---- creatures (ecosystem-experiment/eco, copied to garden/eco): birds, butterflies, bees, ants, ladybugs ----------------
// size: the user's final choice (2x, ecosystem map 'scale: 2'). ?eco=0 starts without them.
// Who is out depends on the season, the time of day and the weather (main-garden rules):
const ECO_RULE = {
  bird: (s, t, w) => t !== 'night',                                                                   // roosting at night
  butterfly: (s, t, w) => s !== 'autumn' && s !== 'winter' && t !== 'night' && t !== 'dawn' && w === 'clear',   // autumn: dragonflies instead
  bee: (s, t, w) => s !== 'winter' && t !== 'night' && t !== 'dawn' && w === 'clear',
  ant: (s, t, w) => s !== 'winter' && w !== 'snow',
  ladybug: (s, t, w) => s !== 'winter' && t !== 'night' && w !== 'snow',
};
// (anchors: built before the bake, [world])
// world rules for creatures: flying ones are kept out of crowns, bushes and the roof, except right at their landing spot
const FLYING = new Set(['fly', 'approach']);
const constrain = (a) => { if (!FLYING.has(a.state)) return; const d = a.to ?? (a.target ? { x: a.target[0], y: a.target[1], z: a.target[2] } : null);
  if (d && Math.hypot(a.pos.x - d.x, a.pos.y - d.y, a.pos.z - d.z) < 1.2) return; RULES.airPush(a.pos); };
const eco = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: L.heightAt, map: gardenMap(L, L.heightAt, ANCH), species: [SP.bird, SP.butterfly, SP.bee, SP.ant, SP.ladybug], constrain });
const ecoOn = Qd.get('eco') !== '0'; const ecoShown = {};
function applyEcoRules() {
  const s = season.id, t = lighting.state.time, w = weather.state.kind;
  for (const set of eco.sets) { const on = ecoOn && ECO_RULE[set.name](s, t, w); if (ecoShown[set.name] !== on) { eco.setVisible(set.name, on); ecoShown[set.name] = on; } }
  eco.group.visible = ecoOn;
}
applyEcoRules();
H.onStep((t, dt) => { applyEcoRules(); eco.update(dt, dog.position); });
const ui = mountThemeUI({ store, themes: THEMES, times: TIMES, getTime: () => lighting.state.time, setTime: (id) => lighting.set(id),
  getWind: () => wind.enabled, setWind: (on) => { wind.enabled = on; },
  seasons: SEASONS, getSeason: () => season.id, setSeason,
  weathers: WEATHERS, levels: LEVELS, getWeather: () => ({ kind: weather.state.kind, level: weather.state.level }), setWeather: (k, lv) => weather.set(k, lv) });
// ---- steering the dog: tap the ground / 🐾 motions -------------------------------------------------------------------
const marker = (() => { const g = new H.THREE.RingGeometry(0.35, 0.5, 28); g.rotateX(-Math.PI / 2);
  const m = new H.THREE.Mesh(g, new H.THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 5; H.scene.add(m); return m; })();
let markT = -1;
H.onStep((t, dt) => { if (markT < 0) return; markT += dt; const k = Math.min(1, markT / 1.5); marker.material.opacity = 0.85 * (1 - k); marker.scale.setScalar(1 + k * 0.6); if (k >= 1) markT = -1; });
const dogUI = mountDogUI({ canvas: H.renderer.domElement, act, goTo, getWalk: () => walk, groundAt: (sx, sy) => H.groundAt(sx, sy), closeSettings: () => ui.show(null),
  onTarget: (x, z) => { marker.position.set(x, RULES.groundY(x, z) + 0.06, z); markT = 0; } });
window.__garden = { store, K, ui, H, pc, groundMeshes: () => groundMeshes, wind, lighting, BRIDGE, PLANTS, season, setSeason, setSnow, SNOW, seasonDecor, L, life, weather, eco, ECO_RULE, RULES, BODY, walk, goTo, dogUI, pet, QUAL };
window.__eco = eco;
mountDevUI({ breeds: BREEDS, dog: DOG_ID, quality: QUAL });   // [world] 견종 / 화질 (test page)
window.__ready = true;
