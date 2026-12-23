// AU REVOIR - test only (2026-12-09, user): watch the dog's day fast. ?speed=10 (or 3, 1..20) runs the world that many times
// faster: every drawn frame steps the harness clock speed x the real time in 1/30 s steps (__papercraft.step), so walking,
// the brain, outings, creatures and wind all run fast and stay correct (no big jumps through walls). A small ⏩ button
// above 🐕 cycles 1x / 3x / 10x. Mounted only in developer mode, with 1x as the default.
export function mountSpeedTest(parent) {
  const Q = new URLSearchParams(location.search);
  const pc = window.__papercraft, steps = [1, 3, 10];
  let speed = Math.min(20, Math.max(1, Q.has('speed') ? Number(Q.get('speed')) || 10 : 1)), last = performance.now(), on = false;
  const b = document.createElement('button');
  b.style.cssText = 'position:fixed;right:12px;bottom:calc(max(12px, env(safe-area-inset-bottom)) + 166px);z-index:31;width:44px;height:44px;border-radius:50%;border:0;background:#fffaf3ee;box-shadow:0 2px 10px #4a425026;font:600 13px system-ui;color:#6a5a7a;padding:0';
  b.setAttribute('aria-label', '테스트 배속');
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) b.addEventListener(ev, (e) => e.stopPropagation());
  parent.appendChild(b);
  const set = (s) => { speed = s; b.textContent = `${s}×`; if (s > 1 && !on) { on = true; pc.step(0, 30); last = performance.now(); } else if (s <= 1 && on) { on = false; pc.resume(); } };
  b.addEventListener('click', () => set(steps[(steps.indexOf(speed) + 1) % steps.length] ?? 1));
  // the steps before the last one of a draw skip the drawn-frame work (swaying, shadow trims): window.__subStep, set by a hook
  // that runs first in every step
  window.__map.H.stepHooks.unshift(() => { window.__subLeft = (window.__subLeft || 0) - 1; window.__subStep = window.__subLeft > 0; });
  const frame = (now) => { requestAnimationFrame(frame); const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); last = now;
    if (on) { const n = Math.max(1, Math.round(dt * speed * 30)); window.__subLeft = n; pc.step(n / 30, 30); } };
  requestAnimationFrame(frame); set(speed);
  return { set, get speed() { return speed; } };
}
