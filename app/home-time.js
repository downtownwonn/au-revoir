// Au revoir app - home / outside schedule (2026-12-13, user): the dog spends stretches of real time at home (inside the
// cottage, asleep on its cushion in the room; no dog on the map) and outside (on the map; the room shows the empty
// cushion). The stretches alternate. The home share falls with the unlock phase: phase 1 about half and half, down to
// home : outside = 3 : 7 at the last phase (linear by phase); at night a little more home (+0.1).
//
//   mean home stretch  = share × CYCLE minutes, mean outside stretch = (1 − share) × CYCLE (CYCLE = 10.5 min);
//   each stretch is drawn from 0.7–1.3 × its mean. Phase 1: home 5.3 / out 5.3 min; phase 4: 4.3 / 6.2; phase 8: 3.2 / 7.4.
//
// Real time (Date.now), saved in localStorage 'au-revoir-home' = { where, since, until }, so a reload keeps where the dog
// is and until when; time that passed while the app was closed is caught up stretch by stretch. The map (app/home-door.js)
// asks due() and does the walk in / pop out when the dog is free; it never interrupts a touch, menu, unlock or outing.
// ?home=fast scales the minutes to seconds (× 1/20) for tests; ?home=out / ?home=in force a start.
export const KEY = 'au-revoir-home';
export const PHASES = 8;
export const CYCLE = 10.5;   // minutes: one home + one outside stretch on average
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** the share of time at home for an unlock phase (1..8), a little more at night */
export function homeShare(phase, night = false) {
  const p = clamp(phase || 1, 1, PHASES);
  return clamp(0.5 - 0.2 * (p - 1) / (PHASES - 1) + (night ? 0.1 : 0), 0.2, 0.7);
}

/** mean minutes of a stretch at home / outside */
export function meanMinutes(where, phase, night = false) {
  const share = homeShare(phase, night);
  return (where === 'home' ? share : 1 - share) * CYCLE;
}

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if ((s?.where === 'home' || s?.where === 'out') && Number.isFinite(s.until) && Number.isFinite(s.since)) return s;
  } catch {}
  return null;
}

export function createHomeTime({ phase = () => 1, night = () => false, scale = 1, now = () => Date.now(), rand = Math.random, start = null } = {}) {
  const length = (where, at) => meanMinutes(where, phase(), night()) * (0.7 + 0.6 * rand()) * 60e3 / scale;
  const stretch = (where, at) => ({ where, since: at, until: at + length(where, at) });
  let S = read();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  if (start === 'home' || start === 'out') S = stretch(start, now());
  if (!S) S = stretch('out', now());
  for (let i = 0; i < 400 && S.until <= now(); i++) S = stretch(S.where === 'home' ? 'out' : 'home', S.until);   // caught up while closed
  if (S.until <= now()) S = stretch(S.where, now());
  save();
  return {
    get where() { return S.where; },
    get until() { return S.until; },
    get since() { return S.since; },
    /** the current stretch is over (the dog should switch when it is free) */
    due() { return now() >= S.until; },
    /** switch now (the map does it when the dog is free): the next stretch starts from now */
    flip() { S = stretch(S.where === 'home' ? 'out' : 'home', now()); save(); return S.where; },
    /** demo / time-lapse: be there now, for a normal stretch */
    set(where) { if (where !== 'home' && where !== 'out') return; S = stretch(where, now()); save(); },
    /** (tests) the numbers for a phase */
    table: (p) => ({ phase: p, share: homeShare(p), home: meanMinutes('home', p), out: meanMinutes('out', p),
      nightShare: homeShare(p, true), nightHome: meanMinutes('home', p, true), nightOut: meanMinutes('out', p, true) }),
  };
}
