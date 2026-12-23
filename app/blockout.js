// AU REVOIR - WORLD MAP blockout, step 3: the garden pop-up unfold for unlocking + chunked ground print.
// One continuous world (no page turns, no dog reload). Every piece is grouped by zone x chunk; locked zones lie folded flat,
// on the printed ground. Unlocking (and the garden's opening at start) plays the garden intro of popup-experiment:
// colour spreads over the ground from the dog, then the house, hills (sheet by sheet), bridge, trees, bushes, stones,
// props, reeds and each flower pop up on a spring, following the colour's front (unfold.js). The ground is printed per
// chunk at the garden's resolution near the dog (ground.js). Reads world/, dog-library/, water-library/ only.
// URL: ?world=1 (staged full-map test) ?unlock=all|1..7 ?intro=0 ?slow=4 ?season=spring|summer|autumn|winter ?x=&z= ?time= ?q= ?batch=0
import * as THREE from 'three';
import * as P2 from '../world/base/papercraft/lib/paperkit-2d.js';
import { createHarness } from '../world/base/harness.js';
import { LIGHT, LENS, VIEW, STOCK, FOCUS } from '../world/base/config.js';
import * as GL from '../world/base/layout.js';
import { makePieces } from '../world/pieces-themed.js';
import { createThemeStore } from '../world/themes.js';
import { createLighting, TIMES } from '../world/lighting.js';
import { createDogCamera } from '../world/base/dog-camera.js';
import { createWorldRules, dogBody } from '../world/world-rules.js';
import { createUnlockView } from './unlock-view.js'; // [mapux]
import { fixZeroNormals, bakeStatic } from '../world/perf/static-batch.js';
import { createShadowBox } from '../world/perf/shadow-box.js';
import { createQuality } from '../world/perf/quality.js';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';
import { dogEnv } from './dog-env.js';   // [phone]
import { LADYBUG_SPOTS } from './ladybug-spots.js';   // [phone]
import { PHONE_TIERS, phoneLevel, keepPhoneLevel, lampsOnlyWhenLit } from './phone.js';   // [phone]
import { loadDog, loadBreeds, WAG_LEVELS } from '../dog-library/index.js';
import { createWeather, WEATHERS, LEVELS } from '../world/weather.js';
import { createSeasonLife } from '../world/season-life.js';
import { THEMES } from '../world/themes.js';
import { mountThemeUI } from '../world/settings-ui.js';
import { mountDevUI } from '../world/dev-ui.js';
import { createInteraction, loadProfile } from '../interaction/index.js'; // [ob4] loadProfile
import { brainProfile } from './profile-app.js'; // [ob4]
import { mountInteractionUI } from './ia-ui.js?v=6';   // [map9] ring layout and handwriting
import { mountMapChat } from './house/chat.js?v=5';   // [chat2] the same chat on the map (2026-12-14)
import { mountHouse } from './house/index.js?v=32';   // [album-pre] background preparation plus onboarding
import { loadLook, applyCustomLook } from './custom-look.js';
import { readSetup, phaseAt, waitForSetup } from './setup.js';
import { mountOpening } from './opening.js';   // [opening] the door opens and the dog comes out (2026-12-11)
import { launchPlan, mountProgress } from './progress.js';   // [progress] unlock phases (2026-12-11)
import { mountTimelapse } from './timelapse.js';   // [timelapse] presentation time-lapse (?demo=1, 2026-12-12)
import { mountHomeDoor } from './home-door.js?v=2';   // [house4] v2: white fade, calm step out; [home] home / outside: it goes into the cottage and comes out (2026-12-13)
import { waterBody, createWater, createWaterSystem } from '../water-library/index.js';
import * as T from './terrain.js';
import * as U from './unfold.js';
import { createZoneMist } from './zone-mist.js';
import { outdoorSound, sound, soundFocus, unlockAudio, indoorWeatherSound, waterLevel, soundReady, duckSound } from './sound/index.js'; // [settings] [mapux] [ob4]
import { createChunkGround } from './ground.js';
import { dressGinkgo } from './ginkgo.js';
import { dressWillow, metasequoiaGeometry, setMetaSeason, createPlants, dressMyrtle, dressCherry, dressMaple, metaRipe } from './trees.js';
import { buildTreeClearance } from './tree-clearance.js';
import { decorKit } from './decor.js';
import { chunked, cullable, splitMesh, shadowsInView, shadowEveryOther } from './perf-world.js';
import { loadGardenGeometry, createBakedGardenWater, serializeGardenGeometry } from './garden-geometry.js';
import { waterKey, loadWorldWater, createBakedWorldWater, bakeWorldWater } from './world-geometry.js';   // [world-water] the full world's water, baked (2026-12-11)
import { createSwayBatch } from '../world/perf/plant-batch.js';
import { createWind } from '../world/wind.js';
import { createAnchors } from '../world/eco/anchors.js';
import { createEcosystem } from '../world/eco/core.js';
import * as SP from '../world/eco/species.js';
import { gardenMap } from '../world/eco/maps/garden.js';
import { SEASON_LAYER, SEASONS } from '../world/seasons.js';
import { createNav } from './nav.js';
import { worldEcoMaps, paler } from './eco-world.js';
import { gull, dragonfly } from './flyers.js';
import { duck, duckling, rabbit, crab, frog, turtle } from './critters.js';
import { createRoamZone, HIDDEN } from './roam-zone.js';
import { createOutings } from './outings.js';
import { createMarkPost, measureMarkPosts } from './mark-post.js'; // [map7]
import { createBeachPlay } from './beach-play.js';
import { createViewControl } from './view-ctl.js';
import { mountSpeedTest } from './speed-test.js';
import { setSunPlace, calendar, developerMode, followCalendar, mountFrameHud, createGentleWeather, gentleSeason, TIME_BLEND } from './service.js'; // [service] [ob3] gentle changes
import { mountAppSettings } from './settings/index.js'; // [settings]
import { readPreferences } from './settings/prefs.js'; // [settings]
import { createRealWeather } from './settings/real-weather.js'; // [settings]
import { mountDemoEnvironment, setDemoEnvironment } from './settings/demo-environment.js'; // [settings]
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

await waitForSetup();
const Q = new URLSearchParams(location.search);
const DEV = developerMode(Q), today = calendar(); // [service]
document.documentElement.classList.toggle('service', !DEV); // [service]
const PHONE = matchMedia('(pointer: coarse) and (max-width: 900px)').matches; // [service]
const seasonOverride = SEASONS.some(({ id }) => id === Q.get('season')) ? Q.get('season') : null; // [service]
const timeOverride = TIMES.some(({ id }) => id === Q.get('time')) ? Q.get('time') : null; // [service]
const setup = readSetup();
const STORE = createThemeStore({ key: 'aurevoir.gardenTheme.v1', apply: () => { if (typeof repaint === 'function' && PAINT.ready) repaint(); } }), PAINT = { ready: false };
const SEASON0 = seasonOverride ?? (DEV ? 'spring' : today.season); // [service]
STORE.setLayer('season', SEASON_LAYER[SEASON0]);
const C = { ...STORE.effective() };   // one palette object: a season change assigns into it (the print reads it)
const H = createHarness({ ground: C.ground, stock: STOCK, view: VIEW, light: LIGHT, lens: LENS, play: false, focus: FOCUS, bounds: T.BOUNDS, aspect: PHONE ? null : 9 / 16, testView: { dist: 30, target: [0, 1.5, -2] } }); // [service]
const mix = (a, b, t) => P2.mix(a, b, t);
const SEASON = SEASON0; // [service]
const PLAN = launchPlan({ testUnlock: Q.has('unlock') });   // [progress] lit = phases already shown, pending = due phases to unfold now
const unlocked = new Set(T.UNLOCK.slice(0, Q.get('unlock') === 'all' ? T.UNLOCK.length : Math.max(1, Math.min(T.UNLOCK.length, Q.has('unlock') ? Number(Q.get('unlock')) || 1 : PLAN.lit))));
const GARDEN_ONLY = unlocked.size === 1 && Q.get('world') !== '1' && !PLAN.pending.length && !PLAN.world;   // [progress] a due zone (or ?demo=1) needs the full world
const GARDEN_BOUNDS = { x0: -32, x1: 36, z0: -28, z1: 26 };
const geometryMode = Q.get('geometry');
const gardenGeometry = GARDEN_ONLY && Q.get('holes') !== '0' && !['live', 'bake'].includes(geometryMode)
  ? await loadGardenGeometry() : null;
const INTRO = Q.get('intro') !== '0' && !Q.has('x');
const lit = new Set([...unlocked].filter((z) => !(INTRO && z === 'garden')));   // what the print shows lit (the garden opens with the intro)
const behindGinkgo = (x, z) => { const [gx, gz] = T.PLACES.ginkgo, d = Math.hypot(x - gx, z - gz), a = Math.atan2(z - gz, x - gx) + Math.PI * 2; return d < 30 && d > 6 && a > Math.PI * 1.08 + 0.62 && a < Math.PI * 1.95 - 0.62; };   // the path behind the ginkgo is drawn but not walked (the gaps at its sides stay open)
const isOpen = (x, z) => unlocked.has(T.zoneAt(x, z)) && !behindGinkgo(x, z);

// ---- water bodies ---------------------------------------------------------------------------------------------------
const BOARD = [[-42.5, -1.6, 3.6], [-50.2, -0.3, 3.6], [-57.5, 2.3, 7.8], [-65, 4.6, 3.6], [-72.5, 4.4, 3.6], [-80, 2.6, 3.6], [-87, 3.6, 3.6], [-93.5, 3.4, 0]], BOAT = [[-53.8, 4.2]], DECK_TOP = 0.3;   // the lake boardwalk (2026-11-30)
const waterSpecs = GARDEN_ONLY ? { river: T.WATERS.river } : T.WATERS;
const BODIES = Object.fromEntries(Object.entries(waterSpecs).map(([k, v]) => [k, waterBody(v.shape)]));
// all the water is ONE body (official water module union): smooth joins where the river meets the lake, the outflow the sea
const UNION = waterBody({ kind: 'union', k: 2.5, parts: Object.values(waterSpecs).map((v) => ({ shape: v.shape, preset: v.preset, params: v.params })) });
const wetAt = (x, z) => UNION.w(x, z);
if (!GARDEN_ONLY) T.initMarsh(wetAt);

// ---- the print of one chunk (world coordinates; random marks seeded per world, so sheets meet without a seam) ------------
const drawChunk = ({ g, ppu, X, Z, bandOf, rect }, visible = lit) => {
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); };
  g.fillStyle = C.lawn; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  poly(T.ZONES.lawn, mix(C.lawn, C.meadow, 0.5)); poly(T.ZONES.forest, mix(C.lawn2, C.sageDk, 0.25)); poly(T.ZONES.birch, mix(C.lawn, C.butter, 0.18));
  poly(T.ZONES.flowers, mix(C.lawn, '#d3ea9c', 0.55));   // the flower field: a livelier spring green than the lawn
  poly(T.ZONES.picnic, mix(C.lawn, '#ffffff', 0.25));
  poly(GL.GARDEN.lawn, C.lawn); poly(GL.MEADOW_POLY, C.meadow);
  if (!GARDEN_ONLY) poly(BODIES.sea.contour(-13), C.path);
  if (!GARDEN_ONLY) { g.save(); g.filter = `blur(${Math.round(ppu * 0.5)}px)`; poly(T.ZONES.marsh, mix(C.lawn2, C.woodDk, 0.3)); g.restore(); }   // the whole marsh on damp ground (a soft edge), over the beach band
  { const MB = T.MARSH_BOX(); if (MB && MB.x1 > rect.x0 - 3 && MB.x0 < rect.x1 + 3 && MB.z1 > rect.z0 - 3 && MB.z0 < rect.z1 + 3) {   // the marsh: wet mud, painted from the sunk ground itself (soft edge, over the beach band)
    const k = 2, P = 3, mc = document.createElement('canvas'); mc.width = Math.ceil((rect.x1 - rect.x0 + 2 * P) * k); mc.height = Math.ceil((rect.z1 - rect.z0 + 2 * P) * k); const mg = mc.getContext('2d'), id = mg.createImageData(mc.width, mc.height), mud = new THREE.Color(mix(C.lawn2, C.woodDk, 0.38));
    for (let j = 0; j < mc.height; j++) for (let i = 0; i < mc.width; i++) { const d = T.marshDepth(rect.x0 - P + i / k, rect.z0 - P + j / k), o = (j * mc.width + i) * 4; id.data[o] = mud.r * 255; id.data[o + 1] = mud.g * 255; id.data[o + 2] = mud.b * 255; id.data[o + 3] = Math.min(255, d / 0.12 * 255); }
    mg.putImageData(id, 0, 0); g.save(); g.filter = `blur(${Math.round(ppu * 0.7)}px)`; g.drawImage(mc, -P * ppu, -P * ppu, mc.width * ppu / k, mc.height * ppu / k); g.restore(); } }
  const rnd = P2.rng(77);
  for (const pts of [GL.PATH.pts, GL.TRAIL.pts, ...T.WALKS]) {
    const w = pts === GL.TRAIL.pts ? 0.85 : 1.15; poly(bandOf(pts, w), C.path);
    for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i], s = (0.28 + rnd() * 0.12) * w, ox = (rnd() - 0.5) * w, rot = rnd() * 3;
      if (x < rect.x0 - 2 || x > rect.x1 + 2 || z < rect.z0 - 2 || z > rect.z1 + 2) continue; g.fillStyle = C.pathStone; g.beginPath(); g.ellipse(X(x + ox), Z(z), s * ppu, s * 0.72 * ppu, rot, 0, 6.29); g.fill(); }
  }
  if (visible.size === (GARDEN_ONLY ? 1 : T.UNLOCK.length)) return;
  const M = 3, m = document.createElement('canvas'); m.width = m.height = Math.ceil((rect.x1 - rect.x0 + 2 * M) * ppu); const mg = m.getContext('2d'); mg.fillStyle = '#1d1a24'; let any = false;
  for (let z = rect.z0 - M; z < rect.z1 + M; z += 1) for (let x = rect.x0 - M; x < rect.x1 + M; x += 1) {
    const zone = T.zoneAt(x + 0.5, z + 0.5);
    if (visible.has(zone) || (GARDEN_ONLY && zone !== 'garden')) continue;
    any = true;
    mg.globalAlpha = zone === 'garden' ? .84 : .36;
    mg.fillRect(Math.round((x - rect.x0 + M) * ppu), Math.round((z - rect.z0 + M) * ppu), ppu, ppu);
  }
  if (any) { g.save(); g.filter = `blur(${Math.round(ppu * 1.1)}px)`; g.drawImage(m, -M * ppu, -M * ppu); g.restore(); }
};
H.setHero(H.popup(null, null, { node: new THREE.Group(), height: 0.1, x: 0, z: 20 }));
H.hinges.pop(); // [settings] The empty harness hero is a camera anchor. Its flap must not bypass the app mixer.

// ---- pieces: the kit stands on the world height; the rules register every kit piece; each piece gets its pop-up kind -----
const K = makePieces(H, C, { heightAt: T.heightAt, flowerLite: Q.get('lite') !== '0' });   // lighter flower cards (?lite=0 = the original cards)
{ const kc = K.cottage, kb = K.stoneBridge; K.cottage = (...a) => { const g = kc(...a); g.userData.dynamic = true; return g; }; K.stoneBridge = (...a) => { const g = kb(...a); g.userData.dynamic = true; return g; }; }
const RULES = createWorldRules({ heightAt: T.heightAt }); RULES.wrapKit(K);
RULES.setWater((x, z) => -wetAt(x, z));
const KIND = { tree: 'tree', bush: 'bush', stone: 'stone', flowers: 'flower', reeds: 'reed', cottage: 'house', stoneBridge: 'bridge', pad: 'pad', terrainSheet: 'terrain',
  fence: 'prop', bench: 'prop', lantern: 'prop', mailbox: 'prop', birdhouse: 'prop', roseArch: 'prop' };
for (const [fn, kind] of Object.entries(KIND)) { const f = K[fn]; K[fn] = (...a) => { const o = f(...a); o.userData.kind = kind; return o; }; }
const ANCH = createAnchors(); ANCH.wrapKit(K, ['flowers', 'bush', 'tree', 'fence', 'cottage', 'bench', 'lantern', 'birdhouse', 'mailbox', 'stone']);
const PL = [];   // flowers and reeds: they sway in the wind and part round the dog (world/wind.js), batched per zone once open
for (const fn of ['flowers', 'reeds']) { const f = K[fn]; K[fn] = (...a) => { const o = f(...a); if (o) { o.userData.sway = true; const [x, z] = fn === 'flowers' ? [a[1], a[2]] : [a[0], a[1]]; PL.push({ g: o, x, z, kind: fn === 'flowers' ? 'flower' : 'reed' }); } return o; }; }
const BUILT0 = new Set(H.scene.children), DECKS = [];   // DECKS: [x, z, yaw, span] of every bridge (the path finder walks over them)
const SHEET = new Map();
const terrain = GARDEN_ONLY ? T.TERRAIN.slice(0, T.GARDEN_TERRAIN) : T.TERRAIN;
const savedSheets = gardenGeometry?.terrain.length === terrain.reduce((count, row) => count + row[4], 0) ? gardenGeometry.terrain : null;
terrain.forEach(([, , , , n], i) => {
  for (let k = 0; k < n; k++) {
    const saved = savedSheets?.[SHEET.size];
    const outline = saved ? [[0, 0], [1, 0], [0, 1]] : T.contour(i, k);
    const mesh = K.terrainSheet(outline, K.mix(C.lawn2, C.mint, k / Math.max(1, n) * 0.7), k * T.STEP, T.STEP);
    if (saved) {
      mesh.geometry.dispose();
      mesh.geometry = saved;
    }
    SHEET.set(mesh, { i, k });
  }
});
// the terraces are stacked sheets: each lower sheet gets a hole under the sheet above it (0.8 of it kept under the upper
// edge), so the hidden part is no longer shaded again and again (2026-12-01; the visible surface is the same; ?holes=0 off)
if (!savedSheets && Q.get('holes') !== '0') { const byIK = new Map(); for (const [m, { i, k }] of SHEET) byIK.set(i + ':' + k, m);
  const inside = (poly, x, z) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [xi, zi] = poly[a], [xj, zj] = poly[b]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  for (const [m, { i, k }] of SHEET) { const up = byIK.get(i + ':' + (k + 1)); if (!up) continue;
    const outer = T.contour(i, k), inner = T.contour(i, k + 1), cx = inner.reduce((a, p) => a + p[0], 0) / inner.length, cz = inner.reduce((a, p) => a + p[1], 0) / inner.length;
    const hole = inner.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1, s2 = Math.max(0, (d - 0.8) / d); return [cx + (x - cx) * s2, cz + (z - cz) * s2]; });
    if (!hole.every(([x, z]) => inside(outer, x, z))) continue;
    const t = T.STEP, shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z))); shape.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: true, bevelThickness: Math.min(0.02, t * 0.3), bevelSize: Math.min(0.02, t * 0.3), bevelSegments: 1, curveSegments: 4 }); geo.translate(0, 0, -t / 2); geo.computeVertexNormals();
    m.geometry = geo; } }

// the garden: the pieces of world/scene.js (same seeds and order; the near blurred foreground and the pads are left out)
const rnd = P2.rng(77);
const GARDEN_TREES = [], GARDEN_TREE_GROUPS = [];
const gardenTree = (x, z, o) => { const g = K.tree(x, z, o); if (!g) return g; GARDEN_TREE_GROUPS.push(g); GARDEN_TREES.push(dressCherry(g, C, { season: SEASON, seed: 900 + GARDEN_TREES.length, blossom: o.variant !== 1 })); g.scale.setScalar((o.scale ?? 1) * 1.12); return g; };
GL.TREES.forEach(([x, z, s, v], i) => gardenTree(x, z, { scale: s, variant: v, seed: i }));
for (const [x, z, s, v] of [[-3, -24, 1.1, 0], [6, -26, 1.0, 2], [-15, -21, 1.0, 1], [16, -22, 1.1, 0], [27, -18, 1.0, 1], [-28, -16, 1.0, 2], [24, -9, 0.9, 2], [-21, -12, 0.9, 1]]) gardenTree(x, z, { scale: s, variant: v, seed: 20 + x });
const cottage = K.cottage(GL.HOUSE.x, GL.HOUSE.z, GL.HOUSE);
// (2026-12-09, user) flower beds stand beside the garden path, not on it: a bed point on the path is pushed out to its edge
const offPath = (x, z) => { const gap = (px, pz) => Math.min(GL.pathDist(px, pz) - 3.0, GL.trailDist(px, pz) - 2.4);
  for (let i = 0; i < 30 && gap(x, z) < 0; i++) { const e = 0.05, gx = gap(x + e, z) - gap(x - e, z), gz = gap(x, z + e) - gap(x, z - e), l = Math.hypot(gx, gz) || 1; x += gx / l * 0.2; z += gz / l * 0.2; }
  return [x, z]; };
// (2026-12-09, user) the two garden lanterns: the house one on the lawn before the window (was by the door on the path), the
// bridge one beside the bridge's side, a little behind its entrance (was on the entrance)
const GARDEN_LANTERNS = [[2.9, -1.3], [-6.1, -2.8]];
const GARDEN_BEDS = GL.GARDEN.beds.map(([x, z, k]) => [...offPath(x, z), k]), GLB = { ...GL, GARDEN: { ...GL.GARDEN, beds: GARDEN_BEDS } };
for (const [x, z, s] of GL.GARDEN.bushes) K.bush(x, z, { scale: s * 1.1, yaw: rnd() * 6.28 });
for (const [x, z, kind] of GARDEN_BEDS) { K.flowers(kind, x, z, { yaw: rnd() * 6.28 }); K.flowers(kind === 'daisy' ? 'cosmos' : 'daisy', ...offPath(x + 1.4, z + 0.8), { scale: 0.85, yaw: rnd() * 6.28 }); }
for (const [x, z, yaw] of GL.GARDEN.fence) K.fence(x, z, yaw);
K.mailbox(...GL.GARDEN.mailbox); K.birdhouse(...GL.GARDEN.birdhouse);
for (const [x, z] of GARDEN_LANTERNS) K.lantern(x, z);
for (const [x, z] of GL.GARDEN.stones) K.stone(x, z, { scale: 0.8 });
K.roseArch(GL.ARCH.x, GL.ARCH.z, GL.ARCH.yaw);
{ let best = null; for (const [x, z] of GL.PATH.pts) { const d = GL.streamDist(x, z); if (!best || d < best.d) best = { x, z, d }; }
  const i = GL.PATH.pts.findIndex(([x, z]) => x === best.x && z === best.z), a = GL.PATH.pts[Math.max(0, i - 2)], b = GL.PATH.pts[Math.min(GL.PATH.pts.length - 1, i + 2)];
  K.stoneBridge(best.x, best.z, Math.atan2(b[0] - a[0], b[1] - a[1]), 7.4); DECKS.push([best.x, best.z, Math.atan2(b[0] - a[0], b[1] - a[1]), 7.4]); }
K.bench(GL.BENCH.x, GL.BENCH.z, GL.BENCH.yaw); K.lantern(GL.BENCH.x + 2.1, GL.BENCH.z + 0.2);
for (const [x, z, s] of GL.BANK_STONES) K.stone(x, z, { scale: s, yaw: rnd() * 6.28 });
for (const [x, z] of GL.REEDS) K.reeds(x, z, { scale: 0.8 + rnd() * 0.3 });
const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
{ const kindAt = (x, z) => { const n = x + Math.sin(z * 0.7) * 1.8 + (rnd() - 0.5) * 2.2; return GL.trailDist(x, z) < 2.6 ? 'tulip' : n < 8.5 ? 'lavender' : n < 13 ? 'cosmos' : 'daisy'; };
  for (let z = GL.MEADOW.z0; z <= GL.MEADOW.z1; z += 1.7) for (let x = GL.MEADOW.x0; x <= GL.MEADOW.x1; x += 1.8) {
    const px = x + (rnd() - 0.5) * 1.2, pz = z + (rnd() - 0.5) * 1.0;
    if (!inPoly(GL.MEADOW_POLY, px, pz) || !GL.clear(px, pz, 0.2) || rnd() < 0.12 || T.WALKS.some((pts) => pts.some(([a, b]) => Math.abs(a - px) < 1.7 && Math.abs(b - pz) < 1.7))) continue;
    K.flowers(kindAt(px, pz), px, pz, { scale: 1.0 + rnd() * 0.3, yaw: rnd() * 6.28 }); }
  for (const [x, z] of [[6, -12], [20, -5], [4.5, -15.5], [11, -16]]) K.bush(x, z, { scale: 1.1, yaw: rnd() * 6.28 }); }

// ---- the world round it -------------------------------------------------------------------------------------------------
const scenePieces = () => H.scene.children.filter((o) => !BUILT0.has(o));
function buildOuterWorld() {
for (const [x, z, id, span] of T.BRIDGES) { const n = BODIES[id].near(x, z), [nx, nz] = BODIES[id].normalAt(n.i); K.stoneBridge(x, z, Math.atan2(nx, nz), span); DECKS.push([x, z, Math.atan2(nx, nz), span]); }
const WALK_SEGS = T.WALKS.flatMap((pts) => pts.slice(1).map((b, i) => [pts[i], b]));
const segD = (x, z, [[ax, az], [bx, bz]]) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
// [progress] 2026-12-11: the walk segments in 6-unit cells, so onWalk only measures the segments near the point (same answers; ~12 s off the full-world load)
const WSG = new Map(), WSC = 6; for (const sg of WALK_SEGS) { const [[ax, az], [bx, bz]] = sg; for (let i = Math.floor(Math.min(ax, bx) / WSC); i <= Math.floor(Math.max(ax, bx) / WSC); i++) for (let k = Math.floor(Math.min(az, bz) / WSC); k <= Math.floor(Math.max(az, bz) / WSC); k++) { const key = i + ',' + k; if (!WSG.has(key)) WSG.set(key, []); WSG.get(key).push(sg); } }
const wr = P2.rng(5), onWalk = (x, z, m) => { const r = m + 1.4; for (let i = Math.floor((x - r) / WSC); i <= Math.floor((x + r) / WSC); i++) for (let k = Math.floor((z - r) / WSC); k <= Math.floor((z + r) / WSC); k++) { const L = WSG.get(i + ',' + k); if (L && L.some((sg) => segD(x, z, sg) < r)) return true; } return false; };
const clearOf = (x, z, m) => wetAt(x, z) < -m && !onWalk(x, z, m);
const hy = (x, z) => T.heightAt(x, z);
const scatter = (n, inside, m, fn, tries = n * 60) => { for (let k = 0, c = 0; k < tries && c < n; k++) { const p = inside(), r = Math.max(0.4, m * 0.7); if (!p || !clearOf(p[0], p[1], m) || !free(p[0], p[1], r)) continue; c++; fn(p[0], p[1]); take(p[0], p[1], r); } };
const inZone = (poly) => () => { const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]); const x = Math.min(...xs) + wr() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + wr() * (Math.max(...zs) - Math.min(...zs)); return inPoly(poly, x, z) && T.zoneAt(x, z) !== 'garden' ? [x, z] : null; };
const around = (cx, cz, r0, r1) => () => { const a = wr() * 6.28, r = r0 + wr() * (r1 - r0); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
const KINDS4 = ['daisy', 'cosmos', 'lavender', 'tulip'];
// heights by kind (2026-11-30): white lowest, then pink, then purple; a little apart within a kind, sizes vary
const HEIGHT = { daisy: 0.66, cosmos: 0.86, tulip: 0.9, lavender: 1.14 };
const flowerAt = (kind, x, z, base = 1) => { const s = base * (0.85 + wr() * 0.3), g = K.flowers(kind, x, z, { scale: s, yaw: wr() * 6.28 }); if (g) g.scale.y = s * HEIGHT[kind] * (0.9 + wr() * 0.2); return g; };
const LAMPS = [...GARDEN_LANTERNS, [GL.BENCH.x + 2.1, GL.BENCH.z + 0.2]];
{ const kl = K.lantern; K.lantern = (x, z, ...a) => (nearBoardEnds(x, z) || LAMPS.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 16) ? null : (LAMPS.push([x, z]), kl(x, z, ...a))); }   // one lamp lights its spot: none closer than 16
// nothing on top of anything (2026-11-29): every piece keeps a round spot; a piece that would overlap one is left out
// (the important ones are placed first); a bench never stands on a path (it is moved beside it)
const SPOTS = new Map(), SPOT_CELL = 8;
function* spotCells(x, z, r) {
  for (let ix = Math.floor((x - r) / SPOT_CELL); ix <= Math.floor((x + r) / SPOT_CELL); ix++) {
    for (let iz = Math.floor((z - r) / SPOT_CELL); iz <= Math.floor((z + r) / SPOT_CELL); iz++) {
      yield `${ix},${iz}`;
    }
  }
}
function free(x, z, r) {
  for (const key of spotCells(x, z, r)) {
    const nearby = SPOTS.get(key);
    if (nearby?.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr + r)) return false;
  }
  return true;
}
function take(x, z, r) {
  const spot = [x, z, r];
  for (const key of spotCells(x, z, r)) {
    if (!SPOTS.has(key)) SPOTS.set(key, []);
    SPOTS.get(key).push(spot);
  }
}
{ let cz = 30; while (BODIES.sea.w(36, cz) < -6.5 && cz < 50) cz += 0.5; take(36, cz - 3.5, 9.5); }   // the campsite (built later)
for (const o of H.scene.children) if (!BUILT0.has(o) && o.userData.kind && o.userData.kind !== 'terrain') take(o.position.x, o.position.z, { tree: 1.6, house: 5, bridge: 4 }[o.userData.kind] ?? 0.9);   // the garden
{ const FOOT = { flowers: (o) => 0.8 * (o?.scale ?? 1), bush: (o) => 1.4 * (o?.scale ?? 1), bench: () => 1.4, lantern: () => 0.55, stone: (o) => 0.8 * (o?.scale ?? 1), reeds: () => 0.45, tree: (o) => 1.5 * (o?.scale ?? 1) };
  for (const [fn, rf] of Object.entries(FOOT)) { const f = K[fn], lead = fn === 'flowers'; K[fn] = (...args) => { const pre = lead ? [args.shift()] : [], [x, z, ...a] = args; let px = x, pz = z;   // flowers(kind, x, z, o)
    if (fn === 'bench' && onWalk(px, pz, 0.7)) { let ok = false; for (let d = 2; d <= 5 && !ok; d += 0.5) for (let k = 0; k < 8 && !ok; k++) { const qx = x + Math.cos(k * 0.785) * d, qz = z + Math.sin(k * 0.785) * d; if (!onWalk(qx, qz, 0.7) && wetAt(qx, qz) < -1.2 && free(qx, qz, 1.4)) { px = qx; pz = qz; ok = true; } } }
    const r = rf(a.find((v) => v && typeof v === 'object')); if (!free(px, pz, r)) return null; const g = f(...pre, px, pz, ...a); if (g) take(px, pz, r); return g; }; } }
const prop = (x, z, kind = 'prop', y = null) => { const g = new THREE.Group(); g.position.set(x, y ?? hy(x, z), z); g.userData.kind = kind; H.scene.add(g); return g; };
const pm = (geo, col, o = {}) => { const m = new THREE.Mesh(geo, paperMaterial(typeof col === 'string' ? { color: col, ...o } : { map: col, ...o })); m.castShadow = m.receiveShadow = true; return m; };
// a solid spot for the world rules (an invisible stand-in, never drawn): the dog walks round poles, posts, tables
// [map6] Register a detached copy so collision registration keeps the rendered piece's kind.
const solidProp = (g) => {
  const collider = g.clone();
  collider.userData.afford = [];
  RULES.register('bench', collider);
};
const solidAt = (x, z, r) => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8)); c.position.y = 0.5; g.add(c); g.position.set(x, hy(x, z), z); RULES.register('stone', g); };
const put = (g, m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
const stripes = (a, b, n = 8, check = false) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b;
  for (let i = 0; i < n; i++) for (let j = 0; j < (check ? n : 1); j++) if (!check ? i % 2 : (i + j) % 2) g.fillRect(i * 128 / n, check ? j * 128 / n : 0, 128 / n, check ? 128 / n : 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
// small props (paper card, simple solids)
const parasol = (x, z, col, y) => { const g = prop(x, z, 'prop', y); solidAt(x, z, 0.3); put(g, pm(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), C.ivory), 0, 1.3, 0);
  const top = put(g, pm(new THREE.ConeGeometry(1.6, 0.7, 12, 1, true), stripes(col, C.ivory, 12), { side: THREE.DoubleSide }), 0, 2.6, 0); top.rotation.z = 0.12; return g; };
const basket = (g, x, z) => { put(g, pm(new THREE.CylinderGeometry(0.34, 0.28, 0.32, 10), C.woodDk), x, 0.16, z); const h = put(g, pm(new THREE.TorusGeometry(0.26, 0.03, 5, 12, Math.PI), C.wood), x, 0.32, z); };
const cushion = (g, x, z, col) => { const m = put(g, pm(new THREE.SphereGeometry(0.32, 10, 6), col), x, 0.12, z); m.scale.set(1, 0.38, 1); };
const log = (x, z, len, yaw) => { const g = prop(x, z); const m = put(g, pm(new THREE.CylinderGeometry(0.32, 0.38, len, 9), P2.mix(C.woodDk, '#8c7b70', 0.4)), 0, 0.34, 0, 0); m.rotation.z = Math.PI / 2; g.rotation.y = yaw; RULES.register('bench', g);
  for (const s of [-1, 1]) { const e = put(g, pm(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 9), C.wood), s * len / 2, 0.34, 0); e.rotation.z = Math.PI / 2; } return g; };
const stump = (x, z) => { const g = prop(x, z); RULES.register('stone', g); put(g, pm(new THREE.CylinderGeometry(0.42, 0.55, 0.6, 9), P2.mix(C.woodDk, '#8c7b70', 0.4)), 0, 0.3, 0); put(g, pm(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 9), C.wood), 0, 0.61, 0); return g; };
const mushrooms = (x, z) => { const g = prop(x, z); for (let i = 0; i < 3 + Math.floor(wr() * 3); i++) { const s = 0.5 + wr() * 0.6, px = (wr() - 0.5) * 0.9, pz = (wr() - 0.5) * 0.9;
  put(g, pm(new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 0.32 * s, 6), C.ivory), px, 0.16 * s, pz); const cap = put(g, pm(new THREE.SphereGeometry(0.2 * s, 10, 6, 0, 6.29, 0, Math.PI / 2), wr() < 0.5 ? C.roseDk : C.peach), px, 0.3 * s, pz); cap.scale.y = 0.7; } return g; };
const fernGeo = (() => { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.16 * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.abs(Math.sin(t * 40))), t * 1.4)); } return new THREE.ShapeGeometry(new THREE.Shape([...pts, ...pts.slice().reverse().map((p) => new THREE.Vector2(-p.x, p.y))])); })();
const fern = (x, z) => { const g = prop(x, z, 'reed'), mat = paperMaterial({ color: P2.mix(C.sage, C.sageDk, wr()), side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(fernGeo, mat), a = i / 7 * 6.28 + wr() * 0.4; f.position.set(0, 0, 0); f.rotation.set(0, a, 0); f.rotateX(0.6 + wr() * 0.4); f.castShadow = true; const p = new THREE.Group(); p.add(f); g.add(p); } return g; };
const FLAMES = [], PROPS = {};   // PROPS: things the dog does something with on an outing (outings.js)
function camp(cx, cz) {   // a tent with its door to the sea, a fire ring with crossed logs and a flame, two folding chairs, a cool box (2 x, 2026-11-30)
  const S2 = 2, big = (g) => { g.scale.setScalar(S2); return g; };
  const tent = big(prop(cx - 0.5 * S2, cz - 1.6 * S2, 'house')), tri = new THREE.Shape([new THREE.Vector2(-1.4, 0), new THREE.Vector2(1.4, 0), new THREE.Vector2(0, 1.8)]);
  const body = new THREE.ExtrudeGeometry(tri, { depth: 2.8, bevelEnabled: false }); body.translate(0, 0, -1.4); put(tent, pm(body, C.peach), 0, 0, 0);
  const door = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 1.2)])); put(tent, pm(door, C.roseDk, { side: THREE.DoubleSide }), 0, 0.01, 1.41);
  put(tent, pm(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), C.woodDk), 0, 1.1, 1.5); solidAt(cx - 0.5 * S2, cz - 1.6 * S2, 1.6 * S2);
  const fire = big(prop(cx + 0.6 * S2, cz + 2.2 * S2)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, st = put(fire, pm(new THREE.SphereGeometry(0.17, 7, 5), C.stoneDk), Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55); st.scale.y = 0.7; }
  for (let i = 0; i < 3; i++) { const l = put(fire, pm(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6), C.woodDk), 0, 0.14, 0, i * 1.05); l.rotation.z = Math.PI / 2 - 0.25; }
  const f1 = put(fire, pm(new THREE.ConeGeometry(0.24, 0.66, 7), '#f08a72', { emissive: '#e8664f', emissiveIntensity: 0.32 }), 0, 0.44, 0), f2 = put(fire, pm(new THREE.ConeGeometry(0.16, 0.48, 7), '#f6a65f', { emissive: '#f08a3e', emissiveIntensity: 0.3 }), 0.05, 0.38, 0.03); const f3 = put(fire, pm(new THREE.ConeGeometry(0.08, 0.26, 6), '#f9cf7a', { emissive: '#f4b350', emissiveIntensity: 0.3 }), -0.02, 0.31, 0.06); FLAMES.push(f3);
  FLAMES.push(f1, f2); fire.userData.dynamic = true; solidAt(cx + 0.6 * S2, cz + 2.2 * S2, 0.75 * S2);
  for (const [dx, dz, yaw] of [[-1.3, 2.9, 2.4], [2.5, 3.0, -2.2]]) { const ch = big(prop(cx + dx * S2, cz + dz * S2)); ch.rotation.y = yaw; put(ch, pm(new THREE.BoxGeometry(0.6, 0.06, 0.55), C.butter), 0, 0.4, 0); const back = put(ch, pm(new THREE.BoxGeometry(0.6, 0.55, 0.05), C.butter), 0, 0.68, -0.26); back.rotation.x = -0.2;
    for (const [lx, lz] of [[-0.26, -0.22], [0.26, -0.22], [-0.26, 0.22], [0.26, 0.22]]) put(ch, pm(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4), C.woodDk), lx, 0.2, lz); solidProp(ch); } // [map6]
  const cb = big(prop(cx + 2.4 * S2, cz + 0.4 * S2)); put(cb, pm(new THREE.BoxGeometry(0.8, 0.5, 0.5), C.lav), 0, 0.25, 0); put(cb, pm(new THREE.BoxGeometry(0.84, 0.08, 0.54), C.ivory), 0, 0.54, 0); solidAt(cx + 2.4 * S2, cz + 0.4 * S2, 0.45 * S2);
  K.lantern(cx - 2.6 * S2, cz - 0.2 * S2);
}
const PLATFORM_PLANTS = [], DK0 = decorKit({ THREE, pm, put, C, P2, rnd: P2.rng(8), paper: paperMaterial });
const PADS = [], lilyPadsOld = (x, z, n) => { for (let i = 0; i < n; i++) { const g = K.pad(x + (wr() - 0.5) * 6, z + (wr() - 0.5) * 4, 0.7 + wr() * 0.5); if (g) { g.position.y = -0.15; PADS.push([g.position.x, g.position.z]); } } };

// the giant ginkgo: a clearing, a bench facing it, ferns and mushrooms round its roots
const GINKGO = dressGinkgo(K.tree(...T.PLACES.ginkgo, { scale: 1, variant: 1, seed: 99 }), C, { season: SEASON });
{ const [gx, gz] = T.PLACES.ginkgo; for (let a = Math.PI * 1.08 + 0.34; a < Math.PI * 1.95 - 0.34; a += 0.17) if (!onWalk(gx + Math.cos(a) * 20.5, gz + Math.sin(a) * 19, 1.6)) K.bush(gx + Math.cos(a) * 20.5, gz + Math.sin(a) * 19, { scale: 1.2 + wr() * 0.4, yaw: wr() * 6.28 }); take(gx, gz, 15.5); for (const [px, pz] of GINKGO.posts) solidAt(gx + px, gz + pz, 0.3); K.bench(gx - 3.5, gz + 20.5, Math.PI); K.lantern(gx + 4.2, gz + 21); scatter(12, around(gx, gz, 16.5, 24), 0.3, (x, z) => fern(x, z)); scatter(5, around(gx, gz, 16, 22), 0.3, (x, z) => mushrooms(x, z)); }
// willows round the lake
const WILLOWS = [];
{ const lake = BODIES.lake; let n = 0; for (let k = 0; k < 400 && n < 6; k++) { const i = Math.floor(wr() * lake.pts.length), [px, pz] = lake.pts[i], [nx, nz] = lake.normalAt(i), out = 3 + wr() * 2.2, s = Math.sign(lake.w(px - nx, pz - nz) - lake.w(px + nx, pz + nz)) || 1;
  const sc = [1.0, 1.45, 0.85, 1.25, 1.6, 1.1][n] * (0.95 + wr() * 0.1), x = px + nx * (out + sc) * s, z = pz + nz * (out + sc) * s; if (!clearOf(x, z, 2.2 * sc) || WILLOWS.some((w) => Math.hypot(w.x - x, w.z - z) < 5 + 4 * (w.sc + sc))) continue;
  const g = K.tree(x, z, { scale: 1, variant: 0, seed: 300 + n }); if (!g) continue; n++; const api = dressWillow(g, C, { season: SEASON, seed: n }); g.scale.setScalar(sc); take(x, z, 2.5 * sc); WILLOWS.push({ x, z, sc, api }); } }
// lake: the deck (lantern at its end, a rowboat tied alongside), lily pads, reeds in the marsh
{ const plank = stripes(C.wood, P2.shade(C.wood, -0.07), 12);
  for (let k = 0; k < BOARD.length - 1; k++) { const [ax, az, w] = BOARD[k], [bx, bz] = BOARD[k + 1], L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const g = prop(cx, cz, 'prop', 0); g.rotation.y = yaw; const Lx = L + 0.8;
    put(g, pm(new THREE.BoxGeometry(w, 0.16, Lx), plank), 0, DECK_TOP - 0.08 + (k - 3) * .008, 0); // [map7] Offset the overlapping tops; each joint keeps its existing overlap.
    for (let u = -Lx / 2 + 0.5; u <= Lx / 2 - 0.3; u += 2.2) for (const sd of [-1, 1]) { put(g, pm(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 6), C.woodDk), sd * (w / 2 - 0.15), -0.35, u); put(g, pm(new THREE.BoxGeometry(0.1, 0.55, 0.1), C.wood), sd * (w / 2 - 0.12), DECK_TOP + 0.27, u); }
    for (const sd of [-1, 1]) put(g, pm(new THREE.BoxGeometry(0.09, 0.07, Lx - 0.2), C.wood), sd * (w / 2 - 0.12), DECK_TOP + 0.56, 0);
    RULES.register('stoneBridge', g); DECKS.push([cx, cz, yaw, Lx, true]);
    if (w > 4) {   // the resting deck: two benches facing the water, a planter of hydrangeas, a lantern
      for (const sd of [-1, 1]) { const b = new THREE.Group(); b.position.set(sd * (w / 2 - 0.9), DECK_TOP, 0); b.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(b);
        put(b, pm(new THREE.BoxGeometry(2.4, 0.1, 0.6), C.wood), 0, 0.5, 0); put(b, pm(new THREE.BoxGeometry(2.4, 0.5, 0.08), C.wood), 0, 0.85, -0.28);
        for (const lx of [-1, 1]) put(b, pm(new THREE.BoxGeometry(0.1, 0.5, 0.5), C.woodDk), lx, 0.25, 0);
        const footprint = new THREE.Group();
        g.updateMatrixWorld(true); b.matrixWorld.decompose(footprint.position, footprint.quaternion, footprint.scale);
        for (const part of b.children) footprint.add(part.clone());
        solidProp(footprint); } // [map6]
      for (const [lat, alo] of [[w / 2 - 0.75, L / 2 - 0.9], [-(w / 2 - 0.75), -(L / 2 - 0.9)]]) { const pl = new THREE.Group(); pl.position.set(lat, DECK_TOP, alo); pl.rotation.y = Math.PI / 2; pl.scale.setScalar(0.7); g.add(pl); DK0.planter(pl, 1.6);
        const px = cx + Math.sin(yaw) * alo + Math.cos(yaw) * lat, pz = cz + Math.cos(yaw) * alo - Math.sin(yaw) * lat; PLATFORM_PLANTS.push([px, pz]); solidAt(px, pz, 0.6); }
      const lt = K.lantern(cx + Math.sin(yaw) * (L / 2 - 0.6) - Math.cos(yaw) * (w / 2 - 0.45), cz + Math.cos(yaw) * (L / 2 - 0.6) + Math.sin(yaw) * (w / 2 - 0.45)); if (lt) lt.position.y += DECK_TOP; } } }
{ const boat = prop(-53.8, 4.2, 'prop', -0.12); const hull = put(boat, pm(new THREE.SphereGeometry(1, 14, 6, 0, 6.29, Math.PI / 2, Math.PI / 2), C.roseDk, { side: THREE.DoubleSide }), 0, 0.35, 0); hull.scale.set(1.8, 0.55, 0.75);
  put(boat, pm(new THREE.BoxGeometry(0.2, 0.06, 1.2), C.wood), 0, 0.33, 0); boat.rotation.y = Math.atan2(-7.3, 2.6) + Math.PI / 2; }
const lilyPads = (cx, cz, n, R) => { for (let k = 0, c = 0; k < n * 40 && c < n; k++) { const a = wr() * 6.28, rr = Math.sqrt(wr()) * R, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, s = 0.75 + wr() * 0.6;
  if (wetAt(x, z) < 1.0 || PADS.some(([px, pz, ps]) => Math.hypot(px - x, pz - z) < (ps + s) * 0.52) || nearBoard(x, z, 2.6)) continue; PADS.push([x, z, s]); c++; } };
function nearBoardEnds(x, z) { const e = [BOARD[0], BOARD[BOARD.length - 1]]; return e.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 4.5); }
function nearBoard(x, z, m) { for (let k = 0; k < BOARD.length - 1; k++) { const [ax, az, w] = BOARD[k], [bx, bz] = BOARD[k + 1]; if (segD(x, z, [[ax, az], [bx, bz]]) < w / 2 + m) return true; } return BOAT.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 1.6 + m); }
lilyPads(-56, 9, 40, 9); lilyPads(-70, -1, 30, 8); lilyPads(-68, -38.4, 25, 6);
// waterside and hill plants (2026-11-30): a dense reed bed like Suncheon Bay (the plumes are the point), cattails in the
// pond and along the streams, irises on the banks, lotus on the pads, silver grass on the hill
const reedDensity = (x, z) => { const n = 0.5 + 0.25 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.13 - 0.4) + 0.17 * Math.sin(x * 0.27 - z * 0.19 + 2.1) + 0.08 * Math.sin(x * 0.53 + z * 0.47); return Math.max(0.08, Math.min(0.92, (n - 0.2) * 1.45)); };
const PLANTBAG = {}, plantAt = (kind, x, z, s, { wet = false, y = null, r = 0.3, check = true } = {}) => {
  if ((!wet && wetAt(x, z) > -0.25) || onWalk(x, z, 0.15) || T.zoneAt(x, z) === 'garden' || (check && !free(x, z, r))) return false;
  ((PLANTBAG[kind] ||= {})[T.zoneAt(x, z)] ||= []).push([x, y ?? hy(x, z), z, s, wr() * 6.28]); return true; };
{ const mx = T.ZONES.marsh.map((p) => p[0]), mz = T.ZONES.marsh.map((p) => p[1]), lake = BODIES.lake, lb = lake.box;
  for (let z = Math.min(...mz); z < Math.max(...mz); z += 0.8) for (let x = Math.min(...mx); x < Math.max(...mx); x += 0.8) { const px = x + (wr() - 0.5) * 0.7, pz = z + (wr() - 0.5) * 0.7; if (inPoly(T.ZONES.marsh, px, pz) && wr() < reedDensity(px, pz)) plantAt('reed', px, pz, 0.9 + wr() * 0.35, { r: 0.2 }); }
  for (let z = lb.z0 - 4; z < lb.z1 + 4; z += 0.85) for (let x = lb.x0 - 4; x < lb.x1 + 4; x += 0.85) { const px = x + (wr() - 0.5) * 0.7, pz = z + (wr() - 0.5) * 0.7, w = lake.w(px, pz); if (w > -3.4 && w < -0.3 && wr() < reedDensity(px, pz) * 0.8 && !nearBoard(px, pz, 1.5)) plantAt('reed', px, pz, 0.85 + wr() * 0.35, { r: 0.2 }); }
  const out = BODIES.outflow; for (let i = 0; i < out.pts.length; i++) for (const sd of [1, -1]) { if (wr() < 0.49) continue; const [px, pz] = out.pts[i], [nx, nz] = out.normalAt(i), o = 1.9 + wr() * 1.4; plantAt('reed', px + nx * o * sd, pz + nz * o * sd, 0.85 + wr() * 0.3, { r: 0.2 }); } }
{ const edge = (body, every, p, kinds) => { for (let i = 0; i < body.pts.length; i += every) for (const sd of [1, -1]) { if (wr() > p) continue; const [px, pz] = body.pts[i], [nx, nz] = body.normalAt(i);
    const kind = kinds[Math.floor(wr() * kinds.length)], inW = kind === 'cattail', o = inW ? -0.3 + wr() * 0.9 : 0.6 + wr() * 1.0, s2 = body.kind === 'pond' ? Math.sign(body.w(px - nx, pz - nz) - body.w(px + nx, pz + nz)) || 1 : sd;
    const hw = body.kind === 'stream' ? (body.half ? (typeof body.half === 'function' ? body.half(i / body.pts.length) : body.half) : 1.7) : 0, x = px + nx * (hw + o) * s2, z = pz + nz * (hw + o) * s2;
    for (let k = 0; k < 2; k++) plantAt(kind, x + (wr() - 0.5) * 1.6, z + (wr() - 0.5) * 1.6, kind === 'cattail' ? 1.45 + wr() * 1.0 : 0.85 + wr() * 0.3, { wet: inW, y: inW && wetAt(x, z) > 0 ? -0.16 : null, r: 0.25 }); } };
  edge(BODIES.pond, 4, 0.4, ['cattail', 'iris', 'iris']); edge(BODIES.river, 3, 0.12, ['cattail', 'iris']); edge(BODIES.brook, 2, 0.3, ['cattail', 'iris']); edge(BODIES.lake, 2, 0.12, ['cattail']); }
for (const [x, z, s] of PADS) { plantAt(wr() < 0.58 ? 'lotusleaf' : 'lilypad', x, z, s * (0.85 + wr() * 0.4), { wet: true, y: -0.15, check: false });
  if (wr() < 0.4) { const a = wr() * 6.28; plantAt('lotus', x + Math.cos(a) * 0.9 * s, z + Math.sin(a) * 0.9 * s, 1.6 + wr() * 0.5, { wet: true, y: -0.15, check: false }); } else if (wr() < 0.3) plantAt('lotusbud', x + 0.35 * s, z + 0.2, 0.9 + wr() * 0.3, { wet: true, y: -0.15, check: false }); }
for (let k = 0; k < 900; k++) { const x = 30 + wr() * 70, z = -112 + wr() * 50; if (T.zoneAt(x, z) !== 'hill' || T.heightAt(x, z) < 0.3 || Math.hypot(x - T.PLACES.lookout[0], z - T.PLACES.lookout[1]) < 9 || Math.hypot(x - T.PLACES.gazebo[0], z - T.PLACES.gazebo[1]) < 8 || onWalk(x, z, 1.2)) continue; for (let j = 0; j < 3; j++) plantAt('silver', x + (wr() - 0.5) * 1.6, z + (wr() - 0.5) * 1.6, 0.85 + wr() * 0.3, { r: 0.25 }); }
// the pond in the forest: a ring of stones, reeds, a bench
{ const [px, pz] = [-68, -38.4]; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.3, x = px + Math.cos(a) * 11.6, z = pz + Math.sin(a) * 7.8; if (clearOf(x, z, 0.4)) K.stone(x, z, { scale: 0.6 + wr() * 0.4, yaw: wr() * 6.28 }); }
  scatter(10, around(px, pz, 9, 12), 0.2, (x, z) => K.reeds(x, z, { scale: 0.8 })); K.bench(px + 2, pz + 10.6, Math.PI); }
// forest floor: ferns, logs, stumps, mushrooms; lanterns and a bench along the forest path
scatter(46, inZone(T.ZONES.forest), 1.2, (x, z) => fern(x, z));
scatter(8, inZone(T.ZONES.forest), 2, (x, z) => log(x, z, 2.6 + wr() * 1.6, wr() * 3.14));
scatter(10, inZone(T.ZONES.forest), 1.5, (x, z) => stump(x, z));
scatter(18, inZone(T.ZONES.forest), 1, (x, z) => mushrooms(x, z));
scatter(12, inZone(T.ZONES.birch), 1, (x, z) => mushrooms(x, z));
scatter(16, inZone(T.ZONES.birch), 0.8, (x, z) => K.flowers('daisy', x, z, { scale: 0.8, yaw: wr() * 6.28 }));
const SNOW_ONLY = [];
{ let spot = null; for (let k = 0; k < 400 && !spot; k++) { const x = 2 + wr() * 10, z = -52 + wr() * 14; if (T.zoneAt(x, z) !== 'garden' && !onWalk(x, z, 1.8) && wetAt(x, z) < -2 && free(x, z, 2.6)) spot = [x, z]; }
  if (spot) { const [x, z] = spot, g = prop(x, z, 'house'); take(x, z, 2.6); g.userData.seasonal = true; g.rotation.y = -0.35;
    const snowA = '#fbfbff', snowB = P2.mix('#eef1fa', C.lavLt, 0.25), ink = '#5d5566';
    const ball = (r, y0, parent = g, n = 9) => { const b = new THREE.Group(); b.position.y = y0; parent.add(b); const h = 2 * r / n;   // a ball of stacked card slices (each a little off, cut by hand)
      for (let k = 0; k < n; k++) { const yc = -r + h * (k + 0.5), rr = Math.sqrt(Math.max(0.02, r * r - yc * yc)) * 1.03; const m = pm(new THREE.CylinderGeometry(rr, rr, h * 0.96, 22), k % 2 ? snowB : snowA); m.position.set((wr() - 0.5) * 0.04, yc, (wr() - 0.5) * 0.04); m.rotation.y = wr(); b.add(m); } return b; };
    const disc = (r, col, t = 0.04) => pm(new THREE.CylinderGeometry(r, r, t, 16), col);
    put(g, disc(1.9, snowB, 0.12), 0, 0.06, 0); put(g, disc(1.5, snowA, 0.1), 0.1, 0.16, -0.1);   // a drift of snow under it
    ball(1.3, 1.35); const mid = ball(0.98, 3.25);
    for (const by of [-0.35, 0.05, 0.45]) { const b = disc(0.11, C.roseDk, 0.05); b.rotation.x = Math.PI / 2; b.position.set(0, by, 0.97 - Math.abs(by) * 0.18); mid.add(b); }
    const head = ball(0.74, 4.72); head.rotation.set(0.08, 0, 0.18);   // the head tilted: a shy look
    for (const sx of [-0.25, 0.25]) { const e = disc(0.085, ink, 0.04); e.rotation.x = Math.PI / 2; e.scale.set(0.85, 1, 1.25); e.position.set(sx, 0.1, 0.71); head.add(e);
      const hl = disc(0.03, '#ffffff', 0.02); hl.rotation.x = Math.PI / 2; hl.position.set(sx + 0.03, 0.14, 0.74); head.add(hl);
      const ck = disc(0.12, P2.mix(C.rose, C.blush, 0.4), 0.02); ck.rotation.x = Math.PI / 2; ck.position.set(sx * 1.55, -0.1, 0.66); ck.rotation.z = sx; head.add(ck); }
    for (let k = 0; k < 5; k++) { const a = -0.5 + k * 0.25, d = disc(0.03, ink, 0.02); d.rotation.x = Math.PI / 2; d.position.set(Math.sin(a) * 0.22, -0.2 - Math.cos(a) * 0.08 + 0.08, 0.7); head.add(d); }
    const nose = pm(new THREE.ConeGeometry(0.09, 0.5, 7), C.peach); nose.rotation.x = Math.PI / 2 + 0.25; nose.position.set(0, 0.0, 0.95); head.add(nose);
    { const hat = new THREE.Group(); hat.position.set(0, 0.5, -0.05); hat.rotation.z = -0.2; head.add(hat);   // a knitted beanie: ribbed band, a soft dome, a pompom
      for (let k = 0; k < 5; k++) { const rr = 0.66 - k * 0.11, m = pm(new THREE.CylinderGeometry(rr, rr + 0.05, 0.13, 20), k ? C.lav : P2.shade(C.lav, -0.08)); m.position.y = k * 0.12; hat.add(m); }
      const pom = new THREE.Group(); pom.position.y = 0.72; hat.add(pom); for (let k = 0; k < 4; k++) { const m = pm(new THREE.CylinderGeometry(0.16 - Math.abs(k - 1.5) * 0.05, 0.16 - Math.abs(k - 1.5) * 0.05, 0.08, 12), C.ivory); m.position.y = k * 0.08; pom.add(m); } }
    { const sc = new THREE.Group(); sc.position.y = 4.12; g.add(sc);   // a striped scarf: two rings and a hanging end with a fringe
      for (const [r, y, col] of [[0.78, 0.06, C.rose], [0.8, -0.08, C.butter]]) { const ring = pm(new THREE.TorusGeometry(r, 0.09, 6, 24), col); ring.rotation.x = Math.PI / 2; ring.position.y = y; sc.add(ring); }
      const end = new THREE.Shape(); end.moveTo(-0.17, 0); end.lineTo(0.17, 0); end.lineTo(0.17, -0.85); for (let k = 0; k <= 6; k++) end.lineTo(0.17 - k * 0.057, -0.85 - (k % 2 ? 0.12 : 0)); end.lineTo(-0.17, 0);
      const tail = pm(new THREE.ExtrudeGeometry(end, { depth: 0.04, bevelEnabled: false }), C.rose); tail.position.set(0.42, -0.05, 0.7); tail.rotation.set(0.15, -0.35, 0.22); sc.add(tail);
      for (let k = 0; k < 3; k++) { const st = pm(new THREE.BoxGeometry(0.35, 0.09, 0.045), C.butter); st.position.set(0.48, -0.25 - k * 0.24, 0.72); st.rotation.set(0.15, -0.35, 0.22); sc.add(st); } }
    for (const [sd, up] of [[1, 0.9], [-1, -0.25]]) { const arm = new THREE.Group(); arm.position.set(sd * 0.85, 3.45, 0); arm.rotation.z = sd * (Math.PI / 2 - up); g.add(arm);   // twig arms: one waving
      const stick = pm(new THREE.CylinderGeometry(0.035, 0.055, 1.3, 5), C.woodDk); stick.position.y = 0.65; arm.add(stick);
      for (const [y, a, l] of [[1.1, 0.6, 0.35], [1.2, -0.55, 0.3], [0.8, 0.7, 0.28]]) { const tw = pm(new THREE.CylinderGeometry(0.02, 0.03, l, 4), C.woodDk); tw.position.set(Math.sin(a) * l / 2, y + Math.cos(a) * l / 2, 0); tw.rotation.z = -a; arm.add(tw); } }
    { const bird = new THREE.Group(); bird.position.set(-0.32, 0.82, 0.1); bird.rotation.set(0, 0.9, -0.15); head.add(bird);   // a little bird on the beanie
      const bb = pm(new THREE.SphereGeometry(0.17, 10, 8), '#cfe2f3'); bb.scale.set(1, 0.85, 1.3); bird.add(bb); const bh = pm(new THREE.SphereGeometry(0.11, 10, 8), '#d8e8f6'); bh.position.set(0, 0.12, 0.16); bird.add(bh);
      const bk = pm(new THREE.ConeGeometry(0.035, 0.1, 5), C.butter); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.11, 0.3); bird.add(bk); const wg = pm(new THREE.BoxGeometry(0.03, 0.12, 0.24), '#b6d0ea'); wg.position.set(0.15, 0.02, -0.02); wg.rotation.x = 0.3; bird.add(wg); }
    g.visible = SEASON === 'winter'; SNOW_ONLY.push(g); solidAt(x, z, 1.3); } }
// the flower field: drifts of four kinds (bands like the garden meadow), a few bushes
const DRIFTS = [['poppy', 54, -37, 8.5], ['forgetmenot', 24, -48, 7]];   // new kinds, each in its own patch (2026-11-30)
scatter(2500, inZone(T.ZONES.flowers), 0.4, (x, z) => { const d = DRIFTS.find(([, cx, cz, r]) => Math.hypot(x - cx, z - cz) < r * (0.85 + 0.3 * Math.sin(Math.atan2(z - cz, x - cx) * 3)));
  if (d) { for (let k = 0; k < 2; k++) plantAt(d[0], x + (wr() - 0.5) * 0.9, z + (wr() - 0.5) * 0.9, d[0] === 'forgetmenot' ? 1.5 + wr() * 0.5 : 0.9 + wr() * 0.35, { r: 0.25 }); return; }
  const n = x * 0.12 + Math.sin(z * 0.15) * 1.2 + (wr() - 0.5) * 0.8, k = KINDS4[((Math.floor(n) % 4) + 4) % 4]; flowerAt(k, x, z, 1); }, 62000);
scatter(6, inZone(T.ZONES.flowers), 2, (x, z) => K.bush(x, z, { scale: 1 + wr() * 0.3, yaw: wr() * 6.28 }));
// the big lawn: daisy patches, a few trees
scatter(34, inZone(T.ZONES.lawn), 1, (x, z) => flowerAt(wr() < 0.7 ? 'daisy' : 'cosmos', x, z, 0.8));
for (const [x, z, s, v] of [[38, 24, 1.2, 0], [94, -8, 1.1, 2], [48, -16, 1.0, 1], [-38, 24, 1.1, 2], [96, 10, 1.2, 1], [76, 22, 1.1, 0]]) if (clearOf(x, z, 2)) gardenTree(x, z, { scale: s, variant: v, seed: 50 + x });
// a crape myrtle avenue along the lawn's east walk (2026-11-30): pairs every ~7 units, a little irregular
const MYRTLES = [];
{ const pts = T.WALKS[1]; let last = -1e9, n = 0;
  for (let i = 1; i < pts.length - 1; i++) { const [x, z] = pts[i]; if (T.zoneAt(x, z) !== 'lawn' || x < 50 || z < -14) continue; const s0 = i * 0.5; if (s0 - last < 7) continue; last = s0;
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i + 1], tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz) || 1;
    for (const sd of [1, -1]) { const o = 3.3 + (wr() - 0.5) * 0.6, px = x - tz / l * o * sd + (wr() - 0.5) * 0.8, pz = z + tx / l * o * sd + (wr() - 0.5) * 0.8; if (wetAt(px, pz) > -1.5) continue;
      const g = K.tree(px, pz, { scale: 1, variant: 0, seed: 400 + n }); if (!g) continue; n++; const sc = 0.95 + wr() * 0.25; MYRTLES.push(dressMyrtle(g, C, { season: SEASON, seed: n, type: (n * 7 + Math.floor(wr() * 3)) % 3 })); g.scale.setScalar(sc); g.rotation.y = wr() * 6.28; } } }
// picnic: a checked blanket, cushions, a low table with a tea set, a basket, a parasol; flowers and a lantern round it
{ const [x, z] = T.PLACES.picnic, g = prop(x, z); put(g, pm(new THREE.BoxGeometry(4.2, 0.04, 3.2), stripes(C.rose, C.ivory, 8, true)), -1.65, 0.02, 0) /* [map6] */;
  cushion(g, -2.4, 0.9, C.butter); cushion(g, 0.4, -0.9, C.lav); basket(g, -2.6, -0.9);
  const table = new THREE.Group();
  table.position.set(x - .9, g.position.y, z + .1);
  put(table, new THREE.Mesh(new THREE.BoxGeometry(1.6, .46, 1)), 0, .23, 0);
  solidProp(table); // [map6]
  put(g, pm(new THREE.BoxGeometry(1.6, 0.08, 1.0), C.wood), -0.9, 0.36, 0.1); for (const [a, b] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) put(g, pm(new THREE.BoxGeometry(0.08, 0.34, 0.08), C.woodDk), -0.9 + a, 0.17, 0.1 + b);
  for (const [a, b, c] of [[-1.2, 0.0, C.ivory], [-0.7, 0.25, C.ivory], [-0.6, -0.15, C.peach]]) put(g, pm(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 8), c), -0.9 + a + 0.9, 0.48, b);
  parasol(x + 2.4, z - 1.6, C.butter);
  scatter(8, around(x, z, 3.5, 6), 0.3, (px, pz) => K.flowers(KINDS4[Math.floor(wr() * 4)], px, pz, { scale: 0.9, yaw: wr() * 6.28 })); K.bush(x - 5.5, z - 2.5, { scale: 1.1 }); K.lantern(x + 4.4, z + 1.8); }
// the hill: the lookout (bench, lantern, telescope), the gazebo (a bench inside, flower beds, lanterns), pinwheels and a fence, wildflowers
{ const [lx, lz] = T.PLACES.lookout; K.bench(lx, lz, 0); K.lantern(lx + 2.2, lz + 0.4);
  const t = prop(lx - 2.2, lz + 0.3); for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28, leg = put(t, pm(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), C.woodDk), Math.cos(a) * 0.25, 0.6, Math.sin(a) * 0.25); leg.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); }
  const scope = new THREE.Group(); scope.position.y = 1.32; scope.rotation.set(-0.32, Math.PI, 0); t.add(scope);
  const tb = pm(new THREE.CylinderGeometry(0.11, 0.08, 1.15, 14), C.ivory); tb.rotation.x = Math.PI / 2; tb.position.z = 0.2; scope.add(tb);
  for (const bz of [-0.3, 0.2, 0.72]) { const band = pm(new THREE.CylinderGeometry(bz > 0.6 ? 0.135 : 0.105, bz > 0.6 ? 0.135 : 0.105, 0.07, 14), C.butter); band.rotation.x = Math.PI / 2; band.position.z = bz; scope.add(band); }
  const ep = pm(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 10), C.woodDk); ep.rotation.x = Math.PI / 2; ep.position.z = -0.42; scope.add(ep); put(t, pm(new THREE.SphereGeometry(0.08, 8, 6), C.woodDk), 0, 1.3, 0); solidAt(lx - 2.2, lz + 0.3, 0.4); }
for (const [x, z, yaw] of T.PLACES.hillFence) if (!onWalk(x, z, 1.4)) K.fence(x, z, yaw);
{ const cx = 66, cz = -93, R = 17; for (let a = Math.PI * 0.78; a < Math.PI * 1.3; a += 3.1 / R) { const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R * 0.8; if (!onWalk(x, z, 1.4) && wetAt(x, z) < -1) K.fence(x, z, -a - Math.PI / 2); } }
scatter(9, around(64, -90, 9, 24), 1.6, (x, z) => { if (Math.hypot(x - T.PLACES.lookout[0], z - T.PLACES.lookout[1]) > 6 && Math.hypot(x - T.PLACES.gazebo[0], z - T.PLACES.gazebo[1]) > 6) K.bush(x, z, { scale: 1 + wr() * 0.35, yaw: wr() * 6.28 }); });
{ const g = prop(...T.PLACES.gazebo, 'house');
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(g, pm(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 6), C.ivory), Math.cos(a) * 2.2, 1.3, Math.sin(a) * 2.2); solidAt(g.position.x + Math.cos(a) * 2.2, g.position.z + Math.sin(a) * 2.2, 0.2); }
  put(g, pm(new THREE.ConeGeometry(3.1, 1.5, 6), C.roof), 0, 3.3, 0); put(g, pm(new THREE.CylinderGeometry(3.15, 3.15, 0.12, 6), C.roofDk), 0, 2.58, 0); put(g, pm(new THREE.CylinderGeometry(2.5, 2.5, 0.2, 6), C.woodDk), 0, 0.1, 0);
  put(g, pm(new THREE.SphereGeometry(0.18, 8, 6), C.butter), 0, 4.15, 0); }
{ const [gx, gz] = T.PLACES.gazebo; K.lantern(gx - 3.4, gz + 2.6); K.lantern(gx + 3.4, gz + 2.6); scatter(10, around(gx, gz, 3.6, 5.5), 0.2, (x, z) => K.flowers(wr() < 0.5 ? 'lavender' : 'cosmos', x, z, { scale: 0.9, yaw: wr() * 6.28 })); }
const WHEELS = [];
for (const [x, z] of T.PLACES.pinwheels) { if (onWalk(x, z, 1.2)) continue; const g = prop(x, z, 'house'); g.userData.dynamic = true; g.rotation.y = 0.35; take(x, z, 1.5); solidAt(x, z, 0.4);
  const H8 = 8.8; put(g, pm(new THREE.CylinderGeometry(0.16, 0.34, H8, 10), C.ivory), 0, H8 / 2, 0); put(g, pm(new THREE.CylinderGeometry(0.4, 0.42, 0.25, 10), P2.shade(C.ivory, -0.05)), 0, 0.12, 0);
  const nac = put(g, pm(new THREE.BoxGeometry(0.36, 0.36, 1.0), C.ivory), 0, H8 + 0.1, -0.15); nac.geometry.translate(0, 0, 0);
  const w = new THREE.Group(); w.position.set(0, H8 + 0.1, 0.42); g.add(w); w.add(pm(new THREE.SphereGeometry(0.22, 10, 8).scale(1, 1, 1.3), C.ivory));
  for (let i = 0; i < 3; i++) { const bl = new THREE.Shape([new THREE.Vector2(-0.12, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.06, 3.3), new THREE.Vector2(-0.02, 3.4)]), b = pm(new THREE.ExtrudeGeometry(bl, { depth: 0.04, bevelEnabled: false }), i === 0 ? P2.mix(C.ivory, C.rose, 0.18) : C.ivory);
    b.rotation.z = i / 3 * Math.PI * 2; w.add(b); }
  WHEELS.push(w); }
scatter(26, around(60, -89.6, 8, 30), 0.6, (x, z) => K.flowers('daisy', x, z, { scale: 0.75, yaw: wr() * 6.28 }));
scatter(5, around(60, -89.6, 10, 28), 1, (x, z) => K.stone(x, z, { scale: 0.7, yaw: wr() * 6.28 }));
// the headland: the lighthouse, a fence along the sea edge, a bench, pink flowers, stones
{ const g = prop(...T.PLACES.lighthouse, 'house');
  for (let i = 0; i < 4; i++) put(g, pm(new THREE.CylinderGeometry(1.15 - i * 0.12, 1.25 - i * 0.12, 1.8, 12), i % 2 ? C.rose : C.ivory), 0, 0.9 + i * 1.8, 0);
  put(g, pm(new THREE.CylinderGeometry(0.75, 0.75, 0.9, 10), C.butter, { emissive: C.butter, emissiveIntensity: 0.4 }), 0, 7.7, 0); put(g, pm(new THREE.ConeGeometry(1.0, 1.0, 10), C.roseDk), 0, 8.6, 0);
  put(g, pm(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 12), C.ivory), 0, 7.2, 0); solidAt(g.position.x, g.position.z, 1.3); }
{ const [lx, lz] = T.PLACES.lighthouse; for (let i = -2; i <= 2; i++) K.fence(lx + i * 2.6 - 1, lz + 5.4 + Math.abs(i) * 0.3, 0.05 * i); K.bench(lx - 4.2, lz - 1.5, 0.4);
  scatter(10, around(lx, lz, 3, 7), 0.3, (x, z) => K.flowers(wr() < 0.5 ? 'tulip' : 'cosmos', x, z, { scale: 0.85, yaw: wr() * 6.28 })); scatter(4, around(lx, lz, 4, 8), 0.5, (x, z) => K.stone(x, z, { scale: 0.7 })); }
// the beach: parasols and towels, a sandcastle, driftwood, stones, beach grass along the dune line
{ const sea = BODIES.sea, along = () => { const x = -90 + wr() * 165, z0 = 30, z1 = 46; for (let z = z1; z > z0; z -= 0.5) if (sea.w(x, z) < -2.5) return [x, z - wr() * 6]; return null; };
  { let cz = 30; while (sea.w(36, cz) < -6.5 && cz < 50) cz += 0.5; camp(36, cz - 3.5); }   // a campsite on the sand
  scatter(1, along, 2, (x, z) => { const g = prop(x, z); solidAt(x, z, 1.0); put(g, pm(new THREE.CylinderGeometry(0.9, 1.05, 0.5, 10), P2.shade(C.path, -0.06)), 0, 0.25, 0); put(g, pm(new THREE.CylinderGeometry(0.55, 0.65, 0.45, 10), P2.shade(C.path, -0.06)), 0, 0.72, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28; put(g, pm(new THREE.ConeGeometry(0.2, 0.45, 8), P2.shade(C.path, -0.08)), Math.cos(a) * 0.8, 0.7, Math.sin(a) * 0.8); } put(g, pm(new THREE.BoxGeometry(0.02, 0.5, 0.02), C.woodDk), 0, 1.2, 0); put(g, pm(new THREE.BoxGeometry(0.3, 0.18, 0.02), C.rose), 0.15, 1.36, 0); });
  scatter(8, along, 0.6, (x, z) => K.stone(x, z, { scale: 0.45 + wr() * 0.3, yaw: wr() * 6.28 }));
  for (let k = 0, n = 0; k < 600 && n < 26; k++) { const x = -95 + wr() * 170; let z = 30; while (z < 50 && sea.w(x, z) < -12.5) z += 0.5; z -= 1 + wr() * 2; if (!clearOf(x, z, 0.5) || T.zoneAt(x, z) === 'garden') continue; n++; K.reeds(x, z, { scale: 0.7 + wr() * 0.3 }); } }
// lanterns along the walks (every ~24 units, off the water)
for (const pts of T.WALKS) for (let i = 12; i < pts.length; i += 48) { const [x, z] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], tx = bx - ax, tz = bz - az, n = Math.hypot(tx, tz) || 1;
  const lx = x + tz / n * 1.9, lz = z - tx / n * 1.9; if (wetAt(lx, lz) < -1 && T.zoneAt(lx, lz) !== 'garden') K.lantern(lx, lz); }
const PIECES = scenePieces();

// forest: metasequoia placeholders (tall narrow cones) and the birch zone (white trunks), instanced per unlock zone
const INST = [];   // { mesh, zone, kind, list: [[x, z, s, sy]] }

const BARK = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 64, 256); const rb = P2.rng(8);
  for (let i = 0; i < 46; i++) { g.fillStyle = rb() < 0.8 ? 'rgba(150,146,156,0.75)' : 'rgba(128,124,134,0.8)'; const w = 6 + rb() * 16, h = 1.2 + rb() * 2.2, x = rb() * 64, y = rb() * 256; g.fillRect(x, y, w, h); if (x + w > 64) g.fillRect(x - 64, y, w, h); }
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(132,128,138,0.75)'; g.beginPath(); g.ellipse(rb() * 64, rb() * 256, 2 + rb() * 2.5, 3 + rb() * 3, 0, 0, 6.29); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const META_TINTS = [], metaTint = (sn) => { const ripe = sn === 'autumn' || sn === 'winter'; const k = new THREE.Color(); for (const { m, tints, rips } of META_TINTS) { tints.forEach((t, i) => m.setColorAt(i, ripe ? k.copy(t).multiply(metaRipe(C, rips[i])) : t)); m.instanceColor.needsUpdate = true; } };
const META = metasequoiaGeometry(C, { season: SEASON }), LITTER = [], NEEDLES = [];
const litterColor = (sn) => ({ spring: mix(C.woodDk, C.sageLt, 0.45), summer: mix(C.woodDk, C.sage, 0.4), autumn: mix('#d9a07a', C.peach, 0.35), winter: mix(C.woodDk, C.stone, 0.45) }[sn]); if (SEASON === 'winter') setMetaSeason(META, C, 'winter');
{
  const trunk = new THREE.CylinderGeometry(0.13, 0.17, 5.2, 6); trunk.translate(0, 2.6, 0); const crown = new THREE.IcosahedronGeometry(1.2, 0); crown.scale(0.9, 1.3, 0.9); crown.translate(0, 5.2, 0);
  const meta = {}, birch = {}, [gx, gz] = T.PLACES.ginkgo, [px, pz] = [-68, -38.4];
  for (let k = 0; k < 3000; k++) {
    const x = -106 + wr() * 110, z = -102 + wr() * 86, b = inPoly(T.ZONES.birch, x, z);
    if ((!b && !inPoly(T.ZONES.forest, x, z)) || T.zoneAt(x, z) === 'garden' || Math.hypot(x - gx, z - gz) < 23 || !free(x, z, b ? 1.1 : 1.65) || Math.hypot((x - px) / 1.5, z - pz) < 10.5 || !clearOf(x, z, 1.4)) continue;
    const zone = T.zoneAt(x, z), bag = b ? birch : meta, nm = Object.values(meta).flat().length, nb = Object.values(birch).flat().length;
    if (b ? nb >= 120 : nm >= 354) { if (nm >= 354 && nb >= 120) break; continue; }   // metasequoia: 0.8 of the first count (user)
    (bag[zone] ||= []).push([x, z, b ? 0.7 + wr() * 0.6 : 0.8 + wr() * 0.5, b ? 0.7 + wr() * 0.8 : 1]); take(x, z, b ? 1.1 : 1.65);   // >= 3 units between trunks: the dog always fits
  }
  const inst = (geo, color, bag, sy) => { for (const [zone, list] of chunked(bag)) { const m = new THREE.InstancedMesh(geo, paperMaterial(color?.isTexture ? { map: color } : color ? { color } : { vertexColors: true }), list.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;   // its bounds change while it unfolds
    if (!color) { const c = new THREE.Color(), tints = ['#ffffff', '#eefae0', '#fff3df', '#e6f3ea', '#f7f7e4'], rec = { m, tints: [], rips: [] }; list.forEach((_, i) => { c.set(tints[Math.floor(wr() * tints.length)]).multiplyScalar(0.86 + wr() * 0.24); rec.tints.push(c.clone()); rec.rips.push(0.1 + wr() * 0.9); m.setColorAt(i, c); }); META_TINTS.push(rec); }   // no two alike
    H.scene.add(m); INST.push({ mesh: m, zone, list: list.map(([x, z, s, hf]) => [x, z, s, s * sy * (hf ?? 1)]) }); } };
  for (const [bag, r0] of [[meta, 0.42], [birch, 0.22]]) for (const list of Object.values(bag)) for (const [x, z, s] of list) {   // trunks: solid (invisible stand-ins, never drawn)
    const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(r0 * s, r0 * s, 2, 6)); c.position.y = 1; g.add(c); g.position.set(x, hy(x, z), z); RULES.register('stone', g); }
  inst(META, null, meta, 1);
  for (const list of Object.values(meta)) for (const [x, z] of list) for (let k = 0; k < 7; k++) { const a = wr() * 6.28, rr = 0.6 + Math.sqrt(wr()) * 1.9, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; if (!onWalk(px, pz, 0) && wetAt(px, pz) < -0.4) NEEDLES.push([px, hy(px, pz) + 0.01, pz, 0.8 + wr() * 0.5, wr() * 6.28]); } inst(trunk, BARK, birch, 1); inst(crown, mix(C.mint, C.butter, 0.28), birch, 1); window.__birchCrowns = INST.filter((I) => I.mesh.geometry === crown).map((I) => I.mesh);
  metaTint(SEASON);
  window.__forest = { metasequoia: Object.values(meta).flat().length, birch: Object.values(birch).flat().length }; }
// grass: small tufts of paper blades on the lawns and meadows (not on paths, water, sand or under pieces), per zone
{ const blades = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.3, h = 0.32 + (i % 3) * 0.09, g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, Math.sin(a) * 0.08, h, Math.cos(a) * 0.08], 3)); g2.rotateY(a); g2.translate(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07); blades.push(g2); }
  const tuft = mergeGeometries(blades); tuft.computeVertexNormals(); const bag = {}, sea = BODIES.sea;
  for (let z = T.BOUNDS.z0 + 1; z < T.BOUNDS.z1; z += 2.1) for (let x = T.BOUNDS.x0 + 1; x < T.BOUNDS.x1; x += 2.1) { const px = x + (wr() - 0.5) * 1.8, pz = z + (wr() - 0.5) * 1.8;
    if (wetAt(px, pz) > -0.8 || sea.w(px, pz) > -14 || onWalk(px, pz, 0.1) || !free(px, pz, 0.25) || (inPoly(T.ZONES.forest, px, pz) && !inPoly(T.ZONES.birch, px, pz) && wr() < 0.8)) continue;
    (bag[T.zoneAt(px, pz)] ||= []).push([px, pz, 0.8 + wr() * 0.7]); }
  for (const [zone, list] of chunked(bag)) { const m = new THREE.InstancedMesh(tuft, paperMaterial({ color: mix(C.lawn2, C.sage, 0.35), side: THREE.DoubleSide }), list.length); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
    const c = new THREE.Color(); list.forEach((_, i) => m.setColorAt(i, c.setScalar(0.9 + wr() * 0.2))); H.scene.add(m); INST.push({ mesh: m, zone, list: list.map(([x, z, s]) => [x, z, s, s]) }); }
  window.__grass = Object.values(bag).reduce((a, l) => a + l.length, 0); }
{ const line = T.WATERS.river.shape.line, [sx, sz] = line[0], [nx, nz] = line[1], l = Math.hypot(nx - sx, nz - sz), ux = (nx - sx) / l, uz = (nz - sz) / l;
  const rock = (x, z, s, col) => { const g = prop(x, z, 'prop'); const m = put(g, pm(new THREE.DodecahedronGeometry(0.6, 0), col), 0, 0.2 * s, 0, wr() * 6); m.scale.set(s * (1 + wr() * 0.4), s * (0.55 + wr() * 0.3), s * (1 + wr() * 0.3)); RULES.register('stone', g); take(x, z, 0.6 * s); return g; };
  for (let k = 0; k < 11; k++) { const a = Math.atan2(-uz, -ux) + (k / 10 - 0.5) * 3.4, rr = 2.3 + wr() * 0.6, s = 1.0 + wr() * 0.9 + (Math.abs(k - 5) < 2 ? 0.5 : 0); rock(sx + Math.cos(a) * rr, sz + Math.sin(a) * rr, s, k % 3 ? C.stone : P2.shade(C.stone, -0.06)); }
  for (let k = 0; k < 3; k++) { const x = sx - ux * (1.6 - k * 0.55), z = sz - uz * (1.6 - k * 0.55), g = prop(x, z, 'prop'); put(g, pm(new THREE.CylinderGeometry(0.75 - k * 0.1, 0.8 - k * 0.1, 0.16, 9), P2.shade(C.stone, -0.03 * k)), 0, 0.5 - k * 0.17, 0, wr()); }
  { const g = prop(sx - ux * 0.9, sz - uz * 0.9, 'prop'); g.rotation.y = Math.atan2(ux, uz); const f = put(g, pm(new THREE.PlaneGeometry(0.8, 0.55), P2.mix('#bcd6ee', C.ivory, 0.25), { side: THREE.DoubleSide }), 0, 0.28, 0.2); f.rotation.x = -0.35; }
  for (let k = 0; k < 6; k++) { const a = wr() * 6.28, rr = 3.2 + wr() * 1.5; plantAt(k % 2 ? 'iris' : 'foxtail', sx + Math.cos(a) * rr, sz + Math.sin(a) * rr, 0.9 + wr() * 0.3, { r: 0.3 }); }
  for (let k = 0; k < 3; k++) { const a = Math.atan2(-uz, -ux) + (wr() - 0.5) * 2.4, rr = 3.6 + wr(); fern(sx + Math.cos(a) * rr, sz + Math.sin(a) * rr); } }
// ---- dressing the wider world (2026-11-30): cherry and maple groves, hydrangeas, weeds along the paths, a prop or two
// at every place (signposts at the junctions, a well, a bird bath, a swing, beehives, a wheelbarrow, picnic tables, beach
// loungers and a sandcastle, shells, the lighthouse's lifebuoy and crates, a woodpile, kites over the hill)
const DK = decorKit({ THREE, pm, put, C, P2, rnd: wr, paper: paperMaterial }), CHERRIES = [], MAPLES = [], SWINGS = [], KITES = [];
for (const [k, r] of [['picnic', 5], ['lighthouse', 6.5], ['gazebo', 5.5], ['lookout', 4], ['lakeDeck', 3]]) take(...T.PLACES[k], r);
{ const [x, z] = T.PLACES.lakeDeck; for (let d = 2; d <= 13; d += 2) take(x - d, z, 1.8); }
const spotNear = (x, z, r, R = 9) => { for (let d = 0; d <= R; d += 0.7) for (let k = 0; k < (d ? 12 : 1); k++) { const a = k / 12 * 6.28 + d, qx = x + Math.cos(a) * d, qz = z + Math.sin(a) * d;
  if (T.zoneAt(qx, qz) !== 'garden' && clearOf(qx, qz, r * 0.6) && free(qx, qz, r) && BODIES.sea.w(qx, qz) < -12.5 && !inPoly(T.ZONES.marsh, qx, qz)) return [qx, qz]; } return null; };
const deco = (x, z, r, build, { kind = 'prop', solid = r * 0.75, yaw = wr() * 6.28, R, live = false, sand = false } = {}) => {
  const p = sand ? [x, z] : spotNear(x, z, r, R); if (!p || (sand && !free(x, z, r))) return null; const g = prop(p[0], p[1], kind); g.rotation.y = yaw; if (live) g.userData.dynamic = true;
  const out = build(g); take(p[0], p[1], r); if (solid) solidProp(g); // [map6]
  return out ?? g; };
let hillRedMoved = false; // [map7]
const treeAt = (x, z, kind, sc = 1, R = 6) => { let p = spotNear(x, z, 2.3 * sc, R); if (!p) return null;
  const hue = kind === 'maple' ? Math.floor(wr() * 4) : 0; // [map7]
  if (!hillRedMoved && kind === 'maple' && hue === 0 && T.zoneAt(...p) === 'hill') { // [map7]
    for (const dz of [2.5, 1.8, 1.1]) {
      const candidate = spotNear(p[0], p[1] + dz, 2.3 * sc, 0);
      if (candidate && T.zoneAt(...candidate) === 'hill') { p = candidate; hillRedMoved = true; break; }
    }
  }
  const n = CHERRIES.length + MAPLES.length + 1, g = K.tree(p[0], p[1], { scale: 1, variant: 0, seed: 600 + n }); if (!g) return null;
  const api = kind === 'cherry' ? dressCherry(g, C, { season: SEASON, seed: n }) : dressMaple(g, C, { season: SEASON, seed: n, hue });
  (kind === 'cherry' ? CHERRIES : MAPLES).push(api); g.userData.broadleaf = true; g.scale.setScalar(sc * (0.9 + wr() * 0.2)); g.rotation.y = wr() * 6.28; take(p[0], p[1], 2.3 * sc); return g; };
const clump = (x, z, n, kinds, R = 1.6, s0 = 1) => { let c = 0; for (let k = 0; k < n * 6 && c < n; k++) { const a = wr() * 6.28, d = Math.sqrt(wr()) * R; if (!nearBoard(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.5) && !nearBoardEnds(x + Math.cos(a) * d, z + Math.sin(a) * d) && plantAt(kinds[Math.floor(wr() * kinds.length)], x + Math.cos(a) * d, z + Math.sin(a) * d, s0 * (0.85 + wr() * 0.35), { r: 0.45 })) c++; } };
// along a walk: every `every` units, either side
const alongWalk = (pts, every, fn, test = () => true) => { let acc = 0; for (let i = 1; i < pts.length - 1; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc < every) continue; acc = 0;
  const [x, z] = pts[i], tx = pts[i + 1][0] - pts[i - 1][0], tz = pts[i + 1][1] - pts[i - 1][1], l = Math.hypot(tx, tz) || 1; if (!test(x, z)) continue; fn(x, z, -tz / l, tx / l); } };
// cherries: a blossom walk, the lawn grove, a few by the flower field
alongWalk(T.WALKS[2], 7.5, (x, z, nx, nz) => { for (const sd of [1, -1]) if (wr() < 0.8) treeAt(x + nx * 4.2 * sd, z + nz * 4.2 * sd, 'cherry', 1.05, 1.5); }, (x, z) => x < -4 && x > -62 && T.zoneAt(x, z) !== 'garden');
{ const [px, pz] = [72 * T.WORLD_SCALE, -16 * T.WORLD_SCALE]; // [map6] Keep the grove in its original clearing.
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.5 - (i === 1 ? 0.35 : 0), k = i === 1 ? 1.3 : 1;   // (2026-12-08: the one on the camera side a little further out and aside, so it does not hide the picnic)
  treeAt(px + Math.cos(a) * 10 * k, pz + Math.sin(a) * 8 * k, 'cherry', 1.15, 3); } }
for (const [x, z] of [[16, -40], [62, -30], [30, -60]]) treeAt(x, z, 'cherry', 1.1, 5);
// maples: round the hill's gazebo and lookout, the forest pond, among the birches, at the forest's edges, two on the lawn
{ const [gx, gz] = T.PLACES.gazebo, [lx, lz] = T.PLACES.lookout; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.8; treeAt(gx + Math.cos(a) * 9, gz + Math.sin(a) * 9, 'maple', 1.1, 4); } treeAt(lx - 8, lz + 6, 'maple', 1.0, 4); treeAt(lx + 2, lz + 10, 'maple', 1.15, 4); }
for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.4; treeAt(-68 + Math.cos(a) * 14, -38.4 + Math.sin(a) * 10, 'maple', 1.1, 4); }
for (let i = 0; i < 4; i++) { const p = inZone(T.ZONES.birch)(); if (p) treeAt(p[0], p[1], 'maple', 1.0, 4); else i--; }
for (const [x, z] of [[-8, -42], [-30, -30], [-58, -26], [0, -62]]) treeAt(x, z, 'maple', 1.15, 5);
for (const [x, z] of [[44, 9], [88, -4]] /* [map6] */) treeAt(x, z, 'maple', 1.2, 5);
// hydrangeas: by the lake deck, round the gazebo, along the lighthouse walk, by the forest benches, the pond's banks
{ const [dx, dz] = T.PLACES.lakeDeck; clump(dx + 4.5, dz + 6, 4, ['hydrangea'], 1.4, 1.6); clump(dx + 4.5, dz - 6, 4, ['hydrangeaP', 'hydrangea'], 1.4, 1.6); }
{ const [gx, gz] = T.PLACES.gazebo; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.2; clump(gx + Math.cos(a) * 5.5, gz + Math.sin(a) * 5.5, 3, ['hydrangeaP', 'hydrangea'], 1.6, 1.5); } }
alongWalk(T.WALKS[3], 4, (x, z, nx, nz) => clump(x + nx * 2.9, z + nz * 2.9, 2, ['hydrangea', 'hydrangeaP'], 0.8, 1.5));
for (const [x, z] of [[-62, -30], [-74, -46], [-50, -60]]) clump(x, z, 4, ['hydrangea'], 2.0, 1.5);
for (const [x, z] of PLATFORM_PLANTS) plantAt(wr() < 0.5 ? 'hydrangea' : 'hydrangeaP', x, z, 0.7, { wet: true, y: DECK_TOP + 0.3, check: false });
// weeds: foxtails along every walk out of the garden; dandelions and clover in the open grass
for (const pts of T.WALKS) alongWalk(pts, 1.1, (x, z, nx, nz) => { for (const sd of [1, -1]) { if (wr() > 0.32) continue; const o = 1.55 + wr() * 0.8, px = x + nx * o * sd, pz = z + nz * o * sd;
  const zn = T.zoneAt(px, pz); if (zn === 'garden' || zn === 'coast' || BODIES.sea.w(px, pz) > -12.5) continue; plantAt('foxtail', px, pz, 0.85 + wr() * 0.4, { r: 0.15, check: false }); } });
{ const open = ['lawn', 'hill', 'picnic', 'birch', 'flowers', 'lake'];
  for (let k = 0, c = 0; k < 9000 && c < 1500; k++) { const x = T.BOUNDS.x0 + wr() * (T.BOUNDS.x1 - T.BOUNDS.x0), z = T.BOUNDS.z0 + wr() * (T.BOUNDS.z1 - T.BOUNDS.z0), zn = T.zoneAt(x, z);
    if (!open.includes(zn) || BODIES.sea.w(x, z) > -13 || inPoly(T.ZONES.marsh, x, z)) continue; const kind = wr() < 0.45 ? 'dandelion' : 'clover';
    for (let j = 0, n = kind === 'clover' ? 3 : 1 + Math.floor(wr() * 3); j < n; j++) if (plantAt(kind, x + (wr() - 0.5) * 1.6, z + (wr() - 0.5) * 1.6, 0.9 + wr() * 0.4, { r: 0.2 })) c++; } }
// signposts where walks meet (out of the garden)
{ const ends = [], done = []; T.WALKS.forEach((pts, wi) => { for (const e of [pts[0], pts[pts.length - 1]]) { if (T.zoneAt(e[0], e[1]) === 'garden') continue;
    if (T.WALKS.some((q, qi) => qi !== wi && q.some(([x, z]) => Math.hypot(x - e[0], z - e[1]) < 1.5))) ends.push(e); } });
  for (const [x, z] of ends) { if (done.some(([a, b]) => Math.hypot(a - x, b - z) < 14)) continue; done.push([x, z]);
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28, qx = x + Math.cos(a) * 2.9, qz = z + Math.sin(a) * 2.9; if (!onWalk(qx, qz, 0.1) && wetAt(qx, qz) < -1.5 && free(qx, qz, 0.5)) { deco(qx, qz, 0.5, (g) => DK.signpost(g, 2 + Math.floor(wr() * 2)), { R: 0.1, solid: 0.25, yaw: Math.atan2(x - qx, z - qz) }); break; } } } }
// the lawn: a well, a bird bath ringed with hydrangeas, a swing under the trees, a picnic table near the picnic
{ let top = -1e9; const pts = []; for (let z = -20; z <= 34; z += 1) for (let x = 30; x <= 110; x += 1) if (T.zoneAt(x, z) === 'lawn' && BODIES.sea.w(x, z) < -14) { const h = T.heightAt(x, z); pts.push([x, z, h]); top = Math.max(top, h); }
  const slope = (x, z, h) => Math.max(...[[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dz]) => Math.abs(T.heightAt(x + dx, z + dz) - h))) / 2;
  const spot = pts.map(([x, z, h]) => [x, z, h - 10 * slope(x, z, h)]).sort((a, b) => b[2] - a[2]).find(([x, z]) => !onWalk(x, z, 0.6) && free(x, z, 1.4) && clearOf(x, z, 1)) ?? null; window.__wellInfo = [top, pts.length];
  if (spot) deco(spot[0], spot[1], 1.4, (g) => DK.well(g), { R: 0.1, solid: 1.1, kind: 'house' }); window.__well = spot; }
{ const g = deco(42, 26, 0.8, (g) => DK.birdbath(g), { R: 8, solid: 0.45 }); PROPS.birdbath = g; if (g) clump(g.position.x, g.position.z, 4, ['hydrangea', 'hydrangeaP'], 2.4, 1.4); }
{ const seat = deco(86, 22, 1.8, (g) => DK.swing(g), { R: 10, live: true }); if (seat) SWINGS.push(seat); } // [map6]
{ const [px, pz] = T.PLACES.picnic; PROPS.picnicTable = deco(px + 7, pz + 5, 1.6, (g) => DK.picnicTable(g), { R: 6, solid: 1.1 }); }
// the flower field: beehives at its far edge, a wheelbarrow of flowers by the trail, planters with lavender
{ let wb = null; for (let k = 0; k < 40 && !wb; k++) { const x = 31 + (k % 8) * 0.8, z = -40 - Math.floor(k / 8) * 0.9; if (onWalk(x, z, 0.3) || wetAt(x, z) > -1.5) continue;
    const g = prop(x, z); g.rotation.y = 2.6; DK.wheelbarrow(g); g.scale.setScalar(1.25); solidProp(g); // [map6]
    take(x, z, 1.3); wb = g;
    for (const o of [...H.scene.children]) if (o.userData.kind === 'flowers' && Math.hypot(o.position.x - x, o.position.z - z) < 1.9) H.scene.remove(o); } window.__wheelbarrow = wb ? [wb.position.x, wb.position.z] : null; }
{ const t = CHERRIES.concat(MAPLES).length ? null : null; let best = null, bd = 1e9; H.scene.traverse((o) => { if (o.userData.kind === 'tree' && o.userData.broadleaf) { const d = Math.hypot(o.position.x - 40, o.position.z + 45); if (d < bd) { bd = d; best = o; } } });
  if (best) { const ry = best.rotation.y, lx = Math.sin(-ry), lz = Math.cos(-ry), stub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.0, 6), paperMaterial({ color: P2.mix(C.woodDk, '#7a6a72', 0.4) }));
    stub.position.set(lx * 1.0, 2.75, lz * 1.0); stub.lookAt(new THREE.Vector3(lx * 2, 2.95, lz * 2).applyMatrix4(best.matrixWorld)); stub.rotateX(Math.PI / 2); best.add(stub);
    const h = new THREE.Group(); h.position.set(lx * 1.85, 2.92, lz * 1.85); h.scale.setScalar(1.5); best.add(h); DK.hive(h); window.__hive = [best.position.x + Math.sin(ry) * 0 + lx, best.position.z + lz * 2]; } }
// the hill: a picnic table by the gazebo, kites in the wind
{ const [gx, gz] = T.PLACES.gazebo; PROPS.hillTable = deco(gx - 9, gz + 7, 1.6, (g) => DK.picnicTable(g), { R: 6, solid: 1.1 }); }
// the forest: a woodpile by the path, a well-stocked bench corner
deco(-46, -48, 1.6, (g) => DK.woodpile(g), { R: 8, solid: 1.3 });
deco(-90, -60, 1.6, (g) => DK.woodpile(g), { R: 8, solid: 1.3 });
// the beach: loungers under parasols, a sandcastle, starfish and shells on the sand; the lighthouse's harbour corner
const SHELLS = [];
{ const sandAt = (x, w0 = -7) => { let z = 20; while (BODIES.sea.w(x, z) < w0 && z < 90) z += 0.25; return z; };
  for (const [x, col] of [[4, C.rose], [9, C.lav], [58, C.butter], [63, C.mint ?? C.sageLt]]) { const z = sandAt(x, -8); if (T.zoneAt(x, z) !== 'coast' || inPoly(T.ZONES.marsh, x, z)) continue; deco(x, z, 1.2, (g) => DK.lounger(g, col), { sand: true, solid: 0.6, yaw: Math.PI + (wr() - 0.5) * 0.3 }); }
  for (const [x, col] of [[6.5, C.rose], [60.5, C.butter]]) { const z = sandAt(x, -10); if (free(x, z, 0.6)) { parasol(x, z, col, hy(x, z)); take(x, z, 0.6); } }
  { const x = 24, z = sandAt(x, -5); PROPS.sandcastle = deco(x, z, 1.3, (g) => DK.sandcastle(g), { sand: true, solid: 0.9 }); }
  for (let k = 0, c = 0; k < 3000 && c < 34; k++) { const x = T.BOUNDS.x0 + wr() * (T.BOUNDS.x1 - T.BOUNDS.x0), z = 15 + wr() * 70, w = BODIES.sea.w(x, z); if (w < -9 || w > -1.5 || T.zoneAt(x, z) !== 'coast' || inPoly(T.ZONES.marsh, x, z) || !free(x, z, 0.3) || SHELLS.some(([a, b]) => Math.hypot(a - x, b - z) < 6)) continue; SHELLS.push([x, z]);
    const g = prop(x, z); g.rotation.y = wr() * 6.28; if (wr() < 0.4) DK.starfish(g, [C.peach, C.rose, C.butter][Math.floor(wr() * 3)]); else DK.shell(g, [C.ivory, C.blush, C.peach][Math.floor(wr() * 3)]); g.scale.setScalar(1.2 + wr() * 0.6); c++; } }
{ const [lx, lz] = T.PLACES.lighthouse; deco(lx - 6, lz - 5, 1.8, (g) => DK.harbour(g), { R: 6, solid: 1.2 }); }
// the play spots' own things (2026-12-08, user): what the dog runs to after an unlock, and plays with on an outing
const AUTUMN_ONLY = [];
{ const G = T.PLACES, wood = P2.mix(C.woodDk, '#c9a88a', 0.45);
  // placed where asked (beside the play spot), clearing the plants under it (the beds fill every free spot)
  const place = (x0, z0, r, build, { solid = 0, yaw = 0 } = {}) => { let x = null, z = null;   // the asked spot, else the nearest dry spot off the paths within 3 units
    for (let d = 0; d <= 3 && x == null; d += 0.5) for (let k = 0; k < (d ? 10 : 1); k++) { const a = k / 10 * 6.28, qx = x0 + Math.cos(a) * d, qz = z0 + Math.sin(a) * d; if (wetAt(qx, qz) < -(r + 0.6) && !onWalk(qx, qz, r * 0.5)) { x = qx; z = qz; break; } }
    if (x == null) return null; const g = prop(x, z); g.rotation.y = yaw; build(g);
    if (solid) solidProp(g); take(x, z, r); // [map6]
    for (let i = RULES.objects.length - 1; i >= 0; i--) { const e = RULES.objects[i]; if (e.kind === 'flowers' && Math.hypot(e.obj.position.x - x, e.obj.position.z - z) < r + 0.6) { e.obj.scale.setScalar(1e-4); e.obj.visible = false; RULES.objects.splice(i, 1); } }   // the field's flower pieces (shrunk to nothing: the sway batches still read them)
    for (const bag of Object.values(PLANTBAG)) for (const list of Object.values(bag)) for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i][0] - x, list[i][2] - z) < r + 0.35) list.splice(i, 1);
    return g; };
  // flower field: a little wooden stool and a watering can in the middle of the beds west of the bridge (2026-12-09: off the bridge's way)
  PROPS.stool = place(33.5, -41.5, 1.3, (g) => { g.scale.setScalar(1.6); put(g, pm(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 10), wood), 0, 0.62, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28, l = put(g, pm(new THREE.CylinderGeometry(0.045, 0.06, 0.62, 5), C.woodDk), Math.cos(a) * 0.28, 0.31, Math.sin(a) * 0.28); l.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); } }, { solid: 0.7 });
  PROPS.can = place(32.3, -40.1, 1.0, (g) => { g.scale.setScalar(1.6); put(g, pm(new THREE.CylinderGeometry(0.26, 0.3, 0.46, 10), C.mint ?? C.sageLt), 0, 0.23, 0);
    const sp = put(g, pm(new THREE.CylinderGeometry(0.04, 0.06, 0.55, 6), C.mint ?? C.sageLt), 0.33, 0.36, 0); sp.rotation.z = -0.9;
    const h = put(g, pm(new THREE.TorusGeometry(0.16, 0.03, 5, 10, Math.PI), C.mint ?? C.sageLt), -0.05, 0.47, 0); h.rotation.y = Math.PI / 2; }, { solid: 0.5, yaw: 0.6 });
  // ginkgo: a heap of fallen fan leaves beside the play spot (autumn only)
  // (2026-12-09: 3-4 x the leaves, one instanced mesh; a dog walking through kicks them up and they flutter down again)
  const leafPile = (gx, gz, N = 680, R = 2.3, HT = 1.45) => { const pile = prop(gx, gz); pile.userData.seasonal = true;
    const leafGeo = new THREE.CircleGeometry(0.21, 6, 0, Math.PI * 0.75), mesh = new THREE.InstancedMesh(leafGeo, paperMaterial({ color: '#ffffff', side: THREE.DoubleSide }), N);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; pile.add(mesh);
    const cols = [C.butter, '#f2c94c', '#e9b949', '#f7dc7a', '#eec55a'].map((c) => new THREE.Color(c)), P = new Float32Array(N * 3), V = new Float32Array(N * 3), A = new Float32Array(N * 3), Wv = new Float32Array(N * 3), fly = new Uint8Array(N);
    const o3 = new THREE.Object3D(), put1 = (i) => { o3.position.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); o3.rotation.set(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); o3.updateMatrix(); mesh.setMatrixAt(i, o3.matrix); };
    // a loose heap, not a disc (2026-12-09, user): a wobbly, slightly long outline at its own angle, the top off centre,
    // a lumpy surface and a few strays round it
    const ph = [wr() * 6.28, wr() * 6.28, wr() * 6.28, wr() * 6.28], rot = wr() * 6.28, sx = 1.1 + wr() * 0.25, sz = 1 / sx, px0 = (wr() - 0.5) * 0.5 * R, pz0 = (wr() - 0.5) * 0.5 * R;
    const edge = (a) => R * (1 + 0.24 * Math.sin(2 * a + ph[0]) + 0.15 * Math.sin(3 * a + ph[1]) + 0.08 * Math.sin(5 * a + ph[2]));
    const heap = () => { for (let i = 0; i < N; i++) { const a = wr() * 6.28, stray = wr() < 0.09, e = edge(a), r = stray ? e * (1 + wr() * 0.6) : Math.sqrt(wr()) * e, t = Math.min(1, r / e);
        const lx = Math.cos(a) * r * sx, lz = Math.sin(a) * r * sz, x = lx * Math.cos(rot) - lz * Math.sin(rot), z = lx * Math.sin(rot) + lz * Math.cos(rot);
        const top = Math.max(0, 1 - Math.hypot(x - px0 * (1 - t), z - pz0 * (1 - t)) / (e * 1.02)), lump = 1 + 0.22 * Math.sin(x * 2.3 + ph[3]) * Math.cos(z * 2.1 - ph[3]);
        const h = stray ? 0 : Math.pow(top, 0.9) * HT * lump;
        P[i * 3] = x; P[i * 3 + 1] = 0.03 + h * (0.55 + 0.45 * wr()); P[i * 3 + 2] = z; A[i * 3] = -Math.PI / 2 + (wr() - 0.5) * 1.1; A[i * 3 + 1] = (wr() - 0.5) * 0.6; A[i * 3 + 2] = wr() * 6.28; fly[i] = 0; put1(i); }
      mesh.instanceMatrix.needsUpdate = true; };
    for (let i = 0; i < N; i++) mesh.setColorAt(i, cols[i % cols.length]); heap();
    const loc = new THREE.Vector3();
    pile.userData.leaves = { heap, update(dt, dogPos, speed) {   // speed: the dog's ground speed (units / s)
      if (!pile.visible) return; loc.copy(dogPos).sub(pile.position); if (Math.hypot(loc.x, loc.z) > R + 4 && !fly.some((f) => f)) return; let moved = false;
      for (let i = 0; i < N; i++) { const k = i * 3;
        if (!fly[i]) { if (speed < 0.35) continue; const dx = P[k] - loc.x, dz = P[k + 2] - loc.z, d = Math.hypot(dx, dz); if (d > 1.05 || Math.random() > dt * 9) continue;
          const s = Math.min(1.6, 0.5 + speed / 3), u = d || 1; fly[i] = 1; V[k] = dx / u * (0.8 + Math.random() * 1.6) * s; V[k + 1] = (1.8 + Math.random() * 2.4) * s; V[k + 2] = dz / u * (0.8 + Math.random() * 1.6) * s;
          Wv[k] = (Math.random() - 0.5) * 9; Wv[k + 1] = (Math.random() - 0.5) * 6; Wv[k + 2] = (Math.random() - 0.5) * 9; }
        V[k + 1] -= 5.2 * dt; const drag = Math.exp(-dt * (V[k + 1] < 0 ? 2.6 : 0.8)); V[k] *= drag; V[k + 2] *= drag; if (V[k + 1] < -1.1) V[k + 1] = -1.1;   // a paper leaf: falls slowly
        P[k] += (V[k] + Math.sin(P[k + 1] * 5 + i) * 0.5) * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += (V[k + 2] + Math.cos(P[k + 1] * 4 + i) * 0.5) * dt;
        A[k] += Wv[k] * dt; A[k + 1] += Wv[k + 1] * dt; A[k + 2] += Wv[k + 2] * dt;
        if (P[k + 1] <= 0.03 && V[k + 1] < 0) { P[k + 1] = 0.02 + Math.random() * 0.03; fly[i] = 0; A[k] = -Math.PI / 2 + (Math.random() - 0.5) * 0.5; A[k + 1] = (Math.random() - 0.5) * 0.4; }
        put1(i); moved = true; }
      if (moved) mesh.instanceMatrix.needsUpdate = true; } };
    pile.visible = SEASON === 'autumn'; AUTUMN_ONLY.push(pile); (PROPS.leafPiles ||= []).push(pile); take(gx, gz, R + 0.2);
    for (const bag of Object.values(PLANTBAG)) for (const list of Object.values(bag)) for (let i = list.length - 1; i >= 0; i--) if (Math.hypot(list[i][0] - gx, list[i][2] - gz) < R + 0.4) list.splice(i, 1);
    return pile; };
  // three heaps in front of the ginkgo, each where the dog is seen (roam-zone HIDDEN) and off the paths (2026-12-09, user)
  { const seen = (x, z) => HIDDEN.rows[Math.round((z - HIDDEN.z0) / HIDDEN.step)]?.[Math.round((x - HIDDEN.x0) / HIDDEN.step)] !== 'x';
    PROPS.leaves = leafPile(G.ginkgo[0] + 0.3, G.ginkgo[1] + 18.2);
    const cand = []; for (let dx = -15; dx <= 15; dx += 2.5) for (let dz = 6; dz <= 24; dz += 2.5) cand.push([dx, dz, Math.hypot(dx * 0.7, dz - 16)]);
    cand.sort((p, q) => p[2] - q[2]); let n = 1;
    for (const [dx, dz] of cand) { if (n >= 3) break; const x = G.ginkgo[0] + dx, z = G.ginkgo[1] + dz, sc = n === 1 ? 0.85 : 0.75;
      if (seen(x, z) && seen(x, z + 2) && wetAt(x, z) < -3 && !onWalk(x, z, 1.3) && RULES.capsuleClear(x, z, 0, 0, 1.6) > 0 && (PROPS.leafPiles || []).every((q) => Math.hypot(q.position.x - x, q.position.z - z) > 6.5)) { leafPile(x, z, Math.round(680 * sc), 2.3 * sc, 1.45 * sc); n++; } } }
  // hill: a small blanket with a cushion on the patch between the gazebo and the lookout bench (2026-12-09)
  { const [hx, hz] = [(G.gazebo[0] + G.lookout[0]) / 2, (G.gazebo[1] + G.lookout[1]) / 2 + 0.4];
    PROPS.blanket = place(hx, hz, 1.3, (g) => { put(g, pm(new THREE.BoxGeometry(2.2, 0.04, 1.6), stripes(C.lav, C.ivory, 6, true)), 0, 0.02, 0);
      const c = put(g, pm(new THREE.BoxGeometry(0.6, 0.16, 0.45), C.butter), 0.55, 0.12, -0.35); c.rotation.y = 0.3; }, { yaw: 0.2 }); }
  // beach camp: a sandcastle on the sand by the camp (the old one never found room)
  if (!PROPS.sandcastle) { for (const [x, z] of [[29.5, 40.5], [37, 41], [28, 38], [38.5, 38]]) { if (BODIES.sea.w(x, z) < -3) { PROPS.sandcastle = place(x, z, 1.1, (g) => DK.sandcastle(g), { solid: 0.8 }); if (PROPS.sandcastle) break; } } }
}
const animDecor = (t) => { for (const s of SWINGS) s.rotation.x = Math.sin(t * 1.5) * 0.14 * (wind.enabled ? 1 : 0.3);
  for (const K2 of KITES) { const w = wind.enabled ? 1 : 0.4, kx = 7 + Math.sin(t * 0.3 + K2.ph) * 1.5 * w, ky = K2.H + Math.sin(t * 0.7 + K2.ph) * 0.8 * w, kz = -3 + Math.cos(t * 0.4 + K2.ph) * 1.2 * w;
    K2.k.position.set(kx, ky, kz); K2.k.rotation.set(0.4, -0.6, Math.sin(t * 1.3 + K2.ph) * 0.25 * w);
    K2.tail.forEach((b, i) => { b.position.set(Math.sin(t * 3 + i * 0.8) * 0.15 * (i + 1) * w * 0.4, -1.0 - i * 0.32, 0.02); b.rotation.z = Math.sin(t * 3 + i) * 0.5; });
    const a = K2.str.geometry.attributes.position; a.setXYZ(0, 0, 0.5, 0); a.setXYZ(1, kx, ky - 0.85, kz); a.needsUpdate = true; } };
  // The late trees and props normally draw on their own. Give those in locked zones
  // an unfold group, keeping their existing materials and animation out of the bake.
  const grouped = new Set([...PIECES, ...INST.map(({ mesh }) => mesh)]);
  for (const o of scenePieces()) {
    if (grouped.has(o) || unlocked.has(T.zoneAt(o.position.x, o.position.z))) continue;
    o.userData.dynamic = true;
    PIECES.push(o);
  }
  return { PIECES, INST, PLANTBAG, NEEDLES, GINKGO, WILLOWS, META, metaTint, MYRTLES, CHERRIES, MAPLES, SNOW_ONLY, WHEELS, FLAMES, animDecor, wr, hy, free, onWalk, PADS, nearBoard, PROPS, SWINGS, AUTUMN_ONLY, LAMPS };
}
const { PIECES = scenePieces(), INST = [], PLANTBAG = {}, NEEDLES = [], GINKGO, WILLOWS = [], META, metaTint,
  MYRTLES = [], CHERRIES = [], MAPLES = [], SNOW_ONLY = [], WHEELS = [], FLAMES = [], animDecor, wr, hy, free, onWalk, PADS, nearBoard, PROPS = {}, SWINGS = [], AUTUMN_ONLY = [], LAMPS = []
} = GARDEN_ONLY ? {} : buildOuterWorld();
const REED_U = { uTime: { value: 0 }, uDog: { value: new THREE.Vector3(1e4, 0, 1e4) }, uWind: { value: 1 } }, REEDBEDS = [];
for (const p of NEEDLES) ((PLANTBAG.needles ||= {})[T.zoneAt(p[0], p[2])] ||= []).push(p);
const pendingPlants = new Map();
for (const [kind, bag] of Object.entries(PLANTBAG)) for (const [zone, list] of chunked(bag, 0, 2)) {
  if (!pendingPlants.has(zone)) pendingPlants.set(zone, []);
  pendingPlants.get(zone).push({ kind, list });
}
function loadZonePlants(zone, season) {
  const batches = pendingPlants.get(zone);
  if (!batches) return;
  for (const { kind, list } of batches) {
    const rb = createPlants(kind, C, list, { season, U: REED_U, shadows: !['reed', 'silver', 'needles', 'lilypad', 'foxtail', 'clover', 'dandelion'].includes(kind) });
    REEDBEDS.push(rb);
    if (DEV && Q.get('q') === 'low' && (kind === 'reed' || kind === 'silver')) { // [service]
      for (const m of rb.meshes) m.count = Math.floor(list.length * 0.55);
    }
    for (const mesh of rb.meshes) {
      fixZeroNormals(mesh);
      H.scene.add(mesh);
      INST.push({ mesh, zone, list: list.map(([x, y, z, s]) => [x, z, s, s, y]) });
    }
  }
  pendingPlants.delete(zone);
}
for (const zone of unlocked) loadZonePlants(zone, SEASON);
window.__plants = Object.fromEntries(Object.entries(PLANTBAG).map(([k, b]) => [k, Object.values(b).reduce((a, l) => a + l.length, 0)]));
const o3 = new THREE.Object3D();
function setInst(I, uOf) {
  I.mesh.boundingSphere = null;
  I.list.forEach(([x, z, s, sy, y], i) => {
    const u = uOf(i);
    o3.position.set(x, y ?? T.heightAt(x, z), z);
    o3.rotation.set(u == null ? 0 : (1 - U.spring(u / U.DUR.tree)) * Math.PI / 2 * U.FOLD_DIR, x, 0, 'XYZ');
    if (I.zone !== 'garden' && u != null && u < 0) o3.scale.setScalar(0);
    else o3.scale.set(s, sy, s);
    o3.updateMatrix();
    I.mesh.setMatrixAt(i, o3.matrix);
  });
  I.mesh.instanceMatrix.needsUpdate = true;
}

// ---- water (official module) and the chunked ground ---------------------------------------------------------------------
const qInit = DEV && ['auto', 'high', 'medium', 'low'].includes(Q.get('q')) ? Q.get('q') : readPreferences().quality; // [settings]
const WS = createWaterSystem({ quality: qInit });
const waterOptions = { system: WS, palette: C, style: 'carved', preset: 'lake', cell: 0.5,
  box: GARDEN_ONLY ? { ...GARDEN_BOUNDS, x0: -48, x1: 45 } : undefined };
// [world-water] full world: the baked grids (app/world-geometry.bin.gz) unless missing / from another layout / ?geometry=live|bake
const worldWaterKey = GARDEN_ONLY ? null : waterKey({ waters: waterSpecs, k: 2.5, style: waterOptions.style, preset: waterOptions.preset, cell: waterOptions.cell });
const worldWater = worldWaterKey && !['live', 'bake'].includes(geometryMode) ? await loadWorldWater(worldWaterKey) : null;
const WATER = { all: gardenGeometry ? createBakedGardenWater(H, UNION, waterOptions, gardenGeometry) : worldWater ? createBakedWorldWater(H, UNION, waterOptions, worldWater) : createWater(H, UNION, waterOptions) };
if (worldWaterKey) WATER.all.bakeOptions = waterOptions;   // [world-water] (checks)
if (worldWaterKey && geometryMode === 'bake') window.__worldWaterBake = () => bakeWorldWater(worldWaterKey, WATER.all);   // [world-water]
if (GARDEN_ONLY && geometryMode === 'bake' && Q.get('holes') !== '0') {
  window.__gardenGeometryBake = serializeGardenGeometry(Array.from(SHEET.keys(), (mesh) => mesh.geometry), WATER.all);
}
splitMesh(WATER.all.surface); if (WATER.all.bed) splitMesh(WATER.all.bed);
// the marsh floor under the cut print: damp ground following the sunk height (darker where deeper)
if (!GARDEN_ONLY) { const MB = T.MARSH_BOX(), c = 0.5, nx = Math.round((MB.x1 - MB.x0) / c), nz = Math.round((MB.z1 - MB.z0) / c), pos = [], col = [], idx = [], map = new Map(), cc = new THREE.Color(), dry = new THREE.Color(mix(C.lawn2, C.woodDk, 0.38)), damp = new THREE.Color(mix(C.woodDk, C.stoneDk, 0.45)), wetc = new THREE.Color(mix('#b8c4c8', C.stoneDk, 0.25)), rb = P2.rng(4);
  const vid = (i, j) => { const k = j * (nx + 1) + i; if (!map.has(k)) { const x = MB.x0 + i * c, z = MB.z0 + j * c, d = T.marshDepth(x, z); map.set(k, pos.length / 3); pos.push(x, -d + 0.005, z); cc.copy(dry).lerp(damp, Math.min(1, d / 0.55) * 0.75); if (d > 0.22 && Math.sin(x * 0.9) + Math.sin(z * 1.1 + x * 0.3) > 1.25) cc.lerp(wetc, 0.6); cc.multiplyScalar(0.97 + rb() * 0.06); col.push(cc.r, cc.g, cc.b); } return map.get(k); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = MB.x0 + i * c, z = MB.z0 + j * c; if (Math.max(T.marshDepth(x, z), T.marshDepth(x + c, z), T.marshDepth(x, z + c), T.marshDepth(x + c, z + c)) <= 0.0) continue;
    const a = vid(i, j), b = vid(i + 1, j), d = vid(i, j + 1), e = vid(i + 1, j + 1); idx.push(a, d, b, b, d, e); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const bed = new THREE.Mesh(geo, paperMaterial({ vertexColors: true })); bed.receiveShadow = true; bed.userData.dynamic = true; H.scene.add(bed); }
const cutChunk = ({ g, ppu, rect }) => {
  { const MB = T.MARSH_BOX(); if (MB && MB.x1 > rect.x0 && MB.x0 < rect.x1 && MB.z1 > rect.z0 && MB.z0 < rect.z1) {   // the sunk marsh: cut out (soft mask -> smooth edge at the alpha test)
    const k = 2, mc = document.createElement('canvas'); mc.width = Math.ceil((rect.x1 - rect.x0) * k) + 2; mc.height = Math.ceil((rect.z1 - rect.z0) * k) + 2; const mg = mc.getContext('2d'), id = mg.createImageData(mc.width, mc.height);
    for (let j = 0; j < mc.height; j++) for (let i = 0; i < mc.width; i++) { const d = T.marshDepth(rect.x0 + (i - 1) / k, rect.z0 + (j - 1) / k); id.data[(j * mc.width + i) * 4 + 3] = Math.max(0, Math.min(255, (d - 0.1) / 0.06 * 255)); }   // a graded mask: the alpha test cuts a smooth line inside the mud
    mg.putImageData(id, 0, 0); g.save(); g.globalCompositeOperation = 'destination-out'; g.imageSmoothingEnabled = true; g.drawImage(mc, -ppu / k, -ppu / k, mc.width * ppu / k, mc.height * ppu / k); g.restore(); } }
};
const GROUND = createChunkGround(H, { draw: drawChunk, cut: cutChunk, size: T.CHUNK, ppu: 22, bounds: GARDEN_ONLY ? GARDEN_BOUNDS : T.BOUNDS, waters: Object.values(WATER), ground: C.ground });

// ---- start, rules, then group every piece by zone x chunk ------------------------------------------------------------------
H.start();
const pc = window.__papercraft;
// Settle the paper pieces for collision and anchor measurements without drawing a setup frame.
const renderPost = pc.post.render;
try {
  pc.post.render = () => {};
  pc.step(4);
} finally {
  pc.post.render = renderPost;
}
const mapHud = document.getElementById('map-hud');
if (Q.get('hud') === '1') mountFrameHud(mapHud); // [service]
function fitMapHud() {
  const { left, top, width, height } = H.renderer.domElement.getBoundingClientRect();
  const style = document.documentElement.style;
  style.setProperty('--map-left', left + 'px');
  style.setProperty('--map-top', top + 'px');
  style.setProperty('--map-width', width + 'px');
  style.setProperty('--map-height', height + 'px');
}
fitMapHud();
new ResizeObserver(fitMapHud).observe(H.renderer.domElement);
addEventListener('resize', fitMapHud);
RULES.build();   // measured on the built (open) pieces: folding never changes the rules
const markPosts = measureMarkPosts(RULES.objects); // [map7] Keep the open shapes before folding and batching detach their meshes.
const BREEDS = await loadBreeds(), requestedDog = Q.get('dog') || setup?.breed;
const DOG_ID = BREEDS.some((b) => b.id === requestedDog) ? requestedDog : 'milk';
const pet = await applyCustomLook(await loadDog(DOG_ID, { env: await dogEnv(H.renderer) /* [phone] */, seed: 5 }), loadLook(DOG_ID));
const src = pet.skinned, bb = src.geometry.boundingBox, kk = pet.worldScale, BODY = dogBody((bb.max.z - bb.min.z) * kk, (bb.max.x - bb.min.x) * kk), dog = pet.root, an = pet.animator;
// [map6] Share the walk pose and planted stride. Change only the default cadence,
// leaving explicit gait speeds (such as the reed bed) on their original settings.
const walkCadence = an.gaits.walk.freq;
let ambling = () => false;
const setGait = an.setGait.bind(an);
an.setGait = (gait, options) => {
  if (gait === 'walk' || gait === 'slowWalk') {
    an.gaits.walk.freq = walkCadence * (gait === 'walk' && !options && !ambling() ? 1.5 : 1);
    setGait('walk', options);
  } else setGait(gait, options);
};
const branchClearance = (bb.max.y - bb.min.y) * kk + .18;
const pathLift = (x, z) => {
  const d = Math.min(GL.pathDist(x, z) - 1.15, GL.trailDist(x, z) - .85);
  const edge = BODY.r + .65;
  if (d < edge || onWalk?.(x, z, edge) || nearBoard?.(x, z, edge)) return 1;
  return d < edge + .45 || onWalk?.(x, z, edge + .45) || nearBoard?.(x, z, edge + .45) ? .45 : 0;
};
const treeClearance = buildTreeClearance(RULES, INST.flatMap((entry) => {
  const kind = entry.mesh.geometry === META ? 'metasequoia' : window.__birchCrowns?.includes(entry.mesh) ? 'birch' : null;
  return kind ? [{ ...entry, kind }] : [];
}), { height: branchClearance, pathLift });
ANCH.build();
const ECO_EXTRA = { flowers: {}, tips: {}, beach: [], sea: [], perches: {} };
if (!GARDEN_ONLY) {
{ const [gx, gz] = T.PLACES.ginkgo, gy = hy(gx, gz); ECO_EXTRA.perches.forest = GINKGO.perches.sort(() => wr() - 0.5).slice(0, 36).map(([x, y, z]) => [gx + x, gy + y, gz + z]);
  ECO_EXTRA.noPerch = (p) => Math.hypot(p[0] - gx, p[2] - gz) < GINKGO.spread + 1 || WILLOWS.some((w) => Math.hypot(p[0] - w.x, p[2] - w.z) < 6 * w.sc); }
for (const [kind, bag] of Object.entries(PLANTBAG)) for (const [zone, list] of Object.entries(bag)) for (const [x, y, z, s] of list) {
  if (kind === 'iris') (ECO_EXTRA.flowers[zone] ||= []).push([x, y + 1.1 * s, z]); if (kind === 'cattail' || kind === 'iris') (ECO_EXTRA.tips[zone] ||= []).push([x, y + (kind === 'cattail' ? 2.1 : 1.1) * s, z]); }
for (let k = 0; k < 4000 && ECO_EXTRA.beach.length < 24; k++) { const x = -90 + wr() * 170, z = 28 + wr() * 22, w = BODIES.sea.w(x, z); if (w > -10 && w < -2.5 && T.zoneAt(x, z) === 'coast' && free(x, z, 1.5)) ECO_EXTRA.beach.push([x, z]); }
for (let x = -80; x <= 70; x += 30) { let z = 40; while (BODIES.sea.w(x, z) < 6 && z < 80) z += 1; ECO_EXTRA.sea.push([x, z, 9 + wr() * 5]); }
}
const ECO_MAPS = GARDEN_ONLY ? {} : worldEcoMaps({ GL, heightAt: T.heightAt, A: ANCH, zoneAt: T.zoneAt, wetAt, walks: T.WALKS, bounds: T.BOUNDS, zones: T.UNLOCK.filter((z) => z !== 'garden'), extra: ECO_EXTRA });
window.__ecoCounts = Object.fromEntries(Object.entries(ECO_MAPS).map(([z, m]) => [z, m.counts]));
window.__zeroNormalsFixed = fixZeroNormals(H.scene);
const GROUPS = new Map(), ROOTS = {}, bx = new THREE.Box3(), cv = new THREE.Vector3();
for (const z of T.UNLOCK) { ROOTS[z] = new THREE.Group(); ROOTS[z].name = 'zone:' + z; H.scene.add(ROOTS[z]); }
const needsUnlockView = !GARDEN_ONLY && unlocked.size < T.UNLOCK.length;
const unlockBlockers = !needsUnlockView ? [] : [...new Set([...PIECES, ...scenePieces()])]
  .filter((o) => ['tree', 'house', 'cottage'].includes(o.userData.kind))
  .map((o) => ({ zone: T.zoneAt(o.position.x, o.position.z), box: new THREE.Box3().setFromObject(o) }));
if (needsUnlockView) {
  const birchCrowns = new Set(window.__birchCrowns);
  for (const { mesh, zone, list } of INST) {
    if (mesh.geometry !== META && !birchCrowns.has(mesh)) continue;
    mesh.geometry.computeBoundingBox();
    for (const [x, z, s, sy] of list) {
      const scale = cv.set(s, sy, s);
      const box = mesh.geometry.boundingBox.clone();
      box.min.multiply(scale);
      box.max.multiply(scale);
      unlockBlockers.push({ zone, box: box.translate(cv.set(x, T.heightAt(x, z), z)) });
    }
  }
}
for (const o of PIECES) {
  const center = o.userData.kind === 'terrain' ? bx.setFromObject(o).getCenter(cv) : o.position;
  const { x, z } = center;
  const info = SHEET.get(o), zone = info && info.i < T.GARDEN_TERRAIN ? 'garden' : T.zoneAt(x, z), key = `${zone}|${T.chunkOf(x, z)}`;
  if (!GROUPS.has(key)) { const g = new THREE.Group(); g.userData = { zone, cx: (Math.floor(x / T.CHUNK) + 0.5) * T.CHUNK, cz: (Math.floor(z / T.CHUNK) + 0.5) * T.CHUNK, pieces: [] }; ROOTS[zone].add(g); GROUPS.set(key, g); }
  const g = GROUPS.get(key); g.add(o); g.userData.pieces.push(U.pieceOf(o, x, z, o.userData.kind ?? 'prop'));
}

// ---- [mapux] Outer zones wait folded behind their mist. Keep the garden intro's colour reveal. ----------------------
const DIM = new Map();   // zone -> Map(original material -> dark clone)
const darkOf = (zone, m) => { let Z = DIM.get(zone); if (!Z) DIM.set(zone, (Z = new Map())); let d = Z.get(m);
  if (!d) { d = m.clone(); d.onBeforeCompile = m.onBeforeCompile; if (m.customProgramCacheKey) d.customProgramCacheKey = m.customProgramCacheKey.bind(m); d.userData.orig = m; d.color.lerp(new THREE.Color('#2b2733'), 0.5).multiplyScalar(0.2); if (d.emissive) d.emissiveIntensity = 0; Z.set(m, d); }
  return d; };
const swap = (root, f) => root.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
const toDark = (zone) => (m) => darkOf(zone, m), toBright = (m) => m.userData.orig ?? m;
const zonePieces = (zone) => [...GROUPS.values()].filter((g) => g.userData.zone === zone).flatMap((g) => g.userData.pieces);
function lock(zone) { for (const p of zonePieces(zone)) { U.pose(p, -1); if (zone === 'garden') swap(p.o, toDark(zone)); } for (const I of INST.filter((I) => I.zone === zone)) { setInst(I, () => -1); if (zone === 'garden') I.mesh.material = darkOf(zone, I.mesh.material); } }
for (const z of T.UNLOCK) if (!lit.has(z)) lock(z);
for (const I of INST) if (lit.has(I.zone)) setInst(I, () => null);
for (const I of INST) cullable(I.mesh, 3);
H.scene.traverse((o) => { if (!o.isInstancedMesh || o.frustumCulled) return; let p = o.parent; while (p && p.userData.kind !== 'tree') p = p.parent; if (p) cullable(o, 2); });   // tree crowns and leaves

// ---- perfkit: bake each open zone (dynamic / seasonal / instanced / water / dog stay out); tiers + shadow box ------------
const BAKES = [];
const bake = (zone) => { const g = ROOTS[zone]; if (Q.get('batch') === '0' || g.userData.baked) return; g.userData.baked = true; BAKES.push(bakeStatic(g, { light: H.scene.getObjectByProperty('isDirectionalLight', true), shadowCell: 12, shadowCaps: true, tint: Q.get('tint') !== '0' })); };
for (const z of lit) bake(z);
const wind = createWind(); wind.enabled = Q.get('wind') !== '0';
const SWAYS = [];
function swayZone(zone) { const list = PL.filter((p) => !p.swayed && T.zoneAt(p.x, p.z) === zone); if (!list.length) return; const n0 = wind.stems.length;
  for (const p of list) { p.swayed = true;
    if (p.kind === 'flower') for (const f of p.g.children) { if (!f.isGroup || !f.children.some((c) => c.isMesh && c.geometry.type === 'CylinderGeometry')) continue; const head = f.children.filter((c) => c.isGroup).sort((a, b) => b.position.y - a.position.y)[0] || null; wind.add(f, { kind: 'flower', x: p.x, z: p.z, head }); }
    else for (const b of p.g.children) wind.add(b, { kind: 'reed', x: p.x, z: p.z }); }
  if (Q.get('batch') !== '0') SWAYS.push(createSwayBatch(THREE, H.scene, { roots: list.map((p) => p.g), nodes: wind.stems.slice(n0).flatMap((S) => (S.head ? [S.obj, S.head] : [S.obj])) })); }
for (const z of lit) swayZone(z);
H.onStep(() => { if (window.__subStep) return; for (const b of BAKES) b.update?.(); });
const setShadowBox = createShadowBox(H, LIGHT); H.shadowOffset = new THREE.Vector3(0, 0, -11);
const QUAL = createQuality({ post: pc.post, setShadowBox, nativeDPR: window.devicePixelRatio, initial: qInit === 'auto' ? PHONE ? phoneLevel() : 'high' : qInit, shadowHalf: 24,
  ...(PHONE && { tiers: PHONE_TIERS, start: phoneLevel(), floor: 'low', onLevel: keepPhoneLevel }) });   // [phone]
// auto starts measuring only once loading and the opening unfold are over (their hitches are not the device's pace)
if (qInit === 'auto') { let calmFor = 0; const off = H.onStep((t, dt) => { if (calmFor < 0) return; let busy; try { busy = anims.length > 0; } catch { return; }   // (before the dog has loaded)
  calmFor = busy ? 0 : calmFor + dt; if (calmFor > 4) { calmFor = -1; if (readPreferences().quality === 'auto' || (DEV && Q.get('q') === 'auto')) QUAL.set('auto'); } }); } // [settings]

// ---- the dog, the camera, the light -----------------------------------------------------------------------------------------
const [sx, sz] = [Number(Q.get('x') ?? T.PLACES.start[0]), Number(Q.get('z') ?? T.PLACES.start[1])];
dog.rotation.y = 0.45; dog.position.set(sx, RULES.groundY(sx, sz), sz); H.scene.add(dog);
GROUND.update(sx, sz, 99);   // one pass fills all nearby sheets with this budget
const camCtl = createDogCamera(H, dog, { groundY: (x, z) => RULES.groundY(x, z) });
const unlockView = createUnlockView(pc, H.camera, camCtl, dog, {
  blockers: unlockBlockers, heightAt: T.heightAt, zoneAt: T.zoneAt, isOpen: (zone) => unlocked.has(zone),
});
const mist = unlocked.size === T.UNLOCK.length ? null : createZoneMist(H.scene, unlocked);
for (const g of GROUPS.values()) if (!unlocked.has(g.userData.zone)) g.visible = false;
const VIEWF = { get position() { return camCtl.state.focus; } };   // where the user looks (free view or the dog): the map draws, rains and lights round it
let VIEWCTL = null;   // (view-ctl.js, below)
const PRINTS = (() => { const parts = [new THREE.CircleGeometry(0.058, 12)]; parts[0].scale(1.1, 1, 1); for (const [x, y] of [[-0.075, 0.075], [-0.027, 0.112], [0.027, 0.112], [0.075, 0.075]]) parts.push(new THREE.CircleGeometry(0.034, 8).translate(x, y, 0));
  const g = mergeGeometries(parts); g.rotateX(-Math.PI / 2); const N = 140, m = new THREE.InstancedMesh(g, paperMaterial({ color: '#ffffff' }), N); m.frustumCulled = false; m.receiveShadow = true;
  const sand = new THREE.Color(C.path), wet = new THREE.Color(P2.shade(C.path, -0.16)), o = new THREE.Object3D(), born = new Float32Array(N).fill(-1e9); let k = 0, step = 0, acc = 0;
  for (let i = 0; i < N; i++) { o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, sand); } H.scene.add(m);
  return { mesh: m, update(t, dt, v) { const x = dog.position.x, z = dog.position.z, onSand = !GARDEN_ONLY && BODIES.sea.w(x, z) > -13 && wetAt(x, z) < -0.3;
      if (v > 0.4 && onSand && (acc += dt) > 0.16) { acc = 0; step = (step + 1) % 4; const yaw = dog.rotation.y, sd = step === 0 || step === 3 ? 1 : -1, fw = step < 2 ? BODY.half * 0.78 : -BODY.half * 0.72;   // FL, FR, BR, BL
      o.position.set(x + Math.sin(yaw) * fw + Math.cos(yaw) * 0.24 * sd, 0.015, z + Math.cos(yaw) * fw - Math.sin(yaw) * 0.24 * sd); o.rotation.set(0, yaw + Math.PI, 0); o.scale.setScalar(kk * 0.9 + 0.6); o.updateMatrix(); m.setMatrixAt(k, o.matrix); born[k] = t; k = (k + 1) % N; m.instanceMatrix.needsUpdate = true; }
      const c = new THREE.Color(); for (let i = 0; i < N; i++) { const a = t - born[i]; if (a > 11) continue; m.setColorAt(i, c.copy(wet).lerp(sand, Math.min(1, Math.max(0, (a - 6) / 4)))); } m.instanceColor.needsUpdate = true; } }; })();
const lampSpots = [...GARDEN_LANTERNS, [GL.BENCH.x + 2.1, GL.BENCH.z + 0.2]];
if (!GARDEN_ONLY) for (const q of LAMPS) if (!lampSpots.some(([x, z]) => Math.hypot(x - q[0], z - q[1]) < 0.5)) lampSpots.push(q);   // every lamp of the world (2026-12-09; lit through a pool of 6 below)
const lamps = lampSpots.map(([x, z]) => [x, T.heightAt(x, z) + 2, z, 1, 10]);
const lighting = createLighting(H, { lamps, dog, dogMaterial: src.material, pool: GARDEN_ONLY ? 0 : 6, usable: (x, z) => isOpen(x, z), poolAt: { get position() { return camCtl.state.focus; } } }), key = H.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
// Keep this map's dawn haze close to day while the shared lighting blends time and weather.
const setLightTime = lighting.set;
let mapChat; // [map9] lighting is initialized before the chat mounts
let dawnWeight = 0, dawnFrom = 0, dawnTarget = 0;
lighting.set = (time, options) => {
  if (!TIMES.some(({ id }) => id === time)) return;
  const dark = time === 'dusk' || time === 'night';
  document.documentElement.toggleAttribute('data-settings-night', dark);
  mapChat?.sheet.classList.toggle('night', dark); // [map9]
  dawnFrom = dawnWeight;
  dawnTarget = time === 'dawn' ? 1 : 0;
  if (options?.instant) dawnWeight = dawnFrom = dawnTarget;
  setLightTime(time, options);
};
function softenDawnHaze(dt) {
  lighting.update(dt);
  const blend = THREE.MathUtils.smoothstep(lighting.state.blend, 0, 1);
  dawnWeight = THREE.MathUtils.lerp(dawnFrom, dawnTarget, blend);
  if (!dawnWeight) return;
  const { hazeStart, hazeEnd, hazeAmount } = lighting.current.post;
  const overcast = lighting.state.weather.now ?? 0;
  const start = hazeStart + 28 * dawnWeight, end = hazeEnd + 42 * dawnWeight, amount = hazeAmount - .24 * dawnWeight;
  pc.post.grade.uniforms.uHazeP.value.set(
    overcast ? Math.min(start, 40 - 26 * overcast) : start,
    overcast ? Math.min(end, 110 - 50 * overcast) : end,
    Math.max(amount, .18 + .42 * overcast));
}
lighting.set(timeOverride ?? (DEV ? 'day' : today.time), { instant: true }); // [service]
wind.setPusher(() => ({ x: dog.position.x, z: dog.position.z, yaw: dog.rotation.y, half: BODY.half, r: BODY.r }));
// weather: rain / snow round the dog, wet ground (a palette layer), overcast light; it stops under cover (world rules)
const SNOW = { amount: 0 }, LAYOUT = { ...GL, heightAt: (x, z) => RULES.groundY(x, z), streamDist: (x, z) => Math.min(GL.streamDist(x, z), Math.max(0, -wetAt(x, z))) };
const weather = createWeather(H, { L: LAYOUT, dog, focus: VIEWF, store: STORE, lighting, coverAt: (x, z) => RULES.coverAt(x, z), getSeason: () => WORLD.season, getSnow: () => SNOW.amount, setSnow: (a) => { SNOW.amount = a; },
  getWind: () => wind.level * (0.2 + wind.gust + 1.5 * (wind.strong || 0)) });
H.onStep((t, dt) => weather.update(t, dt));
const WX_RULE = { butterfly: (w) => w === 'clear', bee: (w) => w === 'clear', dragonfly: (w) => w === 'clear', ant: (w) => w !== 'snow', ladybug: (w) => w !== 'snow', crab: (w) => w === 'clear' };
const ecoOut = (name) => ECO_RULE[name](WORLD.season, lighting.state.time) && (!WX_RULE[name] || WX_RULE[name](weather.state.kind));
// creatures (world/eco): who is out follows the season and the time of day (the garden's rules); flyers keep out of crowns
const ECO_RULE = { turtle: (s) => s !== 'winter', duck: (s, t) => t !== 'night', duckling: (s, t) => s !== 'winter' && t !== 'night', rabbit: (s, t) => t !== 'night', crab: (s) => s !== 'winter', frog: (s) => s !== 'winter', gull: (s, t) => t !== 'night', dragonfly: (s, t) => (s === 'summer' || s === 'autumn') && t !== 'night' && t !== 'dawn', bird: (s, t) => t !== 'night', butterfly: (s, t) => s !== 'autumn' && s !== 'winter' && t !== 'night' && t !== 'dawn', bee: (s, t) => s !== 'winter' && t !== 'night' && t !== 'dawn', ant: (s) => s !== 'winter', ladybug: (s, t) => s !== 'winter' && t !== 'night' };
const FLYING = new Set(['fly', 'approach']);
const GMAP = (() => { const m = gardenMap(GLB, T.heightAt, ANCH); m.species.bird.kinds = paler(m.species.bird.kinds);
  // (2026-12-09) the ladybugs sit ON the bed leaves: their spots measured from the real leaves (one sat inside them and
  // blinked in and out as the leaves swayed)
  // [phone] (2026-12-24) measured once and kept (app/ladybug-spots.js): the search took ~1.2 s of every start. It runs again
  // by itself when the garden's beds change; __ladybugSpots then holds the new list for that file.
  const spots = m.species.ladybug.leaves, key = JSON.stringify(spots.map((s) => s.map((v) => +v.toFixed(3))));
  H.scene.updateMatrixWorld(true);
  if (LADYBUG_SPOTS.key === key) m.species.ladybug.leaves = spots.map(([x, , z, r], i) => [x, LADYBUG_SPOTS.y[i], z, r]);
  else {
    const rc = new THREE.Raycaster(); rc.layers.enableAll(); H.scene.updateMatrixWorld(true);
    m.species.ladybug.leaves = m.species.ladybug.leaves.map(([x, y, z, r]) => { rc.set(new THREE.Vector3(x, y + 4, z), new THREE.Vector3(0, -1, 0));
      const hit = rc.intersectObjects(H.scene.children, true).find((h) => h.object.isMesh && !h.object.isSkinnedMesh && h.point.y < y + 0.7 && h.point.y > y - 0.7);   // the leaf near its spot (not a crown above)
      return [x, Math.max(y, (hit ? hit.point.y : y)) + 0.05, z, r]; });
    window.__ladybugSpots = { key, y: m.species.ladybug.leaves.map((s) => +s[1].toFixed(4)) };
  }
  return m; })();
const ecoBirds = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map: { ...GMAP, scale: 1.6, species: { bird: GMAP.species.bird } }, species: [SP.bird], seed: 5 });
const eco = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map: { ...GMAP, species: { ...GMAP.species, bird: undefined } }, species: [SP.bird, SP.butterfly, SP.bee, SP.ant, SP.ladybug],
  constrain: (a) => { if (!FLYING.has(a.state)) return; const d = a.to ?? (a.target ? { x: a.target[0], y: a.target[1], z: a.target[2] } : null); if (d && Math.hypot(a.pos.x - d.x, a.pos.y - d.y, a.pos.z - d.z) < 1.2) return; RULES.airPush(a.pos); } });
const ecoOn = Q.get('eco') !== '0', ecoShown = {};
// creatures that answer the dog: ducks (lake, pond), rabbits (lawn, hill), crabs (beach), frogs (lily pads)
if (!GARDEN_ONLY) { const waterNear = (cx, cz, R, clr = 2.4, wet = 2) => { const out = []; for (let k = 0; k < 3000 && out.length < 60; k++) { const a = wr() * 6.28, r = Math.sqrt(wr()) * R, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (wetAt(x, z) > wet && PADS.every(([px, pz]) => Math.hypot(px - x, pz - z) > clr)) out.push([x, z]); } return out; };   // not among the lily pads (frogs)
  const ground = (zone, n) => { const out = []; for (let k = 0; k < 6000 && out.length < n; k++) { const x = T.BOUNDS.x0 + wr() * (T.BOUNDS.x1 - T.BOUNDS.x0), z = T.BOUNDS.z0 + wr() * (T.BOUNDS.z1 - T.BOUNDS.z0); if (T.zoneAt(x, z) === zone && wetAt(x, z) < -2 && !onWalk(x, z, 0.5) && free(x, z, 0.8) && BODIES.sea.w(x, z) < -14) out.push([x, z]); } return out; };
  const bushes = []; H.scene.traverse((o) => { if (o.userData.kind === 'bush') bushes.push([o.getWorldPosition(new THREE.Vector3()).x, o.getWorldPosition(new THREE.Vector3()).z]); });
  const add = (zone, name, cfg) => { const m = ECO_MAPS[zone]; if (m) m.species[name] = cfg; };
  const lakeW = waterNear(-62, 6, 18), pondW = waterNear(-68, -38.4, 9, 1.1, 1.2);
  const blocked = (x, z) => nearBoard(x, z, 1.0) || wetAt(x, z) < 0.8; const lakeW2 = lakeW.filter(([x, z]) => !nearBoard(x, z, 1.5));
  add('lake', 'duck', { count: 2, max: 2, water: lakeW2, y: -0.15, blocked });
  add('lake', 'turtle', { count: 3, max: 3, water: lakeW2, y: -0.15, blocked, size: 0.9 }); add('lake', 'duckling', { count: 6, max: 6, y: -0.15 });
  add('forest', 'duck', { count: 2, max: 2, water: pondW, y: -0.15, baby: true, size: 0.55, blocked: (x, z) => wetAt(x, z) < 0.6 });   // the pond: two ducklings on their own
  add('lawn', 'rabbit', { count: 3, max: 4, spots: ground('lawn', 60), bushes, size: 0.5 }); add('hill', 'rabbit', { count: 2, max: 3, spots: ground('hill', 60), bushes, size: 0.5 });
  add('coast', 'crab', { count: 5, max: 7, spots: ECO_EXTRA.beach, onSand: (x, z) => { const w = BODIES.sea.w(x, z); return w > -12.3 && w < -0.8 && !inPoly(T.ZONES.marsh, x, z); } });   // never onto the grass
  const pads = (cx, cz, R) => PADS.filter(([x, z]) => Math.hypot(x - cx, z - cz) < R).map(([x, z]) => [x, z]);
  add('lake', 'frog', { count: 2, max: 3, pads: pads(-62, 4, 20), y: -0.15, splash: (x, z) => WS.splash(x, z, 0.8) }); add('forest', 'frog', { count: 2, max: 3, pads: pads(-68, -38.4, 8), y: -0.15, splash: (x, z) => WS.splash(x, z, 0.8) }); }
for (const [zone, map] of Object.entries({ ...ECO_MAPS })) if (map.species.bird) { ECO_MAPS[zone + ':birds'] = { ...map, scale: 1.6, species: { bird: map.species.bird } }; delete map.species.bird; }
const ZONE_ECOS = [];
const pendingEcos = Object.entries(ECO_MAPS).map(([key, map], i) => ({ zone: key.split(':')[0], map, seed: 21 + i * 7 }));
function loadZoneEcos(zone) {
  if (!ecoOn || ZONE_ECOS.some((entry) => entry.zone === zone)) return;
  for (const entry of pendingEcos) {
    if (entry.zone !== zone) continue;
    const { map, seed } = entry;
    const ecosystem = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map, seed,
      species: [SP.bird, SP.butterfly, SP.bee, SP.ant, SP.ladybug, gull, dragonfly, duck, duckling, rabbit, crab, frog, turtle].filter((sp) => map.species[sp.name] && (map.species[sp.name].pads?.length ?? 1) && (map.species[sp.name].water?.length ?? 1) && (map.species[sp.name].spots?.length ?? 1)), constrain: (a) => { if (!FLYING.has(a.state)) return; const d = a.to ?? (a.target ? { x: a.target[0], y: a.target[1], z: a.target[2] } : null); if (d && Math.hypot(a.pos.x - d.x, a.pos.y - d.y, a.pos.z - d.z) < 1.2) return; RULES.airPush(a.pos); } });
    const parent = ecosystem.sets.find((set) => set.name === 'duck');
    const young = ecosystem.sets.find((set) => set.name === 'duckling');
    if (parent && young) young.cfg.families = parent.inst.agents;
    ZONE_ECOS.push({ zone, shown: {}, eco: ecosystem });
  }
}
for (const zone of unlocked) loadZoneEcos(zone);
window.__zoneEcos = ZONE_ECOS;
const WORLD = { season: SEASON0 };
let windDt = 0;   // (test ?speed: the swaying is drawn-frame work, done on the last step before a draw only; window.__subStep)
H.onStep((t, dt) => {
  windDt += dt; if (!window.__subStep) { wind.update(t, windDt); animDecor?.(t); for (const b of SWAYS) b.update(); windDt = 0; }
  REED_U.uTime.value = t; REED_U.uDog.value.copy(dog.position); REED_U.uWind.value = wind.enabled ? 1 : 0.15;
  for (const set of eco.sets) { const on = ecoOn && ecoOut(set.name); if (ecoShown[set.name] !== on) { eco.setVisible(set.name, on); ecoShown[set.name] = on; } }
  eco.update(dt, dog.position); { const on = ecoOn && ecoOut('bird'); ecoBirds.group.visible = on; if (on) ecoBirds.update(dt, dog.position); }
  for (const Z of ZONE_ECOS) { const open = ecoOn && unlocked.has(Z.zone); Z.eco.group.visible = open; if (!open) continue;
    for (const set of Z.eco.sets) { const on = ecoOut(set.name); if (Z.shown[set.name] !== on) { Z.eco.setVisible(set.name, on); Z.shown[set.name] = on; } }
    Z.eco.update(dt, dog.position); }
});
// seasons: the palette layer (pieces, print, water), the trees' own looks
const HOUSES = () => { const out = []; H.scene.traverse((o) => { if (o.userData.kind === 'bridge' || o.userData.kind === 'house') out.push(o); }); return out; };
function repaint() {   // the palette (theme + season + weather layers) onto the pieces, the print and the water
  const P = STORE.effective(); Object.assign(C, P);
  const before = HOUSES(), b0 = new Set(H.scene.children); K.setPalette(P);
  for (const n of H.scene.children.filter((o) => !b0.has(o))) {   // a reprinted cottage / bridge takes the old one's place in its group
    const old = before.find((o) => o.parent && o.parent !== H.scene && o.position.distanceTo(n.position) < 0.2); if (!old) continue;
    n.userData = { ...old.userData }; old.parent.add(n); old.parent.remove(old); }
  if (META) { setMetaSeason(META, C, WORLD.season); metaTint(WORLD.season); }
  WATER.all.setPalette(P); if (WATER.all.bed) splitMesh(WATER.all.bed); GROUND.reprint(); ui();
}
function setSeason(sn) {
  if (sn === WORLD.season) return; WORLD.season = sn;
  GINKGO?.setSeason(sn); for (const w of WILLOWS) w.api.setSeason(sn); for (const m of [...MYRTLES, ...CHERRIES, ...MAPLES, ...GARDEN_TREES]) m.setSeason(sn); for (const r of REEDBEDS) r.setSeason(sn);
  for (const m of window.__birchCrowns ?? []) m.visible = sn !== 'winter'; for (const o of SNOW_ONLY) o.visible = sn === 'winter'; for (const o of AUTUMN_ONLY) { o.visible = sn === 'autumn'; if (sn === 'autumn') o.userData.leaves?.heap(); }
  STORE.setLayer('season', SEASON_LAYER[sn]);   // -> repaint()
}
window.__setSeason = setSeason;

// ---- the unfold (unlock, and the garden's opening) ---------------------------------------------------------------------------
const UNLOCK_LOOK = { on: false, yaw: 0 };
// the zone's best place to play (2026-11-30): the gazebo, the campsite, the picnic, the ginkgo, the lake deck, the middle of the flowers
const PLAY = { phase: null, t: 0, zone: null }; // [mapux]
let unlockKit, unlockSteps; // [mapux] The brain's navigation, including its straight bridge crossings.
// 2026-12-08: hill / lawn / forest spots moved a few units to where trees and the gazebo roof do not hide the dog (roam-zone.js)
const PLAY_SPOT = () => ({ hill: [T.PLACES.gazebo[0] + 3, T.PLACES.gazebo[1] + 2], coast: (() => { let cz = 30; while (BODIES.sea.w(36, cz) < -6.5 && cz < 50) cz += 0.5; return [33, cz - 1]; })(), lawn: [T.PLACES.picnic[0] - .5, T.PLACES.picnic[1] + 1.9],
  forest: [T.PLACES.ginkgo[0] - 2, T.PLACES.ginkgo[1] + 18.5], lake: [(BOARD[2][0] + BOARD[3][0]) / 2, (BOARD[2][1] + BOARD[3][1]) / 2] /* [map6] */, flowers: [35.6, -40.6] }); // [mapux]
const HILL_UNLOCK = [T.PLACES.lookout[0], T.PLACES.lookout[1] + 2.2];
const unlockSpot = (zone) => zone === 'hill' ? HILL_UNLOCK : PLAY_SPOT()[zone];
function* stageUnlockDog(zone) { // [map7] The route search yields between candidates so the map can keep drawing.
  const spot = unlockSpot(zone);
  const canStand = (x, z) => {
    if (T.zoneAt(x, z) !== zone || !isOpen(x, z) || !ROAM.ok(x, z)) return false;
    const deck = RULES.deckAt(x, z, .3);
    const footing = zone === 'lake' ? deck : !deck && wetAt(x, z) < -BODY.r;
    return footing && RULES.capsuleClear(x, z, 0, 0, BODY.r * 1.15) > 0;
  };
  const nearby = [spot];
  for (let r = 1; r <= (zone === 'lake' ? 8 : 5); r++) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    nearby.push([spot[0] + r * Math.cos(a), spot[1] + r * Math.sin(a)]);
  }
  const offscreen = ([x, z]) => unlockView.offscreen(x, RULES.groundY(x, z) + camCtl.calibration.standH / 2, z);
  const nav = ARRIVAL_NAV; // [map7] Its grid is built during the reveal.
  const { nx, nz, free } = nav.grid, candidates = [], local = []; // [map6]
  const valid = nearby.filter(([x, z]) => canStand(x, z)
    && free[Math.floor(z - T.BOUNDS.z0) * nx + Math.floor(x - T.BOUNDS.x0)]);
  const framed = valid.filter(([x, z]) => unlockView.canFrameDog(x, RULES.groundY(x, z) + camCtl.calibration.standH / 2, z));
  const goals = framed.length ? framed : valid;
  if (!goals.length) return false;
  const [goal] = goals;
  const zones = new Uint8Array(free.length);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!free[j * nx + i]) continue;
    const id = T.zoneAt(T.BOUNDS.x0 + i + .5, T.BOUNDS.z0 + j + .5);
    zones[j * nx + i] = id === zone ? 2 : unlocked.has(id) ? 1 : 0;
  }
  const edge = [];
  for (let d = 1; d <= 5; d++) edge.push(-d, d, -d * nx, d * nx);
  edge.push(-nx - 1, -nx + 1, nx - 1, nx + 1);
  for (let j = 5; j < nz - 5; j++) for (let i = 5; i < nx - 5; i++) {
    const k = j * nx + i;
    if (!zones[k]) continue;
    const p = [T.BOUNDS.x0 + i + .5, T.BOUNDS.z0 + j + .5];
    if (zones[k] === 2) {
      if (Math.hypot(p[0] - goal[0], p[1] - goal[1]) < 26 && offscreen(p)) local.push(p);
    } else if (edge.some((d) => zones[k + d] === 2) && offscreen(p)) candidates.push(p);
    // [map6] A connected entrance on the new zone's own ground can serve a narrow deck.
  }
  const distance = ([x, z]) => Math.hypot(x - goal[0], z - goal[1]);
  candidates.sort((a, b) => distance(a) - distance(b));
  let entrance;
  const runSpeed = an.gaits.run.freq * an.gaits.run.stride * kk;
  local.sort((a, b) => distance(a) - distance(b));
  const component = yield* arrivalComponents(nx, nz, free); // [map7]
  const index = ([x, z]) => Math.floor(z - T.BOUNDS.z0) * nx + Math.floor(x - T.BOUNDS.x0); // [map7]
  for (const starts of [candidates, local]) {
    for (const target of goals.slice(0, 10)) {
      const targetComponent = component[index(target)]; // [map7]
      for (const p of starts.slice(0, 40)) {
        if (component[index(p)] !== targetComponent) continue; // [map7] Skip starts separated by water or locked ground.
        if (entrance && Math.hypot(p[0] - target[0], p[1] - target[1]) >= entrance.score) continue; // [map7]
        yield; // [map7]
        const path = nav.find(...p, ...target);
        if (!path || path.length < 2 || Math.hypot(path.at(-1)[0] - target[0], path.at(-1)[1] - target[1]) > .8) continue;
        const yaw = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
        if (RULES.capsuleClear(...p, yaw(p, path[1]), BODY.half, BODY.r) <= 0
          || RULES.capsuleClear(...target, yaw(path.at(-2), target), BODY.half, BODY.r) <= 0) continue;
        const length = path.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - path[i][0], q[1] - path[i][1]), 0);
        const score = length + 3 * Math.max(0, runSpeed * 3 - length);
        if (!entrance || score < entrance.score) entrance = { path, length, score };
      }
      if (entrance) break;
    }
    if (entrance) break;
  }
  if (!entrance) return false;
  PLAY.phase = 'runup';
  PLAY.t = 0;
  PLAY.nav = nav;
  PLAY.entrance = entrance;
  PLAY.runSpeed = Math.max(.85, Math.pow(entrance.length / (runSpeed * 5.05), 2 / 3));
  return true;
}
function* arrivalComponents(nx, nz, free) { // [map7] A diagonal route is allowed only if both cardinal neighbors are open.
  const label = new Uint32Array(free.length), queue = new Uint32Array(free.length);
  let id = 0;
  for (let i = 0; i < free.length; i++) {
    if ((i & 255) === 0) yield;
    if (!free[i] || label[i]) continue;
    let tail = 1;
    queue[0] = i;
    label[i] = ++id;
    for (let head = 0; head < tail; head++) {
      if ((head & 255) === 0) yield;
      const cell = queue[head], x = cell % nx, z = (cell / nx) | 0;
      for (const next of [x > 0 ? cell - 1 : -1, x < nx - 1 ? cell + 1 : -1,
        z > 0 ? cell - nx : -1, z < nz - 1 ? cell + nx : -1]) {
        if (next < 0 || !free[next] || label[next]) continue;
        label[next] = id;
        queue[tail++] = next;
      }
    }
  }
  return label;
}
function startUnlockRun() {
  const { entrance } = PLAY;
  PLAY.entrance = null;
  const [x, z] = entrance.path[0];
  const [tx, tz] = entrance.path[1];
  heading = Math.atan2(tx - x, tz - z);
  dog.position.set(x, RULES.groundY(x, z), z);
  dog.rotation.y = heading;
  PLAY.phase = 'go';
  PLAY.t = 0;
  PLAY.inFrame = false;
  walk.tries = 0;
  walk.gait = 'run';
  startPath(entrance.path, false, true);
  an.setGait('run', { speed: PLAY.runSpeed });
}
function* playAt(zone) { // [map7]
  if (zone === 'garden') { an.setWag(0); return; }
  PLAY.zone = zone;
  if (!(yield* stageUnlockDog(zone))) {
    unlockView.toDog();
    finishUnlockPlay();
  }
}
function startUnlockPlay() { // [mapux]
  stopWalk();
  walk.gait = 'walk'; // [map6]
  PLAY.nav = null;
  unlockView.toDog();
  PLAY.phase = 'play';
  PLAY.t = 0;
  PLAY.run = OUTING.doSteps(unlockKit, unlockSteps[PLAY.zone]);
  PLAY.wait = PLAY.waited = 0;
  advanceUnlockRun(0);
}
// [map6] The reveal's own activities lead into local bouts of play. The time-lapse is free to skip them.
function* celebrateUnlock(kit) {
  const { zone } = PLAY;
  const [cx, cz] = unlockSpot(zone);
  const until = performance.now() + Math.max(30, 85 - PLAY.t) * 1000;
  const goal = (x, z) => T.zoneAt(x, z) === zone && ROAM.ok(x, z);
  while (performance.now() < until) {
    const start = Math.random() * Math.PI * 2;
    const radii = zone === 'lake' ? [4, 2.5, 6] : [5.5, 3.5, 7.5];
    const ring = Array.from({ length: 8 }, (_, i) => {
      const a = start + i * Math.PI / 4;
      return radii.map((r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r]).find(([x, z]) => goal(x, z));
    }).filter(Boolean);
    if (ring.length < 2) break;
    const dash = ring.map(([x, z]) => ['dash', x, z]);
    for (const step of [['bow', 1.5], ...dash, ['dash', ...ring[0]], ['wag4', .7]]) {
      if (performance.now() >= until) return;
      yield* OUTING.doSteps(kit, { steps: [step] });
    }
  }
}
function finishUnlockPlay() { // [mapux]
  const wasPlaying = PLAY.phase === 'play'; // [map7] The owner may have moved the view during the activity.
  ia.turn.cancel();
  ia.look.set(null);
  stopWalk();
  an.standUp();
  an.setWag(0);
  walk.gait = 'walk';
  PLAY.phase = null;
  PLAY.run = null;
  PLAY.nav = null;
  PLAY.entrance = null;
  if (!wasPlaying) camCtl.follow(true); // [map7]
}
function advanceUnlockRun(dt) { // [mapux]
  if (leaveHidden()) return; // [map6]
  PLAY.waited += dt;
  const wait = PLAY.wait;
  if (typeof wait === 'function' ? !wait(PLAY.waited) : PLAY.waited < wait) return;
  const next = PLAY.run.next();
  PLAY.wait = next.value;
  PLAY.waited = 0;
  if (next.done) {
    finishUnlockPlay();
    if (!window.__timelapse?.active) ia.brain.run('unlockPlay'); // [map6]
  }
}
const anims = [], SLOW = Math.max(1, Number(Q.get('slow')) || 1);   // ?slow=4: the unfold in slow motion (checks)
function unlock(zone, origin = [dog.position.x, dog.position.z]) {
  if ((GARDEN_ONLY && zone !== 'garden') || !T.UNLOCK.includes(zone) || anims.length || PLAY.phase || (unlocked.has(zone) && lit.has(zone))) return;
  const garden = zone === 'garden'; // [mapux]
  unlockAudio(); // [mapux] The direct test button can resume audio within its tap.
  const firstNewPlant = INST.length;
  loadZonePlants(zone, WORLD.season);
  for (const I of INST.slice(firstNewPlant)) {
    setInst(I, () => -1);
    if (garden) I.mesh.material = darkOf(zone, I.mesh.material);
    cullable(I.mesh, 3);
  }
  loadZoneEcos(zone);
  unlocked.add(zone);
  if (!garden) {
    VIEWCTL?.hold();
    ia.turn.cancel();
    ia.look.set(null);
    VIEW_HOLD.on = false;
  }
  const landmark = garden ? null : zone === 'hill' ? T.PLACES.gazebo : zone === 'lawn' ? T.PLACES.picnic : unlockSpot(zone);
  const [ox, oz] = garden ? origin : unlockView.start(zone, landmark);
  const items = zonePieces(zone).map((p) => ({ p, s: U.startOf(p, ox, oz), c: Math.hypot(p.x - ox, p.z - oz) / U.WAVE, bright: false }));
  if (!garden) for (const it of items) {
    it.pendingVisibility = it.p.o.visible;
    it.p.o.visible = false;
  }
  const insts = INST.filter((I) => I.zone === zone).map((I) => ({ I, s: I.list.map(([x, z]) => U.START.tree - 0.55 + Math.hypot(x - ox, z - oz) / U.WAVE + Math.random() * 0.1), bright: false }));
  const starts = [...items.filter((it) => garden || it.pendingVisibility).map((it) => it.s), ...insts.flatMap((it) => it.s)];
  const firstRise = garden || !starts.length ? 0 : starts.reduce((a, b) => Math.min(a, b), Infinity);
  if (!garden) {
    for (const it of items) it.s -= firstRise;
    for (const it of insts) it.s = it.s.map((s) => s - firstRise);
  }
  const end = Math.max(0.5, ...items.map((i) => i.s + U.settleOf(i.p)), ...insts.flatMap((i) => i.s.map((s) => s + U.DUR.tree * 2.4)));
  for (const g of GROUPS.values()) if (g.userData.zone === zone) g.visible = true;
  // [mapux] Bundle nearly simultaneous piece starts into a single soft paper sound.
  const beats = [...new Set([...items.map((it) => it.s), ...insts.flatMap((it) => it.s)]
    .map((s) => Math.max(0, Math.round(s / .36) * .36)))].sort((a, b) => a - b);
  starts.sort((a, b) => a - b);
  const clearAt = Math.min(end, Math.max(.4, (starts[Math.floor(starts.length * .85)] ?? 0) - firstRise - .5)); // [map6] clear one second earlier on the shared unfold clock.
  anims.push({ zone, t: 0, end, items, insts, garden, beats, beat: 0, clearAt, ox, oz, routes: rebuildUnlockRoutes(zone) }); // [map7]
  if (window.__dogReady) { unlockKit.wakeUp(); stopWalk(); an.standUp(); const ps = zonePieces(zone); if (ps.length) { const cx = ps.reduce((q, p) => q + p.x, 0) / ps.length, cz = ps.reduce((q, p) => q + p.z, 0) / ps.length; UNLOCK_LOOK.yaw = Math.atan2(cx - dog.position.x, cz - dog.position.z); } // [map7]
    UNLOCK_LOOK.on = true; an.setWag(WAG_LEVELS.length - 1); setTimeout(() => { if (ROAM.ok(dog.position.x, dog.position.z)) an.tilt(); }, 700); /* [map6] */ }
}
function* rebuildUnlockRoutes(zone) { // [map7]
  const changed = (x, z) => T.zoneAt(x, z) === zone;
  if (zone !== 'garden') yield* ARRIVAL_NAV.buildSteps(changed);
  yield* NAV.buildSteps(changed);
  yield* NAV_WIDE.buildSteps(changed);
}
function advanceUnlockWork(work, deadline) { // [map7]
  do { if (work.next().done) return true; } while (performance.now() < deadline);
  return false;
}
H.onStep((t, dt) => {
  for (let a = anims.length - 1; a >= 0; a--) { const A = anims[a], now = performance.now();
    const deadline = now + 5; // [map7] Leave time for the scene update and drawing on each reveal frame.
    if (A.routes && advanceUnlockWork(A.routes, deadline)) A.routes = null; // [map7]
    if (A.finish) { // [map7]
      if (!A.routes && advanceUnlockWork(A.finish, deadline)) anims.splice(a, 1);
      continue;
    }
    if (!A.garden && !unlockView.arrived) continue;
    if (A.last === undefined) {
      const before = new Set(lit);
      lit.add(A.zone);
      GROUND.relight(A.ox, A.oz, (args) => drawChunk(args, before));
    }
    const unfoldRate = (window.__timelapse?.unfoldRate?.() ?? 1) / SLOW; // [map7]
    A.t += Math.min(0.12, (now - (A.last ?? now)) / 1000) * unfoldRate; A.last = now; // [timelapse]
    if (!A.garden) {
      const mistEnd = Math.max(.02 * unfoldRate, A.clearAt - .3 * unfoldRate); // [map7] Clear 0.3 real seconds earlier, including in the time-lapse.
      mist?.reveal(A.zone, 1 - Math.pow(1 - Math.min(1, A.t / mistEnd), 1.35));
      unlockView.pan(A.t / A.end);
    }
    if (A.t >= A.beats[A.beat]) { A.beat++; sound('unfold', { volume: A.beat === 1 ? 1 : .8 }); duckSound('unfold', true); } // [mapux] [ob4] louder, the beds lowered under it
    GROUND.setReveal(U.revealR(A.t));
    for (const it of A.items) {
      if (it.pendingVisibility !== undefined && A.t >= it.s) {
        it.p.o.visible = it.pendingVisibility;
        it.pendingVisibility = undefined;
      }
      if (A.garden && !it.bright && A.t >= it.c) { it.bright = true; swap(it.p.o, toBright); }
      U.pose(it.p, A.t - it.s);
    }
    for (const it of A.insts) { if (A.garden && !it.bright && A.t >= Math.min(...it.s) - 0.6) { it.bright = true; it.I.mesh.material = toBright(it.I.mesh.material); } setInst(it.I, (i) => A.t - it.s[i]); }
    if (A.t >= A.end) { GROUND.setReveal(0, true); // [map7]
      sound('sparkle'); if (anims.length <= 1) duckSound('unfold', false); // [sound] [ob4] (this anim stays until its finish work is done)
      for (const it of A.items) U.pose(it.p, null); for (const it of A.insts) setInst(it.I, () => null);
      A.finish = (function* () { // [map7]
        swayZone(A.zone);
        yield;
        bake(A.zone);
        yield;
        ui();
        if (UNLOCK_LOOK.on) { UNLOCK_LOOK.on = false; yield* playAt(A.zone); }
      })();
    }
  }
});

// ---- walking: straight toward a tapped point (round solids / water by the world rules' steering; locked zones stop the dog) ---
const VIEW_HOLD = { on: false, at: null };
const walk = { mode: 'idle', gait: 'walk', goal: null, best: Infinity, since: 0 };
let heading = dog.rotation.y;
// where the dog may be (2026-12-08, user): never where it is hidden, paths under trees only walked through, and near the
// walks / places (not out in the empty fields). Routes (its own and the tap ones) and its own choices both follow it.
const IN_REEDS = (x, z) => !GARDEN_ONLY && inPoly(T.ZONES.marsh, x, z);
const ON_SAND = (x, z) => !GARDEN_ONLY && BODIES.sea && T.zoneAt(x, z) === 'coast' && !inPoly(T.ZONES.marsh, x, z) && (() => { const w = BODIES.sea.w(x, z); return w > -12 && w < -1.4; })();   // the open beach (2026-12-10)   // the reed bed (2026-12-08: crossed at a brisk walk)
// [map6] On the garden-only map the far bank is a turnaround at the bridge.
const [bridgeX, bridgeZ, bridgeYaw, bridgeSpan] = DECKS[0];
const bridgeXDir = -Math.sin(bridgeYaw), bridgeZDir = -Math.cos(bridgeYaw);
const gardenBank = (x, z) => BODIES.river.near(x, z).s >= 0 && !(x < GL.HOUSE.x && z < GL.HOUSE.z + 1);
const bridgeApron = (x, z) => {
  const dx = x - bridgeX, dz = z - bridgeZ;
  return Math.abs(dx * bridgeXDir + dz * bridgeZDir) < bridgeSpan / 2 + 2.9
    && Math.abs(dx * bridgeZDir - dz * bridgeXDir) < 2.2;
};
const dogArea = (x, z) => isOpen(x, z) && (!GARDEN_ONLY || gardenBank(x, z) || bridgeApron(x, z));
function stopClear(x, z) { // [map6]
  if (RULES.capsuleClear(x, z, 0, 0, BODY.r + BODY.half + .2) > 0) return true;
  const deck = !GARDEN_ONLY && RULES.deckAt(x, z)?.deck;
  if (!deck || deck.inner < 2.5) return false;
  // A wide resting deck has room for a dog aligned with it, even near a bench.
  const yaw = Math.atan2(deck.dx, deck.dz);
  return RULES.capsuleClear(x, z, yaw, BODY.half, BODY.r + .2) > 0;
}
const ROAM = createRoamZone({ lines: [...T.WALKS, BOARD.map(([x, z]) => [x, z])], inBox: (x, z) => T.zoneAt(x, z) === 'garden',
  pass: (x, z) => IN_REEDS(x, z) || (GARDEN_ONLY && !gardenBank(x, z)),
  open: ON_SAND, clear: (x, z) => dogArea(x, z) && treeClearance.clear(x, z, BODY.r),
  stopClear, // [map6]
  spots: [...Object.values(T.PLACES).filter((p) => typeof p[0] === 'number').map(([x, z]) => [x, z, 12]), ...(BODIES.sea ? Object.values(PLAY_SPOT()) : []).map(([x, z]) => [x, z, 10]),
    [40, -36, 16], [28, -48, 12], ...DECKS.map(([x, z]) => [x, z, 6]),
    ...[PROPS.sandcastle, PROPS.birdbath, SWINGS[0], SNOW_ONLY[0]].filter(Boolean).map((o) => { const v = new THREE.Vector3(); o.getWorldPosition(v); return [v.x, v.z, o === SNOW_ONLY[0] ? 13 : 6]; }),   // (the snowman stands off the paths: a wider spot joins it to the forest path)
    ...(window.__well ? [[window.__well[0], window.__well[1], 6]] : [])] });   // (the outings' things: a small spot round each)   // (the flower field's beds: a wider spot; garden-only start has no sea)
const transitOnly = (x, z) => ROAM.hidden(x, z) !== '.' || ROAM.pass(x, z); // [map6]
const NAV = createNav(RULES, { bounds: GARDEN_ONLY ? GARDEN_BOUNDS : T.BOUNDS, cell: 1, r: BODY.r, blocked: (x, z) => !isOpen(x, z) || !ROAM.route(x, z), decks: DECKS, chains: GARDEN_ONLY ? [] : [BOARD.map(([x, z]) => [x, z])] });
const NAV_WIDE = createNav(RULES, { bounds: GARDEN_ONLY ? GARDEN_BOUNDS : T.BOUNDS, cell: 1, r: BODY.r * 1.8 / 1.15, blocked: (x, z) => !isOpen(x, z) || !ROAM.route(x, z), decks: DECKS, chains: GARDEN_ONLY ? [] : [BOARD.map(([x, z]) => [x, z])] });
// [map7] The arrival can cross open grass between the places where the dog usually roams.
const ARRIVAL_NAV = GARDEN_ONLY ? null : createNav(RULES, { bounds: T.BOUNDS, r: BODY.r, decks: DECKS,
  blocked: (x, z) => !isOpen(x, z) || ROAM.hidden(x, z) === 'x' || !treeClearance.clear(x, z, BODY.r),
  chains: [BOARD.map(([x, z]) => [x, z])] });
function goTo(x, z, again = false, through = false) { if (!again) walk.tries = 0;
  if (!ROAM.ok(x, z) && !(through && ROAM.route(x, z))) { const q = ROAM.nearest(x, z); if (!q) return false; [x, z] = q; }   // a hidden / far spot: the nearest one in view instead
  const p = NAV.find(dog.position.x, dog.position.z, x, z);
  if (!p || p.length < 2 || !(through ? ROAM.route(...p.at(-1)) : ROAM.ok(...p.at(-1)))) return false; // [map6]
  startPath(p, again, through);
  return true;
}
function startPath(path, again, through) {
  Object.assign(walk, { mode: 'go', path, k: 1, goal: path.at(-1), best: Infinity, since: 0, again, through });
  an.standUp();
  an.setGait(walk.gait);
}
function stopWalk() { walk.mode = 'idle'; an.setGait('stand'); }
const canSettle = () => ROAM.ok(dog.position.x, dog.position.z)
  && RULES.capsuleClear(dog.position.x, dog.position.z, dog.rotation.y, BODY.half, BODY.r) > 0; // [map7]
let restBlocked = false; // [map7]
const STILL = { sit: () => an.sit(), lie: () => an.lie(), sleep: () => an.sleep(), sniff: () => an.sniff({ duration: 4 }), sniffGround: () => an.sniffGround({ duration: 4 }), stretch: () => an.stretch(), tilt: () => an.tilt(), stand: () => an.standUp() };
const act = (a) => { if (a === 'walk' || a === 'slowWalk' || a === 'run') /* [map6] */ { walk.gait = a; if (walk.mode !== 'idle') an.setGait(a); return; } if (a === 'stop' || a === 'auto') { if (!transitOnly(dog.position.x, dog.position.z)) stopWalk(); return; } // [map6]
  if (a === 'wake') { an.wake(); if (an.state.eyeHold) an.openEyes({ mode: 'sleepy' }); return; } // [map7]
  if (a === 'wag') { walk.wag = ((walk.wag || 0) + 1) % WAG_LEVELS.length; an.setWag(walk.wag); return; } if (a.startsWith('wag')) { walk.wag = +a.slice(3); an.setWag(walk.wag); return; }
  if (a === 'sleep' && an.posture === 'lie') { an.sleep(); return; } // [map7] Lying already establishes safe footing.
  if (STILL[a] && canSettle()) { // [map7]
    if (walk.mode !== 'idle') stopWalk();
    STILL[a]();
  } else if (a === 'lie' && ia.brain.name === 'rest') restBlocked = true; // [map7]
};
an.setGait('stand');
const OPEN_DRIVE = { f: null };   // [opening]
let since = 0;
const previousPawPhase = { walk: 0, run: 0, sprint: 0 }; // [sound]
let lastAmbience = -Infinity; // [sound]
function updateMapSound(t, v, x, z) { // [sound]
  const right = H.camera.matrixWorld.elements;
  soundFocus(x, z, right[0], right[2]);
  const { gait, phase, gaitW, event, sniff } = an.state;
  const { x: px, z: pz } = dog.position;
  if (v > .5 && (gaitW[gait] ?? 0) > .5 && an.gaits[gait]) {
    const from = previousPawPhase[gait], to = phase[gait];
    const travelled = (to - from + 1) % 1;
    for (const offset of Object.values(an.gaits[gait].offsets)) {
      const untilContact = (2 - offset - from) % 1;
      if (untilContact >= travelled) continue;
      const bridge = DECKS.find(([bx, bz, yaw, span]) => {
        const dx = px - bx, dz = pz - bz;
        return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 2.2
          && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < span / 2;
      });
      const path = () => GL.pathDist(px, pz) < 1.15 || GL.trailDist(px, pz) < .85 || onWalk?.(px, pz, 0);
      const ground = nearBoard?.(px, pz, 0) || bridge?.[4] ? 'wood'
        : bridge ? 'path' : wetAt(px, pz) > -.25 ? 'splash'
        : ON_SAND(px, pz) ? 'sand' : path() ? 'path' : 'grass';
      sound(ground, { x: px, z: pz, interval: .069 });
    }
  }
  Object.assign(previousPawPhase, phase);
  if (event?.type === 'sniffGround' || sniff?.t > 0) sound('sniff', { x: px, z: pz, interval: .7 });
  if (v > 3 && (gait === 'run' || gait === 'sprint')) {
    sound('pant', { x: px, z: pz, interval: 1.5 });
    sound('tag', { x: px, z: pz, interval: .8 });
  } else if (v > .9 && WORLD.season === 'summer' && lighting.state.time === 'day' && weather.state.kind === 'clear') {
    sound('pant', { x: px, z: pz, interval: 4.2, volume: .52 });
  }
  if (t - lastAmbience < .27) return;
  lastAmbience = t;
  const zone = T.zoneAt(x, z), { kind, level } = weather.state, { time } = lighting.state;
  const night = time === 'night', season = WORLD.season;
  // [ob4] (2026-12-14, user: the water was loud wherever you were) full only at the water, half ~5 units off, silent from ~25
  const water = (keys, o) => Math.max(0, ...keys.map((key) => waterLevel(-(BODIES[key]?.w(x, z) ?? -Infinity), o)));
  outdoorSound({
    birds: !night && kind !== 'snow' && ['garden', 'forest', 'birch'].includes(zone) && isOpen(x, z) ? (kind === 'rain' ? .2 : season === 'winter' ? .45 : 1) : 0,
    crickets: night && kind === 'clear' && (season === 'summer' || season === 'autumn') ? 1 : 0,
    wind: wind.enabled ? Math.min(1, wind.level * (.24 + wind.gust + (wind.strong || 0))) : 0,
    rain: kind === 'rain' ? .24 + .25 * level : 0,
    snow: kind === 'snow' ? .33 + .2 * level : 0,
    stream: isOpen(x, z) ? Math.max(waterLevel(GL.streamDist(x, z) - 1.2), water(['brook', 'river', 'outflow'])) : 0,
    sea: unlocked.has('coast') ? water(['sea'], { full: 3, half: 7, zero: 30 }) : 0,   // [ob4] by distance, not by the zone line
    lake: unlocked.has('lake') ? water(['lake'], { full: 2, half: 5.5, zero: 25 }) : 0,
  });
}
H.onStep((t, dt) => {
  const v = an.update(dt).velocity * kk;
  const entering = PLAY.phase === 'go';
  if (walk.mode === 'go') { const [tx, tz] = walk.path[walk.k], last = walk.k === walk.path.length - 1, d = Math.hypot(tx - dog.position.x, tz - dog.position.z);
    if (d < (last ? (entering ? .65 : .45) : .9)) { if (last) stopWalk(); else { walk.k++; walk.best = Infinity; walk.since = 0; } }
    else if (entering && d >= walk.best - .05 && walk.since + dt > .8) {
      const path = PLAY.nav.find(dog.position.x, dog.position.z, ...walk.goal);
      if (!path || path.length < 2 || (walk.tries = (walk.tries ?? 0) + 1) > 2) stopWalk();
      else { startPath(path, true, true); an.setGait('run', { speed: PLAY.runSpeed }); }
    }
    else if (d < walk.best - 0.05) { walk.best = d; walk.since = 0; } else if ((walk.since += dt) > 2) { walk.tries = (walk.tries || 0) + 1; if (walk.tries > 3 || !goTo(...walk.goal, true, walk.through)) { walk.tries = 0; stopWalk(); } else { dog.position.x -= Math.sin(heading) * 0.4; dog.position.z -= Math.cos(heading) * 0.4; heading += 0.6; } } }   // stuck: step back, turn, find the way again (up to 3 times)
  if (OPEN_DRIVE.f) OPEN_DRIVE.f(v, dt);   // [opening] the walk out of the door
  else if (v > 1e-3 && (walk.mode === 'go' || !PLAY.phase)) {   // no path: along its heading (the dog's own wandering)
    const tg = walk.mode === 'go' ? walk.path[walk.k] : null;
    const ahead = entering && tg ? Math.max(.6, Math.min(2, Math.hypot(tg[0] - dog.position.x, tg[1] - dog.position.z) - .35)) : 2.6;
    const want = tg ? RULES.steerDog(dog.position.x, dog.position.z, Math.atan2(tg[0] - dog.position.x, tg[1] - dog.position.z), BODY, ahead) : heading;
    const dh = Math.atan2(Math.sin(want - heading), Math.cos(want - heading)); heading += dh * (1 - Math.exp(-dt * (entering ? 12 : v > 4 ? 2.5 : 3.5))); dog.rotation.y = heading;
    const px = dog.position.x, pz = dog.position.z;
    dog.position.x += Math.sin(heading) * v * dt; dog.position.z += Math.cos(heading) * v * dt; RULES.pushOut(dog.position, heading, BODY);
    const { x, z } = dog.position;
    const dx = Math.sin(heading) * BODY.half, dz = Math.cos(heading) * BODY.half;
    if (!dogArea(x, z) || !dogArea(x + dx, z + dz) || !dogArea(x - dx, z - dz)
        || (RULES.capsuleClear(x, z, heading, BODY.half, BODY.r) < -.02
          && RULES.capsuleClear(px, pz, heading, BODY.half, BODY.r) >= -.02)) {
      dog.position.x = px; dog.position.z = pz;
    } // [map6]
  }
  dog.position.y = RULES.groundY(dog.position.x, dog.position.z);
  if (PLAY.phase) {
    PLAY.t += dt;
    if (PLAY.phase === 'runup') {
      if (unlockView.arrived) startUnlockRun();
    } else if (PLAY.phase === 'go') {
      const { x, y, z } = dog.position;
      if (!PLAY.inFrame && unlockView.enteredFrame(x, y + camCtl.calibration.standH / 2, z)) {
        PLAY.inFrame = true; unlockView.toDog(); // [map6]
      }
      if (walk.mode === 'idle') {
        if (Math.hypot(x - walk.goal[0], z - walk.goal[1]) < .7) startUnlockPlay();
        else { unlockView.toDog(); finishUnlockPlay(); }
      }
    }
    else if (PLAY.phase === 'play') advanceUnlockRun(dt);
  }
  if (UNLOCK_LOOK.on && walk.mode !== 'go') { const d = Math.atan2(Math.sin(UNLOCK_LOOK.yaw - heading), Math.cos(UNLOCK_LOOK.yaw - heading)); heading += d * (1 - Math.exp(-dt * 3)); dog.rotation.y = heading; }
  const held = VIEW_HOLD.on && !unlockView.moving && !PLAY.phase; // [mapux]
  if (unlockView.moving) unlockView.update(dt);
  else if (held) pc.look(...VIEW_HOLD.at);
  else { camCtl.update(dt); VIEWCTL?.update(dt); }
  softenDawnHaze(dt); mist?.update(t); WS.update({ t, sun: Math.min(1.2, key.intensity / LIGHT.keyIntensity) });
  for (const w of WHEELS) w.rotation.z += dt * 0.9 * (wind.enabled ? 1 : 0.3);
  PRINTS.update(t, dt, v); FLAMES.forEach((f, i) => { const s = 1 + 0.12 * Math.sin(t * 9 + i * 2) + 0.06 * Math.sin(t * 23 + i); f.scale.set(1, s, 1); });
  if (v > 0.5 && !dogOnDeck() && wetAt(dog.position.x, dog.position.z) > -1.2 && Math.random() < dt * 3) {
    const x = dog.position.x + Math.sin(heading) * 1.2, z = dog.position.z + Math.cos(heading) * 1.2;
    if (!RULES.deckAt(x, z, .3)) WS.splash(x, z, 0.6);
  }
  const fx = held ? VIEW_HOLD.at[0] : camCtl.state.focus.x, fz = held ? VIEW_HOLD.at[1] : camCtl.state.focus.z;
  if (!document.documentElement.classList.contains('in-house')) updateMapSound(t, v, fx, fz); // [sound]
  else if (t - lastAmbience > .27) { lastAmbience = t; indoorWeatherSound(weather.state.kind === 'rain' ? .24 + .25 * weather.state.level : 0); } // [ob4] the house hears the rain
  GROUND.update(fx, fz, unlockView.moving ? 2 : anims.length ? 0 : 1); // [mapux]
  if ((since += dt) > 0.25) { // [mapux] Cull around the current view, including during a moving reveal.
    since = 0;
    for (const g of GROUPS.values()) g.visible = unlocked.has(g.userData.zone) && Math.hypot(g.userData.cx - fx, g.userData.cz - fz) < 64;
  }
});
const canvas = H.renderer.domElement;
const house = mountHouse({
  canvas,
  breed: DOG_ID,
  portrait: true, // [service]
  getNight: () => lighting.state.time === 'night',
  localAlbum: Q.get('album') === 'local' && location.hostname === '127.0.0.1',
  previewMotion: Q.get('room-motion') !== '0',   // (2026-12-10, lead) room motion on even when the OS asks for reduced motion (as the house preview); ?room-motion=0 = follow the OS
  dogHome: () => (HOME ? HOME.away : true),   // [home] asleep on the cushion only while it is home
  albumBusy: () => anims.length > 0 || !!window.__app?.PROG?.queue?.length || !!window.__timelapse?.active || !!window.__splash?.up,   // [album-pre] the album waits while the map unfolds
});
window.__house = house;   // (2026-12-12, house) test hook: open the room without finding the cottage on screen
mapChat = mountMapChat({ hud: mapHud, night: () => ['dusk', 'night'].includes(lighting.state.time) });
window.__mapChat = mapChat;   // [chat2] test hook
const houseRay = new THREE.Raycaster(), houseTap = new THREE.Vector2();
let housePress = null;
canvas.addEventListener('pointerdown', (event) => {
  housePress = event.isPrimary && event.button === 0 ? event : null;
});
canvas.addEventListener('pointermove', (event) => {
  if (housePress?.pointerId === event.pointerId && Math.hypot(event.clientX - housePress.clientX, event.clientY - housePress.clientY) > 8) housePress = null;
});
canvas.addEventListener('pointercancel', () => { housePress = null; });
// Handle a cottage tap before the normal tap-to-walk handler on the canvas.
canvas.addEventListener('pointerup', (event) => {
  const start = housePress;
  housePress = null;
  if (anims.length || PLAY.phase) { // [mapux] Cancel taps before they can interrupt the bridge crossing or open the room.
    canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId, bubbles: true }));
    event.stopImmediatePropagation();
    return;
  }
  if (start?.pointerId !== event.pointerId || !lit.has('garden')) return;
  if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8) return;
  const rect = canvas.getBoundingClientRect();
  houseTap.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
  H.camera.updateMatrixWorld();
  houseRay.setFromCamera(houseTap, H.camera);
  if (houseRay.intersectObject(cottage, true).length && !ia.hitDog(event.clientX, event.clientY)) house.open();
}, { capture: true });

// ---- test panel (folded; opened 156 x ~175 px): minimap (tap = jump), next unlock, start over -----------------------------------
const SM = 156 / 260, toMap = (x, z) => [(x / T.WORLD_SCALE + 130) * SM, (z / T.WORLD_SCALE + 140) * SM];
const box = document.getElementById('mm');
box.innerHTML = `<button id="mmb">🗺</button><div id="mmp" hidden><div id="mmm"><img src="../docs/world-plan/overview.svg" width="156" alt=""><i id="mmd"></i></div><div id="mmu"></div></div>`;
const mmp = document.getElementById('mmp'), mmm = document.getElementById('mmm'), dot = document.getElementById('mmd'), mmu = document.getElementById('mmu');
document.getElementById('mmb').onclick = () => { mmp.hidden = !mmp.hidden; };
mapHud.addEventListener('click', (event) => { if (event.target.closest('button')) sound('tap', { interval: .1 }); }); // [settings]
mmm.onclick = (e) => { if (anims.length || PLAY.phase) return; const r = mmm.getBoundingClientRect(); teleport(((e.clientX - r.left) / SM - 130) * T.WORLD_SCALE, ((e.clientY - r.top) / SM - 140) * T.WORLD_SCALE); }; // [mapux]
function ui() { if (!DEV) return; const next = T.UNLOCK.find((z) => !unlocked.has(z)); // [service]
  const SN = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }, TM = { dawn: '새벽', day: '낮', dusk: '노을', night: '밤' };
  mmu.innerHTML = `${GARDEN_ONLY ? '<button id="mmn">전체 맵 테스트</button>' : next ? `<button id="mmn">▶ 해금: ${T.ZONE_NAMES[next]}</button>` : '<span>모두 해금됨</span>'}<button id="mmr">↺</button><br>`
  ;
  document.getElementById('mmn')?.addEventListener('click', () => {
    if (!GARDEN_ONLY) return unlock(next);
    Q.set('world', '1');
    location.search = Q.toString();
  });
  document.getElementById('mmr').onclick = () => { location.search = GARDEN_ONLY ? '?unlock=1' : '?world=1&unlock=1'; };
}
ui();
function teleport(x, z) { stopWalk(); if (!isOpen(x, z) || wetAt(x, z) > -BODY.r) return false; dog.position.set(x, 0, z); RULES.pushOut(dog.position, heading, BODY); dog.position.y = RULES.groundY(dog.position.x, dog.position.z); for (let i = 0; i < 40; i++) GROUND.update(dog.position.x, dog.position.z, 99); camCtl.update(1e3); return true; }
if (DEV) setInterval(() => { const [mx, my] = toMap(dog.position.x, dog.position.z); dot.style.left = `${mx - 4}px`; dot.style.top = `${my - 4}px`; }, 250); // [service]

function check() {
  const out = {};
  for (const [k, b] of Object.entries(BODIES)) { let bad = 0, max = 0; for (const [x, z] of b.contour(-0.6)) { const h = T.heightAt(x, z); if (h > 0) { bad++; max = Math.max(max, h); } } out[k] = { onSlope: bad, maxH: +max.toFixed(2) }; }
  return out;
}
window.__map = { view: (x, z, dist, y = 1.2) => { VIEW_HOLD.on = dist != null; VIEW_HOLD.at = [x, z, dist, y]; if (dist != null) for (let i = 0; i < 40; i++) GROUND.update(x, z, 99); },
  setShadowBox, H, T, RULES, WATER, WS, GROUND, GINKGO, WILLOWS, NAV, DECKS, walk, dog, cottage, wind, eco, setSeason, lighting, teleport, goTo, unlock, unlocked, anims, check, QUAL, BODIES, wetAt, GROUPS, calib: camCtl.calibration, ...(DEV && { an, BODY, bridgeTrip }), branchReport: treeClearance.report, branchClearance };
// seasonal life (world/season-life.js): paw prints in winter snow, leaves letting go in autumn, red dragonflies by the garden stream
const life = createSeasonLife(H, { L: LAYOUT, dog, skinned: src, trees: GARDEN_TREE_GROUPS.map((g) => ({ g })), reeds: PL.filter((p) => p.kind === 'reed').map((p) => ({ g: p.g })),
  decor: { snowAt: (x, z) => WORLD.season === 'winter' && isOpen(x, z) && wetAt(x, z) < -1 }, getSeason: () => WORLD.season, getSnow: () => (WORLD.season === 'winter' ? Math.max(0.6, SNOW.amount) : SNOW.amount),
  getWind: () => wind.level * (0.3 + wind.gust + 1.5 * (wind.strong || 0)), getRaining: () => weather.state.kind === 'rain', fliesAllowed: () => lighting.state.time !== 'night' && weather.state.kind === 'clear',
  // red dragonflies over water or open fields near the dog (2026-12-09, user): a bank / the water, or lawn, flowers and hill away from trees
  hoverAt: GARDEN_ONLY ? null : (x0, z0) => { for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 11, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, w = wetAt(x, z);
    if (!isOpen(x, z)) continue; if (w > -2.5 && w < 2.5) return [x, z]; if (['lawn', 'flowers', 'hill'].includes(T.zoneAt(x, z)) && w < -3 && RULES.capsuleClear(x, z, 0, 0, 2.5) > 0 && ROAM.hidden(x, z) === '.') return [x, z]; } return null; } });
H.onStep((t, dt) => life.update(t, dt, an.velocity * kk));
// the dog lives by itself (interaction/): needs, character and habits; touch it for the choice menu, call its name.
// [mapux] The opening, an unlock and recovery from hidden ground briefly hold the brain.
const LEAD = { on: false, t: 0 }, ecoAll = () => [eco, ecoBirds, ...ZONE_ECOS.filter((Z) => Z.eco.group.visible).map((Z) => Z.eco)];
let sayTo = () => {};
let OUTING = null, MARKPOST = null, BEACHPLAY = null;   // (outings.js / mark-post.js, below): the brain's own behaviours 'outing', 'markPost'
let HOME = null;   // [home] app/home-door.js, mounted at the end
let eyeOwner = null; // [map7] An interrupted pet or drowsy routine never reaches its openEyes call.
const closeDogEyes = an.closeEyes.bind(an);
an.closeEyes = (...args) => { eyeOwner = ia.brain.name; closeDogEyes(...args); }; // [map7]
function dogOnDeck() { return RULES.deckAt(dog.position.x, dog.position.z, .3); }
const ia = createInteraction({ THREE, scene: H.scene, camera: H.camera, canvas: H.renderer.domElement, pet, dog, act, goTo, walk, rules: RULES,
  eco: { group: { visible: ecoOn }, agents: () => ecoAll().flatMap((e) => e.sets.filter((st) => st.on !== false).flatMap((st) => st.inst.agents.slice(0, st.inst.count).map((a) => ({ kind: st.name, pos: a.pos, state: a.state })))) },
  isOut: (k) => !ECO_RULE[k] || ecoOut(k), heightAt: (x, z) => RULES.groundY(x, z), waterSd: (x, z) => dogOnDeck() || RULES.deckAt(x, z, .3) ? 1000 : -wetAt(x, z), rulesWaterSd: (x, z) => -wetAt(x, z),
  body: BODY, roam: (x, z) => isOpen(x, z) && ROAM.ok(x, z), getEnv: () => ({ weather: weather.state.kind, time: lighting.state.time, season: WORLD.season }), breedId: DOG_ID,
  navExternal: { find: (ax, az, bx, bz) => NAV_WIDE.find(ax, az, bx, bz) ?? NAV.find(ax, az, bx, bz), roomy: (x, z) => isOpen(x, z) && ROAM.ok(x, z) && wetAt(x, z) < -BODY.r && RULES.capsuleClear(x, z, 0, 0, BODY.r * 1.5) > 0 },
  extraBehaviours: (kit) => { unlockKit = kit; return { outing: { score: () => (OUTING ? OUTING.score(kit) : 0), *run() { if (OUTING) yield* OUTING.run(kit); } }, // [mapux]
    unlockPlay: { score: () => 0, *run() { yield* celebrateUnlock(kit); } }, // [map6]
    gardenBridge: { score: () => GARDEN_ONLY ? .16 * kit.need.stamina : 0,
      *run() { if (bridgeTrip()) yield kit.until(() => walk.mode !== 'go', 30); } }, // [map6]
    markPost: { score: () => (MARKPOST ? MARKPOST.score(kit) : 0), *run() { if (MARKPOST) yield* MARKPOST.run(kit); } },
    beachPlay: { score: () => (BEACHPLAY ? BEACHPLAY.score(kit) : 0), *run() { if (BEACHPLAY) yield* BEACHPLAY.run(kit); } } }; },
  onState: (name) => { if (an.state.eyeHold && name !== eyeOwner && !ia.brain.asleep) an.openEyes(); }, // [map7]
  onSay: (e, text) => { if (!anims.length && !PLAY.phase && (e || text)) sayTo(e); } }); // [mapux]
// [map7] A rest refused by the terrain goes back to roaming instead of advancing to sleep.
const rest = ia.brain.B.rest;
const restRun = rest.run;
rest.run = function* () {
  restBlocked = false;
  for (const wait of restRun()) {
    if (restBlocked) { yield* ia.brain.B.wander.run(); return; }
    yield wait;
  }
};
for (const [name, factor] of Object.entries({ wander: 1.8, sniffSpot: 1.35, zoomies: 1.45, lookAround: .55 })) {
  const behavior = ia.brain.B[name], score = behavior.score;
  behavior.score = () => factor * score();
} // [map7] Keep each dog's own priorities and the brain's interruption rules.
const chooseInteraction = ia.choose;
ia.choose = (kind) => {
  if (kind !== 'sleep' || canSettle()) return chooseInteraction(kind);
  ia.brain.run('wander');
  IAUI.say('', '편하게 누울 자리를 찾고 있어요');
  return { accepted: false };
}; // [map7]
ia.brain.setProfile(brainProfile(loadProfile(DOG_ID), DOG_ID)); // [ob4] the brain's view of the lists of places / play (app/profile-app.js)
ambling = () => ia.brain.name === 'sniffSpot'; // [map6]
{ const hit = ia.hitDog.bind(ia); ia.hitDog = (x, y) => !HOME?.away && hit(x, y); }   // [home] the dog inside the cottage can't be touched
const IAUI = mountInteractionUI({ ia, H, dog, breedId: DOG_ID, weather: () => weather.state.kind, // [ob3] dog: the ring is centred on its body
  busy: () => anims.length > 0 || !!PLAY.phase,
  sleeping: () => ia.brain.asleep && walk.mode === 'idle' && an.state.lie === 1
    && (an.state.target === 'doze' || an.state.target === 'curl') }); sayTo = IAUI.react; // [mapux] [map7]
// the view (2026-12-09, user): free by default (drag), 🐕 follow the dog, 🏠 home (the cottage and its garden)
{ const VB = GARDEN_ONLY ? GARDEN_BOUNDS : T.BOUNDS, m = 6;
  VIEWCTL = createViewControl({ H, cam: camCtl, dog, canvas: H.renderer.domElement, home: [GL.HOUSE.x + 5.4, GL.HOUSE.z + 3.6],
    inside: (x, z) => x > VB.x0 + m && x < VB.x1 - m && z > VB.z0 + m && z < VB.z1 - m && isOpen(x, z), startHome: Q.get('view') !== 'dog',
    beforeFlight: () => { if (PLAY.phase === 'play') unlockView.releaseFollow(); }, // [map7] An explicit view selection can take over the handoff.
    locked: () => unlockView.moving || PLAY.phase === 'runup' || PLAY.phase === 'go', // [map7]
    away: () => !!HOME?.away, door: () => [GL.HOUSE.x + 2, GL.HOUSE.z + 4] }); } // [mapux] [home]
H.onStep((t, dt) => {
  if (LEAD.on) { LEAD.t += dt; if (walk.mode === 'idle' && !PLAY.phase && LEAD.t > 2) LEAD.on = false; }
  if (anims.length || PLAY.phase) { if (!anims.length) ia.turn.update(dt); ia.look.update(dt); return; } // [mapux]
  if ((OPENING && OPENING.state.phase !== 'end') || leaveHidden() || LEAD.on) { ia.turn.update(dt); ia.look.update(dt); } else ia.update(dt);
}); // [map6]
// [map6] Walk to the far foot of the bridge and return without an activity there.
function bridgeTrip() {
  if (!GARDEN_ONLY) return false;
  const pointAt = (s) => [bridgeX + bridgeXDir * s, bridgeZ + bridgeZDir * s];
  const home = pointAt(-bridgeSpan / 2 - 1);
  const far = pointAt(bridgeSpan / 2 + .6);
  const path = Math.hypot(dog.position.x - home[0], dog.position.z - home[1]) < .8
    ? [[dog.position.x, dog.position.z], home] : NAV.find(dog.position.x, dog.position.z, ...home);
  if (!path || path.length < 2 || Math.hypot(path.at(-1)[0] - home[0], path.at(-1)[1] - home[1]) > 1) return false;
  walk.gait = 'slowWalk';
  startPath([...path, pointAt(-2.7), far, pointAt(2.7), home], false, true);
  return true;
}
const leadTo = (x, z) => {
  const ok = goTo(x, z);
  if (ok) { LEAD.on = true; LEAD.t = 0; }
  return ok;
};
// [opening] first visit after setup (?opening=1 forces, ?opening=0 skips): app/opening.js
const OPENING = mountOpening({ H, Q, setup, dog, an, pet, cottage, camCtl, LEAD, busy: () => anims.length > 0 || (INTRO && !lit.has('garden')), drive: OPEN_DRIVE,
  setHeading: (h) => { heading = h; dog.rotation.y = h; }, BODY, wagMax: WAG_LEVELS.length, groundY: (x, z) => RULES.groundY(x, z), renderer: H.renderer,
  look: ia.look, stroll: () => openingStroll() }); // [opening2] looks at us, then into the garden
window.__dog = dog; // [opening2] test hook: the dog's root (position, visibility)
// [opening2] after the opening (2026-12-13, user): it trots off into the garden (a flower bed, the lawn by the stream, the bridge foot), sniffs, then its brain
function openingStroll() { const x0 = dog.position.x, z0 = dog.position.z, tried = [];
  const C = [...GARDEN_BEDS.filter(([x]) => x < -3).map(([x, z]) => [x, z + 1.7]), [-6.8, -1.6], [-10.6, -1.5], [-2.4, 0.5], [-7.5, 0.4], [1.0, 0.7], [6.4, -3.4], [9.0, -5.4], [11.6, -7.2], [6.6, -2.0], [3.2, -2.6]];   // beds, lawn, bridge foot, the flower meadow along the trail, by the bench
  let best = null; for (const [x, z] of C) { const d = Math.hypot(x - x0, z - z0), ok = d > 4 && isOpen(x, z) && ROAM.ok(x, z), p = ok ? NAV.find(x0, z0, x, z) : null; let len = 0;
    if (p) for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); const fine = p && len < d * 1.5 + 2; tried.push([x, z, ok, p ? +len.toFixed(1) : null, !!fine]);
    if (fine && (!best || Math.random() < 0.45)) best = [x, z]; }   // no detours (e.g. over the bridge and back)
  window.__openingStroll = { from: [x0, z0], tried, to: best }; if (!best || !leadTo(best[0], best[1])) { camCtl.follow(false); return; }   // the view follows it there, then is free
  window.__openingStroll.path = walk.path?.map(([a, b]) => [+a.toFixed(1), +b.toFixed(1)]); const S = { t: 0 };
  H.onStep((t, dt) => { if (S.t < 0) return; S.t += dt; if (S.t > 30) S.t = -1; else if (walk.mode === 'idle' && S.t > 0.5) { S.t = -1; act('sniffGround'); LEAD.on = true; LEAD.t = -1.5; } if (S.t < 0 && camCtl.state.follow) camCtl.follow(false); }); }
// [map6] Stop choices use the visibility grid. A stalled transit resumes toward a visible spot.
function leaveHidden() {
  const { x, z } = dog.position;
  if (!transitOnly(x, z)) return false;
  if (walk.mode !== 'go' && walk.through && ia.brain.name === 'outing' && OUTING?.state.phase === 'go') return false;
  if (walk.mode !== 'go') {
    ia.turn.cancel();
    walk.gait = 'walk';
    const p = ROAM.nearest(x, z);
    if (p) leadTo(...p);
  }
  return true;
}
// the ginkgo's leaf heap: the dog walking through it kicks the leaves up
H.onStep((t, dt) => { for (const p of PROPS.leafPiles || []) p.userData.leaves.update(dt, dog.position, an.velocity * kk); });
// in the reed bed it walks briskly (a quicker walk, same steps), so the reeds part round it as it goes (2026-12-08, user)
const BRISK = { on: false };
H.onStep(() => { const { x, z } = dog.position;
  const inside = walk.mode === 'go' && (IN_REEDS(x, z) || ROAM.hidden(x, z) !== '.'); // [map6]
  if (inside) { if (!BRISK.on || an.state.gait !== 'walk' || an.state.speed !== 1.45) an.setGait('walk', { speed: 1.45 }); BRISK.on = true; } else if (BRISK.on) {
    BRISK.on = false;
    if (walk.mode === 'go') an.setGait(walk.gait, PLAY.phase === 'go' ? { speed: PLAY.runSpeed } : undefined);
  } });
// a long way or open ground: it runs (2026-12-10, user). Runs when 16+ units of the route are left, or 6+ on an open
// field (lawn, flower field, hill, clear of trees); walks the last 5 in; never in the reed bed (its brisk walk), never when
// tired (stamina < 0.3). Only the gaits it switched itself are switched back.
const RUNWAY = { on: false, t: 0 };
const routeLeft = () => { const p = walk.path; if (!p) return 0; let d = 0, x = dog.position.x, z = dog.position.z; for (let i = walk.k ?? 1; i < p.length; i++) { d += Math.hypot(p[i][0] - x, p[i][1] - z); x = p[i][0]; z = p[i][1]; } return d; };
const openField = (x, z) => !GARDEN_ONLY && (['lawn', 'flowers', 'hill'].includes(T.zoneAt(x, z)) || ON_SAND(x, z)) && RULES.capsuleClear(x, z, 0, 0, 2.2) > 0;
H.onStep((t, dt) => {
  if (PLAY.phase === 'go') { RUNWAY.on = false; return; }
  if (walk.mode !== 'go') { if (RUNWAY.on) { RUNWAY.on = false; walk.gait = 'walk'; } return; } if ((RUNWAY.t -= dt) > 0) return; RUNWAY.t = 0.25;
  const x = dog.position.x, z = dog.position.z, left = routeLeft(), fresh = ia.brain.need.stamina >= 0.3 && !ambling() && !IN_REEDS(x, z) && ROAM.hidden(x, z) === '.' /* [map6] */;
  const want = fresh && left > 5 && (left > 16 || (openField(x, z) && left > 6));
  if (want && walk.gait === 'walk') { walk.gait = 'run'; an.setGait('run'); RUNWAY.on = true; }
  else if (RUNWAY.on && !(fresh && left > 5)) { walk.gait = 'walk'; an.setGait('walk'); RUNWAY.on = false; } });
// outings (2026-12-08): by itself, now and then, out to a place of an open zone (season / time / weather / character)
{ const PS = BODIES.sea ? PLAY_SPOT() : {}, G = T.PLACES, at = (o) => (o ? [o[0], o[1]] : null);
  const wp = (o) => { if (!o) return null; const v = new THREE.Vector3(); o.getWorldPosition(v); return [v.x, v.z]; };
  // a spot beside a thing, seen from the camera (front-left / front-right / front first), where the dog may stand
  const beside = (q, d) => { if (!q) return null; const [x, z] = q; for (const [dx, dz] of [[-d, 0.6], [d, 0.6], [-d * 0.7, d * 0.7], [d * 0.7, d * 0.7], [0, d], [-d, -0.6], [d, -0.6]]) {
    const px = x + dx, pz = z + dz; if (ROAM.ok(px, pz) && wetAt(px, pz) < -BODY.r && RULES.capsuleClear(px, pz, 0, 0, BODY.r) > 0) return [px, pz]; } return null; };
  const FIRE = wp(FLAMES[0]), WELL = window.__well ? [window.__well[0], window.__well[1]] : null, BATH = wp(PROPS.birdbath), SWING = wp(SWINGS[0]), CASTLE = wp(PROPS.sandcastle),
    SNOWMAN = SNOW_ONLY[0] ? [SNOW_ONLY[0].position.x, SNOW_ONLY[0].position.z] : null, HTABLE = wp(PROPS.hillTable), BARROW = window.__wheelbarrow, STOOL = wp(PROPS.stool), CAN = wp(PROPS.can), LEAVES = wp(PROPS.leaves), BLANKET = wp(PROPS.blanket), [BX, BZ] = BOAT[0], [GX, GZ] = G.ginkgo, [KX, KZ] = G.picnic, [LX, LZ] = G.lighthouse;
  const greet = (q) => [['face', q[0], q[1]], ['at', q[0], 1.2, q[1], 1.6]];
  const DUCK = () => { let best = null, bd = 30; for (const e of ecoAll()) for (const st of e.sets) if (st.name === 'duck' && st.on !== false) for (const a of st.inst.agents.slice(0, st.inst.count)) { const d = Math.hypot(a.pos.x - dog.position.x, a.pos.z - dog.position.z); if (d < bd) { bd = d; best = a.pos; } } return best; };   // the nearest duck
  const L = [
    { id: 'home', name: '집 앞', p: G.start, kind: 'home', look: [G.start[0] - 6, G.start[1] - 6] },
    { id: 'ginkgo', name: '은행나무', p: at(PS.forest), kind: 'play', look: G.ginkgo, season: { autumn: 3, winter: 0.6 }, say: ['은행나무 보러 가요'],
      steps: (env) => [['at', GX, 10, GZ, 2.6], ['tilt', 1.6], ...(env.season === 'autumn' && LEAVES ? [['to', LEAVES[0] - 1.6, LEAVES[1] + 0.4], ...greet(LEAVES), ['bow', 2], ['say', '🍂'], ['to', LEAVES[0] - 0.3, LEAVES[1] + 0.2], ['sniffGround', 3], ['lie', 4], ['wag4', 1.5], ['stand', 0.8]] : [['sniff', 2], ['bow', 2.2], ['stand', 0.6], ['wag3', 1.2]])] },
    { id: 'gazebo', name: '정자', p: at(PS.hill), kind: 'rest', look: G.gazebo, time: { night: 0.3 },
      steps: BLANKET ? [...greet(BLANKET), ['to', BLANKET[0], BLANKET[1] + 0.2], ['sniffGround', 2.5], ['sit', 1.5], ['lie', 6], ['wag2', 1.2], ['stand', 1]] : HTABLE ? [['to', ...(beside(HTABLE, 2.4) || at(PS.hill))], ...greet(HTABLE), ['sniff', 2.2], ['sit', 2], ['lie', 5], ['stand', 1]] : null },
    { id: 'lookout', name: '전망대', p: G.lookout, kind: 'view', look: [G.lookout[0] - 4, G.lookout[1] - 20], time: { dawn: 1.6, morning: 1.6, dusk: 2.2, night: 0.3 },
      steps: [['to', G.hillFence[2][0], G.hillFence[2][1] + 2.2], ['face', G.hillFence[2][0], G.hillFence[2][1] - 12], ['sit', 1.5], ['at', G.hillFence[2][0], 1, G.hillFence[2][1] - 30, 3], ['tilt', 1.6], ['at', G.hillFence[2][0] - 14, 2, G.hillFence[2][1] - 24, 2.5], ['wag2', 1]] },
    { id: 'picnic', name: '피크닉', p: at(PS.lawn), kind: 'play', look: G.picnic, season: { spring: 2.2, winter: 0.5 }, say: ['피크닉 돗자리에 눕고 싶대요', '놀러 가요!'],
      steps: [['at', KX, 0.3, KZ, 1.4], ['to', KX - 0.5, KZ + 1.5], ['sniffGround', 3], ['lie', 6], ['wag2', 1.5], ['stand', 0.8]] },
    { id: 'flowers', name: '꽃밭', p: [35.6, -40.6], kind: 'flowers', look: [30, -46], season: { spring: 2.5, summer: 2, autumn: 0.6, winter: 0.15 },
      steps: CAN ? [['look'], ['sniffGround', 3.5], ...greet(CAN), ['sniff', 2.5], ['tilt', 1.5], ...(STOOL ? [['face', STOOL[0], STOOL[1]], ['sit', 2.5]] : []), ['wag3', 1]]
        : BARROW ? [['look'], ['sniffGround', 3.5], ['to', ...(beside(BARROW, 2) || [40, -36])], ...greet(BARROW), ['sniff', 2.5], ['tilt', 1.5], ['wag3', 1]] : null },
    { id: 'lake', name: '호수 데크', p: at(PS.lake), kind: 'water' /* [map6] */, look: [-62, 8], season: { summer: 1.5 }, say: ['데크에서 오리 구경하러 가요', '호수 데크에 가고 싶대요'],   // the boardwalk's wide resting deck: watching the ducks (2026-12-09)
      steps: [['watch', DUCK, 3], ['sit', 2.5], ['tilt', 1.6], ['watch', DUCK, 4], ['wag2', 1.2], ['at', -66, 0.3, 10, 2.5]] },
    { id: 'board', name: '호수 데크 입구', p: [-46, -4.5], kind: 'water', look: [-62, 3], time: { dusk: 1.8 } },
    { id: 'reeds', name: '갈대밭', p: [-64, 41.5], via: [[-52, 37], [-60, 31], [-78, 32]], kind: 'reeds', look: [-68, 30], season: { autumn: 2, winter: 0.5 }, time: { dusk: 1.5 } },
    { id: 'pond', name: '연못', p: [-68, -50], kind: 'water', look: [-72, -40], steps: [['at', -72, 0.2, -40, 3], ['sit', 2], ['tilt', 1.6], ['at', -76, 0.2, -37, 2.5], ['wag2', 1]] },
    { id: 'camp', name: '해변 캠프', p: at(PS.coast), kind: 'play', look: [33, 60], season: { summer: 2.5, winter: 0.4 }, say: ['캠프파이어 옆에서 쉬고 싶대요', '놀러 가요!'],
      steps: FIRE ? (env) => [['to', ...(beside(FIRE, 2.8) || at(PS.coast))], ...greet(FIRE), ['sit', 2], ['lie', env.time === 'night' || env.season === 'winter' ? 9 : 5], ['stand', 1]] : null },
    { id: 'beach', name: '바닷가', p: [-5, 38], kind: 'play', look: [-5, 60], season: { summer: 2.5, spring: 1.3, winter: 0.4 }, say: ['바닷가에서 뛰어놀고 싶대요', '바다 보러 가요!'],
      steps: [['look'], ['bow', 2.2], ['stand', 0.5], ['wag4', 1.2]] },   // (2026-12-10) then its own beach play takes over
    { id: 'castle', name: '모래성', p: beside(CASTLE, 3), kind: 'play', look: CASTLE, season: { summer: 2.5, winter: 0.3 }, say: ['모래성 구경하러 가요'],
      steps: CASTLE ? [...greet(CASTLE), ['sniff', 2], ['bow', 2.2], ['stand', 0.5], ['wag4', 1.4], ['sniffGround', 2.5]] : null },
    { id: 'lighthouse', name: '등대', p: G.lighthouse, kind: 'view', look: [100, 62], season: { summer: 1.5 }, time: { dusk: 2 }, steps: [['at', LX, 12, LZ, 3], ['sit', 2], ['tilt', 1.6], ['at', 100, 1, 62, 2.5], ['wag2', 1]] },
    { id: 'well', name: '우물', p: beside(WELL, 2.8), kind: 'view', look: WELL, say: ['우물 안이 궁금하대요'], steps: WELL ? [...greet(WELL), ['at', WELL[0], 0.8, WELL[1], 1.6], ['sniff', 2.5], ['tilt', 1.6], ['wag2', 1]] : null },
    { id: 'birdbath', name: '새 물통', p: beside(BATH, 2.6), kind: 'view', look: BATH, say: ['새 물통을 구경하러 가요'], steps: BATH ? [...greet(BATH), ['sit', 2], ['tilt', 1.6], ['at', BATH[0], 1.3, BATH[1], 2.5], ['wag2', 1]] : null },
    { id: 'swing', name: '그네', p: beside(SWING, 3.2), kind: 'play', look: SWING, say: ['그네가 궁금하대요'], steps: SWING ? [...greet(SWING), ['at', SWING[0], 1.1, SWING[1], 2.5], ['tilt', 1.6], ['bow', 2], ['stand', 0.5], ['wag3', 1.2]] : null },
    { id: 'snowman', name: '눈사람', p: beside(SNOWMAN, 3), kind: 'play', look: SNOWMAN, season: { spring: 0, summer: 0, autumn: 0, winter: 3 }, say: ['눈사람한테 인사하러 가요'],
      steps: SNOWMAN ? [...greet(SNOWMAN), ['at', SNOWMAN[0], 2.6, SNOWMAN[1], 2], ['tilt', 1.6], ['bow', 2.2], ['stand', 0.5], ['wag4', 1.5], ['sniff', 2]] : null },
  ].filter((q) => q.p).map((q) => ({ ...q, x: q.p[0], z: q.p[1] }));
  if (BODIES.sea) {
    const [hx, hz] = HILL_UNLOCK;
    const [cx, cz] = PS.coast;
    const picnic = L.find(({ id }) => id === 'picnic');
    const ginkgo = L.find(({ id }) => id === 'ginkgo');
    unlockSteps = {
      lawn: picnic,
      flowers: { look: [30, -46], steps: [['look'], ['sniffGround', 3.5], ['chaseButterfly'], ['sit', 3]] },
      hill: { steps: [['face', hx - 4, hz - 20], ['at', hx - 4, 1, hz - 20, 3], ['sit', 4]] },
      forest: { steps: (env) => env.season === 'autumn' && LEAVES
        ? ginkgo.steps(env) : [['face', GX, GZ], ['at', GX, 10, GZ, 2.6], ['sniffGround', 4]] },
      lake: { look: [-62, 8], steps: [['watch', DUCK, 5], ['lie', 6]] },
      coast: { steps: () => {
        const sand = BEACHPLAY.sandNear(cx, cz, 6, 11);
        const edge = BEACHPLAY.edgeFrom(...(sand ?? [cx, cz]));
        return [...(sand ? [['dash', ...sand]] : []), ...(edge ? [['dash', ...edge]] : []),
          ['dash', cx, cz], ...(FIRE ? [['face', ...FIRE]] : []), ['sit', 4]];
      } },
    };
  }
  window.__places = L; window.__snowman = SNOWMAN;   // (2026-12-16) test hooks: outing places and the snowman (report captures)
  OUTING = createOutings({ places: L, ok: (x, z) => isOpen(x, z) && ROAM.ok(x, z), dog, walk, goTo, say: (e, s) => sayTo(e, s), groundY: (x, z) => RULES.groundY(x, z), marker: () => MARKPOST,
    getEnv: () => ({ weather: weather.state.kind, time: lighting.state.time, season: WORLD.season }) });
  H.onStep((t, dt) => OUTING.update(dt, ia.brain.name)); }
// marking a post: a tree, the cottage wall, a lantern, a fence... sniffed, then the hind leg on its side (2026-12-10, user)
{ const rc = new THREE.Raycaster(), o = new THREE.Vector3(), dir = new THREE.Vector3();
  // the camera sees the dog standing there: rays from its back and its head to where the camera sits (same offset as now)
  const seen = (x, z) => { const y = RULES.groundY(x, z), off = dir.copy(H.camera.position).sub(camCtl.state.focus), far = off.length(); off.normalize();
    const occluders = []; // [map7] Filter before raycasting so hidden zones and the skinned dog do not add work.
    H.scene.traverseVisible((m) => {
      if (m.isMesh && !m.isSkinnedMesh && m.name !== 'shadow-proxy' && !(m.material?.transparent && m.material.opacity < .6)) occluders.push(m);
    });
    for (const h of [1.0, 2.6]) {
      rc.set(o.set(x, y + h, z), off);
      rc.far = far - 2;
      if (rc.intersectObjects(occluders, false).length) return false;
    }
    return true;
  };
  MARKPOST = createMarkPost({ posts: markPosts, ok: (x, z) => isOpen(x, z) && ROAM.ok(x, z), dog, groundY: (x, z) => RULES.groundY(x, z), wetAt, clear: (x, z) => RULES.capsuleClear(x, z, 0, 0, BODY.r) > 0, seen }); } // [map7]
H.onStep((t, dt) => MARKPOST.update(dt));
// playing on the open beach (2026-12-10, user)
if (!GARDEN_ONLY && BODIES.sea) { BEACHPLAY = createBeachPlay({ onSand: ON_SAND, ok: (x, z) => isOpen(x, z) && ROAM.ok(x, z) && RULES.capsuleClear(x, z, 0, 0, BODY.r) > 0, dog, seaW: (x, z) => BODIES.sea.w(x, z), groundY: (x, z) => RULES.groundY(x, z) });
  H.onStep((t, dt) => BEACHPLAY.update(dt)); }
// settings (⚙): season, time, wind, weather, theme; breed and quality (top left pill)
if (DEV) { // [service]
  mountThemeUI({ store: STORE, themes: THEMES, thumb: (t) => `../world/thumbs/${t.id}.jpg`, times: TIMES, getTime: () => lighting.state.time, setTime: (id) => lighting.set(id),
    getWind: () => wind.enabled, setWind: (on) => { wind.enabled = on; }, seasons: SEASONS, getSeason: () => WORLD.season, setSeason,
    weathers: WEATHERS, levels: LEVELS, getWeather: () => ({ kind: weather.state.kind, level: weather.state.level }), setWeather: (k, lv) => weather.set(k, lv) });
  const devUI = mountDevUI({ breeds: BREEDS, dog: DOG_ID, quality: QUAL });
  for (const select of devUI.querySelectorAll('select')) select.style.maxWidth = '30cqw';
  mapHud.append(document.querySelector('.gt-ui'), devUI); // [mapux]
} // [service]
mapHud.append(document.querySelector('.ia')); // [service]
window.__garden = { season: { get id() { return WORLD.season; } }, lighting, weather }; // [service]
{ const k = Q.get('weather'), lv = Number(Q.get('level')) || 2; if (k === 'rain' || k === 'snow') weather.set(k, Math.min(3, Math.max(1, lv))); }
PAINT.ready = true;
let demoCalendar = false; // [settings]
const GENTLE_SEASON = gentleSeason({ setSeason, getSeason: () => WORLD.season, parent: mapHud }); // [ob3] while nobody looks
if (!DEV) followCalendar(({ season, time }) => { // [service]
  if (demoCalendar) return; // [settings]
  if (!seasonOverride && season !== WORLD.season) GENTLE_SEASON.want(season); // [ob3]
  if (!timeOverride && time !== lighting.state.time) lighting.set(time, { duration: TIME_BLEND }); // [ob3] ~2.5 min blend
});

// ---- rendering by area (perf-world.js): shadows only from pieces whose shadow can fall in view; while the dog and the
// box steps, the shadow map is redrawn every 2nd frame (the box moves in 2-unit steps); far flower shadows fade out
lampsOnlyWhenLit(H, pc.post);   // [phone]
shadowsInView(H, PHONE ? [12, 20] : undefined);   // [phone] far flower shadows end sooner
shadowEveryOther(H);
// Warm up only the first camera view. The real scene still supplies the lights and
// the renderer compiles newly visible materials normally as the garden opens.
if (GARDEN_ONLY && H.renderer.extensions.has('KHR_parallel_shader_compile')) {
  H.scene.updateMatrixWorld(true);
  H.camera.updateMatrixWorld(true);
  const projectionView = new THREE.Matrix4().multiplyMatrices(H.camera.projectionMatrix, H.camera.matrixWorldInverse);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(projectionView);
  const firstView = new THREE.Group();
  const visible = [];
  H.scene.traverseVisible((object) => {
    if (!object.layers.test(H.camera.layers) || !(object.isMesh || object.isLine || object.isPoints || object.isSprite)) return;
    if (!object.frustumCulled || (object.isSprite ? frustum.intersectsSprite(object) : frustum.intersectsObject(object))) visible.push(object);
  });
  dog.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && !visible.includes(o)) visible.push(o); });   // [lead 2026-12-15] the opening hides the dog until it pops out: compile its materials now (was a ~5 s stall at the pop)
  firstView.traverse = (visit) => visible.forEach(visit);
  const renderer = H.renderer;
  const post = pc.post;
  const previousTarget = renderer.getRenderTarget();
  const quad = post.quad;
  const previousMaterial = quad.material;
  const pending = [];
  try {
    renderer.setRenderTarget(post.rtScene);
    pending.push(renderer.compileAsync(firstView, H.camera, H.scene));
    const passes = post.view === 1 ? [[post.debug, null]] : [[post.dof, post.rtDof], [post.grade, null]];
    if (post.view !== 1 && post.o.halfAo && post.o.ao > 0) passes.unshift([post.aoMat, post.rtAo]);
    for (const [material, target] of passes) {
      quad.material = material;
      renderer.setRenderTarget(target);
      pending.push(renderer.compileAsync(post.quad, post.quadCam));
    }
  } finally {
    quad.material = previousMaterial;
    renderer.setRenderTarget(previousTarget);
  }
  await Promise.all(pending);
}
pc.step(1 / 60);
pc.resume();
window.__app = { ia, weather, life, LEAD, DOG_ID, setSeason, repaint, leadTo, ROAM, OUTING, PROPS, VIEWCTL, camCtl, MARKPOST, BEACHPLAY, PLAY }; // [mapux]
window.__dogReady = true;
if (DEV) window.__speed = mountSpeedTest(mapHud); // [service]
window.__ready = true;
const READY_AT = performance.now(); // [ob4]
if (INTRO) (window.__splash?.gone ?? Promise.resolve()).then(() => setTimeout(() => unlock('garden', [-1, -4]), 400));   // [ob5] the garden unfolds once the title screen is gone
// [progress] due phases unfold one zone at a time; ?demo=1 = the demo clock (app/progress.js)
const PROG = mountProgress({ unlock, busy: () => anims.length > 0 || !!window.__splash?.up || /* [ob5] */ (!soundReady() && performance.now() - READY_AT < 20000)   // [ob4] a due unfold waits (up to 20 s) for the first touch, so its sound is heard || !!PLAY.phase || (OPENING && OPENING.state.phase !== 'end')
  || document.documentElement.classList.contains('in-house') || !!HOME?.blocking(), zones: T.UNLOCK, gardenOnly: GARDEN_ONLY, active: !Q.has('unlock'), H, say: IAUI.say }); // [mapux]
const GENTLE_WX = createGentleWeather({ H, weather, lighting }); window.__gentle = { weather: GENTLE_WX, season: GENTLE_SEASON }; // [ob3]
// [settings] Open-Meteo clouds use the existing overcast lighting with no particles or wet ground.
const realWeather = createRealWeather({ enabled: readPreferences().realWeather,
  manual: DEV || Q.get('demo') === '1' || Q.has('weather'),
  located: setSunPlace,   // (2026-12-24) sunrise / sunset where the owner is
  apply({ kind, level }) {
    if (!window.__timelapse?.active) { GENTLE_WX.apply({ kind, level }, { instant: !GENTLE_WX.started }); GENTLE_WX.started = true; return; } // [ob3] fades in / out
    const falling = kind === 'cloudy' ? 'clear' : kind;
    if (weather.state.kind !== falling || weather.state.level !== level && falling !== 'clear') weather.set(falling, level);
    if (kind === 'cloudy') lighting.setWeather('rain', level === 1 ? .10 : .22);
    else if (kind === 'clear' && lighting.state.weather.kind !== 'clear') lighting.setWeather('clear', 0);
  } });
mountAppSettings({ parent: mapHud, themes: THEMES, store: STORE, quality: QUAL, breed: DOG_ID, realWeather, version: '2026.12 데모',
  updateProfile(profile) { ia.brain.setProfile(brainProfile(profile, DOG_ID)); IAUI.setProfile(profile); } }); // [settings] [ob4] lists of places / play
if (DEV || Q.get('demo') === '1') { // [settings]
  mountDemoEnvironment({ panel: document.querySelector('.pg-demo .pg-p'), parent: mapHud, seasons: SEASONS, times: TIMES, weather: WEATHERS,
    read: () => ({ season: WORLD.season, time: lighting.state.time, weather: weather.state.kind, level: weather.state.level || 2 }),
    change({ season, time, weather: kind, level }) {
      if (SEASONS.some((option) => option.id === season)) { demoCalendar = true; setSeason(season); }
      if (TIMES.some((option) => option.id === time)) { demoCalendar = true; lighting.set(time); }
      if (kind == null || WEATHERS.some((option) => option.id === kind)) {
        if (kind || level != null) weather.set(kind ?? weather.state.kind, Math.max(1, Math.min(3, Number(level) || weather.state.level || 2)));
      }
    } });
  window.__demoEnvironment = setDemoEnvironment;
}
for (const k of PLAN.pending) PROG.play(k);
window.__app.PROG = PROG;
// [home] home / outside (app/home-time.js schedule; app/home-door.js the walk in and the pop-out)
const HOME_BUSY_BEHAVIOURS = new Set(['notice', 'pet', 'praise', 'play', 'sleep', 'call', 'decline', 'outing', 'markPost', 'beachPlay']); // [map9]
HOME = mountHomeDoor({ H, Q, cottage, dog, an, pet, LEAD, walk, leadTo, stopWalk, drive: OPEN_DRIVE, setHeading: (h) => { heading = h; dog.rotation.y = h; },
  groundY: (x, z) => RULES.groundY(x, z), BODY, wagMax: WAG_LEVELS.length, camCtl, house, say: IAUI.say, demoPanel: document.querySelector('.pg-demo .pg-p'),
  free: () => !anims.length && !PLAY.phase && !LEAD.on && !ia.brain.asleep && !HOME_BUSY_BEHAVIOURS.has(ia.brain.name), // [map9]
  phase: () => unlocked.size, night: () => lighting.state.time === 'night', opening: () => !!OPENING && OPENING.state.phase !== 'end',
  pendingUnlock: () => PROG.queue.length > 0, unfolding: () => anims.length > 0 });   // [home]
window.__app.HOME = HOME;   // [home]
mountTimelapse({ PROG, busy: () => anims.length > 0, going: () => PLAY.phase === 'go' || PLAY.phase === 'runup', endPlay: () => { if (PLAY.phase) finishUnlockPlay(); }, weather, setSeason, getSeason: () => WORLD.season, lighting, H });   // [timelapse]
