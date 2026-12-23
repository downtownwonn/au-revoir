// Au revoir - live performance panel (performance-experiment). Loaded BEFORE the scene in both versions (base / opt):
// it only observes (wraps requestAnimationFrame and a few update functions) and drives the test toggles. It never
// changes the scene's look, except where a toggle asks for it (background / dog / creatures / shadows / camera / DPR).
//
// Frame time  : the interval between rAF timestamps (what the screen shows), median / p95 / p99 / max, hitches.
// CPU         : the summed duration of every rAF callback in the frame (scene step + render submission + this panel).
// GPU         : EXT_disjoint_timer_query_webgl2 around the renderer's frame (desktop Chrome only; mobile: n/a).
// Sections    : dog animator, creatures, camera, shadow-map pass (CPU), scene+post render (CPU).
// Draw calls  : renderer.info with autoReset off, read once per frame (main + shadow + post passes), shadow split out.
// GC          : drops of performance.memory.usedJSHeapSize (Chrome / Android Chrome only) and hitches that coincide.
import * as THREE from 'three';

const Q = new URLSearchParams(location.search);
const VERSION = /\/opt\//.test(location.pathname) ? 'opt' : 'base';
const NATIVE_DPR = window.devicePixelRatio;
const P = {   // test settings (URL-persisted, so switching version keeps them)
  dpr: Q.get('dpr') || 'tier', q: Q.get('q') || 'high', bg: Q.get('bg') !== '0', dog: Q.get('dog') !== '0', eco: Q.get('eco') !== '0',
  shadow: Q.get('shadow') !== '0', track: Q.get('track') !== '0', motion: Q.get('motion') || 'walk', zoom: +(Q.get('zoom') || 0.2), hud: Q.get('hud') !== '0',
};
// DPR: 'tier' = the quality tier decides (opt) / the original rule min(device, 2) (base); 'native' = the device value
// uncapped (opt; base keeps its own cap of 2); a number = exactly that
window.__perfNativeDPR = NATIVE_DPR;
window.__perfDPR = P.dpr === 'tier' ? null : P.dpr === 'native' ? NATIVE_DPR : +P.dpr;
if (window.__perfDPR && VERSION === 'base') Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => window.__perfDPR });
window.__perfParams = P; window.__perfVersion = VERSION;

// ---- frame sampling ------------------------------------------------------------------------------------------------
const N = 1200;   // ring buffers: ~20 s at 60 fps
const ring = () => ({ a: new Float32Array(N), i: 0, n: 0, push(v) { this.a[this.i] = v; this.i = (this.i + 1) % N; this.n = Math.min(N, this.n + 1); }, last(k) { const out = []; for (let j = Math.min(k, this.n); j > 0; j--) out.push(this.a[(this.i - j + N) % N]); return out; } });
const R = { dt: ring(), cpu: ring(), gpu: ring(), calls: ring(), scalls: ring(), tris: ring(), anim: ring(), eco: ring(), cam: ring(), shadow: ring(), render: ring() };
let frameTs = -1, cpuAcc = 0, prevTs = -1, renderer = null, sec = { anim: 0, eco: 0, cam: 0, shadow: 0, render: 0, scalls: 0 };
const gcLog = []; let heapPrev = 0, hitchCount = 0, frameNo = 0, startedAt = performance.now();
const rec = { on: false, frames: [] };   // scenario recording (per-frame rows)

function closeFrame(ts) {
  if (prevTs >= 0) {
    const dt = ts - prevTs; R.dt.push(dt); R.cpu.push(cpuAcc);
    const info = renderer?.info.render; const calls = info ? info.calls : 0, tris = info ? info.triangles : 0;
    R.calls.push(calls); R.tris.push(tris); R.scalls.push(sec.scalls);
    for (const k of ['anim', 'eco', 'cam', 'shadow', 'render']) R[k].push(sec[k]);
    if (rec.on) rec.frames.push([dt, cpuAcc, calls, sec.scalls, tris, sec.anim, sec.eco, sec.cam, sec.shadow, sec.render]);
    frameNo++;
  }
  if (renderer) renderer.info.reset();
  prevTs = ts; cpuAcc = 0; for (const k in sec) sec[k] = 0;
}
const rafOrig = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (cb) => rafOrig((ts) => {
  if (ts !== frameTs) { closeFrame(ts); frameTs = ts; gpuBegin(); }
  const t0 = performance.now(); try { cb(ts); } finally { cpuAcc += performance.now() - t0; }
});
// the GPU timer: one query per frame, opened at the frame's first callback, closed right after the renderer's frame
let gl = null, tq = null, gpuOpen = null; const gpuPending = [];
function gpuBegin() {
  if (!tq) return; pollGpu(); if (gpuOpen) return;
  gpuOpen = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, gpuOpen);
}
function gpuEnd() { if (!gpuOpen) return; gl.endQuery(tq.TIME_ELAPSED_EXT); gpuPending.push(gpuOpen); gpuOpen = null; }
function pollGpu() {
  while (gpuPending.length) {
    const q = gpuPending[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
    const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT); const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
    if (!disjoint) R.gpu.push(ns / 1e6); gl.deleteQuery(q); gpuPending.shift();
  }
}
const time = (obj, key, slot, extra) => { const f = obj[key]; if (!f || f.__perf) return; const w = function (...a) { const t0 = performance.now(); try { return extra ? extra(f, this, a) : f.apply(this, a); } finally { sec[slot] += performance.now() - t0; } }; w.__perf = true; obj[key] = w; };

// ---- attach to the scene once it exists --------------------------------------------------------------------------
const hooks = { dogOff: false, trackOff: !P.track };
function attach() {
  const pc = window.__papercraft; if (!pc?.post) return false;
  renderer = pc.post.renderer; renderer.info.autoReset = false;
  gl = renderer.getContext(); tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const sm = renderer.shadowMap, smr = sm.render;
  sm.render = function (...a) { const c0 = renderer.info.render.calls, t0 = performance.now(); smr.apply(this, a); sec.shadow += performance.now() - t0; sec.scalls += renderer.info.render.calls - c0; };
  const pr = pc.post.render; pc.post.render = function (...a) { const t0 = performance.now(); pr.apply(this, a); sec.render += performance.now() - t0; gpuEnd(); };
  return true;
}
function attachLate() {
  if (window.__anim) time(window.__anim, 'update', 'anim', (f, self, a) => (hooks.dogOff ? { velocity: 0 } : f.apply(self, a)));
  if (window.__dogCamera) time(window.__dogCamera, 'update', 'cam', (f, self, a) => (hooks.trackOff ? undefined : f.apply(self, a)));
  if (window.__eco) time(window.__eco, 'update', 'eco');
  return window.__anim && window.__dogCamera && window.__eco;
}
const att = setInterval(() => { if (!renderer) attach(); if (renderer && attachLate()) { clearInterval(att); onReady(); } }, 100);

// ---- statistics ------------------------------------------------------------------------------------------------------
const pct = (s, p) => s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] : NaN;
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
function stats(rows) {   // rows: [dt, cpu, calls, scalls, tris, anim, eco, cam, shadow, render]
  const col = (i) => rows.map((r) => r[i]);
  const dt = col(0), s = [...dt].sort((a, b) => a - b), med = pct(s, 0.5);
  const hitch = dt.filter((d) => d > Math.max(med * 1.8, med + 8)).length;
  const g = R.gpu.last(rows.length);
  return {
    frames: rows.length, fps: +(1000 / mean(dt)).toFixed(1), median: +med.toFixed(2), p95: +pct(s, 0.95).toFixed(2), p99: +pct(s, 0.99).toFixed(2), max: +s[s.length - 1].toFixed(1),
    sd: +Math.sqrt(mean(dt.map((d) => (d - mean(dt)) ** 2))).toFixed(2), hitches: hitch, over33: dt.filter((d) => d > 33.4).length, over50: dt.filter((d) => d > 50).length,
    cpu: +mean(col(1)).toFixed(2), cpuP95: +pct([...col(1)].sort((a, b) => a - b), 0.95).toFixed(2), gpu: g.length ? +mean(g).toFixed(2) : null,
    calls: Math.round(mean(col(2))), shadowCalls: Math.round(mean(col(3))), tris: Math.round(mean(col(4))),
    anim: +mean(col(5)).toFixed(3), eco: +mean(col(6)).toFixed(3), cam: +mean(col(7)).toFixed(3), shadowCpu: +mean(col(8)).toFixed(3), renderCpu: +mean(col(9)).toFixed(3),
  };
}
const memNow = () => (performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);
function resources() {
  const m = renderer.info.memory, pc = window.__papercraft; let meshes = 0, visible = 0, casters = 0, autoMat = 0;
  pc.scene.traverse((o) => { if (o.matrixAutoUpdate) autoMat++; if (!o.isMesh) return; meshes++; if (o.visible) visible++; if (o.castShadow) casters++; });
  const sh = pc.scene.getObjectByProperty('isDirectionalLight', true)?.shadow;
  return { geometries: m.geometries, textures: m.textures, programs: renderer.info.programs?.length ?? null, meshes, casters, matrixAutoUpdate: autoMat,
    shadowMap: sh ? sh.mapSize.x : null, pixelRatio: renderer.getPixelRatio(), drawingBuffer: `${renderer.domElement.width}x${renderer.domElement.height}`, heapMB: memNow() };
}
// GC: a heap drop of > 0.5 MB between two 100 ms samples
setInterval(() => { const h = performance.memory?.usedJSHeapSize; if (!h) return; if (heapPrev && h < heapPrev - 524288) gcLog.push({ t: performance.now(), freedMB: +((heapPrev - h) / 1048576).toFixed(1) }); heapPrev = h; }, 100);
const heapTrend = []; setInterval(() => { const m = memNow(); if (m != null) heapTrend.push([Math.round((performance.now() - startedAt) / 1000), m]); if (heapTrend.length > 400) heapTrend.shift(); }, 5000);

// ---- the toggles ------------------------------------------------------------------------------------------------------
function bgObjects() { const pc = window.__papercraft, keep = new Set([window.__dog, window.__eco?.group]); return pc.scene.children.filter((o) => !keep.has(o) && !o.isLight && !(o.isObject3D && o.type === 'Object3D' && !o.children.length)); }
const apply = {
  bg(on) { for (const o of bgObjects()) o.visible = on; P.bg = on; },
  dog(on) { if (window.__dog) window.__dog.visible = on; hooks.dogOff = !on; P.dog = on; },
  eco(on) { window.__eco?.setAll(on); P.eco = on; },
  shadow(on) { const L = window.__papercraft.scene.getObjectByProperty('isDirectionalLight', true); if (L) L.castShadow = on; P.shadow = on; },
  track(on) { hooks.trackOff = !on; P.track = on; },
  motion(m) { window.__act?.(m); P.motion = m; },
  zoom(f) { window.__dogCamera?.setTarget(f); P.zoom = f; },
};
function resetDog() {   // the same start for every scenario: the dog's start spot and heading, the camera framed on it
  const d = window.__dog; if (!d) return; const q = new URLSearchParams(location.search);
  d.position.set(+(q.get('x') ?? 3.6), d.position.y, +(q.get('z') ?? -3.3)); d.rotation.y = +(q.get('yaw') ?? 0.45);
  window.__perfResetWalker?.();
  const c = window.__dogCamera; if (c) { c.state.focus.set(d.position.x, 0, d.position.z); c.state.frac = c.state.target = P.zoom; const w = hooks.trackOff; hooks.trackOff = false; c.update(1e3); hooks.trackOff = w; }
}

// ---- scenarios A..F (same camera, resolution, light) -----------------------------------------------------------------
const SCEN = {
  A: { name: '정원 배경만', bg: 1, dog: 0, eco: 0, motion: 'stand', track: 0 },
  B: { name: '정원 + 정지 강아지', bg: 1, dog: 1, eco: 0, motion: 'stand', track: 0 },
  C: { name: '정원 + 움직이는 강아지', bg: 1, dog: 1, eco: 0, motion: 'walk', track: 0 },
  D: { name: '정원 + 작은 생물', bg: 1, dog: 0, eco: 1, motion: 'stand', track: 0 },
  E: { name: '정원 + 움직이는 강아지 + 생물', bg: 1, dog: 1, eco: 1, motion: 'walk', track: 0 },
  F: { name: '전체 + 카메라 추적·줌', bg: 1, dog: 1, eco: 1, motion: 'walk', track: 1, zoomSweep: 1 },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let results = [];
async function runScenario(key, { warm = 1500, dur = +(Q.get('dur') || 6000) } = {}) {
  const S = SCEN[key]; apply.bg(!!S.bg); apply.dog(!!S.dog); apply.eco(!!S.eco); apply.shadow(P.shadow); apply.track(false); apply.zoom(0.2); apply.motion('stand');
  resetDog(); apply.motion(S.motion); await wait(warm);
  if (S.track) apply.track(true);
  let sweep = null; if (S.zoomSweep) { const t0 = performance.now(); sweep = setInterval(() => { const ph = ((performance.now() - t0) / 2500) % 2; apply.zoom(ph < 1 ? 0.3 : 0.2); }, 100); }
  const gc0 = gcLog.length, heap0 = memNow(); rec.frames = []; rec.on = true; await wait(dur); rec.on = false; if (sweep) clearInterval(sweep);
  const st = stats(rec.frames), gcs = gcLog.slice(gc0);
  const row = { scenario: key, name: S.name, version: VERSION, quality: window.__perfQuality?.() ?? 'original', ...st, heapStartMB: heap0, heapEndMB: memNow(), gcEvents: gcs.length, ...resources() };
  results.push(row); render(); return row;
}
async function runAll(keys = Object.keys(SCEN)) {
  const out = []; for (const k of keys) out.push(await runScenario(k));
  apply.bg(true); apply.dog(true); apply.eco(true); apply.track(true); apply.motion('walk'); resetDog();
  return out;
}
function env() {
  const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
  return { url: location.href, version: VERSION, when: new Date().toISOString(), ua: navigator.userAgent, gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'n/a',
    nativeDPR: NATIVE_DPR, viewport: `${innerWidth}x${innerHeight}`, cores: navigator.hardwareConcurrency, deviceMemoryGB: navigator.deviceMemory ?? null, gpuTimer: !!tq,
    concurrent: localStorage.getItem('perfConcurrent') || '', heapTrend };
}
const report = () => ({ env: env(), results });
window.__perf = { runScenario, runAll, results: () => results, report, stats: () => stats(liveRows(240)), resources: () => resources(), apply, resetDog, gcLog, heapTrend, R };
const liveRows = (k) => { const c = (r) => r.last(k); const cols = [c(R.dt), c(R.cpu), c(R.calls), c(R.scalls), c(R.tris), c(R.anim), c(R.eco), c(R.cam), c(R.shadow), c(R.render)]; return cols[0].map((_, i) => cols.map((x) => x[i])); };

// ---- the panel ---------------------------------------------------------------------------------------------------------
let ui, graph, txt, tbl;
function onReady() {
  apply.bg(P.bg); apply.dog(P.dog); apply.eco(P.eco); apply.shadow(P.shadow); apply.track(P.track); apply.zoom(P.zoom); apply.motion(P.motion);
  window.__perfReady = true;
  if (!P.hud) return;
  ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;right:6px;top:6px;z-index:50;width:min(250px,46vw);max-height:50vh;overflow:auto;background:#1d1b24d0;color:#f3eef8;font:10px/1.3 ui-monospace,Menlo,Consolas,monospace;border-radius:10px;padding:6px 8px;touch-action:pan-y;user-select:none';
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) ui.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  const sel = (id, opts, v) => `<select id="${id}" style="font:11px system-ui;max-width:86px">${opts.map(([k, l]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const cb = (id, l) => `<label style="white-space:nowrap"><input type="checkbox" id="${id}" ${P[id] ? 'checked' : ''}>${l}</label>`;
  const btn = (id, l) => `<button id="${id}" style="font:11px system-ui;border:0;border-radius:6px;padding:2px 6px;margin:1px">${l}</button>`;
  ui.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="color:${VERSION === 'opt' ? '#9fe3a8' : '#ffc48a'}">${VERSION === 'opt' ? '최적화 버전' : '기존 버전'}</b>${btn('swap', VERSION === 'opt' ? '→ 기존' : '→ 최적화')}${btn('fold', localStorage.getItem('perfFold') === '0' ? '접기' : '펼치기')}</div>
  <canvas id="pg" width="240" height="36" style="width:100%;height:36px;background:#0004;border-radius:4px"></canvas><div id="pt"></div>
  <div id="pctl" style="display:${localStorage.getItem('perfFold') === '0' ? '' : 'none'}"><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${cb('bg', '배경')}${cb('dog', '강아지')}${cb('eco', '생물')}${cb('shadow', '그림자')}${cb('track', '카메라추적')}</div>
  <div style="margin-top:3px">동작 ${sel('motion', [['stand', '정지'], ['walk', '걷기'], ['run', '달리기']], P.motion)} 줌 <input id="zoom" type="range" min="0.2" max="0.3" step="0.01" value="${P.zoom}" style="width:70px;vertical-align:middle"><span id="zv">${Math.round(P.zoom * 100)}%</span></div>
  <div style="margin-top:3px">품질 ${sel('q', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['auto', 'Auto']], P.q)} DPR ${sel('dpr', [['tier', '품질 기본'], ['native', '기기값' + ` (${NATIVE_DPR})`], ['1', '1.0'], ['1.5', '1.5'], ['2', '2.0']], P.dpr)}</div>
  <div style="margin-top:4px">${btn('runAll', '측정 A~F')}${['A', 'B', 'C', 'D', 'E', 'F'].map((k) => btn('run' + k, k)).join('')}</div>
  <div>${btn('copy', '결과 복사')}${btn('send', 'PC로 보내기')}${btn('save', 'JSON 저장')}${btn('snap', '화면 저장(비교용)')}${btn('clear', '지우기')}</div>
  <div style="margin-top:3px">동시 작업 메모 <input id="conc" style="width:120px;font:11px system-ui" placeholder="예: 다른 Claude 작업 실행 중" value="${(localStorage.getItem('perfConcurrent') || '').replace(/"/g, '&quot;')}"></div>
  <div id="ptbl" style="margin-top:4px"></div></div>`;
  document.body.appendChild(ui); graph = ui.querySelector('#pg').getContext('2d'); txt = ui.querySelector('#pt'); tbl = ui.querySelector('#ptbl');
  const nav = (patch, path) => { const u = new URL(location.href); for (const [k, v] of Object.entries(patch)) u.searchParams.set(k, v); if (path) u.pathname = path; location.href = u.toString(); };
  const curParams = () => ({ bg: +P.bg, dog: +P.dog, eco: +P.eco, shadow: +P.shadow, track: +P.track, motion: P.motion, zoom: P.zoom, q: P.q, dpr: P.dpr });
  ui.addEventListener('input', (e) => { const el = e.target, id = el.id;
    if (['bg', 'dog', 'eco', 'shadow', 'track'].includes(id)) apply[id](el.checked);
    if (id === 'motion') apply.motion(el.value);
    if (id === 'zoom') { apply.zoom(+el.value); ui.querySelector('#zv').textContent = Math.round(el.value * 100) + '%'; }
    if (id === 'q') { if (VERSION === 'opt' && window.__perfSetQuality) { window.__perfSetQuality(el.value); P.q = el.value; history.replaceState(null, '', (() => { const u = new URL(location.href); u.searchParams.set('q', el.value); return u; })()); } else alert('품질 설정은 최적화 버전에만 있습니다(기존 버전은 원래 설정).'); }
    if (id === 'dpr') nav({ ...curParams(), dpr: el.value });
    if (id === 'conc') localStorage.setItem('perfConcurrent', el.value);
  });
  ui.addEventListener('click', async (e) => { const id = e.target.id; if (!id) return;
    if (id === 'swap') nav(curParams(), location.pathname.replace(VERSION === 'opt' ? '/opt/' : '/base/', VERSION === 'opt' ? '/base/' : '/opt/'));
    if (id === 'fold') { const c = ui.querySelector('#pctl'), open = c.style.display === 'none'; c.style.display = open ? '' : 'none'; e.target.textContent = open ? '접기' : '펼치기'; localStorage.setItem('perfFold', open ? '0' : '1'); }
    if (id === 'runAll') await runAll();
    if (/^run[A-F]$/.test(id)) await runScenario(id.slice(3));
    if (id === 'copy') { const t = JSON.stringify(report(), null, 1); try { await navigator.clipboard.writeText(t); e.target.textContent = '복사됨'; } catch { prompt('복사하세요', t); } }
    if (id === 'send') { e.target.textContent = '보내는 중…'; try { const r = await fetch('/perf-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report()) }); e.target.textContent = r.ok ? '보냄 ✓' : '실패 ' + r.status; } catch { e.target.textContent = '실패(서버 꺼짐?)'; } }
    if (id === 'save') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(report(), null, 1)], { type: 'application/json' })); a.download = `perf-${VERSION}-${Date.now()}.json`; a.click(); }
    if (id === 'snap') snapshot();
    if (id === 'clear') { results = []; render(); }
  });
  setInterval(render, 250);
}
// the comparison shot: the same composition (dog standing at its start, 20 %, no tracking) saved per version
async function snapshot() {
  apply.track(false); apply.motion('stand'); apply.zoom(0.2); resetDog(); await wait(1500);
  const cv = renderer.domElement; const url = await new Promise((res) => rafOrig(() => rafOrig(() => { window.__papercraft.post.render(0); res(cv.toDataURL('image/jpeg', 0.9)); })));
  try { localStorage.setItem('perfSnap-' + VERSION, url); } catch { /* quota */ }
  const a = document.createElement('a'); a.href = url; a.download = `snap-${VERSION}.jpg`; a.click();
  apply.track(P.track); apply.motion(P.motion);
}
function render() {
  if (!ui) return;
  const rows = liveRows(240); if (rows.length < 10) return; const s = stats(rows), r = resources();
  const g = graph, W = g.canvas.width, Hh = g.canvas.height, dts = R.dt.last(W), cpus = R.cpu.last(W), gp = R.gpu.last(W);
  g.clearRect(0, 0, W, Hh); const y = (ms) => Hh - Math.min(Hh, ms / 50 * Hh);
  g.strokeStyle = '#ffffff30'; for (const ms of [16.7, 33.3]) { g.beginPath(); g.moveTo(0, y(ms)); g.lineTo(W, y(ms)); g.stroke(); }
  const line = (arr, col) => { g.strokeStyle = col; g.beginPath(); arr.forEach((v, i) => (i ? g.lineTo(i + W - arr.length, y(v)) : g.moveTo(i + W - arr.length, y(v)))); g.stroke(); };
  line(cpus, '#7fb7ff'); if (gp.length) line(gp, '#c99bff'); line(dts, '#9fe3a8');
  const fmt = (v) => (v == null || Number.isNaN(v) ? 'n/a' : v);
  txt.innerHTML = `<b style="font-size:13px">${s.fps} fps</b> 중앙 ${s.median} · p95 ${s.p95} · p99 ${s.p99} · 최대 ${s.max}ms · 끊김 ${s.hitches}/240<br>`
    + `<span style="color:#7fb7ff">CPU ${s.cpu}ms</span> · <span style="color:#c99bff">GPU ${fmt(s.gpu)}ms</span> · 그림자 ${s.shadowCpu} · 렌더 ${s.renderCpu}<br>`
    + `애니 ${s.anim} · 생물 ${s.eco} · 카메라 ${s.cam}ms<br>`
    + `draw ${s.calls} (그림자 ${s.shadowCalls}) · tri ${(s.tris / 1000).toFixed(0)}k<br>`
    + `geo ${r.geometries} · tex ${r.textures} · prog ${fmt(r.programs)} · mesh ${r.meshes}<br>`
    + `DPR ${r.pixelRatio} (${r.drawingBuffer}) · 그림자맵 ${r.shadowMap} · ${window.__perfQuality?.() ?? '원래 품질'}<br>`
    + `힙 ${fmt(r.heapMB)}MB · GC ${gcLog.length}회 · 실행 ${Math.round((performance.now() - startedAt) / 1000)}s`;
  tbl.innerHTML = results.length ? `<table style="border-collapse:collapse;width:100%">` + `<tr style="color:#bbb"><td></td><td>fps</td><td>중앙</td><td>p95</td><td>p99</td><td>CPU</td><td>draw</td></tr>`
    + results.map((x) => `<tr><td>${x.version === 'opt' ? '최' : '기'}${x.scenario}</td><td>${x.fps}</td><td>${x.median}</td><td>${x.p95}</td><td>${x.p99}</td><td>${x.cpu}</td><td>${x.calls}</td></tr>`).join('') + '</table>' : '';
}
// tab hidden / back: the panel's own counters skip the gap (the scene handles its own pause)
document.addEventListener('visibilitychange', () => { if (!document.hidden) { prevTs = -1; } });
