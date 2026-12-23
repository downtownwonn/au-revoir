// [album-pre] (2026-12-15, user: "앨범도 미리 로딩해두게 해뒀으면 좋겠어") the album is made ready before the owner opens it.
//
//   const prep = startAlbumPrep({ busy, houseOpen })
//     busy():      the map is doing something that must not stutter (an unlock unfolding or queued, the time-lapse)
//     houseOpen(): the room is shown (the map is not): then the work runs at once, without waiting for idle time
//   prep.kick()   start (or restart after an import) now; called when the room opens and after photos are added
//   prep.state()  { phase, slices, longest, waitedMs, workMs, decoded, ... } (test hook window.__albumPrep)
//
// What it prepares (album-source.js prepareAlbum): the dog check of every photo (in a worker, app/photo-dog-worker.js)
// and its picture measures, each day's best photos, the leaves, and the first 6 leaves decoded. Everything that is cheap to
// keep is kept across launches (the measures in IndexedDB, the picks and pixel sizes in localStorage), so after a reload
// only the leaves are rebuilt and the first ones decoded.
//
// When: on the map, only after the garden intro / the opening and 10 s of quiet (2 s after a later busy spell), one small
// piece of work per idle callback; never while the opening, an unlock or the time-lapse runs. While the room is open: at once.
import { prepareAlbum, preparedSpreads, preparing, decodedCount } from './album-source.js?v=7';
import { setWorkGate } from '../memory-photos.js';

const QUIET_FIRST = 10000, QUIET_LATER = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const idle = () => new Promise((resolve) => (window.requestIdleCallback ? requestIdleCallback(resolve, { timeout: 1000 }) : setTimeout(resolve, 50)));

export function startAlbumPrep({ busy = () => false, houseOpen = () => false, name } = {}) {
  const S = { phase: 'waiting', marks: [], slices: 0, longest: 0, waitedMs: 0, workMs: 0, startedAt: 0, doneAt: 0, runs: 0, decoded: 0, spreads: 0 };
  let quietSince = null, firstQuiet = true, sliceStart = 0;
  const quietWaiters = new Set();
  const waitForQuiet = () => new Promise((resolve) => {
    const wake = () => { clearTimeout(timer); quietWaiters.delete(wake); resolve(); };
    const timer = setTimeout(wake, 400);
    quietWaiters.add(wake);
  });
  const mapBusy = () => {
    if (!window.__ready) return true;   // the map is still being built
    const opening = window.__openingState;
    if (opening && opening.phase && opening.phase !== 'end') return true;   // the first opening (door, pop-out, walk)
    try { return Boolean(busy()); } catch { return false; }
  };
  // Awaited before every piece of work. The time between two awaits is one slice (it runs on the main thread between
  // frames); its length is recorded so the longest one can be checked.
  async function step() {
    if (sliceStart) {
      const ms = performance.now() - sliceStart;
      S.slices++; S.workMs += ms; if (ms > S.longest) S.longest = ms;
    }
    const t0 = performance.now();
    for (;;) {
      if (houseOpen()) { await sleep(0); break; }
      if (mapBusy()) { quietSince = null; await waitForQuiet(); continue; }
      quietSince ??= performance.now();
      if (performance.now() - quietSince < (firstQuiet ? QUIET_FIRST : QUIET_LATER)) { await waitForQuiet(); continue; }
      firstQuiet = false;
      await idle();
      if (houseOpen() || !mapBusy()) break;
    }
    S.waitedMs += performance.now() - t0;
    sliceStart = performance.now();
    if (S.marks.length < 400) S.marks.push(Math.round(sliceStart));
  }
  setWorkGate(step);
  let run = null;
  function go() {
    run ??= (async () => {
      S.phase = 'running'; S.runs++; S.startedAt ||= performance.now();
      try {
        await step();   // the first wait: after the intro / opening + 10 s of quiet (or at once in the room)
        const spreads = await prepareAlbum({ step, name });
        if (sliceStart) { const ms = performance.now() - sliceStart; S.slices++; S.workMs += ms; if (ms > S.longest) S.longest = ms; }
        S.spreads = spreads?.length ?? 0; S.decoded = decodedCount();
        S.phase = preparedSpreads() ? 'ready' : 'stale';
        S.doneAt = performance.now();
      } catch (error) {
        console.warn('album: background preparation stopped', error);
        S.phase = 'failed';
      } finally { sliceStart = 0; run = null; }
    })();
    return run;
  }
  // photos added later (the onboarding's import finishing after this started, the album's "+", a re-import in settings):
  // prepare again, only what changed (unchanged days keep their pick, known photos their size and measures)
  setInterval(() => { if (!run && !preparedSpreads() && S.phase !== 'failed') go(); }, 5000);
  const api = {
    kick() {
      for (const wake of quietWaiters) wake();
      return !preparedSpreads() || preparing() ? go() : Promise.resolve();
    },
    ready: () => Boolean(preparedSpreads()),
    // longestWall: the longest stretch between two gate waits, wall time incl. awaits (IDB, the worker), not main-thread time
    state: () => ({ ...S, marks: S.marks.slice(), longest: undefined, longestWall: Math.round(S.longest), waitedMs: Math.round(S.waitedMs), workMs: Math.round(S.workMs), ready: Boolean(preparedSpreads()) }),
  };
  window.__albumPrep = api;
  go();
  return api;
}
