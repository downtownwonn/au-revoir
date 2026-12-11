// AU REVOIR - WORLD MAP blockout, step 3: the garden pop-up unfold for unlocking + chunked ground print.
// One continuous world (no page turns, no dog reload). Every piece is grouped by zone x chunk; locked zones lie folded flat,
// dark, on a shaded print. Unlocking (and the garden's opening at start) plays the garden intro of popup-experiment:
// colour spreads over the ground from the dog, then the house, hills (sheet by sheet), bridge, trees, bushes, stones,
// props, reeds and each flower pop up on a spring, following the colour's front (unfold.js). The ground is printed per
// chunk at the garden's resolution near the dog (ground.js). Reads world/, dog-library/, water-library/ only.
// URL: ?unlock=all|1..7 ?intro=0 ?slow=4 ?season=spring|summer|autumn|winter ?x=&z= ?time= ?q= ?batch=0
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
import { mountDogUI } from '../world/dog-ui.js';
import { fixZeroNormals, bakeStatic } from '../world/perf/static-batch.js';
import { createShadowBox } from '../world/perf/shadow-box.js';
import { createQuality } from '../world/perf/quality.js';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadDog, loadBreeds, WAG_LEVELS } from '../dog-library/index.js';
import { createWeather, WEATHERS, LEVELS } from '../world/weather.js';
import { createSeasonLife } from '../world/season-life.js';
import { THEMES } from '../world/themes.js';
import { mountThemeUI } from '../world/settings-ui.js';
import { mountDevUI } from '../world/dev-ui.js';
import { createInteraction } from '../interaction/index.js';
import { mountInteractionUI } from './ia-ui.js';
import { loadLook, applyCustomLook } from './custom-look.js';
import { readSetup, phaseAt, waitForSetup } from './setup.js';
import { mountHouse } from './house/index.js';
import { waterBody, createWater, createWaterSystem } from '../water-library/index.js';
import * as T from './terrain.js';
import * as U from './unfold.js';
import { createChunkGround } from './ground.js';
import { dressGinkgo } from './ginkgo.js';
import { dressWillow, metasequoiaGeometry, setMetaSeason, createPlants, dressMyrtle, dressCherry, dressMaple, metaRipe } from './trees.js';
import { decorKit } from './decor.js';
import { chunked, cullable, splitMesh, shadowsInView, shadowEveryOther } from './perf-world.js';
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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

await waitForSetup();
const Q = new URLSearchParams(location.search);
const setup = readSetup();
const STORE = createThemeStore({ key: 'aurevoir.gardenTheme.v1', apply: () => { if (typeof repaint === 'function' && PAINT.ready) repaint(); } }), PAINT = { ready: false };
const SEASON0 = ['spring', 'summer', 'autumn', 'winter'].includes(new URLSearchParams(location.search).get('season')) ? new URLSearchParams(location.search).get('season') : 'spring';
STORE.setLayer('season', SEASON_LAYER[SEASON0]);
const C = { ...STORE.effective() };   // one palette object: a season change assigns into it (the print reads it)
const H = createHarness({ ground: C.ground, stock: STOCK, view: VIEW, light: LIGHT, lens: LENS, play: false, focus: FOCUS, bounds: T.BOUNDS, testView: { dist: 30, target: [0, 1.5, -2] } });
const mix = (a, b, t) => P2.mix(a, b, t);
const SEASON = ['spring', 'summer', 'autumn', 'winter'].includes(Q.get('season')) ? Q.get('season') : 'spring';
const unlocked = new Set(T.UNLOCK.slice(0, Q.get('unlock') === 'all' ? T.UNLOCK.length : Math.max(1, Math.min(T.UNLOCK.length, Q.has('unlock') ? Number(Q.get('unlock')) || 1 : phaseAt(setup)))));
const INTRO = Q.get('intro') !== '0' && !Q.has('x');
const lit = new Set([...unlocked].filter((z) => !(INTRO && z === 'garden')));   // what the print shows lit (the garden opens with the intro)
const behindGinkgo = (x, z) => { const [gx, gz] = T.PLACES.ginkgo, d = Math.hypot(x - gx, z - gz), a = Math.atan2(z - gz, x - gx) + Math.PI * 2; return d < 30 && d > 6 && a > Math.PI * 1.08 + 0.62 && a < Math.PI * 1.95 - 0.62; };   // the path behind the ginkgo is drawn but not walked (the gaps at its sides stay open)
const isOpen = (x, z) => unlocked.has(T.zoneAt(x, z)) && !behindGinkgo(x, z);

// ---- water bodies ---------------------------------------------------------------------------------------------------
const BOARD = [[-42.5, -1.6, 3.6], [-50.2, -0.3, 3.6], [-57.5, 2.3, 7.8], [-65, 4.6, 3.6], [-72.5, 4.4, 3.6], [-80, 2.6, 3.6], [-87, 3.6, 3.6], [-93.5, 3.4, 0]], BOAT = [[-53.8, 4.2]], DECK_TOP = 0.3;   // the lake boardwalk (2026-11-30)
const BODIES = Object.fromEntries(Object.entries(T.WATERS).map(([k, v]) => [k, waterBody(v.shape)]));
// all the water is ONE body (official water module union): smooth joins where the river meets the lake, the outflow the sea
const UNION = waterBody({ kind: 'union', k: 2.5, parts: Object.values(T.WATERS).map((v) => ({ shape: v.shape, preset: v.preset, params: v.params })) });
const wetAt = (x, z) => UNION.w(x, z);
T.initMarsh(wetAt);

// ---- the print of one chunk (world coordinates; random marks seeded per world, so sheets meet without a seam) ------------
const drawChunk = ({ g, ppu, X, Z, bandOf, rect }) => {
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); };
  g.fillStyle = C.lawn; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  poly(T.ZONES.lawn, mix(C.lawn, C.meadow, 0.5)); poly(T.ZONES.forest, mix(C.lawn2, C.sageDk, 0.25)); poly(T.ZONES.birch, mix(C.lawn, C.butter, 0.18));
  poly(T.ZONES.flowers, mix(C.lawn, '#d3ea9c', 0.55));   // the flower field: a livelier spring green than the lawn
  poly(T.ZONES.picnic, mix(C.lawn, '#ffffff', 0.25));
  poly(GL.GARDEN.lawn, C.lawn); poly(GL.MEADOW_POLY, C.meadow);
  poly(BODIES.sea.contour(-13), C.path);
  { g.save(); g.filter = `blur(${Math.round(ppu * 0.5)}px)`; poly(T.ZONES.marsh, mix(C.lawn2, C.woodDk, 0.3)); g.restore(); }   // the whole marsh on damp ground (a soft edge), over the beach band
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
  // locked zones in shade: an opaque mask (2 units past the sheet, for the soft edge) laid over once at 42 %
  const M = 3, m = document.createElement('canvas'); m.width = m.height = Math.ceil((rect.x1 - rect.x0 + 2 * M) * ppu); const mg = m.getContext('2d'); mg.fillStyle = '#1d1a24'; let any = false;
  for (let z = rect.z0 - M; z < rect.z1 + M; z += 1) for (let x = rect.x0 - M; x < rect.x1 + M; x += 1) if (!lit.has(T.zoneAt(x + 0.5, z + 0.5))) { any = true; mg.fillRect(Math.floor((x - rect.x0 + M) * ppu), Math.floor((z - rect.z0 + M) * ppu), Math.ceil(ppu) + 1, Math.ceil(ppu) + 1); }
  if (any) { g.save(); g.globalAlpha = 0.84; g.filter = `blur(${Math.round(ppu * 1.1)}px)`; g.drawImage(m, -M * ppu, -M * ppu); g.restore(); }
};
H.setHero(H.popup(null, null, { node: new THREE.Group(), height: 0.1, x: 0, z: 20 }));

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
T.TERRAIN.forEach(([, , , , n], i) => { for (let k = 0; k < n; k++) SHEET.set(K.terrainSheet(T.contour(i, k), K.mix(C.lawn2, C.mint, k / Math.max(1, n) * 0.7), k * T.STEP, T.STEP), { i, k }); });
// the terraces are stacked sheets: each lower sheet gets a hole under the sheet above it (0.8 of it kept under the upper
// edge), so the hidden part is no longer shaded again and again (2026-12-01; the visible surface is the same; ?holes=0 off)
if (Q.get('holes') !== '0') { const byIK = new Map(); for (const [m, { i, k }] of SHEET) byIK.set(i + ':' + k, m);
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
for (const [x, z, s] of GL.GARDEN.bushes) K.bush(x, z, { scale: s * 1.1, yaw: rnd() * 6.28 });
for (const [x, z, kind] of GL.GARDEN.beds) { K.flowers(kind, x, z, { yaw: rnd() * 6.28 }); K.flowers(kind === 'daisy' ? 'cosmos' : 'daisy', x + 1.4, z + 0.8, { scale: 0.85, yaw: rnd() * 6.28 }); }
for (const [x, z, yaw] of GL.GARDEN.fence) K.fence(x, z, yaw);
K.mailbox(...GL.GARDEN.mailbox); K.birdhouse(...GL.GARDEN.birdhouse);
for (const [x, z] of GL.GARDEN.lanterns) K.lantern(x, z);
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
for (const [x, z, id, span] of T.BRIDGES) { const n = BODIES[id].near(x, z), [nx, nz] = BODIES[id].normalAt(n.i); K.stoneBridge(x, z, Math.atan2(nx, nz), span); DECKS.push([x, z, Math.atan2(nx, nz), span]); }
const WALK_SEGS = T.WALKS.flatMap((pts) => pts.slice(1).map((b, i) => [pts[i], b]));
const segD = (x, z, [[ax, az], [bx, bz]]) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
const wr = P2.rng(5), onWalk = (x, z, m) => WALK_SEGS.some((sg) => segD(x, z, sg) < m + 1.4);
const clearOf = (x, z, m) => wetAt(x, z) < -m && !onWalk(x, z, m);
const hy = (x, z) => T.heightAt(x, z);
const scatter = (n, inside, m, fn, tries = n * 60) => { for (let k = 0, c = 0; k < tries && c < n; k++) { const p = inside(), r = Math.max(0.4, m * 0.7); if (!p || !clearOf(p[0], p[1], m) || !free(p[0], p[1], r)) continue; c++; fn(p[0], p[1]); take(p[0], p[1], r); } };
const inZone = (poly) => () => { const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]); const x = Math.min(...xs) + wr() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + wr() * (Math.max(...zs) - Math.min(...zs)); return inPoly(poly, x, z) && T.zoneAt(x, z) !== 'garden' ? [x, z] : null; };
const around = (cx, cz, r0, r1) => () => { const a = wr() * 6.28, r = r0 + wr() * (r1 - r0); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
const KINDS4 = ['daisy', 'cosmos', 'lavender', 'tulip'];
// heights by kind (2026-11-30): white lowest, then pink, then purple; a little apart within a kind, sizes vary
const HEIGHT = { daisy: 0.66, cosmos: 0.86, tulip: 0.9, lavender: 1.14 };
const flowerAt = (kind, x, z, base = 1) => { const s = base * (0.85 + wr() * 0.3), g = K.flowers(kind, x, z, { scale: s, yaw: wr() * 6.28 }); if (g) g.scale.y = s * HEIGHT[kind] * (0.9 + wr() * 0.2); return g; };
const LAMPS = [...GL.GARDEN.lanterns, [GL.BENCH.x + 2.1, GL.BENCH.z + 0.2]];
{ const kl = K.lantern; K.lantern = (x, z, ...a) => (nearBoardEnds(x, z) || LAMPS.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 16) ? null : (LAMPS.push([x, z]), kl(x, z, ...a))); }   // one lamp lights its spot: none closer than 16
// nothing on top of anything (2026-11-29): every piece keeps a round spot; a piece that would overlap one is left out
// (the important ones are placed first); a bench never stands on a path (it is moved beside it)
const SPOTS = [], free = (x, z, r) => SPOTS.every(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) >= sr + r), take = (x, z, r) => { SPOTS.push([x, z, r]); };
{ let cz = 30; while (BODIES.sea.w(36, cz) < -6.5 && cz < 50) cz += 0.5; take(36, cz - 3.5, 9.5); }   // the campsite (built later)
for (const o of H.scene.children) if (!BUILT0.has(o) && o.userData.kind && o.userData.kind !== 'terrain') take(o.position.x, o.position.z, { tree: 1.6, house: 5, bridge: 4 }[o.userData.kind] ?? 0.9);   // the garden
{ const FOOT = { flowers: (o) => 0.8 * (o?.scale ?? 1), bush: (o) => 1.4 * (o?.scale ?? 1), bench: () => 1.4, lantern: () => 0.55, stone: (o) => 0.8 * (o?.scale ?? 1), reeds: () => 0.45, tree: (o) => 1.5 * (o?.scale ?? 1) };
  for (const [fn, rf] of Object.entries(FOOT)) { const f = K[fn], lead = fn === 'flowers'; K[fn] = (...args) => { const pre = lead ? [args.shift()] : [], [x, z, ...a] = args; let px = x, pz = z;   // flowers(kind, x, z, o)
    if (fn === 'bench' && onWalk(px, pz, 0.7)) { let ok = false; for (let d = 2; d <= 5 && !ok; d += 0.5) for (let k = 0; k < 8 && !ok; k++) { const qx = x + Math.cos(k * 0.785) * d, qz = z + Math.sin(k * 0.785) * d; if (!onWalk(qx, qz, 0.7) && wetAt(qx, qz) < -1.2 && free(qx, qz, 1.4)) { px = qx; pz = qz; ok = true; } } }
    const r = rf(a.find((v) => v && typeof v === 'object')); if (!free(px, pz, r)) return null; const g = f(...pre, px, pz, ...a); if (g) take(px, pz, r); return g; }; } }
const prop = (x, z, kind = 'prop', y = null) => { const g = new THREE.Group(); g.position.set(x, y ?? hy(x, z), z); g.userData.kind = kind; H.scene.add(g); return g; };
const pm = (geo, col, o = {}) => { const m = new THREE.Mesh(geo, paperMaterial(typeof col === 'string' ? { color: col, ...o } : { map: col, ...o })); m.castShadow = m.receiveShadow = true; return m; };
// a solid spot for the world rules (an invisible stand-in, never drawn): the dog walks round poles, posts, tables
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
const FLAMES = [];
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
    for (const [lx, lz] of [[-0.26, -0.22], [0.26, -0.22], [-0.26, 0.22], [0.26, 0.22]]) put(ch, pm(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4), C.woodDk), lx, 0.2, lz); solidAt(cx + dx * S2, cz + dz * S2, 0.4 * S2); }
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
    put(g, pm(new THREE.BoxGeometry(w, 0.16, Lx), plank), 0, DECK_TOP - 0.08, 0);
    for (let u = -Lx / 2 + 0.5; u <= Lx / 2 - 0.3; u += 2.2) for (const sd of [-1, 1]) { put(g, pm(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 6), C.woodDk), sd * (w / 2 - 0.15), -0.35, u); put(g, pm(new THREE.BoxGeometry(0.1, 0.55, 0.1), C.wood), sd * (w / 2 - 0.12), DECK_TOP + 0.27, u); }
    for (const sd of [-1, 1]) put(g, pm(new THREE.BoxGeometry(0.09, 0.07, Lx - 0.2), C.wood), sd * (w / 2 - 0.12), DECK_TOP + 0.56, 0);
    RULES.register('stoneBridge', g); DECKS.push([cx, cz, yaw, Lx, true]);
    if (w > 4) {   // the resting deck: two benches facing the water, a planter of hydrangeas, a lantern
      for (const sd of [-1, 1]) { const b = new THREE.Group(); b.position.set(sd * (w / 2 - 0.9), DECK_TOP, 0); b.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(b);
        put(b, pm(new THREE.BoxGeometry(2.4, 0.1, 0.6), C.wood), 0, 0.5, 0); put(b, pm(new THREE.BoxGeometry(2.4, 0.5, 0.08), C.wood), 0, 0.85, -0.28);
        for (const lx of [-1, 1]) put(b, pm(new THREE.BoxGeometry(0.1, 0.5, 0.5), C.woodDk), lx, 0.25, 0);
        const bx2 = cx + Math.cos(yaw) * sd * (w / 2 - 0.9), bz2 = cz - Math.sin(yaw) * sd * (w / 2 - 0.9); solidAt(bx2 + Math.sin(yaw) * 0.6, bz2 + Math.cos(yaw) * 0.6, 0.5); solidAt(bx2 - Math.sin(yaw) * 0.6, bz2 - Math.cos(yaw) * 0.6, 0.5); }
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
{ const [x, z] = T.PLACES.picnic, g = prop(x, z); put(g, pm(new THREE.BoxGeometry(4.2, 0.04, 3.2), stripes(C.rose, C.ivory, 8, true)), -1, 0.02, 0);
  cushion(g, -2.4, 0.9, C.butter); cushion(g, 0.4, -0.9, C.lav); basket(g, -2.6, -0.9);
  put(g, pm(new THREE.BoxGeometry(1.6, 0.08, 1.0), C.wood), -0.9, 0.36, 0.1); solidAt(x - 0.9, z + 0.1, 0.7); for (const [a, b] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) put(g, pm(new THREE.BoxGeometry(0.08, 0.34, 0.08), C.woodDk), -0.9 + a, 0.17, 0.1 + b);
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
const PIECES = H.scene.children.filter((o) => !BUILT0.has(o));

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
  const out = build(g); take(p[0], p[1], r); if (solid) solidAt(p[0], p[1], solid); return out ?? g; };
const treeAt = (x, z, kind, sc = 1, R = 6) => { const p = spotNear(x, z, 2.3 * sc, R); if (!p) return null; const n = CHERRIES.length + MAPLES.length + 1, g = K.tree(p[0], p[1], { scale: 1, variant: 0, seed: 600 + n }); if (!g) return null;
  const api = kind === 'cherry' ? dressCherry(g, C, { season: SEASON, seed: n }) : dressMaple(g, C, { season: SEASON, seed: n, hue: Math.floor(wr() * 4) });
  (kind === 'cherry' ? CHERRIES : MAPLES).push(api); g.userData.broadleaf = true; g.scale.setScalar(sc * (0.9 + wr() * 0.2)); g.rotation.y = wr() * 6.28; take(p[0], p[1], 2.3 * sc); return g; };
const clump = (x, z, n, kinds, R = 1.6, s0 = 1) => { let c = 0; for (let k = 0; k < n * 6 && c < n; k++) { const a = wr() * 6.28, d = Math.sqrt(wr()) * R; if (!nearBoard(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.5) && !nearBoardEnds(x + Math.cos(a) * d, z + Math.sin(a) * d) && plantAt(kinds[Math.floor(wr() * kinds.length)], x + Math.cos(a) * d, z + Math.sin(a) * d, s0 * (0.85 + wr() * 0.35), { r: 0.45 })) c++; } };
// along a walk: every `every` units, either side
const alongWalk = (pts, every, fn, test = () => true) => { let acc = 0; for (let i = 1; i < pts.length - 1; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc < every) continue; acc = 0;
  const [x, z] = pts[i], tx = pts[i + 1][0] - pts[i - 1][0], tz = pts[i + 1][1] - pts[i - 1][1], l = Math.hypot(tx, tz) || 1; if (!test(x, z)) continue; fn(x, z, -tz / l, tx / l); } };
// cherries: a blossom walk from the garden down to the lake, a ring round the picnic, a few by the flower field
alongWalk(T.WALKS[2], 7.5, (x, z, nx, nz) => { for (const sd of [1, -1]) if (wr() < 0.8) treeAt(x + nx * 4.2 * sd, z + nz * 4.2 * sd, 'cherry', 1.05, 1.5); }, (x, z) => x < -4 && x > -62 && T.zoneAt(x, z) !== 'garden');
{ const [px, pz] = T.PLACES.picnic; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.5; treeAt(px + Math.cos(a) * 10, pz + Math.sin(a) * 8, 'cherry', 1.15, 3); } }
for (const [x, z] of [[16, -40], [62, -30], [30, -60]]) treeAt(x, z, 'cherry', 1.1, 5);
// maples: round the hill's gazebo and lookout, the forest pond, among the birches, at the forest's edges, two on the lawn
{ const [gx, gz] = T.PLACES.gazebo, [lx, lz] = T.PLACES.lookout; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.8; treeAt(gx + Math.cos(a) * 9, gz + Math.sin(a) * 9, 'maple', 1.1, 4); } treeAt(lx - 8, lz + 6, 'maple', 1.0, 4); treeAt(lx + 2, lz + 10, 'maple', 1.15, 4); }
for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.4; treeAt(-68 + Math.cos(a) * 14, -38.4 + Math.sin(a) * 10, 'maple', 1.1, 4); }
for (let i = 0; i < 4; i++) { const p = inZone(T.ZONES.birch)(); if (p) treeAt(p[0], p[1], 'maple', 1.0, 4); else i--; }
for (const [x, z] of [[-8, -42], [-30, -30], [-58, -26], [0, -62]]) treeAt(x, z, 'maple', 1.15, 5);
for (const [x, z] of [[44, 4], [88, -4]]) treeAt(x, z, 'maple', 1.2, 5);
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
{ const g = deco(42, 26, 0.8, (g) => DK.birdbath(g), { R: 8, solid: 0.45 }); if (g) clump(g.position.x, g.position.z, 4, ['hydrangea', 'hydrangeaP'], 2.4, 1.4); }
{ const seat = deco(86, 22, 1.8, (g) => DK.swing(g), { R: 10, solid: 0, live: true }); if (seat) { SWINGS.push(seat); const g = seat.parent; for (const sx of [-1.1, 1.1]) for (const sz of [-1, 1]) solidAt(g.position.x + Math.cos(g.rotation.y) * sx + Math.sin(g.rotation.y) * sz * 0.9, g.position.z - Math.sin(g.rotation.y) * sx + Math.cos(g.rotation.y) * sz * 0.9, 0.2); } }
{ const [px, pz] = T.PLACES.picnic; deco(px + 7, pz + 5, 1.6, (g) => DK.picnicTable(g), { R: 6, solid: 1.1 }); }
// the flower field: beehives at its far edge, a wheelbarrow of flowers by the trail, planters with lavender
{ let wb = null; for (let k = 0; k < 40 && !wb; k++) { const x = 31 + (k % 8) * 0.8, z = -40 - Math.floor(k / 8) * 0.9; if (onWalk(x, z, 0.3) || wetAt(x, z) > -1.5) continue;
    const g = prop(x, z); g.rotation.y = 2.6; DK.wheelbarrow(g); g.scale.setScalar(1.25); solidAt(x, z, 0.9); take(x, z, 1.3); wb = g;
    for (const o of [...H.scene.children]) if (o.userData.kind === 'flowers' && Math.hypot(o.position.x - x, o.position.z - z) < 1.9) H.scene.remove(o); } window.__wheelbarrow = wb ? [wb.position.x, wb.position.z] : null; }
{ const t = CHERRIES.concat(MAPLES).length ? null : null; let best = null, bd = 1e9; H.scene.traverse((o) => { if (o.userData.kind === 'tree' && o.userData.broadleaf) { const d = Math.hypot(o.position.x - 40, o.position.z + 45); if (d < bd) { bd = d; best = o; } } });
  if (best) { const ry = best.rotation.y, lx = Math.sin(-ry), lz = Math.cos(-ry), stub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.0, 6), paperMaterial({ color: P2.mix(C.woodDk, '#7a6a72', 0.4) }));
    stub.position.set(lx * 1.0, 2.75, lz * 1.0); stub.lookAt(new THREE.Vector3(lx * 2, 2.95, lz * 2).applyMatrix4(best.matrixWorld)); stub.rotateX(Math.PI / 2); best.add(stub);
    const h = new THREE.Group(); h.position.set(lx * 1.85, 2.92, lz * 1.85); h.scale.setScalar(1.5); best.add(h); DK.hive(h); window.__hive = [best.position.x + Math.sin(ry) * 0 + lx, best.position.z + lz * 2]; } }
// the hill: a picnic table by the gazebo, kites in the wind
{ const [gx, gz] = T.PLACES.gazebo; deco(gx - 9, gz + 7, 1.6, (g) => DK.picnicTable(g), { R: 6, solid: 1.1 }); }
// the forest: a woodpile by the path, a well-stocked bench corner
deco(-46, -48, 1.6, (g) => DK.woodpile(g), { R: 8, solid: 1.3 });
deco(-90, -60, 1.6, (g) => DK.woodpile(g), { R: 8, solid: 1.3 });
// the beach: loungers under parasols, a sandcastle, starfish and shells on the sand; the lighthouse's harbour corner
const SHELLS = [];
{ const sandAt = (x, w0 = -7) => { let z = 20; while (BODIES.sea.w(x, z) < w0 && z < 90) z += 0.25; return z; };
  for (const [x, col] of [[4, C.rose], [9, C.lav], [58, C.butter], [63, C.mint ?? C.sageLt]]) { const z = sandAt(x, -8); if (T.zoneAt(x, z) !== 'coast' || inPoly(T.ZONES.marsh, x, z)) continue; deco(x, z, 1.2, (g) => DK.lounger(g, col), { sand: true, solid: 0.6, yaw: Math.PI + (wr() - 0.5) * 0.3 }); }
  for (const [x, col] of [[6.5, C.rose], [60.5, C.butter]]) { const z = sandAt(x, -10); if (free(x, z, 0.6)) { parasol(x, z, col, hy(x, z)); take(x, z, 0.6); } }
  { const x = 24, z = sandAt(x, -5); deco(x, z, 1.3, (g) => DK.sandcastle(g), { sand: true, solid: 0.9 }); }
  for (let k = 0, c = 0; k < 3000 && c < 34; k++) { const x = T.BOUNDS.x0 + wr() * (T.BOUNDS.x1 - T.BOUNDS.x0), z = 15 + wr() * 70, w = BODIES.sea.w(x, z); if (w < -9 || w > -1.5 || T.zoneAt(x, z) !== 'coast' || inPoly(T.ZONES.marsh, x, z) || !free(x, z, 0.3) || SHELLS.some(([a, b]) => Math.hypot(a - x, b - z) < 6)) continue; SHELLS.push([x, z]);
    const g = prop(x, z); g.rotation.y = wr() * 6.28; if (wr() < 0.4) DK.starfish(g, [C.peach, C.rose, C.butter][Math.floor(wr() * 3)]); else DK.shell(g, [C.ivory, C.blush, C.peach][Math.floor(wr() * 3)]); g.scale.setScalar(1.2 + wr() * 0.6); c++; } }
{ const [lx, lz] = T.PLACES.lighthouse; deco(lx - 6, lz - 5, 1.8, (g) => DK.harbour(g), { R: 6, solid: 1.2 }); }
const animDecor = (t) => { for (const s of SWINGS) s.rotation.x = Math.sin(t * 1.5) * 0.14 * (wind.enabled ? 1 : 0.3);
  for (const K2 of KITES) { const w = wind.enabled ? 1 : 0.4, kx = 7 + Math.sin(t * 0.3 + K2.ph) * 1.5 * w, ky = K2.H + Math.sin(t * 0.7 + K2.ph) * 0.8 * w, kz = -3 + Math.cos(t * 0.4 + K2.ph) * 1.2 * w;
    K2.k.position.set(kx, ky, kz); K2.k.rotation.set(0.4, -0.6, Math.sin(t * 1.3 + K2.ph) * 0.25 * w);
    K2.tail.forEach((b, i) => { b.position.set(Math.sin(t * 3 + i * 0.8) * 0.15 * (i + 1) * w * 0.4, -1.0 - i * 0.32, 0.02); b.rotation.z = Math.sin(t * 3 + i) * 0.5; });
    const a = K2.str.geometry.attributes.position; a.setXYZ(0, 0, 0.5, 0); a.setXYZ(1, kx, ky - 0.85, kz); a.needsUpdate = true; } };
const REED_U = { uTime: { value: 0 }, uDog: { value: new THREE.Vector3(1e4, 0, 1e4) }, uWind: { value: 1 } }, REEDBEDS = [];
for (const p of NEEDLES) ((PLANTBAG.needles ||= {})[T.zoneAt(p[0], p[2])] ||= []).push(p);
for (const [kind, bag] of Object.entries(PLANTBAG)) for (const [zone, list] of chunked(bag, 0, 2)) {
  const rb = createPlants(kind, C, list, { season: SEASON, U: REED_U, shadows: !['reed', 'silver', 'needles', 'lilypad', 'foxtail', 'clover', 'dandelion'].includes(kind) }); REEDBEDS.push(rb);
  if (Q.get('q') === 'low' && (kind === 'reed' || kind === 'silver')) for (const m of rb.meshes) m.count = Math.floor(list.length * 0.55);   // the low tier: fewer
  for (const m of rb.meshes) { H.scene.add(m); INST.push({ mesh: m, zone, list: list.map(([x, y, z, s]) => [x, z, s, s, y]) }); } }
window.__plants = Object.fromEntries(Object.entries(PLANTBAG).map(([k, b]) => [k, Object.values(b).reduce((a, l) => a + l.length, 0)]));
const o3 = new THREE.Object3D();
const setInst = (I, uOf) => { I.mesh.boundingSphere = null; I.list.forEach(([x, z, s, sy, y], i) => { const u = uOf(i); o3.position.set(x, y ?? hy(x, z), z); o3.rotation.set(u == null ? 0 : (1 - U.spring(u / U.DUR.tree)) * Math.PI / 2 * U.FOLD_DIR, x, 0, 'XYZ'); o3.scale.set(s, sy, s); o3.updateMatrix(); I.mesh.setMatrixAt(i, o3.matrix); }); I.mesh.instanceMatrix.needsUpdate = true; };

// ---- water (official module) and the chunked ground ---------------------------------------------------------------------
const qInit = ['high', 'medium', 'low', 'auto'].includes(Q.get('q')) ? Q.get('q') : 'auto';   // auto: starts at High, steps down only where the device needs it
const WS = createWaterSystem({ quality: qInit });
const WATER = { all: createWater(H, UNION, { system: WS, palette: C, style: 'carved', preset: 'lake', cell: 0.5 }) };
splitMesh(WATER.all.surface); if (WATER.all.bed) splitMesh(WATER.all.bed);
// the marsh floor under the cut print: damp ground following the sunk height (darker where deeper)
{ const MB = T.MARSH_BOX(), c = 0.5, nx = Math.round((MB.x1 - MB.x0) / c), nz = Math.round((MB.z1 - MB.z0) / c), pos = [], col = [], idx = [], map = new Map(), cc = new THREE.Color(), dry = new THREE.Color(mix(C.lawn2, C.woodDk, 0.38)), damp = new THREE.Color(mix(C.woodDk, C.stoneDk, 0.45)), wetc = new THREE.Color(mix('#b8c4c8', C.stoneDk, 0.25)), rb = P2.rng(4);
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
const GROUND = createChunkGround(H, { draw: drawChunk, cut: cutChunk, size: T.CHUNK, ppu: 22, bounds: T.BOUNDS, waters: Object.values(WATER), ground: C.ground });

// ---- start, rules, then group every piece by zone x chunk ------------------------------------------------------------------
H.start(); const pc = window.__papercraft; pc.step(4);
RULES.build();   // measured on the built (open) pieces: folding never changes the rules
ANCH.build();
const ECO_EXTRA = { flowers: {}, tips: {}, beach: [], sea: [], perches: {} };
{ const [gx, gz] = T.PLACES.ginkgo, gy = hy(gx, gz); ECO_EXTRA.perches.forest = GINKGO.perches.sort(() => wr() - 0.5).slice(0, 36).map(([x, y, z]) => [gx + x, gy + y, gz + z]);
  ECO_EXTRA.noPerch = (p) => Math.hypot(p[0] - gx, p[2] - gz) < GINKGO.spread + 1 || WILLOWS.some((w) => Math.hypot(p[0] - w.x, p[2] - w.z) < 6 * w.sc); }
for (const [kind, bag] of Object.entries(PLANTBAG)) for (const [zone, list] of Object.entries(bag)) for (const [x, y, z, s] of list) {
  if (kind === 'iris') (ECO_EXTRA.flowers[zone] ||= []).push([x, y + 1.1 * s, z]); if (kind === 'cattail' || kind === 'iris') (ECO_EXTRA.tips[zone] ||= []).push([x, y + (kind === 'cattail' ? 2.1 : 1.1) * s, z]); }
for (let k = 0; k < 4000 && ECO_EXTRA.beach.length < 24; k++) { const x = -90 + wr() * 170, z = 28 + wr() * 22, w = BODIES.sea.w(x, z); if (w > -10 && w < -2.5 && T.zoneAt(x, z) === 'coast' && free(x, z, 1.5)) ECO_EXTRA.beach.push([x, z]); }
for (let x = -80; x <= 70; x += 30) { let z = 40; while (BODIES.sea.w(x, z) < 6 && z < 80) z += 1; ECO_EXTRA.sea.push([x, z, 9 + wr() * 5]); }
const ECO_MAPS = worldEcoMaps({ GL, heightAt: T.heightAt, A: ANCH, zoneAt: T.zoneAt, wetAt, walks: T.WALKS, bounds: T.BOUNDS, zones: T.UNLOCK.filter((z) => z !== 'garden'), extra: ECO_EXTRA });
window.__ecoCounts = Object.fromEntries(Object.entries(ECO_MAPS).map(([z, m]) => [z, m.counts]));
window.__zeroNormalsFixed = fixZeroNormals(H.scene);
const GROUPS = new Map(), ROOTS = {}, bx = new THREE.Box3(), cv = new THREE.Vector3();
for (const z of T.UNLOCK) { ROOTS[z] = new THREE.Group(); ROOTS[z].name = 'zone:' + z; H.scene.add(ROOTS[z]); }
for (const o of PIECES) {
  bx.setFromObject(o); bx.getCenter(cv); const x = o.userData.kind === 'terrain' ? cv.x : o.position.x, z = o.userData.kind === 'terrain' ? cv.z : o.position.z;
  const info = SHEET.get(o), zone = info && info.i < T.GARDEN_TERRAIN ? 'garden' : T.zoneAt(x, z), key = `${zone}|${T.chunkOf(x, z)}`;
  if (!GROUPS.has(key)) { const g = new THREE.Group(); g.userData = { zone, cx: (Math.floor(x / T.CHUNK) + 0.5) * T.CHUNK, cz: (Math.floor(z / T.CHUNK) + 0.5) * T.CHUNK, pieces: [] }; ROOTS[zone].add(g); GROUPS.set(key, g); }
  const g = GROUPS.get(key); g.add(o); g.userData.pieces.push(U.pieceOf(o, x, z, o.userData.kind ?? 'prop'));
}

// ---- locked look: every piece folded flat (hills and stones under the page), dark; the print in shade --------------------
const DIM = new Map();   // zone -> Map(original material -> dark clone)
const darkOf = (zone, m) => { let Z = DIM.get(zone); if (!Z) DIM.set(zone, (Z = new Map())); let d = Z.get(m);
  if (!d) { d = m.clone(); d.onBeforeCompile = m.onBeforeCompile; if (m.customProgramCacheKey) d.customProgramCacheKey = m.customProgramCacheKey.bind(m); d.userData.orig = m; d.color.lerp(new THREE.Color('#2b2733'), 0.5).multiplyScalar(0.2); if (d.emissive) d.emissiveIntensity = 0; Z.set(m, d); }
  return d; };
const swap = (root, f) => root.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); });
const toDark = (zone) => (m) => darkOf(zone, m), toBright = (m) => m.userData.orig ?? m;
const zonePieces = (zone) => [...GROUPS.values()].filter((g) => g.userData.zone === zone).flatMap((g) => g.userData.pieces);
function lock(zone) { for (const p of zonePieces(zone)) { U.pose(p, -1); swap(p.o, toDark(zone)); } for (const I of INST.filter((I) => I.zone === zone)) { setInst(I, () => -1); I.mesh.material = darkOf(zone, I.mesh.material); } }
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
H.onStep(() => { for (const b of BAKES) b.update?.(); });
const setShadowBox = createShadowBox(H, LIGHT); H.shadowOffset = new THREE.Vector3(0, 0, -11);
const QUAL = createQuality({ post: pc.post, setShadowBox, nativeDPR: window.devicePixelRatio, initial: qInit === 'auto' ? 'high' : qInit, shadowHalf: 24 });
// auto starts measuring only once loading and the opening unfold are over (their hitches are not the device's pace)
if (qInit === 'auto') { let calmFor = 0; const off = H.onStep((t, dt) => { if (calmFor < 0) return; let busy; try { busy = anims.length > 0; } catch { return; }   // (before the dog has loaded)
  calmFor = busy ? 0 : calmFor + dt; if (calmFor > 4) { calmFor = -1; QUAL.set('auto'); } }); }   // the box covers the ground in view at the widest zoom (measured), same softness

// ---- the dog, the camera, the light -----------------------------------------------------------------------------------------
const BREEDS = await loadBreeds(), requestedDog = Q.get('dog') || setup?.breed;
const DOG_ID = BREEDS.some((b) => b.id === requestedDog) ? requestedDog : 'milk';
const pet = await applyCustomLook(await loadDog(DOG_ID, { env: new THREE.PMREMGenerator(H.renderer).fromScene(new RoomEnvironment(), 0.04).texture, seed: 5 }), loadLook(DOG_ID));
const src = pet.skinned, bb = src.geometry.boundingBox, kk = pet.worldScale, BODY = dogBody((bb.max.z - bb.min.z) * kk, (bb.max.x - bb.min.x) * kk), dog = pet.root, an = pet.animator;
const [sx, sz] = [Number(Q.get('x') ?? T.PLACES.start[0]), Number(Q.get('z') ?? T.PLACES.start[1])];
dog.rotation.y = 0.45; dog.position.set(sx, RULES.groundY(sx, sz), sz); H.scene.add(dog);
for (let i = 0; i < 40; i++) GROUND.update(sx, sz, 99);   // the sheets round the start, before the first frame
pc.step(1 / 60);
const camCtl = createDogCamera(H, dog);
const PRINTS = (() => { const parts = [new THREE.CircleGeometry(0.058, 12)]; parts[0].scale(1.1, 1, 1); for (const [x, y] of [[-0.075, 0.075], [-0.027, 0.112], [0.027, 0.112], [0.075, 0.075]]) parts.push(new THREE.CircleGeometry(0.034, 8).translate(x, y, 0));
  const g = mergeGeometries(parts); g.rotateX(-Math.PI / 2); const N = 140, m = new THREE.InstancedMesh(g, paperMaterial({ color: '#ffffff' }), N); m.frustumCulled = false; m.receiveShadow = true;
  const sand = new THREE.Color(C.path), wet = new THREE.Color(P2.shade(C.path, -0.16)), o = new THREE.Object3D(), born = new Float32Array(N).fill(-1e9); let k = 0, step = 0, acc = 0;
  for (let i = 0; i < N; i++) { o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, sand); } H.scene.add(m);
  return { mesh: m, update(t, dt, v) { const x = dog.position.x, z = dog.position.z, onSand = BODIES.sea.w(x, z) > -13 && wetAt(x, z) < -0.3;
      if (v > 0.4 && onSand && (acc += dt) > 0.16) { acc = 0; step = (step + 1) % 4; const yaw = dog.rotation.y, sd = step === 0 || step === 3 ? 1 : -1, fw = step < 2 ? BODY.half * 0.78 : -BODY.half * 0.72;   // FL, FR, BR, BL
      o.position.set(x + Math.sin(yaw) * fw + Math.cos(yaw) * 0.24 * sd, 0.015, z + Math.cos(yaw) * fw - Math.sin(yaw) * 0.24 * sd); o.rotation.set(0, yaw + Math.PI, 0); o.scale.setScalar(kk * 0.9 + 0.6); o.updateMatrix(); m.setMatrixAt(k, o.matrix); born[k] = t; k = (k + 1) % N; m.instanceMatrix.needsUpdate = true; }
      const c = new THREE.Color(); for (let i = 0; i < N; i++) { const a = t - born[i]; if (a > 11) continue; m.setColorAt(i, c.copy(wet).lerp(sand, Math.min(1, Math.max(0, (a - 6) / 4)))); } m.instanceColor.needsUpdate = true; } }; })();
const lamps = [...GL.GARDEN.lanterns, [GL.BENCH.x + 2.1, GL.BENCH.z + 0.2], [T.PLACES.lookout[0] + 2.2, T.PLACES.lookout[1] + 0.4]].map(([x, z]) => [x, T.heightAt(x, z) + 2, z, 1, 10]);
const lighting = createLighting(H, { lamps, dog, dogMaterial: src.material }), key = H.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
lighting.set(TIMES.some((t) => t.id === Q.get('time')) ? Q.get('time') : 'day', { instant: true });
wind.setPusher(() => ({ x: dog.position.x, z: dog.position.z, yaw: dog.rotation.y, half: BODY.half, r: BODY.r }));
// weather: rain / snow round the dog, wet ground (a palette layer), overcast light; it stops under cover (world rules)
const SNOW = { amount: 0 }, LAYOUT = { ...GL, heightAt: (x, z) => RULES.groundY(x, z), streamDist: (x, z) => Math.min(GL.streamDist(x, z), Math.max(0, -wetAt(x, z))) };
const weather = createWeather(H, { L: LAYOUT, dog, store: STORE, lighting, coverAt: (x, z) => RULES.coverAt(x, z), getSeason: () => WORLD.season, getSnow: () => SNOW.amount, setSnow: (a) => { SNOW.amount = a; },
  getWind: () => wind.level * (0.2 + wind.gust + 1.5 * (wind.strong || 0)) });
H.onStep((t, dt) => weather.update(t, dt));
const WX_RULE = { butterfly: (w) => w === 'clear', bee: (w) => w === 'clear', dragonfly: (w) => w === 'clear', ant: (w) => w !== 'snow', ladybug: (w) => w !== 'snow', crab: (w) => w === 'clear' };
const ecoOut = (name) => ECO_RULE[name](WORLD.season, lighting.state.time) && (!WX_RULE[name] || WX_RULE[name](weather.state.kind));
// creatures (world/eco): who is out follows the season and the time of day (the garden's rules); flyers keep out of crowns
const ECO_RULE = { turtle: (s) => s !== 'winter', duck: (s, t) => t !== 'night', duckling: (s, t) => s !== 'winter' && t !== 'night', rabbit: (s, t) => t !== 'night', crab: (s) => s !== 'winter', frog: (s) => s !== 'winter', gull: (s, t) => t !== 'night', dragonfly: (s, t) => (s === 'summer' || s === 'autumn') && t !== 'night' && t !== 'dawn', bird: (s, t) => t !== 'night', butterfly: (s, t) => s !== 'autumn' && s !== 'winter' && t !== 'night' && t !== 'dawn', bee: (s, t) => s !== 'winter' && t !== 'night' && t !== 'dawn', ant: (s) => s !== 'winter', ladybug: (s, t) => s !== 'winter' && t !== 'night' };
const FLYING = new Set(['fly', 'approach']);
const GMAP = (() => { const m = gardenMap(GL, T.heightAt, ANCH); m.species.bird.kinds = paler(m.species.bird.kinds); return m; })();
const ecoBirds = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map: { ...GMAP, scale: 1.6, species: { bird: GMAP.species.bird } }, species: [SP.bird], seed: 5 });
const eco = createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map: { ...GMAP, species: { ...GMAP.species, bird: undefined } }, species: [SP.bird, SP.butterfly, SP.bee, SP.ant, SP.ladybug],
  constrain: (a) => { if (!FLYING.has(a.state)) return; const d = a.to ?? (a.target ? { x: a.target[0], y: a.target[1], z: a.target[2] } : null); if (d && Math.hypot(a.pos.x - d.x, a.pos.y - d.y, a.pos.z - d.z) < 1.2) return; RULES.airPush(a.pos); } });
const ecoOn = Q.get('eco') !== '0', ecoShown = {};
// creatures that answer the dog: ducks (lake, pond), rabbits (lawn, hill), crabs (beach), frogs (lily pads)
{ const waterNear = (cx, cz, R, clr = 2.4, wet = 2) => { const out = []; for (let k = 0; k < 3000 && out.length < 60; k++) { const a = wr() * 6.28, r = Math.sqrt(wr()) * R, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (wetAt(x, z) > wet && PADS.every(([px, pz]) => Math.hypot(px - x, pz - z) > clr)) out.push([x, z]); } return out; };   // not among the lily pads (frogs)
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
const ZONE_ECOS = Object.entries(ECO_MAPS).map(([zone0, map], i) => ({ zone: zone0.split(':')[0], shown: {}, eco: createEcosystem({ scene: H.scene, camera: H.camera, heightAt: T.heightAt, map, seed: 21 + i * 7,
  species: [SP.bird, SP.butterfly, SP.bee, SP.ant, SP.ladybug, gull, dragonfly, duck, duckling, rabbit, crab, frog, turtle].filter((sp) => map.species[sp.name] && (map.species[sp.name].pads?.length ?? 1) && (map.species[sp.name].water?.length ?? 1) && (map.species[sp.name].spots?.length ?? 1)), constrain: (a) => { if (!FLYING.has(a.state)) return; const d = a.to ?? (a.target ? { x: a.target[0], y: a.target[1], z: a.target[2] } : null); if (d && Math.hypot(a.pos.x - d.x, a.pos.y - d.y, a.pos.z - d.z) < 1.2) return; RULES.airPush(a.pos); } }) }));
window.__zoneEcos = ZONE_ECOS;
for (const Z of ZONE_ECOS) { const m = Z.eco.sets.find((x) => x.name === 'duck'), k = Z.eco.sets.find((x) => x.name === 'duckling'); if (m && k) k.cfg.families = m.inst.agents; }
const WORLD = { season: SEASON0 };
H.onStep((t, dt) => {
  wind.update(t, dt); animDecor(t); for (const b of SWAYS) b.update();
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
  setMetaSeason(META, C, WORLD.season); metaTint(WORLD.season);
  WATER.all.setPalette(P); if (WATER.all.bed) splitMesh(WATER.all.bed); GROUND.reprint(); ui();
}
function setSeason(sn) {
  if (sn === WORLD.season) return; WORLD.season = sn;
  GINKGO.setSeason(sn); for (const w of WILLOWS) w.api.setSeason(sn); for (const m of [...MYRTLES, ...CHERRIES, ...MAPLES, ...GARDEN_TREES]) m.setSeason(sn); for (const r of REEDBEDS) r.setSeason(sn);
  for (const m of window.__birchCrowns ?? []) m.visible = sn !== 'winter'; for (const o of SNOW_ONLY) o.visible = sn === 'winter';
  STORE.setLayer('season', SEASON_LAYER[sn]);   // -> repaint()
}
window.__setSeason = setSeason;

// ---- the unfold (unlock, and the garden's opening) ---------------------------------------------------------------------------
const UNLOCK_LOOK = { on: false, yaw: 0 };
// the zone's best place to play (2026-11-30): the gazebo, the campsite, the picnic, the ginkgo, the lake deck, the middle of the flowers
const PLAY = { phase: null, t: 0 };
const PLAY_SPOT = () => ({ hill: [T.PLACES.gazebo[0], T.PLACES.gazebo[1] + 4.5], coast: (() => { let cz = 30; while (BODIES.sea.w(36, cz) < -6.5 && cz < 50) cz += 0.5; return [33, cz - 1]; })(), lawn: [T.PLACES.picnic[0] - 4, T.PLACES.picnic[1] + 3],
  forest: [T.PLACES.ginkgo[0] - 1, T.PLACES.ginkgo[1] + 22.5], lake: [T.PLACES.lakeDeck[0] + 3, T.PLACES.lakeDeck[1] + 2], flowers: [40, -36] });
function playAt(zone) { const s = PLAY_SPOT()[zone]; an.setWag(WAG_LEVELS.length - 1); if (!s) { an.setWag(0); return; } walk.gait = 'run'; if (goTo(s[0], s[1])) { PLAY.phase = 'go'; PLAY.t = 0; } else { PLAY.phase = 'play'; PLAY.t = 0; } }
const anims = [], SLOW = Math.max(1, Number(Q.get('slow')) || 1);   // ?slow=4: the unfold in slow motion (checks)
function unlock(zone, origin = [dog.position.x, dog.position.z]) {
  if (!zone || anims.some((A) => A.zone === zone) || (unlocked.has(zone) && lit.has(zone))) return;
  unlocked.add(zone); lit.add(zone);
  const [ox, oz] = origin, items = zonePieces(zone).map((p) => ({ p, s: U.startOf(p, ox, oz), c: Math.hypot(p.x - ox, p.z - oz) / U.WAVE, bright: false }));
  const insts = INST.filter((I) => I.zone === zone).map((I) => ({ I, s: I.list.map(([x, z]) => U.START.tree - 0.55 + Math.hypot(x - ox, z - oz) / U.WAVE + Math.random() * 0.1), bright: false }));
  const end = Math.max(0.5, ...items.map((i) => i.s + U.settleOf(i.p)), ...insts.flatMap((i) => i.s.map((s) => s + U.DUR.tree * 2.4)));
  for (const g of GROUPS.values()) if (g.userData.zone === zone) g.visible = true;
  GROUND.relight(ox, oz); anims.push({ zone, t: 0, end, items, insts, ox, oz });
  if (window.__dogReady) { stopWalk(); const ps = zonePieces(zone); if (ps.length) { const cx = ps.reduce((q, p) => q + p.x, 0) / ps.length, cz = ps.reduce((q, p) => q + p.z, 0) / ps.length; UNLOCK_LOOK.yaw = Math.atan2(cx - dog.position.x, cz - dog.position.z); }
    UNLOCK_LOOK.on = true; an.setWag(WAG_LEVELS.length - 1); setTimeout(() => an.tilt(), 700); }
}
H.onStep((t, dt) => {
  for (let a = anims.length - 1; a >= 0; a--) { const A = anims[a], now = performance.now(); A.t += Math.min(0.12, (now - (A.last ?? now)) / 1000) / SLOW; A.last = now;   // real time: a heavy frame never stretches the unfold
    const R = U.revealR(A.t); GROUND.setReveal(R);
    for (const it of A.items) { if (!it.bright && A.t >= it.c) { it.bright = true; swap(it.p.o, toBright); } U.pose(it.p, A.t - it.s); }   // colour when the front arrives, then pop
    for (const it of A.insts) { if (!it.bright && A.t >= Math.min(...it.s) - 0.6) { it.bright = true; it.I.mesh.material = toBright(it.I.mesh.material); } setInst(it.I, (i) => A.t - it.s[i]); }
    if (A.t >= A.end) { anims.splice(a, 1); GROUND.setReveal(0, true);
      for (const it of A.items) U.pose(it.p, null); for (const it of A.insts) setInst(it.I, () => null);
      swayZone(A.zone); bake(A.zone); NAV.build(); NAV_WIDE.build(); ui(); if (UNLOCK_LOOK.on && !anims.length) { UNLOCK_LOOK.on = false; playAt(A.zone); } }
  }
});
if (INTRO) setTimeout(() => unlock('garden', [-1, -4]), 400);   // the garden opens like the first pop-up

// ---- walking: straight toward a tapped point (round solids / water by the world rules' steering; locked zones stop the dog) ---
const VIEW_HOLD = { on: false, at: null };
const walk = { mode: 'idle', gait: 'walk', goal: null, best: Infinity, since: 0 };
let heading = dog.rotation.y;
const NAV = createNav(RULES, { bounds: T.BOUNDS, cell: 1, r: BODY.r, blocked: (x, z) => !isOpen(x, z), decks: DECKS, chains: [BOARD.map(([x, z]) => [x, z])] });
const NAV_WIDE = createNav(RULES, { bounds: T.BOUNDS, cell: 1, r: BODY.r * 1.8 / 1.15, blocked: (x, z) => !isOpen(x, z), decks: DECKS, chains: [BOARD.map(([x, z]) => [x, z])] });
function goTo(x, z, again = false) { if (!again) walk.tries = 0;
  const p = NAV.find(dog.position.x, dog.position.z, x, z); if (!p || p.length < 2) return false;
  walk.mode = 'go'; walk.path = p; walk.k = 1; walk.goal = p[p.length - 1]; walk.best = Infinity; walk.since = 0; walk.again = again; an.standUp(); an.setGait(walk.gait); return true; }
function stopWalk() { walk.mode = 'idle'; an.setGait('stand'); }
const STILL = { sit: () => an.sit(), lie: () => an.lie(), sleep: () => an.sleep(), sniff: () => an.sniff({ duration: 4 }), sniffGround: () => an.sniffGround({ duration: 4 }), stretch: () => an.stretch(), tilt: () => an.tilt(), stand: () => an.standUp() };
const act = (a) => { if (a === 'walk' || a === 'run') { walk.gait = a; if (walk.mode !== 'idle') an.setGait(a); return; } if (a === 'stop' || a === 'auto') { stopWalk(); return; } if (a === 'wake') { an.wake(); return; }
  if (a === 'wag') { walk.wag = ((walk.wag || 0) + 1) % WAG_LEVELS.length; an.setWag(walk.wag); return; } if (a.startsWith('wag')) { walk.wag = +a.slice(3); an.setWag(walk.wag); return; }
  if (STILL[a]) { if (walk.mode !== 'idle') stopWalk(); STILL[a](); } };
an.setGait('stand');
let since = 0;
H.onStep((t, dt) => {
  const v = an.update(dt).velocity * kk;
  if (walk.mode === 'go') { const [tx, tz] = walk.path[walk.k], last = walk.k === walk.path.length - 1, d = Math.hypot(tx - dog.position.x, tz - dog.position.z);
    if (d < (last ? 0.45 : 0.9)) { if (last) stopWalk(); else { walk.k++; walk.best = Infinity; walk.since = 0; } }
    else if (d < walk.best - 0.05) { walk.best = d; walk.since = 0; } else if ((walk.since += dt) > 2) { walk.tries = (walk.tries || 0) + 1; if (walk.tries > 3 || !goTo(...walk.goal, true)) { walk.tries = 0; stopWalk(); } else { dog.position.x -= Math.sin(heading) * 0.4; dog.position.z -= Math.cos(heading) * 0.4; heading += 0.6; } } }   // stuck: step back, turn, find the way again (up to 3 times)
  if (v > 1e-3 && (walk.mode === 'go' || !PLAY.phase)) {   // no path: along its heading (the dog's own wandering)
    const tg = walk.mode === 'go' ? walk.path[walk.k] : null, want = tg ? RULES.steerDog(dog.position.x, dog.position.z, Math.atan2(tg[0] - dog.position.x, tg[1] - dog.position.z), BODY) : heading;
    const dh = Math.atan2(Math.sin(want - heading), Math.cos(want - heading)); heading += dh * (1 - Math.exp(-dt * (v > 4 ? 2.5 : 3.5))); dog.rotation.y = heading;
    const px = dog.position.x, pz = dog.position.z;
    dog.position.x += Math.sin(heading) * v * dt; dog.position.z += Math.cos(heading) * v * dt; RULES.pushOut(dog.position, heading, BODY);
    if (!isOpen(dog.position.x + Math.sin(heading) * BODY.half, dog.position.z + Math.cos(heading) * BODY.half)) { dog.position.x = px; dog.position.z = pz; stopWalk(); }
  }
  dog.position.y = RULES.groundY(dog.position.x, dog.position.z);
  if (PLAY.phase) { PLAY.t += dt;   // run there, then a play bow, a sniff round, a happy head tilt; then back to normal
    if (PLAY.phase === 'go' && (walk.mode === 'idle' || PLAY.t > 40)) { PLAY.phase = 'play'; PLAY.t = 0; walk.gait = 'walk'; an.stretch(); }
    else if (PLAY.phase === 'play') { if (PLAY.t > 2.6 && !PLAY.s1) { PLAY.s1 = true; an.standUp(); an.sniffGround({ duration: 3 }); } if (PLAY.t > 6.2 && !PLAY.s2) { PLAY.s2 = true; an.tilt(); } if (PLAY.t > 8.5) { PLAY.phase = null; PLAY.s1 = PLAY.s2 = false; an.setWag(0); } } }
  if (UNLOCK_LOOK.on && walk.mode !== 'go') { const d = Math.atan2(Math.sin(UNLOCK_LOOK.yaw - heading), Math.cos(UNLOCK_LOOK.yaw - heading)); heading += d * (1 - Math.exp(-dt * 3)); dog.rotation.y = heading; }
  if (!VIEW_HOLD.on) camCtl.update(dt); else pc.look(...VIEW_HOLD.at);
  lighting.update(dt); WS.update({ t, sun: Math.min(1.2, key.intensity / LIGHT.keyIntensity) });
  for (const w of WHEELS) w.rotation.z += dt * 0.9 * (wind.enabled ? 1 : 0.3);
  PRINTS.update(t, dt, v); FLAMES.forEach((f, i) => { const s = 1 + 0.12 * Math.sin(t * 9 + i * 2) + 0.06 * Math.sin(t * 23 + i); f.scale.set(1, s, 1); });
  if (Math.random() < dt * 3 && v > 0.5 && wetAt(dog.position.x, dog.position.z) > -1.2) WS.splash(dog.position.x + Math.sin(heading) * 1.2, dog.position.z + Math.cos(heading) * 1.2, 0.6);
  const fx = VIEW_HOLD.on ? VIEW_HOLD.at[0] : dog.position.x, fz = VIEW_HOLD.on ? VIEW_HOLD.at[1] : dog.position.z;
  GROUND.update(fx, fz, anims.length ? 0 : 1);   // chunk sheets: one new sheet per frame at most (none during an unfold)
  if ((since += dt) > 0.25) { since = 0; for (const g of GROUPS.values()) g.visible = Math.hypot(g.userData.cx - fx, g.userData.cz - fz) < 64 || anims.some((A) => A.zone === g.userData.zone); }
});
pc.resume();
const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0, depthWrite: false })); H.scene.add(marker);
const canvas = H.renderer.domElement;
const house = mountHouse({
  canvas,
  getNight: () => lighting.state.time === 'night',
  previewMotion: Q.get('room-motion') !== '0',   // (2026-12-10, lead) room motion on even when the OS asks for reduced motion (as the house preview); ?room-motion=0 = follow the OS
});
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
  if (start?.pointerId !== event.pointerId || anims.length || !lit.has('garden')) return;
  if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8) return;
  const rect = canvas.getBoundingClientRect();
  houseTap.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
  H.camera.updateMatrixWorld();
  houseRay.setFromCamera(houseTap, H.camera);
  if (houseRay.intersectObject(cottage, true).length && !ia.hitDog(event.clientX, event.clientY)) house.open();
}, { capture: true });
mountDogUI({ canvas, act, goTo: (x, z) => leadTo(x, z), getWalk: () => walk, groundAt: (a, b) => house.opened ? null : H.groundAt(a, b), onTarget: (x, z) => { marker.position.set(x, RULES.groundY(x, z) + 0.06, z); marker.material.opacity = 0.8; setTimeout(() => { marker.material.opacity = 0; }, 900); } });

// ---- test panel (folded; opened 156 x ~175 px): minimap (tap = jump), next unlock, start over -----------------------------------
const SM = 156 / 260, toMap = (x, z) => [(x / T.WORLD_SCALE + 130) * SM, (z / T.WORLD_SCALE + 140) * SM];
const box = document.getElementById('mm');
box.innerHTML = `<button id="mmb">🗺</button><div id="mmp" hidden><div id="mmm"><img src="../docs/world-plan/overview.svg" width="156" alt=""><i id="mmd"></i></div><div id="mmu"></div></div>`;
const mmp = document.getElementById('mmp'), mmm = document.getElementById('mmm'), dot = document.getElementById('mmd'), mmu = document.getElementById('mmu');
document.getElementById('mmb').onclick = () => { mmp.hidden = !mmp.hidden; };
mmm.onclick = (e) => { const r = mmm.getBoundingClientRect(); teleport(((e.clientX - r.left) / SM - 130) * T.WORLD_SCALE, ((e.clientY - r.top) / SM - 140) * T.WORLD_SCALE); };
function ui() { const next = T.UNLOCK.find((z) => !unlocked.has(z));
  const SN = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }, TM = { dawn: '새벽', day: '낮', dusk: '노을', night: '밤' };
  mmu.innerHTML = `${next ? `<button id="mmn">▶ 해금: ${T.ZONE_NAMES[next]}</button>` : '<span>모두 해금됨</span>'}<button id="mmr">↺</button><br>`
  ;
  document.getElementById('mmn')?.addEventListener('click', () => unlock(next)); document.getElementById('mmr').onclick = () => { location.search = '?unlock=1'; }; }
ui();
function teleport(x, z) { stopWalk(); if (!isOpen(x, z) || wetAt(x, z) > -BODY.r) return false; dog.position.set(x, 0, z); RULES.pushOut(dog.position, heading, BODY); dog.position.y = RULES.groundY(dog.position.x, dog.position.z); for (let i = 0; i < 40; i++) GROUND.update(dog.position.x, dog.position.z, 99); camCtl.update(1e3); return true; }
setInterval(() => { const [mx, my] = toMap(dog.position.x, dog.position.z); dot.style.left = `${mx - 4}px`; dot.style.top = `${my - 4}px`; }, 250);

function check() {
  const out = {};
  for (const [k, b] of Object.entries(BODIES)) { let bad = 0, max = 0; for (const [x, z] of b.contour(-0.6)) { const h = T.heightAt(x, z); if (h > 0) { bad++; max = Math.max(max, h); } } out[k] = { onSlope: bad, maxH: +max.toFixed(2) }; }
  return out;
}
window.__map = { view: (x, z, dist, y = 1.2) => { VIEW_HOLD.on = dist != null; VIEW_HOLD.at = [x, z, dist, y]; if (dist != null) for (let i = 0; i < 40; i++) GROUND.update(x, z, 99); },
  setShadowBox, H, T, RULES, WATER, WS, GROUND, GINKGO, WILLOWS, NAV, DECKS, walk, dog, wind, eco, setSeason, lighting, teleport, goTo, unlock, unlocked, anims, check, QUAL, BODIES, wetAt, GROUPS, calib: camCtl.calibration };
// seasonal life (world/season-life.js): paw prints in winter snow, leaves letting go in autumn, red dragonflies by the garden stream
const life = createSeasonLife(H, { L: LAYOUT, dog, skinned: src, trees: GARDEN_TREE_GROUPS.map((g) => ({ g })), reeds: PL.filter((p) => p.kind === 'reed').map((p) => ({ g: p.g })),
  decor: { snowAt: (x, z) => WORLD.season === 'winter' && isOpen(x, z) && wetAt(x, z) < -1 }, getSeason: () => WORLD.season, getSnow: () => (WORLD.season === 'winter' ? Math.max(0.6, SNOW.amount) : SNOW.amount),
  getWind: () => wind.level * (0.3 + wind.gust + 1.5 * (wind.strong || 0)), getRaining: () => weather.state.kind === 'rain', fliesAllowed: () => lighting.state.time !== 'night' && weather.state.kind === 'clear' });
H.onStep((t, dt) => life.update(t, dt, an.velocity * kk));
// the dog lives by itself (interaction/): needs, character and habits; touch it for the choice menu, call its name.
// Walking somewhere together (tap the ground / 🐾) is kept: while the dog walks with the user, or plays after an unlock,
// its own decisions wait (it still turns and looks)
const LEAD = { on: false, t: 0 }, ecoAll = () => [eco, ecoBirds, ...ZONE_ECOS.filter((Z) => Z.eco.group.visible).map((Z) => Z.eco)];
let sayTo = () => {};
const ia = createInteraction({ THREE, scene: H.scene, camera: H.camera, canvas: H.renderer.domElement, pet, dog, act, goTo, walk, rules: RULES,
  eco: { group: { visible: ecoOn }, agents: () => ecoAll().flatMap((e) => e.sets.filter((st) => st.on !== false).flatMap((st) => st.inst.agents.slice(0, st.inst.count).map((a) => ({ kind: st.name, pos: a.pos, state: a.state })))) },
  isOut: (k) => !ECO_RULE[k] || ecoOut(k), heightAt: (x, z) => RULES.groundY(x, z), waterSd: (x, z) => -wetAt(x, z), rulesWaterSd: (x, z) => -wetAt(x, z),
  body: BODY, roam: (x, z) => isOpen(x, z), getEnv: () => ({ weather: weather.state.kind, time: lighting.state.time, season: WORLD.season }), breedId: DOG_ID,
  navExternal: { find: (ax, az, bx, bz) => NAV_WIDE.find(ax, az, bx, bz) ?? NAV.find(ax, az, bx, bz), roomy: (x, z) => isOpen(x, z) && wetAt(x, z) < -BODY.r && RULES.capsuleClear(x, z, 0, 0, BODY.r * 1.5) > 0 },
  onSay: (e, text) => sayTo(e, text) });
const IAUI = mountInteractionUI({ ia, H, breedId: DOG_ID }); sayTo = IAUI.say;
H.onStep((t, dt) => {
  if (LEAD.on) { LEAD.t += dt; if (walk.mode === 'idle' && !PLAY.phase && LEAD.t > 2) LEAD.on = false; }
  if (PLAY.phase) { LEAD.on = true; LEAD.t = 0; }
  if (LEAD.on) { ia.turn.update(dt); ia.look.update(dt); } else ia.update(dt); });
const leadTo = (x, z) => { const ok = goTo(x, z); if (ok) { LEAD.on = true; LEAD.t = 0; } return ok; };
// settings (⚙): season, time, wind, weather, theme; breed and quality (top left pill)
const SETTINGS = mountThemeUI({ store: STORE, themes: THEMES, thumb: (t) => `../world/thumbs/${t.id}.jpg`, times: TIMES, getTime: () => lighting.state.time, setTime: (id) => lighting.set(id),
  getWind: () => wind.enabled, setWind: (on) => { wind.enabled = on; }, seasons: SEASONS, getSeason: () => WORLD.season, setSeason,
  weathers: WEATHERS, levels: LEVELS, getWeather: () => ({ kind: weather.state.kind, level: weather.state.level }), setWeather: (k, lv) => weather.set(k, lv) });
window.__garden = { season: { get id() { return WORLD.season; } }, lighting, weather };   // (dev-ui keeps them on a breed change)
mountDevUI({ breeds: BREEDS, dog: DOG_ID, quality: QUAL });
{ const k = Q.get('weather'), lv = Number(Q.get('level')) || 2; if (k === 'rain' || k === 'snow') weather.set(k, Math.min(3, Math.max(1, lv))); }
PAINT.ready = true;
window.__app = { ia, weather, life, LEAD, DOG_ID, setSeason, repaint, leadTo };
window.__dogReady = true;
window.__ready = true;

// ---- rendering by area (perf-world.js): shadows only from pieces whose shadow can fall in view; while the dog and the
// box steps, the shadow map is redrawn every 2nd frame (the box moves in 2-unit steps); far flower shadows fade out
shadowsInView(H);
shadowEveryOther(H);
