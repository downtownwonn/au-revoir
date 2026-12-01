// AU REVOIR main garden - steering the dog yourself.
//   tap the ground   the dog walks (or runs) there on a world-rules path (round bushes, benches and water, over the bridge)
//   🐾 button        a two-row strip: 걷기 / 달리기 (speed for moving), 자동 산책 on / off, then the motions
//                    (멈추기, 앉기, 엎드리기, 자기, 깨기, 냄새, 바닥 냄새, 기지개, 갸웃, 꼬리) in one row that scrolls sideways
// The strip and the settings sheet never show together (the UI stays within a quarter of the screen).
const CSS = `
.dg-ui { --ink:#4a4250; --mute:#8c8290; --acc:#7a6a92; font: 13px/1.35 system-ui, -apple-system, "Segoe UI", "Malgun Gothic", sans-serif; color: var(--ink); }
.dg-btn { position: fixed; left: 10px; bottom: max(10px, env(safe-area-inset-bottom)); z-index: 30; width: 40px; height: 40px; border-radius: 50%; border: 0; background: #fffaf3e6; box-shadow: 0 2px 8px #4a425022; font-size: 19px; cursor: pointer; }
.dg-btn[hidden] { display: none; }
.dg-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; background: #fffdf8f2; border-radius: 14px 14px 0 0; box-shadow: 0 -4px 18px #4a425022; padding: 6px 10px max(8px, env(safe-area-inset-bottom));
  max-width: 640px; margin: 0 auto; max-height: 25vh; overflow: hidden; box-sizing: border-box; transform: translateY(105%); transition: transform .22s ease; }
.dg-sheet.on { transform: none; }
.dg-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.dg-row label { color: var(--mute); font-size: 12px; white-space: nowrap; }
.dg-seg { display: flex; background: #f1ebe2; border-radius: 999px; padding: 2px; }
.dg-seg button, .dg-moves button { border: 0; background: none; border-radius: 999px; padding: 5px 10px; font: inherit; color: var(--ink); cursor: pointer; white-space: nowrap; }
.dg-seg button[aria-pressed="true"] { background: var(--acc); color: #fff; }
.dg-moves { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
.dg-moves::-webkit-scrollbar { display: none; }
.dg-moves button { background: #f1ebe2; flex: 0 0 auto; }
.dg-sw { display: flex; align-items: center; gap: 6px; border: 0; background: none; padding: 0; font: inherit; color: var(--ink); cursor: pointer; }
.dg-sw i { position: relative; width: 36px; height: 20px; border-radius: 999px; background: #d9d1c6; transition: background .15s; }
.dg-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; box-shadow: 0 1px 2px #0002; }
.dg-sw[aria-checked="true"] i { background: var(--acc); } .dg-sw[aria-checked="true"] i::after { left: 18px; }
.dg-x { margin-left: auto; border: 0; background: #f3eee6; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; color: var(--ink); font-size: 13px; }
@media (max-width: 400px) { .dg-seg button, .dg-moves button { padding: 4px 8px; font-size: 12px; } }
`;
const MOVES = [['stop', '멈추기'], ['sit', '앉기'], ['lie', '엎드리기'], ['sleep', '자기'], ['wake', '깨기'], ['sniff', '냄새'], ['sniffGround', '바닥 냄새'], ['stretch', '기지개'], ['tilt', '갸웃'], ['wag', '꼬리']];

export function mountDogUI({ canvas, act, goTo, getWalk, groundAt, onTarget = () => {}, closeSettings = () => {} }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'dg-ui';
  root.innerHTML = `
    <button class="dg-btn" aria-label="강아지 동작">🐾</button>
    <section class="dg-sheet" role="dialog" aria-label="강아지 동작">
      <div class="dg-row"><label>속도</label><div class="dg-seg" role="group" aria-label="속도"><button data-gait="walk">걷기</button><button data-gait="run">달리기</button></div>
        <button class="dg-sw" role="switch" aria-checked="false"><span>자동 산책</span><i></i></button><button class="dg-x" aria-label="닫기">✕</button></div>
      <div class="dg-moves" role="group" aria-label="동작">${MOVES.map(([k, n]) => `<button data-move="${k}">${n}</button>`).join('')}</div>
    </section>`;
  document.body.appendChild(root);
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  const $ = (q) => root.querySelector(q), sheet = $('.dg-sheet');
  const sync = () => { const w = getWalk(); for (const b of root.querySelectorAll('[data-gait]')) b.setAttribute('aria-pressed', b.dataset.gait === w.gait); $('.dg-sw').setAttribute('aria-checked', w.mode === 'auto'); };
  const open = (on) => { if (on) closeSettings(); sheet.classList.toggle('on', on); $('.dg-btn').hidden = on; sync(); };
  $('.dg-btn').addEventListener('click', () => open(true));
  $('.dg-x').addEventListener('click', () => open(false));
  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-gait]'), m = e.target.closest('[data-move]');
    if (g) act(g.dataset.gait); else if (m) act(m.dataset.move); else if (e.target.closest('.dg-sw')) act(getWalk().mode === 'auto' ? 'stop' : 'auto');
    sync();
  });
  document.querySelector('.gt-gear')?.addEventListener('click', () => open(false));   // the settings sheet takes the bottom
  // tap the ground: a short, still, single-finger press on the canvas
  const downs = new Map();
  canvas.addEventListener('pointerdown', (e) => downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), n: downs.size + 1 }));
  canvas.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId); if (!d || d.n > 1 || downs.size) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 450) return;
    const r = canvas.getBoundingClientRect(), p = groundAt((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (!p) return;
    if (goTo(p.x, p.z)) onTarget(p.x, p.z); sync();
  });
  canvas.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
  sync();
  return { open, sync, tap: (x, z) => { if (goTo(x, z)) onTarget(x, z); sync(); } };
}
