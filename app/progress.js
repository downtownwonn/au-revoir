// Au revoir app - unlock progression (2026-12-11). One small module: the 8 phases, the score that moves their dates,
// the saved state and the demo clock. blockout.js / ia-ui.js / welcome.js only call into it (marked "[progress]").
//
// Phases: the owner's period (3–9 whole months from setup.startedAt) is cut into 8 equal steps.
//   phase 1 = the garden (open at once), phases 2-7 = the zones in T.UNLOCK order, phase 8 = PHASE8 (empty slot, below).
// Base date of phase k (1..8): start + (k - 1) / 8 * period.
// Moved date:  due_k = start + base_k * (1 + SHIFT * (1 - 2 * score_k))      (base_k = time from start to the base date)
//   score_k 0 -> 30 % later, 0.5 -> on the base date, 1 -> 30 % earlier. So every phase opens in the end, never more
//   than 30 % off its base, and the 8 steps keep their even spacing (the same score scales them all alike).
// score_k (0..1) = WEIGHTS-weighted mean of three parts, each counted against what is expected BY phase k's base date:
//   visits   = days the app was opened           / (TARGET.visitShare * days to base_k)
//   memories = letters + photos / PHOTOS_PER_MEMORY / (TARGET.memoriesPerWeek * weeks to base_k)
//   care     = touches / choices / name calls    / (TARGET.carePerDay * days to base_k)   (at most CARE_PER_DAY a day)
// Every part is capped at 1. The counts only grow, so a date only moves earlier as the owner keeps coming back.
// Once a phase has been reached it stays (`reached` is saved), and `shown` remembers which unfolds were played.
//
// Demo mode (?demo=1): a small folded button with "하루 지나기" / "다음 단계" / "처음부터". It only moves the clock this
// module reads (`demoOffset`); the rules are the same. ?progress=reset clears the progress (and restarts the period now).
import { readSetup, saveSetup } from './setup.js';

export const WEIGHTS = { visits: 0.4, memories: 0.3, care: 0.3 };
export const TARGET = { visitShare: 0.6, memoriesPerWeek: 1.5, carePerDay: 3 };
export const SHIFT = 0.3, PHASES = 8, PHOTOS_PER_MEMORY = 5, CARE_PER_DAY = 10;
const KEY = 'au-revoir-progress', LETTERS = 'aurevoir.house.letter.v1:', DAY = 864e5;

// ---- pure date math (also used by the node check: progress-check.mjs) ------------------------------------------------------
export function periodEnd(startedAt, months) {   // same calendar rule as setup.js phaseAt
  const end = new Date(startedAt), day = end.getDate();
  end.setDate(1); end.setMonth(end.getMonth() + months);
  end.setDate(Math.min(day, new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()));
  return end.getTime();
}
export function baseOffset(k, setup) { return (k - 1) / PHASES * (periodEnd(setup.startedAt, setup.months) - setup.startedAt); }
export function scoreFor(k, setup, counts) {
  const days = Math.max(1, baseOffset(k, setup) / DAY), part = (v, want) => Math.min(1, Math.max(0, v) / Math.max(1e-9, want));
  const memories = (counts.letters || 0) + (counts.photos || 0) / PHOTOS_PER_MEMORY;
  const s = WEIGHTS.visits * part(counts.visits || 0, TARGET.visitShare * days)
    + WEIGHTS.memories * part(memories, TARGET.memoriesPerWeek * days / 7)
    + WEIGHTS.care * part(counts.care || 0, TARGET.carePerDay * days);
  return s / (WEIGHTS.visits + WEIGHTS.memories + WEIGHTS.care);
}
export function dueAt(k, setup, counts) { return setup.startedAt + baseOffset(k, setup) * (1 + SHIFT * (1 - 2 * scoreFor(k, setup, counts))); }
export function phaseFor(setup, counts, now) {
  let p = 1;
  for (let k = 2; k <= PHASES; k++) if (now >= dueAt(k, setup, counts)) p = k; else break;
  return p;
}

// ---- saved state ----------------------------------------------------------------------------------------------------------
const valid = (s) => s && Number.isInteger(s.months) && s.months >= 3 && s.months <= 9 && Number.isFinite(s.startedAt);   // any whole month 3–9 (2026-12-12)
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === 'object') return v; } catch {} return {}; }
let S = load();
S.visits ||= []; S.care ||= {}; S.reached ||= 1; S.shown ||= 1; S.demoOffset ||= 0; S.photos ||= 0;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
export const now = () => Date.now() + (S.demoOffset || 0);
const dayKey = (t) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };

function countLetters() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(LETTERS)) n++; } catch {} return n; }
export function counts() { return { visits: S.visits.length, letters: countLetters(), photos: S.photos, care: Object.values(S.care).reduce((a, b) => a + b, 0) }; }

export function noteVisit() { const d = dayKey(now()); if (!S.visits.includes(d)) { S.visits.push(d); save(); } }
export function noteCare() { const d = dayKey(now()); if ((S.care[d] || 0) >= CARE_PER_DAY) return; S.care[d] = (S.care[d] || 0) + 1; save(); }
// photos live in IndexedDB (app/memory-photos.js): counted asynchronously, the last count is saved for the next launch
export async function refreshPhotos() { try { const { listPhotos } = await import('./memory-photos.js'); S.photos = (await listPhotos()).length; save(); } catch {} return S.photos; }

// the phase the owner has reached (never goes back); 1 without a setup (test links)
export function currentPhase() {
  const setup = readSetup(); if (!valid(setup)) return 1;
  S.reached = Math.max(S.reached, phaseFor(setup, counts(), now())); save();
  return S.reached;
}
export function shownPhase() { return Math.min(S.shown, S.reached); }
export function markShown(phase) { S.shown = Math.max(S.shown, phase); save(); }
export function info() { const setup = readSetup(); if (!valid(setup)) return null; const c = counts(), k = Math.min(PHASES, currentPhase() + 1);
  return { phase: S.reached, shown: S.shown, counts: c, next: S.reached < PHASES ? { phase: k, due: dueAt(k, setup, c), base: setup.startedAt + baseOffset(k, setup), score: scoreFor(k, setup, c) } : null, now: now(), demoOffset: S.demoOffset }; }

// ---- phase 8: not decided yet (lead, 2026-12-06). The world goes on; no goodbye scene. ----------------------------------------
// Called once when phase 8 is reached (and on every later launch while it is the current phase). Does nothing yet.
export function PHASE8(/* { H, dog, say } */) {}

// ---- demo clock -----------------------------------------------------------------------------------------------------------
export function skipDay() { S.demoOffset += DAY; save(); noteVisit(); return currentPhase(); }
export function skipToNext() {   // move the clock just past the next phase's (score-moved) date
  const setup = readSetup(); if (!valid(setup) || S.reached >= PHASES) return S.reached;
  const due = dueAt(S.reached + 1, setup, counts());
  if (now() < due) S.demoOffset += due - now() + 6e4;
  save(); noteVisit(); return currentPhase();
}
export function resetProgress() {
  try { localStorage.removeItem(KEY); } catch {}
  const setup = readSetup(); if (valid(setup)) try { saveSetup({ ...setup, startedAt: Date.now() }); } catch {}
  S = { visits: [], care: {}, reached: 1, shown: 1, demoOffset: 0, photos: 0 };
}

// ---- in the map (called from blockout.js) ---------------------------------------------------------------------------------
// test URLs (?unlock=) leave the progress alone. Returns how many zones to build lit at launch and which to unfold.
export function launchPlan({ testUnlock }) {
  const Q = new URLSearchParams(location.search);
  if (Q.get('progress') === 'reset') { resetProgress(); Q.delete('progress'); history.replaceState(null, '', location.pathname + (Q.size ? '?' + Q : '')); }
  // ?demo=1 starts in the full world (garden lit, the other zones folded and dark), so "다음 단계" unfolds at once, no reload
  const world = Q.get('demo') === '1';
  if (testUnlock) return { lit: null, pending: [], world: false };   // ?unlock= tests keep their own start
  noteVisit();
  const phase = currentPhase(), shown = shownPhase();
  const lit = Math.min(7, shown, phase);
  return { lit, world, pending: Array.from({ length: Math.max(0, Math.min(7, phase) - lit) }, (_, i) => lit + 1 + i) };
}

// unlock: the map's unlock(zone); busy: true while an unfold or the after-unlock play runs; zones: T.UNLOCK
export function mountProgress({ unlock, busy, zones, gardenOnly, active, H, say }) {
  refreshPhotos();
  const queue = [];
  let wait = 2.5;   // after the first frame (and the garden's own intro) before the first unfold
  const play = (phase) => { if (phase <= 7 && !queue.includes(phase)) queue.push(phase); };
  const check = () => {   // a phase that came due while the app is open
    if (!active) return;
    const p = currentPhase();
    if (p >= PHASES) PHASE8({ H, say });
    if (gardenOnly && p > 1 && shownPhase() < p) { say?.('', '새 곳이 열려요…'); setTimeout(() => location.reload(), 900); return; }   // the garden-only start has no outer world built
    for (let k = shownPhase() + 1; k <= Math.min(7, p); k++) play(k);
  };
  H.onStep((t, dt) => {
    if (wait > 0) { wait -= dt; return; }
    if (!queue.length || busy()) return;
    const k = queue.shift(); markShown(k); unlock(zones[k - 1]); wait = 1.5;
  });
  if (active) { setInterval(check, 60e3); if (currentPhase() >= PHASES) PHASE8({ H, say }); }
  if (new URLSearchParams(location.search).get('demo') === '1') mountDemo({ check, active });
  return { play, check, queue };
}

function mountDemo({ check, active }) {
  const box = document.createElement('div');
  box.className = 'pg-demo';
  box.innerHTML = `<style>
.pg-demo { position: fixed; left: 9px; top: calc(max(10px, env(safe-area-inset-top)) + 96px); z-index: 21; font: 12px/1.3 system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #4a4250; }
.pg-demo > button { width: 34px; height: 34px; border: 0; border-radius: 50%; background: #fffaf3ee; box-shadow: 0 2px 8px #4a425026; font-size: 15px; cursor: pointer; }
.pg-demo .pg-p { margin-top: 6px; width: 148px; padding: 8px; border-radius: 12px; background: #fffdf8f2; box-shadow: 0 2px 10px #4a425026; }
.pg-demo .pg-p button { display: block; width: 100%; margin-top: 5px; padding: 6px 0; border: 0; border-radius: 9px; background: #f1ebe2; font: inherit; color: inherit; cursor: pointer; }
.pg-demo .pg-s { color: #8c8290; }</style>
<button aria-label="시연">⏱</button><div class="pg-p" hidden><div class="pg-s"></div><button data-k="day">하루 지나기</button><button data-k="next">다음 단계</button><button data-k="reset">처음부터</button></div>`;
  document.body.append(box);
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove']) box.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  const panel = box.querySelector('.pg-p'), stat = box.querySelector('.pg-s');
  const show = () => { const I = info(); if (!I) { stat.textContent = '처음 설정을 먼저 해 주세요.'; return; }
    const d = new Date(I.now), days = Math.round(I.demoOffset / DAY);
    stat.innerHTML = `${I.phase} / ${PHASES} 단계 · ${d.getMonth() + 1}월 ${d.getDate()}일${days ? ` (+${days}일)` : ''}` + (I.next ? `<br>다음: ${Math.max(0, Math.ceil((I.next.due - I.now) / DAY))}일 뒤 · 점수 ${Math.round(I.next.score * 100)}` : '<br>모두 열렸어요'); };
  box.querySelector('button').onclick = () => { panel.hidden = !panel.hidden; show(); };
  panel.onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'day') skipDay(); else if (k === 'next') skipToNext();
    else if (k === 'reset') { if (!confirm('진행을 처음으로 되돌릴까요?')) return; resetProgress(); const Q = new URLSearchParams(location.search); Q.delete('unlock'); Q.delete('world'); location.search = Q.toString(); return; }
    show(); if (active) check(); };
}
