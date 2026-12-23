// [world] test-page control: 견종 + 화질, one small pill at the top left (the ⚙ menu keeps 계절 / 시간대 / 바람 / 날씨 / 테마).
// A breed change reloads the page with ?dog= (keeping the current season / time / weather); quality changes live (perfkit).
export function mountDevUI({ breeds, dog, quality }) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:10px;top:max(10px,env(safe-area-inset-top));z-index:30;display:flex;gap:4px;align-items:center;background:#fffaf3e6;border-radius:999px;padding:4px 6px;box-shadow:0 2px 8px #4a425022;font:12px system-ui,sans-serif;color:#4a4250';
  const sel = (opts, cur, label) => `<select aria-label="${label}" style="border:0;background:#f1ebe2;border-radius:999px;padding:4px 6px;font:inherit;color:inherit;max-width:30vw">${opts.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const Q = [['high', '화질 높음'], ['medium', '화질 중간'], ['low', '화질 낮음'], ['auto', '화질 자동']];
  el.innerHTML = sel(breeds.map((b) => [b.id, b.name]), dog, '견종') + sel(Q, quality.st.mode, '화질');
  const [sb, sq] = el.querySelectorAll('select');
  sb.onchange = () => { const q = new URLSearchParams(location.search), G = window.__garden; q.set('dog', sb.value);
    if (G) { q.set('season', G.season.id); q.set('time', G.lighting.state.time); const w = G.weather.state; if (w.kind === 'clear') { q.delete('weather'); q.delete('level'); } else { q.set('weather', w.kind); q.set('level', w.level); } }
    location.search = q.toString(); };
  sq.onchange = () => quality.set(sq.value);
  for (const e of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(e, (ev) => ev.stopPropagation());   // never steers the dog / camera
  document.body.appendChild(el);
  return el;
}
