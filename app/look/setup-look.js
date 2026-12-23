// Au revoir app - first-run "닮은 모습 만들기" step: photos -> automatic coat look -> correction sliders -> live preview.
//   const ui = mountSetupLook(section, { breed: () => '<breed id>', busy: (on) => {} })
//   ui.saved()     the object to store in localStorage 'au-revoir-look-<breed>' (null = the breed's own coat)
//   ui.dispose()   stops the preview and frees its WebGL context (call before the map starts)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadDog } from '../../dog-library/index.js';
import { applyCoat } from './coat.js';
import { autoLook, composeLook, uiFromAuto, savedLook, normalizeLook } from './look.js';
import { loadSegmenter } from './photo.js';   // [look-read] prefetch the dog-outline model

//   options (2026-12-11 onboarding skins): bg = preview background (null = transparent), external: true = no own photo picker (the onboarding's photo page calls ui.read(files)),
//   title / intro = the step's own words
export function mountSetupLook(section, { breed, busy = () => {}, external = false, bg = '#f3ebe0', title = '닮은 모습 만들기', intro = '강아지가 사진 가운데에 오도록 한두 장 골라주세요. 털 색과 무늬를 읽어서 입혀요. 아래에서 직접 고칠 수 있어요.' }) {
  if (!document.querySelector('link[data-look-css]')) document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" data-look-css href="${new URL('./look.css', import.meta.url)}">`);
  section.innerHTML = `
    <h1 class="look-title">${title}</h1>
    <p class="look-intro">${intro}</p>
    <label class="look-pick"${external ? ' hidden' : ''}>외형 참고 사진 <input name="reference" type="file" accept="image/*" multiple></label>
    <p class="reference-status" role="status"></p>
    <div class="look-preview"><canvas aria-label="우리 강아지 미리보기"></canvas><span class="look-hint">밀어서 돌려보기</span></div>
    <div class="look-fix">
      <div class="look-row"><label class="welcome-color">털 색 <input name="coat" type="color" value="#ffffff"></label>
      <label class="look-check"><input name="spots" type="checkbox"> 점·얼룩 무늬</label></div>
      <label>가슴·배를 밝게 <input name="light" type="range" min="0" max="100" value="0"></label>
      <label>발 색 (양말) <input name="socks" type="range" min="0" max="100" value="0"></label>
    </div>
    <button class="clear-coat" type="button">기본 외형 사용</button>`;
  loadSegmenter();   // [look-read] fetch the dog-outline model while the owner picks photos
  const $ = (n) => section.querySelector(`[name=${n}]`), status = section.querySelector('.reference-status');
  let auto = null, ui = null, source = 'manual', readId = 0;
  const current = () => (auto && ui ? composeLook(auto, ui) : null);
  const fill = () => { $('coat').value = ui?.base || '#ffffff'; $('light').value = Math.round(100 * (ui?.light ?? 0)); $('socks').value = Math.round(100 * (ui?.socks ?? 0)); $('spots').checked = !!ui?.spots; };
  const touched = () => {   // a control moved: start from the photo's look, or from the chosen colour alone
    if (!auto) { auto = { base: $('coat').value }; source = 'manual'; }
    ui = { base: $('coat').value, light: $('light').value / 100, socks: $('socks').value / 100, spots: $('spots').checked };
    preview.set(current());
  };
  for (const n of ['coat', 'light', 'socks']) $(n).addEventListener('input', touched);
  $('spots').addEventListener('change', touched);

  $('reference').onchange = () => read(Array.from($('reference').files));
  async function read(files) {
    const id = ++readId;
    if (!files.length) return;
    if (files.length > 4) { status.textContent = '외형 참고 사진은 네 장까지 골라주세요.'; $('reference').value = ''; return; }
    busy(true); status.textContent = '사진에서 털 색과 무늬를 읽고 있어요…';
    try {
      const r = await autoLook(files, breed());
      if (id !== readId) return;
      auto = r.auto; ui = uiFromAuto(auto); source = r.source; fill(); preview.set(current());
      status.textContent = r.summary;   // (lead, 2026-12-11) the browser reading is the main path now: no "(간단히 읽었어요)"
    } catch { if (id === readId) status.textContent = '사진을 읽지 못했어요. 아래에서 색을 직접 고를 수 있어요.'; }
    finally { if (id === readId) busy(false); }
  }
  section.querySelector('.clear-coat').onclick = () => {
    readId++; auto = ui = null; source = 'manual'; $('reference').value = ''; fill(); preview.set(null);
    status.textContent = '견종 기본 털을 사용해요.'; busy(false);
  };

  // reopening setup (?setup=1): start from what was saved for this breed
  try {
    const s = JSON.parse(localStorage.getItem('au-revoir-look-' + breed()) || 'null');
    if (s?.auto && s.ui) { auto = s.auto; ui = s.ui; source = s.source || 'manual'; }
    else if (normalizeLook(s)?.base) { auto = normalizeLook(s); ui = uiFromAuto(auto); }
    fill();
  } catch { /* nothing saved */ }

  const preview = createPreview(section.querySelector('.look-preview canvas'), breed, current, bg);
  return { saved: () => (auto && ui ? savedLook(auto, ui, source) : null), dispose: () => preview.dispose(), read, get look() { return current(); } };
}

/** A small 3D view of the chosen breed wearing the look. Draws only while its canvas is visible. */
function createPreview(canvas, breed, look, bg = '#f3ebe0') {   // bg null: transparent (the page's paper shows through)
  let renderer = null, scene, camera, dog = null, coat = null, shown = null, loading = false, alive = true, yaw = 0.6, raf = 0, last = 0;
  function init() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !bg }); if (!bg) renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.NeutralToneMapping;
    scene = new THREE.Scene(); if (bg) scene.background = new THREE.Color(bg);
    const key = new THREE.DirectionalLight('#fff4ea', 2.2); key.position.set(-2.5, 4, 3);
    const fill = new THREE.DirectionalLight('#e8ecff', 0.7); fill.position.set(3, 1.5, -2);
    scene.add(key, fill, new THREE.HemisphereLight('#ffffff', '#d8d0c4', 0.75));
    scene.userData.env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  }
  async function load(id) {
    loading = true;
    try {
      const [d, rig] = await Promise.all([loadDog(id, { env: scene.userData.env, standHeight: 1.8, ignoreHeight: true }), fetch(`../dog-library/breeds/${id}/rig.json`).then((r) => r.json())]);
      if (!alive) return;
      if (dog) scene.remove(dog.root);
      dog = d; dog.root.position.y = -0.9; scene.add(dog.root);
      coat = applyCoat(dog, rig, look()); shown = id;
    } catch (e) { console.warn('look preview', e); shown = id; }
    loading = false;
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (!canvas.offsetParent) { last = t; return; }   // hidden step: no drawing
    if (!renderer) init();
    const id = breed(); if (id !== shown && !loading) load(id);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }   // (2026-12-12) also when only the height changes (a flexible preview)
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    const k = Math.max(1, 1.5 / camera.aspect);
    camera.position.set(Math.sin(yaw) * 4.2 * k, 0.55 * k, Math.cos(yaw) * 4.2 * k); camera.lookAt(0, -0.1, 0);
    dog?.update(dt); renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  // drag to turn round the dog
  let px = null;
  canvas.addEventListener('pointerdown', (e) => { px = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (px === null) return; yaw -= (e.clientX - px) * 0.012; px = e.clientX; });
  canvas.addEventListener('pointerup', () => { px = null; }); canvas.addEventListener('pointercancel', () => { px = null; });
  return {
    set(lk) { coat?.set(lk); },
    dispose() { alive = false; cancelAnimationFrame(raf); if (renderer) { renderer.dispose(); renderer.forceContextLoss(); } renderer = null; },
  };
}
