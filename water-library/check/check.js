// Check page for the official water module: the experiment's stream / sea (same camera, light, values) + a pond, in the
// three styles. ?place=stream|sea|pond ?style=shallow|surface|carved ?time= ?rain=1 ?q=. Tap the water: a ripple.
import * as THREE from 'three';
import { createHarness } from '../../world/base/harness.js';
import { LIGHT, LENS, VIEW, STOCK, FOCUS } from '../../world/base/config.js';
import { createThemeStore } from '../../world/themes.js';
import { createLighting, TIMES } from '../../world/lighting.js';
import { createShadowBox } from '../../world/perf/shadow-box.js';
import { createQuality } from '../../world/perf/quality.js';
import { waterBody, createWater, createWaterSystem } from '../index.js';

const Q = new URLSearchParams(location.search);
const C = createThemeStore({ key: 'aurevoir.waterTest.v1', apply: () => {} }).effective();
const H = createHarness({ ground: C.ground, stock: STOCK, view: VIEW, light: LIGHT, lens: LENS, play: false, focus: FOCUS,
  bounds: { x0: -50, x1: 50, z0: -60, z1: 32 }, testView: { dist: 30, target: [0, 1.5, -2] } });
H.setHero(H.popup(null, null, { node: new THREE.Group(), height: 0.1, x: 0, z: 20 }));
const PLACES = {   // the experiment's bodies (+ a pond)
  stream: { preset: 'stream', look: -1.5, shape: { kind: 'stream', line: [[-50, -4], [-24, -2.5], [-12, -1.2], [-4, 1.4], [3, 0.6], [10, -1.8], [22, -1], [50, 2]], half: (t) => 1.75 + 0.35 * Math.sin(t * 17) + 0.2 * Math.sin(t * 41 + 1) } },
  sea: { preset: 'sea', look: 1.5, beach: 2.6, shape: { kind: 'shore', line: [[-50, 5.6], [-14, 5.2], [-5, 6.2], [3, 4.6], [12, 5.4], [50, 4.2]], far: -60 } },
  pond: { preset: 'pond', look: -1.5, shape: { kind: 'pond', outline: [[-6, -4], [-2, -7.5], [4, -7], [7, -3], [5, 1.5], [-1, 2.5], [-5.5, 0.5]] } },
};
const place = PLACES[Q.get('place')] ? Q.get('place') : 'stream', style = ['shallow', 'surface', 'carved'].includes(Q.get('style')) ? Q.get('style') : 'carved';
const P = PLACES[place], body = waterBody(P.shape);
const before = new Set(H.scene.children);
H.printGround(({ g, X, Z }) => { g.fillStyle = C.lawn; g.fillRect(0, 0, g.canvas.width * 4, g.canvas.height * 4);
  if (P.beach) { g.fillStyle = C.path; g.beginPath(); body.contour(-P.beach).forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); } });
const ground = H.scene.children.filter((o) => !before.has(o)), sheet = ground.find((o) => o.geometry?.parameters?.width !== 800), beyond = ground.find((o) => o.geometry?.parameters?.width === 800);
beyond.material.color.set(C.ground); beyond.position.y = -8;   // the plain card beyond the print sinks: the water's hole must stay open

const qInit = ['high', 'medium', 'low'].includes(Q.get('q')) ? Q.get('q') : 'high';
const WS = createWaterSystem({ quality: qInit });
const water = createWater(H, body, { system: WS, palette: C, style, preset: P.preset });
water.cutGround(sheet);
H.start(); const pc = window.__papercraft; pc.step(4);
const setShadowBox = createShadowBox(H, LIGHT); H.shadowOffset = new THREE.Vector3(0, 0, -11);
const QUAL = createQuality({ post: pc.post, setShadowBox, nativeDPR: window.devicePixelRatio, initial: qInit });
const lighting = createLighting(H, {}), key = H.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
lighting.set(TIMES.some((t) => t.id === Q.get('time')) ? Q.get('time') : 'day', { instant: true });
const rain = Q.get('rain') === '1'; if (rain) lighting.setWeather('rain', 0.7);
H.onStep((t, dt) => { lighting.update(dt); WS.update({ t, sun: Math.min(1.2, key.intensity / LIGHT.keyIntensity), rain: rain ? 0.55 : 0 }); });
H.renderer.domElement.addEventListener('pointerdown', (e) => { const p = H.groundAt(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); if (p && water.w(p.x, p.z) > 0) WS.splash(p.x, p.z); });
pc.look(0, P.look, 32, 1.2); pc.resume();
// folded links (well under a quarter of the view)
const box = document.getElementById('wt'), link = (k, v, label) => { const u = new URLSearchParams(location.search); u.set(k, v); return `<a href="?${u}"><button class="${Q.get(k) === v || (k === 'place' && place === v) || (k === 'style' && style === v) ? 'on' : ''}">${label}</button></a>`; };
box.innerHTML = `<details><summary>💧</summary><div class="p"><div class="r">${link('place', 'stream', '시냇물')}${link('place', 'pond', '연못')}${link('place', 'sea', '바다')}</div><div class="r">${link('style', 'shallow', 'B')}${link('style', 'surface', 'D')}${link('style', 'carved', 'E')}${link('q', 'low', 'L')}${link('q', 'high', 'H')}</div></div></details>`;
window.__water = { WS, water, QUAL }; window.__wtReady = true;
