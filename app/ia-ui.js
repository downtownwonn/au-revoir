// Au revoir app - the interaction UI (from interaction-experiment/main.js, UI part only): the name call, the choices after
// touching the dog, and speech bubbles. Folded by default; every panel <= 25 % of the screen.
// [ob3] 2026-12-13 (user): touching the dog opens a ring of four round paper buttons beside the dog (no sheet, no question):
//   icon + short word each, following the dog on screen, on the side with room (flips near an edge), inside the frame at any
//   phone size; a tap anywhere else closes it. Hearts are the opening's paper heart (app/opening.js), no paw bubble, and no
//   bubbles at all while the opening plays.
import { DEFAULT_NAMES, loadProfile } from '../interaction/index.js';
import { noteCare } from './progress.js';   // [progress] touches / choices / name calls count as care
import { drawReaction, reaction, HEART_KEYS } from './dog-bubbles.js'; // [mapux]
import { HEART_SVG, heart } from './opening.js';   // [ob3] the paper heart
export function mountInteractionUI({ ia, H, dog = null, breedId, weather, busy, sleeping = () => false }) {
  const THREE = H.THREE;
let heartN = 0;
const paperHeart = () => HEART_SVG.replace(/hp-/g, `hp${++heartN}-`);   // own gradient ids per copy
const CSS = `
.ia { font: 14px/1.35 system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #4a4250; }
.ia { --hand: AlbumHand, AlbumHandFull, "Malgun Gothic", cursive; }
.ia button { font: inherit; color: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ia-bar { position: fixed; left: max(12px, env(safe-area-inset-left)); bottom: max(12px, env(safe-area-inset-bottom)); z-index: 32; pointer-events: none; }
.ia-bar > * { pointer-events: auto; }
.ia button.ia-call { min-width: 44px; height: 44px; padding: 0 12px; background: transparent; color: #fff6e7; text-shadow: 0 1px 3px #30251e, 0 1px 6px #30251ec0; font: 20px/1 var(--hand); }
.ia-call:active { transform: scale(.96); }
/* [ob3] the ring: round paper buttons round the dog */
.ia-ring { display: none; position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 40; pointer-events: none; }
.ia-ring.on { display: block; }
.ia button.ia-opt { position: absolute; left: 0; top: 0; width: var(--d); height: var(--d); margin: calc(var(--d) / -2) 0 0 calc(var(--d) / -2); padding: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; border-radius: 50%; pointer-events: none;
  background: var(--ring-paper, rgb(255 250 241 / 74%)); color: var(--ring-ink, #5a4c45); backdrop-filter: blur(4px);
  box-shadow: 0 0 0 1px var(--ring-edge, #fffdf8b8), 0 3px 7px #3b2a1a40;
  font: 14px/1 var(--hand); white-space: nowrap;
  transform: translate(var(--x), var(--y)); }
.ia-opt svg { width: 22px; height: 22px; flex: none; }
.ia-opt span { display: block; transform: translateY(1px); }
.ia-ring.on .ia-opt { pointer-events: auto; }
.ia-ring.on .ia-opt:active { transform: translate(var(--x), var(--y)) scale(.92); }
body:has(.ia-ring.on) :is(.vc-btns, .vc-chip) { opacity: 0; pointer-events: none; transition: opacity .15s; }
.ia-bub { position: fixed; z-index: 31; display: grid; place-items: center; width: 38px; height: 32px; transform: translate(-50%, -92%) rotate(-3deg);
  pointer-events: none; background: #fffaf3f5; border: 1px solid #806b6866; border-radius: 48% 46% 49% 44%; color: #6f545e; font: 22px/1 Georgia, serif;
  box-shadow: 1px 2px 5px #4a425022; opacity: 0; transition: opacity .25s, transform .3s ease; }
.ia-bub::after { content: ''; position: absolute; left: 13px; bottom: -4px; width: 6px; height: 6px; border-right: inherit; border-bottom: inherit;
  border-radius: 0 0 2px 0; background: #fffaf3; transform: skew(-10deg) rotate(42deg); }
.ia-bub svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.ia-bub.on { opacity: 1; transform: translate(-50%, -100%) rotate(-3deg); }
.ia-toast { position: fixed; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 48px); transform: translateX(-50%); z-index: 34; background: #4a4250e6; color: #fff; border-radius: 12px;
  padding: 7px 12px; font-size: 13px; opacity: 0; transition: opacity .3s; pointer-events: none; max-width: 80vw; text-align: center; }
.ia-toast.on { opacity: 1; }`;
const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
const ui = document.createElement('div'); ui.className = 'ia';
const PROFILE = loadProfile(breedId);
let dogName = PROFILE.name || DEFAULT_NAMES[breedId] || '멍멍이';
// [ob3] paper icons: a hand, the paper heart, a ball, a moon
const ICON = {
  pet: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 27c-3-3-5-7-5-10 0-2 2-2.6 3.3-1.2L9 18V7.5c0-1.5 2.6-1.5 2.6 0V15V5c0-1.6 2.7-1.6 2.7 0v10V6c0-1.6 2.7-1.6 2.7 0v9.5V8.5c0-1.5 2.6-1.5 2.6 0V19c0 4-1 6-3 8Z" fill="#f3d2b3" stroke="#b98f6e" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 22c1.5 1 4.5 1 6 0" fill="none" stroke="#c99a78" stroke-width="1" stroke-linecap="round" opacity=".7"/></svg>`,
  praise: null,
  play: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16.5" r="10.5" fill="#f6d36b" stroke="#c99a3a" stroke-width="1.3"/><path d="M8 10.5c4 3 4 9 0 12.5M24 10.5c-4 3-4 9 0 12.5" fill="none" stroke="#fffaf0" stroke-width="1.8" stroke-linecap="round"/><path d="M11 11c1-1.5 2.6-2.3 4-2.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".8"/></svg>`,
  sleep: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M21 5.5a11 11 0 1 0 6 18 9 9 0 0 1-6-18Z" fill="#cfc2ea" stroke="#9887c2" stroke-width="1.3" stroke-linejoin="round"/><circle cx="24.5" cy="9" r="1.2" fill="#f6d36b"/><circle cx="27" cy="14.5" r=".9" fill="#f6d36b"/></svg>`,
};
const OPTS = [['pet', '쓰다듬기'], ['praise', '이뻐해주기'], ['play', '놀아주기'], ['sleep', '재우기']];
ui.innerHTML = `
  <div class="ia-bar"><button class="ia-call"></button></div>
  <div class="ia-ring" role="menu" aria-label="함께 하기">
    ${OPTS.map(([k, w]) => `<button class="ia-opt" role="menuitem" data-k="${k}">${k === 'praise' ? paperHeart() : ICON[k]}<span>${w}</span></button>`).join('')}
  </div>
  <div class="ia-bub" aria-hidden="true"></div><div class="ia-toast"></div>`;
for (const b of ui.querySelectorAll('.ia-opt svg[viewBox="-24 -24 48 48"]')) { b.removeAttribute('width'); b.removeAttribute('height'); }
document.body.appendChild(ui);
for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove']) ui.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
const $ = (q) => ui.querySelector(q), ring = $('.ia-ring'), bub = $('.ia-bub'), toast = $('.ia-toast');
const ya = () => { const c = dogName.charCodeAt(dogName.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '아' : '야'; };
const setName = () => { $('.ia-call').textContent = `“${dogName}${ya()}!”`; };
setName();

let bubT = 0, toastT = 0, quiet = 0, checkT = 0, bubbleKey = null, wasSleeping = false;
const head = new THREE.Vector3();
// [ob3] no bubbles (or toasts) while the opening plays: only the opening's own heart
const opening = () => { const S = window.__openingState; return !!S && S.phase && S.phase !== 'end'; };
// screen point of the dog's head (+ lift) in the HUD's own coordinates; null when off screen
function headScreen(lift = 1.4) {
  ia.look.headPos(head); head.y += lift; const w = head.clone(); head.project(H.camera);
  if (Math.abs(head.x) > .94 || Math.abs(head.y) > .9 || Math.abs(head.z) > 1) return null;
  const r = H.renderer.domElement.getBoundingClientRect();
  return { x: (head.x + 1) / 2 * r.width, y: (1 - head.y) / 2 * r.height, w: r.width, h: r.height, world: w };
}
function placeBubble() {
  const p = headScreen(); if (!p) return false;
  bub.style.left = p.x + 'px'; bub.style.top = p.y + 'px';
  return true;
}
function react(event, direct = false) {
  if (opening()) return;
  if (!direct && (bubT > 0 || quiet > 0)) return;
  const key = direct && event === 'sleep' ? sleeping() && 'sleep'
    : direct && !ia.brain.asleep ? event : reaction(ia.brain, weather(), event);
  if (!key || key === 'paw') return;
  if (HEART_KEYS.has(key)) {   // [ob3] the opening's paper heart, floating up from the head
    const p = headScreen(1.2); if (!p) return; heart(H, p.world, { size: 34, rise: 52, dur: 1.5 }); bub.classList.remove('on'); bubT = 0; quiet = 8 + Math.random() * 6; return; }
  if (ring.classList.contains('on') || !placeBubble()) return;   // [ob3] no bubble next to the ring
  drawReaction(bub, key);
  bubbleKey = key;
  bub.classList.add('on');
  bubT = 2.2;
  quiet = 8 + Math.random() * 6;
}
const say = (e, text) => { if (opening()) return; if (e) react(e); if (text) { toast.textContent = text; toast.classList.add('on'); toastT = 2.8; } };

// ---- [ob3] the ring ---------------------------------------------------------------------------------------------------
const opts = [...ring.querySelectorAll('.ia-opt')];
let side = 1;   // 1 = the dog's right on screen, -1 = its left (kept while open unless it no longer fits)
const bodyV = new THREE.Vector3();
function toScreen(v, r) { v.project(H.camera); return Math.abs(v.z) > 1 ? null : { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height }; }
function placeRing(first = false) {
  const h = headScreen(0.2); if (!h) return false;
  const r = H.renderer.domElement.getBoundingClientRect();
  const c = (dog && toScreen(bodyV.copy(dog.position).setY(dog.position.y + 0.8), r)) || h;   // the body's middle on screen
  const W = h.w, Hh = h.h, d = W < 370 ? 48 : 53, m = d / 2 + 8;   // button size, edge margin
  const R = Math.max(d * 1.35, Math.hypot(h.x - c.x, h.y - c.y) * 1.25 + d * 0.6);   // the arc clears the dog's body
  const step = 2 * Math.asin((d + 8) / (2 * R));   // chord between neighbouring centres
  const fits = (s) => (s > 0 ? c.x + R + d / 2 < W - 4 : c.x - R - d / 2 > 4);
  if (first) side = Math.abs(h.x - c.x) > 15 ? (h.x > c.x ? -1 : 1) : (c.x < W / 2 ? 1 : -1);   // behind the dog (not over its face), else toward the room
  if (!fits(side) && fits(-side)) side = -side;
  // the arc: 4 buttons from upper to lower on the chosen side, swung down / up when the dog is near the top / bottom
  const lean = c.y < Hh * 0.3 ? 0.55 : c.y > Hh * 0.7 ? -0.55 : 0;
  const minY = m + 30, maxY = Hh - m - 38;
  const clampX = (x) => Math.max(m, Math.min(W - m, x));
  const points = opts.map((_, i) => {
    const a = (i - 1.5) * step + lean;
    return [clampX(c.x + side * Math.cos(a) * R), c.y + Math.sin(a) * R];
  });
  if (points.slice(1).some(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]) < d + 3)) {
    points.forEach((p, i) => { p[1] = c.y + (i - 1.5) * (d + 6); });
  }
  const shiftY = Math.max(minY - points[0][1], Math.min(0, maxY - points.at(-1)[1]));
  opts.forEach((b, i) => {
    b.style.setProperty('--d', d + 'px');
    b.style.setProperty('--x', points[i][0] + 'px'); b.style.setProperty('--y', points[i][1] + shiftY + 'px');
  });
  return true;
}
const isOpen = () => ring.classList.contains('on');
function openRing(on) {
  if (on) { if (!placeRing(true)) { ia.closeMenu(); return; } ring.classList.add('on'); }
  else if (isOpen()) { ring.classList.remove('on'); ia.closeMenu(); }
}
// a tap anywhere outside the ring closes it (the tap still goes on to the map)
document.addEventListener('pointerdown', (e) => { if (isOpen() && !e.target.closest?.('.ia-ring')) openRing(false); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') openRing(false); });
ia.onTouch = () => { if (busy() || opening()) { ia.closeMenu(); return; } noteCare(); openRing(true); };
ring.onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; openRing(false); if (busy()) return; noteCare(); ia.choose(b.dataset.k); };
$('.ia-call').onclick = () => { if (busy()) return; noteCare(); say('', `“${dogName}${ya()}!”`); react('!', true); ia.callName(); };

H.onStep((t, dt) => {
  if (isOpen() && (busy() || !placeRing())) openRing(false);   // follows the dog; closes when it leaves the screen
  quiet -= dt;
  const asleep = sleeping();
  if (asleep && !wasSleeping && !busy()) react('sleep', true);
  if (!asleep && bubbleKey === 'sleep' && bubT > 0) { bubT = 0; bub.classList.remove('on'); }
  wasSleeping = asleep;
  if (bubT > 0) { bubT -= dt; bub.classList.toggle('on', bubT > 0 && !opening() && !isOpen() && placeBubble()); }
  if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove('on');
  if ((checkT -= dt) <= 0) {
    checkT = 6 + Math.random() * 8;
    if (!busy() && Math.random() < .35) react();
  }
});
window.__iaRing = { open: () => openRing(true), close: () => openRing(false), get on() { return isOpen(); }, react, say, headScreen };   // [ob3] test hook

  return { say, react, setProfile(profile) { dogName = profile.name || DEFAULT_NAMES[breedId]; setName(); } }; // [settings] [mapux]
}
