// Au revoir app - presentation time-lapse of the unlock progression (2026-12-12, user: "기간이 지날수록 맵이 열리는 건
// 시연용으로 하나 만들어야 할 듯"). Only with ?demo=1 (the full world is prepared there): the demo panel (⏱) gets
// "시간 흐르게 보기". Nothing shows in normal use.
//
// It uses the real rules of app/progress.js: the fake days go through skipDay() (each day counts as a visit, like an owner
// who opens the app every day), so the ±30 % score dates move exactly as they would. A paper desk calendar flips its pages,
// the owner's period is a thin line with the 8 phase marks. The season follows the fake date (Mar–May spring, Jun–Aug
// summer, Sep–Nov autumn, Dec–Feb winter); the time of day stays 'day' (calmer than a day / night strobe at 2–5 days a
// second). When a phase comes due the clock stops, the zone unfolds with the usual unfold and sound, the dog runs to its
// play spot, then the clock goes on. Phase 8: a handwritten card "모든 곳이 열렸어요", then the world goes on to the
// period's last day and the clock stops.
//
// The owner's saved data is never touched for good: on start the real progress / setup / opening keys are copied to
// localStorage 'au-revoir-timelapse-backup' and the run is flagged in sessionStorage. A small inline script at the top of
// app/index.html ([timelapse]) puts the copy back on every load that is not the time-lapse's own start, so leaving (✕),
// reloading, or closing the tab all restore the real progress before progress.js reads it.
import { readSetup, saveSetup } from './setup.js';
import { soundReady } from './sound/index.js';   // [ob4] the reload drops the audio: the clock waits for one tap so the unfolds are heard
import { info, skipDay, currentPhase, shownPhase, resetProgress, counts, dueAt, periodEnd, PHASES } from './progress.js';

const BACKUP = 'au-revoir-timelapse-backup', RUN = 'au-revoir-timelapse', KEYS = ['au-revoir-progress', 'au-revoir-setup', 'au-revoir-opening'];
const DAY = 864e5, PERIOD_SECONDS = 34;   // the whole period's clock at 1× (2026-12-13: a talk needs 6 months in ~60–90 s, unfolds included)
const UNFOLD_RATE = 4;   // the unfold plays this much faster at 1× (same order and spring), × the speed button
const SPEED_KEY = 'au-revoir-timelapse-speed';
const SPEEDS = [0.5, 1, 2];
const seasonOf = (t) => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date(t).getMonth()];
const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

// ---- start / exit (both reload: the world is built from the progress at launch) ------------------------------------------------
function start() {
  const setup = readSetup();
  if (!setup) { alert('처음 설정을 먼저 해 주세요.'); return; }
  const backup = {}; for (const k of KEYS) { try { backup[k] = localStorage.getItem(k); } catch {} }
  try { localStorage.setItem(BACKUP, JSON.stringify(backup)); sessionStorage.setItem(RUN, 'starting'); } catch { alert('저장 공간을 쓸 수 없어 시연을 시작하지 못했어요.'); return; }
  resetProgress();   // fresh progress, period restarts now (on the copy)
  const s = readSetup(); try { localStorage.setItem('au-revoir-opening', String(s.startedAt)); } catch {}   // no opening replay
  location.reload();
}
function exit() { try { sessionStorage.setItem(RUN, 'leaving'); sessionStorage.removeItem(SPEED_KEY); } catch {} location.reload(); }   // the index.html guard restores

export function mountTimelapse({ PROG, busy, going = () => false, endPlay = () => {}, weather, setSeason, getSeason, lighting, H }) {
  const Q = new URLSearchParams(location.search);
  if (Q.get('demo') !== '1') return null;
  let running = false;
  try { running = sessionStorage.getItem(RUN) === 'running'; } catch {}
  // the start button in the existing demo panel (progress.js mountDemo)
  const addButton = () => { const p = document.querySelector('.pg-demo .pg-p'); if (!p) return false;
    const b = document.createElement('button'); b.textContent = running ? '시연 끝내기' : '시간 흐르게 보기'; b.className = 'pg-tl';
    b.onclick = (e) => { e.stopPropagation(); running ? exit() : start(); }; p.append(b); return true; };
  if (!addButton()) setTimeout(addButton, 500);
  window.__timelapse = { active: running, date: () => info()?.now ?? Date.now() };   // [timelapse] a real-date season / time rule must step aside while active
  if (!running) return null;

  // ---- the running time-lapse ---------------------------------------------------------------------------------------------
  const setup = readSetup(), t0 = setup.startedAt, tEnd = periodEnd(setup.startedAt, setup.months), periodDays = (tEnd - t0) / DAY;
  const ui = buildUI(); (document.querySelector('#map-hud') || document.body).append(ui.root);
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove']) ui.root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  let speed0 = 1; try { speed0 = SPEEDS.includes(Number(sessionStorage.getItem(SPEED_KEY))) ? Number(sessionStorage.getItem(SPEED_KEY)) : 1; } catch {}
  // warm: a few seconds before the clock starts; a reload (F5) mid-run resumes here, with any due unfold played first
  const S = { state: PROG.queue.length ? 'unfold' : 'warm', speed: speed0, acc: 0, wait: 2.0, endShown: (info()?.phase ?? 1) >= PHASES, lastFlip: 0 };
  lighting?.set?.('day', { instant: true });
  try { weather?.set?.('clear'); } catch {}   // the weather stays clear while the months fly by (the service rule steps aside: app/service.js [timelapse])
  const draw = (flip) => {
    const I = info(), now = I?.now ?? Date.now(), d = new Date(now);
    ui.setDate(d, flip && performance.now() - S.lastFlip > 180);
    if (flip) S.lastFlip = performance.now();
    const c = counts(), marks = [];
    for (let k = 2; k <= PHASES; k++) marks.push({ k, at: (dueAt(k, setup, c) - t0) / (tEnd - t0), reached: (I?.phase ?? 1) >= k });
    ui.setLine(Math.min(1, (now - t0) / (tEnd - t0)), marks);
    ui.setState(S.state, S.speed);
  };
  const followSeason = () => { const sn = seasonOf(info()?.now ?? Date.now()); if (sn !== getSeason()) setSeason(sn); };
  followSeason(); draw(false);

  // the clock runs on real time (performance.now): at a low frame rate the game's own dt is capped and would stretch the run
  let last = performance.now();
  H.onStep(() => {
    const nowMs = performance.now(), dt = Math.min(0.25, (nowMs - last) / 1000); last = nowMs;
    if (S.state === 'warm') { S.wait -= dt; if (S.wait <= 0 && soundReady()) S.state = 'run'; else if (S.wait <= 0) S.state = 'tap'; draw(false); return; }
    if (S.state === 'tap') { if (soundReady()) S.state = 'run'; draw(false); return; }   // [ob4]
    if (S.state === 'unfold') {
      if (busy() || going() || PROG.queue.length) { S.wait = 0.6 / S.speed; return; }
      S.wait -= dt; if (S.wait <= 0) { S.state = info().phase >= PHASES && !S.endShown ? 'end' : 'run'; if (S.state === 'end') { S.endShown = true; ui.endCard(); S.wait = Math.max(2.2, 3.6 / S.speed); } }
      return;
    }
    if (S.state === 'end') { S.wait -= dt; if (S.wait <= 0) S.state = 'run'; return; }
    if (S.state !== 'run') return;
    S.acc += dt * S.speed * periodDays / PERIOD_SECONDS;
    let flipped = false;
    while (S.acc >= 1) {
      S.acc -= 1;
      if ((info()?.now ?? 0) + DAY > tEnd + DAY / 2) { S.state = 'done'; break; }
      skipDay(); flipped = true;
      const p = currentPhase();
      if (p > shownPhase() && p <= 7) { endPlay(); PROG.check(); S.state = 'unfold'; S.wait = 1.6; break; }   // the dog leaves its last play spot for the new zone (the unfold queue waits for the play otherwise)
      if (p >= PHASES && !S.endShown) { S.state = 'unfold'; S.wait = 0.8; break; }
    }
    if (flipped) { followSeason(); draw(true); }
  });

  ui.onPause = () => { if (S.state === 'run') S.state = 'paused'; else if (S.state === 'paused') S.state = 'run'; draw(false); };
  ui.onSpeed = () => { S.speed = SPEEDS[(SPEEDS.indexOf(S.speed) + 1) % SPEEDS.length]; try { sessionStorage.setItem(SPEED_KEY, S.speed); } catch {} draw(false); };
  ui.onRestart = () => { if (confirm('시연을 처음부터 다시 볼까요?')) { try { sessionStorage.setItem(RUN, 'starting'); } catch {} resetProgress(); const s = readSetup(); try { localStorage.setItem('au-revoir-opening', String(s.startedAt)); } catch {} location.reload(); } };
  ui.onExit = exit;
  window.__timelapse = { active: true, date: () => info()?.now ?? Date.now(), state: () => S.state, unfoldRate: () => UNFOLD_RATE * S.speed,
    speed: (v) => { if (SPEEDS.includes(v)) { S.speed = v; try { sessionStorage.setItem(SPEED_KEY, v); } catch {} } draw(false); } };
  return window.__timelapse;
}

// ---- the paper desk calendar -----------------------------------------------------------------------------------------------
function buildUI() {
  const root = document.createElement('div');
  root.className = 'tl';
  root.innerHTML = `<style>
.tl { position: absolute; left: 10px; top: calc(max(10px, env(safe-area-inset-top)) + 140px); z-index: 22; width: 104px; font-family: AlbumHand, AlbumHandFull, 'Malgun Gothic', cursive; color: #4b3a2c; user-select: none; }
.tl-cal { position: relative; perspective: 260px; }
.tl-cal::after { content: ''; position: absolute; left: 10%; right: 10%; bottom: -7px; height: 9px; background: #a87d58; clip-path: polygon(6% 0, 94% 0, 100% 100%, 0 100%); filter: drop-shadow(0 2px 2px #3b26163d); z-index: -1; }
.tl-rings { position: absolute; left: 14px; right: 14px; top: -5px; height: 10px; z-index: 3;
  background: radial-gradient(circle at 50% 70%, #8e8778 0 2.6px, #0000 3px) 0 0 / 15px 100% repeat-x; filter: drop-shadow(0 1px 0 #fff8); }
.tl-page, .tl-flip { position: relative; box-sizing: border-box; height: 108px; padding: 9px 6px 6px; text-align: center; border-radius: 3px 3px 2px 2px;
  background: linear-gradient(#fffaf0, #f7ecd8); box-shadow: 0 1px 0 #fff inset, 0 3px 8px #3b26162e, 0 0 0 1px #e4d3b6; }
.tl-page::before, .tl-flip::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 22px; border-radius: 3px 3px 0 0; background: #d98f7d; }
.tl-mon { position: relative; display: block; height: 22px; margin: -9px -6px 2px; line-height: 24px; color: #fff8ef; font-size: 16px; }
.tl-day { display: block; font-size: 46px; line-height: 46px; }
.tl-wk { display: block; font-size: 15px; color: #8a7360; }
.tl-flip { position: absolute; inset: 0; transform-origin: 50% 0; animation: tl-flip .26s ease-in forwards; z-index: 2; pointer-events: none; }
@keyframes tl-flip { to { transform: rotateX(-105deg); opacity: .2; } }
.tl-line { position: relative; height: 18px; margin: 12px 2px 0; }
.tl-line::before { content: ''; position: absolute; left: 0; right: 0; top: 8px; height: 2px; border-radius: 1px; background: #c9b294; }
.tl-fill { position: absolute; left: 0; top: 8px; height: 2px; border-radius: 1px; background: #d98f7d; }
.tl-mark { position: absolute; top: 4px; width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: #fffaf0; box-shadow: 0 0 0 1.5px #b79c7a; }
.tl-mark.on { background: #8faa76; box-shadow: 0 0 0 1.5px #6f8a58; }
.tl-now { position: absolute; top: 1px; width: 2px; height: 16px; margin-left: -1px; border-radius: 1px; background: #c0604c; }
.tl-ctl { display: flex; gap: 4px; margin-top: 6px; }
.tl-ctl button { flex: 1; height: 30px; padding: 0; border: 0; border-radius: 6px; background: #fbf3e4; box-shadow: 0 1px 0 #fff inset, 0 2px 4px #3b26162a, 0 0 0 1px #e4d3b6;
  font: 15px/1 AlbumHand, AlbumHandFull, 'Malgun Gothic', cursive; color: #4b3a2c; cursor: pointer; }
.tl-state { margin-top: 4px; font-size: 13px; text-align: center; color: #8a7360; min-height: 15px; }
.tl-end { position: fixed; left: 50%; top: 38%; translate: -50% -50%; z-index: 40; padding: 18px 28px 14px; border-radius: 3px; background: linear-gradient(#fffaf0, #f4e7cf);
  box-shadow: 0 10px 30px #3b261640, 0 0 0 1px #e4d3b6; font: 30px/1.2 AlbumHand, AlbumHandFull, 'Malgun Gothic', cursive; color: #5a3d27; white-space: nowrap; rotate: -2deg;
  animation: tl-card 4.2s ease both; pointer-events: none; }
@keyframes tl-card { 0% { opacity: 0; scale: .8; } 12% { opacity: 1; scale: 1; } 85% { opacity: 1; } 100% { opacity: 0; } }
</style>
<div class="tl-cal"><span class="tl-rings"></span><div class="tl-page"><span class="tl-mon"></span><span class="tl-day"></span><span class="tl-wk"></span></div></div>
<div class="tl-line" aria-hidden="true"><span class="tl-fill"></span><span class="tl-now"></span></div>
<div class="tl-ctl"><button class="tl-p" aria-label="멈추기">❚❚</button><button class="tl-s" aria-label="빠르기">1×</button><button class="tl-r" aria-label="처음부터">↺</button><button class="tl-x" aria-label="시연 끝내기">✕</button></div>
<div class="tl-state" role="status"></div>`;
  const $ = (s) => root.querySelector(s);
  const page = $('.tl-page'), mon = $('.tl-mon'), day = $('.tl-day'), wk = $('.tl-wk'), line = $('.tl-line'), fill = $('.tl-fill'), nowMark = $('.tl-now'), state = $('.tl-state');
  const api = { root, onPause: null, onSpeed: null, onRestart: null, onExit: null };
  api.setDate = (d, animate) => {
    if (animate) { const old = page.cloneNode(true); old.className = 'tl-flip'; page.parentElement.append(old); setTimeout(() => old.remove(), 280); }
    mon.textContent = `${d.getFullYear() % 100}년 ${d.getMonth() + 1}월`; day.textContent = d.getDate(); wk.textContent = WEEK[d.getDay()];
  };
  const marks = new Map();
  api.setLine = (f, list) => {
    fill.style.width = nowMark.style.left = `${f * 100}%`;
    for (const m of list) { let el = marks.get(m.k); if (!el) { el = document.createElement('span'); el.className = 'tl-mark'; el.title = `${m.k}단계`; line.append(el); marks.set(m.k, el); }
      el.style.left = `${Math.min(1, m.at) * 100}%`; el.classList.toggle('on', m.reached); }
  };
  api.setState = (s, speed) => {
    $('.tl-p').textContent = s === 'paused' ? '▶' : '❚❚'; $('.tl-p').setAttribute('aria-label', s === 'paused' ? '다시 흐르게' : '멈추기');
    $('.tl-s').textContent = `${speed}×`;
    state.textContent = { warm: '곧 시작해요', tap: '화면을 한 번 눌러 주세요', run: '', paused: '멈춤', unfold: '새 곳이 열려요', end: '', done: '기간이 끝났어요' }[s] ?? '';
  };
  api.endCard = () => { const c = document.createElement('div'); c.className = 'tl-end'; c.textContent = '모든 곳이 열렸어요'; document.body.append(c); setTimeout(() => c.remove(), 4300); };
  $('.tl-p').onclick = () => api.onPause?.(); $('.tl-s').onclick = () => api.onSpeed?.(); $('.tl-r').onclick = () => api.onRestart?.(); $('.tl-x').onclick = () => api.onExit?.();
  return api;
}
