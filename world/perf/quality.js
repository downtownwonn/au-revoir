// Au revoir - graphics quality tiers for paper maps (perfkit, Performance v1.0; origin: performance-experiment/opt).
// Needs: the harness's frameBox() to read window.__perfPR() for its pixel ratio (patches/harness.js.diff), a PaperPost with
// the half-res patch (patches/paperkit-3d.js.diff), and setShadowBox from perfkit/shadow-box.js.
// Only the GPU-side costs change; the garden, the dog, the creatures, colours and light stay the same in every tier.
//
//            render DPR        shadow map  PCSS (blocker/filter)  MSAA  DOF taps
//   High     device, max 2.0   2048        16 / 24 (original)     4     40 (original)
//   Medium   device, max 1.5   2048        12 / 16                4     24
//   Low      1.0               1024        8 / 12                 0     16
//   Auto     starts at High; steps by MEASURED frame time (p90 over 2 s windows):
//            down when p90 > 20 ms twice in a row; up after 20 s of p90 <= 17.5 ms; a level that failed is not retried
//            for 60 s (then 120 s, ...), and after every change there is a 6 s cool-down, so it never flips back and forth.
//            If even Low cannot hold 60 fps, it settles on the highest level that holds a steady 30 fps.
//            Auto changes DPR, shadow map, MSAA and DOF live; it keeps the PCSS sample count of the level it started at
//            (changing it recompiles every material = a visible hitch).
export const TIERS = {
  high: { label: 'High', dprMax: 2, shadow: 2048, pcss: [16, 24], msaa: 4, taps: 40 },
  medium: { label: 'Medium', dprMax: 1.5, shadow: 2048, pcss: [12, 16], msaa: 4, taps: 24 },   // MSAA 2 at DPR 1.5 hit a driver slow path on Intel D3D11 (GPU 30 -> 230 ms); 4 costs no more here
  low: { label: 'Low', dprMax: 1, shadow: 1024, pcss: [8, 12], msaa: 0, taps: 16 },
};
const ORDER = ['low', 'medium', 'high'];
const HALF_DOF = new URLSearchParams(location.search).get('half') !== '0';
const HALF_AO = new URLSearchParams(location.search).get('hao') !== '0';

// 2026-12-01 (user): Auto judges against the app's 30 fps (fps option) and never goes below Medium (floor option): MSAA 4 and
// DPR >= 1.5 stay. Low is only ever chosen by hand (?q=low).
export function createQuality({ post, setShadowBox, nativeDPR = window.devicePixelRatio, initial = 'high', shadowHalf = 28, fps = 30, floor = 'medium', tiers = null, start = 'high', onLevel = null }) {
  // (2026-12-24, optional) tiers: a device's own table (same keys); start: the level Auto begins from; onLevel(level): told of
  // every level Auto steps to. Without them nothing changes.
  const T_ = tiers ?? TIERS;
  let mode = initial, level = initial === 'auto' ? start : initial, userDPR = window.__perfDPR ?? null;
  const st = { level, mode, changes: [] };
  const dprFor = (lv) => (userDPR != null ? userDPR : Math.min(nativeDPR, T_[lv].dprMax));
  window.__perfPR = () => dprFor(level);   // read by the harness's frameBox()

  function applyLevel(lv, { pcss = true } = {}) {
    const T = T_[lv]; level = lv; st.level = lv;
    const [b, f] = pcss ? T.pcss : (st.pcssNow || T.pcss);
    st.pcssNow = [b, f];
    setShadowBox(shadowHalf, T.shadow, { blocker: b, filter: f });
    if (post.rtScene.samples !== T.msaa) { post.rtScene.samples = T.msaa; post.rtScene.dispose(); }
    post.o.taps = T.taps;
    post.o.halfDof = HALF_DOF;   // every tier: the blur is low-frequency, the sharp area stays full-res (?half=0 = off)
    post.o.halfAo = HALF_AO;     // contact AO at half res + depth-aware upsample (?hao=0 = off)
    dispatchEvent(new Event('resize'));   // the harness re-reads the DPR and re-sizes the post chain (and its DOF taps)
  }

  // ---- Auto ----------------------------------------------------------------------------------------------------------
  let last = performance.now(), win = [], bad = 0, good = 0, cool = 0;
  const backoff = { high: 0, medium: 0, low: 0 }, banUntil = { high: 0, medium: 0, low: 0 }, p90Of = {};
  let settled = false;
  function tick() {
    requestAnimationFrame(tick);
    const now = performance.now(), dt = now - last; last = now;
    if (mode !== 'auto' || document.hidden || dt > (tiers ? 3000 : 500)) return;
    win.push(dt); if (win.reduce((a, x) => a + x, 0) < 2000) return;
    const s = [...win].sort((a, x) => a - x), p90 = s[Math.floor(0.9 * (s.length - 1))]; win = [];
    p90Of[level] = p90;
    if (now < cool) return;
    const i = ORDER.indexOf(level), lo = Math.max(0, ORDER.indexOf(floor)), budget = 1000 / fps;
    if (p90 > budget * 1.1) { good = 0; if (++bad >= 2) { bad = 0;
      if (i > lo) { backoff[level] = backoff[level] ? backoff[level] * 2 : 60000; banUntil[level] = now + backoff[level]; change(ORDER[i - 1], `p90 ${p90.toFixed(1)}ms > ${(budget * 1.1).toFixed(0)}`); }
      else settled = true; } }   // at the floor: stays (never below it)
    else if (p90 <= budget * 1.03) { bad = 0; if (++good >= 15 && i < 2 && now > banUntil[ORDER[i + 1]] && !settled) { good = 0; change(ORDER[i + 1], `p90 ${p90.toFixed(1)}ms 여유`); } }
    else { bad = 0; good = 0; }
  }
  function change(lv, why) { st.changes.push({ t: Math.round(performance.now() / 1000), from: level, to: lv, why }); applyLevel(lv, { pcss: false }); onLevel?.(lv); cool = performance.now() + 6000; win = []; }
  requestAnimationFrame(tick);

  applyLevel(level);
  return {
    st, TIERS: T_,
    set(m) { mode = m; st.mode = m; settled = false; bad = good = 0; if (m !== 'auto') applyLevel(m, tiers ? { pcss: false } : undefined); else applyLevel(start, tiers ? { pcss: false } : undefined); },
    setDPR(v) { userDPR = v; dispatchEvent(new Event('resize')); },
    label() { return mode === 'auto' ? `Auto→${T_[level].label}` : T_[level].label; },
  };
}
