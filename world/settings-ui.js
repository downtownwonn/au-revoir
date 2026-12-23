// Au revoir - Settings (season experiment): row 1 계절 + close, row 2 시간대 + 바람, row 3 정원 테마 ›. Three rows, so the open
// menu stays under a quarter of the screen (the title row was folded into the season row).
// (garden-light-experiment copy of garden-theme-experiment/settings-ui.js)
// Garden theme picker: Plain DOM over the walk canvas; no framework.
// Tap a card: the walk behind recolours (preview, nothing saved). 적용: save and close. 취소 / ✕ / Esc / back: restore.
// Input on the UI never reaches the dog camera (it listens on window for pinch / wheel).

const CSS = `
/* test-page rule: UI covers at most 1/4 of the play screen -> one compact strip, capped at 25vh */
.gt-ui { --ink:#4a4250; --mute:#8c8290; --card:#fffdf8; --line:#ece5da; --acc:#7a6a92; --th: clamp(40px, 7.5vh, 60px); font: 13px/1.35 system-ui, -apple-system, "Segoe UI", "Malgun Gothic", sans-serif; color: var(--ink); }
.gt-gear { position: fixed; top: max(10px, env(safe-area-inset-top)); right: 10px; z-index: 30; width: 38px; height: 38px; border-radius: 50%; border: 0;
  background: #fffaf3e6; box-shadow: 0 2px 8px #4a425022; display: grid; place-items: center; cursor: pointer; color: var(--ink); }
.gt-gear[hidden] { display: none; }
.gt-gear svg { width: 19px; height: 19px; }
.gt-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; background: #fffdf8f2; border-radius: 14px 14px 0 0; box-shadow: 0 -4px 18px #4a425022;
  padding: 6px 10px max(8px, env(safe-area-inset-bottom)); max-height: 25vh; overflow: hidden; box-sizing: border-box;
  transform: translateY(105%); transition: transform .22s ease; max-width: 640px; margin: 0 auto; }
.gt-sheet.on { transform: none; }
.gt-head { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; min-height: 30px; }
.gt-head h2 { margin: 0; font-size: 14px; font-weight: 650; white-space: nowrap; }
.gt-x { margin-left: auto; border: 0; background: #f3eee6; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; color: var(--ink); font-size: 13px; }
.gt-back { border: 0; background: none; cursor: pointer; color: var(--ink); font-size: 18px; padding: 0 2px; line-height: 1; }
.gt-row { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: #f6f1ea; border-radius: 10px; padding: 9px 12px; cursor: pointer; font: inherit; color: inherit; text-align: left; }
.gt-row b { font-weight: 600; } .gt-row span { margin-left: auto; color: var(--mute); } .gt-row i { color: var(--mute); font-style: normal; }
.gt-btns { margin-left: auto; display: flex; gap: 6px; }
.gt-btns button { border: 0; border-radius: 999px; padding: 6px 13px; font: inherit; font-weight: 600; cursor: pointer; }
.gt-cancel { background: #f1ebe2; color: var(--ink); } .gt-apply { background: var(--acc); color: #fff; }
.gt-apply:disabled { opacity: .45; cursor: default; }
.gt-cards { display: flex; gap: 8px; overflow-x: auto; padding: 3px 3px 2px; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.gt-cards::-webkit-scrollbar { display: none; }
.gt-card { flex: 0 0 auto; width: calc(var(--th) + 8px); border: 0; padding: 0; background: none; cursor: pointer; font: inherit; color: inherit; text-align: center; }
.gt-card .im { display: block; position: relative; width: var(--th); height: var(--th); margin: 0 auto; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px var(--line); background: #eee8de; }
.gt-card img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 62%; display: block; }
.gt-card[aria-pressed="true"] .im { box-shadow: 0 0 0 2.5px var(--acc); }
.gt-card .nm { display: block; margin-top: 3px; font-size: 11px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gt-badge { position: absolute; left: 0; right: 0; bottom: 0; background: #4a4250b3; color: #fff; font-size: 9px; padding: 1px 0; text-align: center; }
.gt-check { position: absolute; right: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--acc); color: #fff; display: none; place-items: center; font-size: 10px; }
.gt-card[aria-pressed="true"] .gt-check { display: grid; }
.gt-toast { position: fixed; left: 50%; top: 12px; transform: translate(-50%, -8px); z-index: 32; background: #4a4250e6; color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 12px; white-space: nowrap; opacity: 0; transition: .2s; pointer-events: none; }
.gt-toast.on { opacity: 1; transform: translate(-50%, 0); }
@media (min-width: 560px) { .gt-cards { justify-content: center; } }
.gt-quick { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; flex-wrap: nowrap; }
.gt-quick label { color: var(--mute); font-size: 12px; white-space: nowrap; }
.gt-seg { display: flex; background: #f1ebe2; border-radius: 999px; padding: 2px; }
.gt-seg button { border: 0; background: none; border-radius: 999px; padding: 5px 10px; font: inherit; color: var(--ink); cursor: pointer; white-space: nowrap; }
.gt-seg button[aria-pressed="true"] { background: var(--acc); color: #fff; }
.gt-sw { margin-left: auto; display: flex; align-items: center; gap: 6px; border: 0; background: none; padding: 0; font: inherit; color: var(--ink); cursor: pointer; }
.gt-sw i { position: relative; width: 36px; height: 20px; border-radius: 999px; background: #d9d1c6; transition: background .15s; }
.gt-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; box-shadow: 0 1px 2px #0002; }
.gt-sw[aria-checked="true"] i { background: var(--acc); } .gt-sw[aria-checked="true"] i::after { left: 18px; }
.gt-sheet.gt-settings .gt-head { min-height: 26px; margin-bottom: 4px; }
/* weather experiment: three rows (계절 + 테마, 시간대 + 바람, 날씨 + 세기) */
.gt-mini { margin-left: auto; border: 0; background: #f1ebe2; border-radius: 999px; padding: 5px 10px; font: inherit; color: var(--ink); cursor: pointer; white-space: nowrap; }
.gt-mini + .gt-x { margin-left: 4px; }
.gt-levels { margin-left: auto; } .gt-levels[aria-disabled="true"] { opacity: .4; pointer-events: none; }
@media (max-width: 400px) { .gt-seg button { padding: 4px 7px; font-size: 12px; } .gt-mini { padding: 4px 8px; font-size: 12px; } .gt-quick label { font-size: 11px; } }
`;

const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

export function mountThemeUI({ store, themes, thumb = (t) => `./thumbs/${t.id}.jpg`, times = [], getTime = () => null, setTime = () => {}, getWind = () => true, setWind = () => {}, seasons = [], getSeason = () => null, setSeason = () => {}, weathers = [], levels = [], getWeather = () => ({ kind: 'clear', level: 0 }), setWeather = () => {} }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'gt-ui';
  root.innerHTML = `
    <button class="gt-gear" aria-label="설정">${GEAR}</button>
    <section class="gt-sheet gt-settings" role="dialog" aria-label="설정">
      <div class="gt-quick"><label>계절</label><div class="gt-seg" role="group" aria-label="계절">${seasons.map((t) => `<button data-season="${t.id}" aria-pressed="false">${t.name}</button>`).join('')}</div>
        <button class="gt-mini gt-open-theme" aria-label="정원 테마">테마 ›<span class="gt-cur" hidden></span></button>
        <button class="gt-x" data-close aria-label="설정 닫기">✕</button></div>
      <div class="gt-quick"><label>시간대</label><div class="gt-seg" role="group" aria-label="시간대">${times.map((t) => `<button data-time="${t.id}" aria-pressed="false">${t.name}</button>`).join('')}</div>
        <button class="gt-sw" role="switch" aria-checked="false"><span>바람</span><i></i></button></div>
      <div class="gt-quick"><label>날씨</label><div class="gt-seg" role="group" aria-label="날씨">${weathers.map((t) => `<button data-weather="${t.id}" aria-pressed="false">${t.name}</button>`).join('')}</div>
        <div class="gt-seg gt-levels" role="group" aria-label="세기">${levels.map((t) => `<button data-level="${t.id}" aria-pressed="false">${t.name}</button>`).join('')}</div></div>
    </section>
    <section class="gt-sheet gt-theme" role="dialog" aria-label="정원 테마">
      <div class="gt-head"><button class="gt-back" aria-label="뒤로">‹</button><h2>정원 테마</h2>
        <div class="gt-btns"><button class="gt-cancel" data-cancel>취소</button><button class="gt-apply">적용</button></div></div>
      <div class="gt-cards" role="listbox" aria-label="정원 테마 목록">${themes.map((t) => `
        <button class="gt-card" role="option" data-id="${t.id}" aria-pressed="false" title="${t.name} · ${t.desc}">
          <span class="im"><img src="${thumb(t)}" alt="" loading="lazy"><span class="gt-badge" hidden>사용 중</span><span class="gt-check">✓</span></span>
          <span class="nm">${t.name}</span>
        </button>`).join('')}</div>
    </section>
    <div class="gt-toast" role="status"></div>`;
  document.body.appendChild(root);
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  const $ = (s) => root.querySelector(s), settings = $('.gt-settings'), sheet = $('.gt-theme'), toast = $('.gt-toast');
  const nameOf = (id) => themes.find((t) => t.id === id).name;
  let open = null, pending = 0;   // open: null | 'settings' | 'theme'
  const sync = () => {
    $('.gt-cur').textContent = nameOf(store.state.committed);
    for (const b of root.querySelectorAll('[data-time]')) b.setAttribute('aria-pressed', b.dataset.time === getTime());
    for (const b of root.querySelectorAll('[data-season]')) b.setAttribute('aria-pressed', b.dataset.season === getSeason());
    { const W = getWeather(); for (const b of root.querySelectorAll('[data-weather]')) b.setAttribute('aria-pressed', b.dataset.weather === W.kind);
      for (const b of root.querySelectorAll('[data-level]')) b.setAttribute('aria-pressed', W.kind !== 'clear' && +b.dataset.level === W.level);
      $('.gt-levels').setAttribute('aria-disabled', W.kind === 'clear'); }
    $('.gt-sw').setAttribute('aria-checked', !!getWind());
    const hud = document.getElementById('hud'); if (hud) hud.style.visibility = open ? 'hidden' : '';
    for (const c of root.querySelectorAll('.gt-card')) { c.setAttribute('aria-pressed', c.dataset.id === store.state.previewing); c.setAttribute('aria-selected', c.dataset.id === store.state.previewing); c.querySelector('.gt-badge').hidden = c.dataset.id !== store.state.committed; }
    $('.gt-apply').disabled = store.state.previewing === store.state.committed;
  };
  const show = (which) => {   // leaving the theme sheet any way other than 적용 restores the saved theme
    if (open === 'theme' && which !== 'theme' && store.state.previewing !== store.state.committed) { pending++; store.cancel(); }
    open = which; settings.classList.toggle('on', which === 'settings'); sheet.classList.toggle('on', which === 'theme'); $('.gt-gear').hidden = !!which; sync(); };
  const say = (msg) => { toast.textContent = msg; toast.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove('on'), 1800); };
  // repaint after the UI state has painted (the ground reprint takes a few frames' worth of work)
  const preview = (id) => { const n = ++pending; requestAnimationFrame(() => setTimeout(() => { if (n === pending) { store.preview(id); sync(); } }, 0)); };
  const cancel = (to = null) => { pending++; store.cancel(); show(to); };
  const apply = () => { pending++; const id = store.apply(); show(null); say(`‘${nameOf(id)}’ 테마를 적용했어요`); };

  $('.gt-gear').addEventListener('click', () => show('settings'));
  $('.gt-open-theme').addEventListener('click', () => show('theme'));
  root.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-time]'); if (tb) { setTime(tb.dataset.time); sync(); return; }
    const wb = e.target.closest('[data-weather]'), lb = e.target.closest('[data-level]');
    if (wb || lb) { const W = getWeather(), kind = wb ? wb.dataset.weather : W.kind, level = lb ? +lb.dataset.level : (W.level || 2);
      requestAnimationFrame(() => setTimeout(() => { setWeather(kind, level); sync(); }, 0)); return; }
    const sb = e.target.closest('[data-season]'); if (sb) {   // mark the button now, repaint on the next frame (the ground reprint takes a moment)
      for (const b of root.querySelectorAll('[data-season]')) b.setAttribute('aria-pressed', b === sb);
      requestAnimationFrame(() => setTimeout(() => { setSeason(sb.dataset.season); sync(); }, 0)); return; }
    if (e.target.closest('.gt-sw')) { setWind(!getWind()); sync(); return; }
    const card = e.target.closest('.gt-card'); if (card) { store.state.previewing !== card.dataset.id && (sheet.querySelectorAll('.gt-card').forEach((c) => c.setAttribute('aria-pressed', c === card)), preview(card.dataset.id)); return; }
    if (e.target.closest('.gt-back')) cancel('settings');
    else if (e.target.closest('[data-cancel]')) cancel();
    else if (e.target.closest('[data-close]')) show(null);
    else if (e.target.closest('.gt-apply')) apply();
  });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !open) return; if (open === 'theme') cancel(); else show(null); });
  sync();
  return { show, preview, cancel, apply, get open() { return open; } };
}
