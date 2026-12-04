// Au revoir - the house interior: a pop-up room whose furniture IS the interface.
//   액자 (frame)       the photos and videos, one at a time
//   책장 (bookshelf)    the memory albums: add photos, open an album (album-view.js)
//   책상 (desk)         write a letter
//   편지함 (letter box)  the letters written before
// mountHouse() builds the overlay once; open() / close() show it. It draws with DOM + CSS only (no second WebGL context
// next to the world), reads the garden palette, and keeps everything in memory/ (IndexedDB on the device).
import { createMemory } from './memory/pipeline.js';
import { THEMES } from './memory/compose.js';
import { renderAlbum, lightbox, tintOf, day, span } from './album-view.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const link = (href) => { if (document.querySelector(`link[href="${href}"]`)) return; const l = el('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l); };

const DESK = `<svg viewBox="0 0 200 152" aria-hidden="true">
  <path d="M160 64V30" stroke="var(--woodDk)" stroke-width="5" stroke-linecap="round"/><path d="M139 32h42l-8-25h-26z" fill="var(--butter)"/><ellipse cx="160" cy="63" rx="13" ry="4" fill="var(--woodDk)"/>
  <path d="M46 62l8-19h50l-8 19z" fill="var(--paper)"/><path d="M58 49h36M56 54h36" stroke="var(--lavDk)" stroke-width="1.6" stroke-linecap="round"/><path d="M110 60l22-12" stroke="var(--roseDk)" stroke-width="4.5" stroke-linecap="round"/>
  <rect x="8" y="62" width="184" height="13" rx="4" fill="var(--wood)"/><rect x="8" y="71" width="184" height="4" rx="2" fill="var(--woodDk)"/>
  <rect x="24" y="75" width="152" height="24" rx="3" fill="var(--wood)"/><rect x="30" y="80" width="140" height="14" rx="3" fill="none" stroke="var(--woodDk)" stroke-width="2"/><circle cx="100" cy="87" r="3.5" fill="var(--butter)"/>
  <rect x="24" y="99" width="13" height="52" rx="3" fill="var(--woodDk)"/><rect x="163" y="99" width="13" height="52" rx="3" fill="var(--woodDk)"/></svg>`;
const BOX = `<svg viewBox="0 0 120 98" aria-hidden="true">
  <path d="M34 6h52v32H34z" fill="var(--paper)"/><path d="M34 6l26 18L86 6" fill="none" stroke="var(--lavDk)" stroke-width="2"/>
  <rect x="10" y="40" width="100" height="54" rx="7" fill="var(--lav)"/><rect x="10" y="84" width="100" height="10" rx="5" fill="var(--lavDk)"/>
  <rect x="5" y="30" width="110" height="17" rx="6" fill="var(--lavDk)"/><rect x="38" y="36" width="44" height="5" rx="2.5" fill="#4a425055"/>
  <path d="M60 78c-11-8-13-14-11-18 2-5 8-5 11 1 3-6 9-6 11-1 2 4 0 10-11 18z" fill="var(--blush)"/></svg>`;

export async function mountHouse({ palette = {}, petName = '우리 강아지', api = '/api', onClose = () => {} } = {}) {
  link(new URL('./house.css', import.meta.url).href);
  link('https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&display=swap');
  const memory = await createMemory({ api, petName }), S = memory.state;

  const root = el('div', 'hs'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', `${petName}의 집 안`);
  const P = { wall: '#fbf3e4', wallDk: '#f0e4d0', ivory: '#fffaf1', wood: '#e2bf98', woodDk: '#cfa47c', butter: '#fbe2a0', pink: '#f7cfd6', rose: '#f2b8c4', roseDk: '#e59fb0', blush: '#fde3e6', lav: '#c8b8e8', lavDk: '#b3a0dc', water: '#bfd9ee', lawn: '#d5e4bf', ...palette };
  const vars = { wall: P.wall, wallDk: P.wallDk, ivory: P.ivory, floor: P.wood, floorDk: P.woodDk, wood: P.woodDk, woodDk: `color-mix(in srgb, ${P.woodDk} 76%, #6b4a30)`, butter: P.butter, pink: P.pink, rose: P.rose, roseDk: P.roseDk, blush: P.blush, lav: P.lav, lavDk: P.lavDk, sky: P.water, lawn: P.lawn };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--' + k, v);
  root.innerHTML = `
    <div class="hs-room">
      <div class="hs-wall"></div><div class="hs-floor"></div>
      <div class="hs-name"></div>
      <div class="hs-piece hs-window" style="--i:0" aria-hidden="true"></div>
      <button class="hs-piece hs-frame" style="--i:1" data-open="frame" aria-label="액자: 사진과 영상 보기"><span></span><em>액자</em></button>
      <div class="hs-piece hs-rug" style="--i:2" aria-hidden="true"></div>
      <button class="hs-piece hs-shelf" style="--i:3" data-open="shelf" aria-label="책장: 추억 앨범"><div></div><div></div><div></div><em>책장</em></button>
      <button class="hs-piece hs-desk" style="--i:4" data-open="desk" aria-label="책상: 편지 쓰기">${DESK}<em>책상</em></button>
      <button class="hs-piece hs-box" style="--i:5" data-open="letters" aria-label="편지함: 보관한 편지">${BOX}<b class="hs-count" hidden></b><em>편지함</em></button>
    </div>
    <button class="hs-exit">‹ 정원으로</button>
    <section class="hs-panel" hidden><header><button class="hs-back" aria-label="뒤로">‹</button><h2></h2></header><div class="hs-body"></div></section>
    <div class="hs-toast" role="status"></div>`;
  document.body.append(root);
  // the world outside listens on the window (camera, keys): nothing typed or dragged in here reaches it
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove', 'keydown', 'keyup']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  const $ = (q) => root.querySelector(q), panel = $('.hs-panel'), body = $('.hs-body'), heading = $('.hs-panel h2');
  $('.hs-name').textContent = `${petName}의 집`;

  const urls = new Map();
  const urlOf = (id, kind = 'thumb') => { const k = id + kind; if (!urls.has(k)) { const a = memory.asset(id), blob = a?.[kind] ?? a?.thumb; urls.set(k, blob ? URL.createObjectURL(blob) : ''); } return urls.get(k); };
  let toastT = 0;
  const toast = (text) => { const t = $('.hs-toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); };
  const sorted = () => [...S.assets.values()].sort((a, b) => a.takenAt - b.takenAt);

  // ---- the room shows what it holds: the newest photo in the frame, one spine per album, the letter count ----
  function refreshRoom() {
    const all = sorted(), frame = $('.hs-frame span');
    frame.replaceChildren(all.length ? Object.assign(el('img'), { src: urlOf(all[all.length - 1].id), alt: '' }) : '아직 사진이 없어요');
    const rows = [...root.querySelectorAll('.hs-shelf > div')]; rows.forEach((r) => r.replaceChildren());
    const spine = (row, { c, h, w, cls }) => { const i = el('i', cls); i.style.cssText = `--c:${c};--h:${h}%;--w:${w}%`; rows[row].append(i); };
    S.albums.slice(0, 18).forEach((a, k) => spine(Math.floor(k / 6), { c: tintOf(a.theme), h: 66 + (k * 37) % 26, w: Math.min(22, 10 + a.pages.length * 1.5) }));
    if (!S.albums.length) [[0, 74], [0, 86], [1, 70], [2, 82], [2, 68]].forEach(([row, h], k) => spine(row, { c: 'var(--ivory)', h, w: 12, cls: 'ghost' + (k === 2 ? ' lean' : '') }));
    const n = $('.hs-count'); n.hidden = !S.letters.length; n.textContent = S.letters.length;
  }
  memory.onChange(refreshRoom);

  // ---- panels ----
  const stack = [];
  function show(title, build) { stack.push({ title, build }); render(); }
  function render() {
    const top = stack[stack.length - 1]; panel.hidden = !top; if (!top) return;
    heading.textContent = top.title; body.replaceChildren(); body.scrollTop = 0; top.build(body);
    panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = '';
  }
  function back() { stack.pop(); render(); if (!stack.length) refreshRoom(); }
  $('.hs-back').onclick = back;

  function shelf(host) {
    const bar = el('div', 'hs-add'), add = el('button', 'hs-btn', '사진·영상 추가'), status = el('p', 'hs-status'), list = el('div', 'hs-albums');
    const input = Object.assign(el('input'), { type: 'file', multiple: true, accept: 'image/*,video/*', hidden: true }); input.setAttribute('aria-label', '추억 앨범에 넣을 사진과 영상 고르기');
    status.setAttribute('role', 'status');
    add.onclick = () => input.click();
    input.onchange = async () => {
      const files = [...input.files]; input.value = ''; if (!files.length) return;
      add.setAttribute('aria-busy', 'true');
      try {
        const r = await memory.addFiles(files, ({ step, done, total, composer }) => {
          status.textContent = step === 'read' ? `사진을 읽는 중… (${done + 1}/${total})` : step === 'group' ? '시간과 장소로 추억을 묶는 중…'
            : step === 'compose' ? (composer === 'rule' ? '날짜와 장소로 앨범을 꾸미는 중…' : 'Claude가 사진을 보고 앨범을 꾸미는 중… (1분쯤 걸릴 수 있어요)') : '앨범을 책장에 꽂는 중…';
        });
        const msg = [];
        if (r.added) msg.push(`${r.added}장을 추억 ${r.touched + r.created}개로 묶어 앨범 ${r.albums.length}권에 담았어요${r.touched ? ` (${r.touched}개는 원래 있던 추억에 더했어요)` : ''}.`);
        if (r.duplicates) msg.push(`이미 있던 ${r.duplicates}장은 건너뛰었어요.`);
        if (r.failed.length) msg.push(`열 수 없는 파일 ${r.failed.length}개: ${r.failed.slice(0, 3).join(', ')}`);
        if (r.added) msg.push(r.composer !== 'rule' ? 'Claude가 구성했어요.' : r.aiError ? `AI 구성에 실패해 날짜와 장소로 구성했어요 (${r.aiError}).` : 'AI 연결 없이 날짜와 장소로 구성했어요.');
        status.textContent = msg.join(' ') || '새로 넣을 사진이 없어요.';
        status.dataset.report = JSON.stringify(r);
      } catch (e) { console.error(e); status.textContent = '사진을 넣는 중 문제가 생겼어요. 다시 시도해 주세요.'; }
      add.removeAttribute('aria-busy'); draw();
    };
    function draw() {
      list.replaceChildren();
      if (!S.albums.length) { list.append(el('p', 'hs-empty', '책장이 아직 비어 있어요.<br>사진과 영상을 올리면 함께한 날들을 추억 단위로 묶어 앨범으로 만들어 드려요.')); list.style.display = 'block'; return; }
      list.style.display = '';
      for (const a of S.albums) {
        const photos = a.pages.flatMap((p) => p.photoIds).map(memory.asset).filter(Boolean); if (!photos.length) continue;
        const b = el('button', 'hs-album'), cover = el('span'); cover.style.setProperty('--c', tintOf(a.theme));
        cover.append(Object.assign(el('img'), { src: urlOf(a.pages[0].photoIds[0]), alt: '' }));
        b.append(cover, Object.assign(el('b'), { textContent: a.title }), Object.assign(el('small'), { textContent: `${THEMES[a.theme] ?? THEMES.other} · ${photos.length}장 · ${span(photos.map((x) => x.takenAt))}` }));
        b.onclick = () => show(a.title, (h) => renderAlbum(h, { album: a, memory, urlOf, toast, root }));
        list.append(b);
      }
    }
    bar.append(add, input, status); host.append(bar, list); draw();
  }

  function frame(host) {
    const all = sorted(); if (!all.length) { host.append(el('p', 'hs-empty', '아직 걸어 둘 사진이 없어요.<br>책장에서 사진을 올려 주세요.')); return; }
    let i = all.length - 1; const view = el('div', 'hs-viewer'); host.append(view);
    const draw = () => {
      const a = all[i], fig = el('figure'), nav = el('div', 'hs-nav'), prev = el('button', 'hs-btn quiet', '‹ 이전'), next = el('button', 'hs-btn quiet', '다음 ›');
      fig.append(a.kind === 'video' && a.view ? Object.assign(el('video'), { src: urlOf(a.id, 'view'), controls: true, playsInline: true }) : Object.assign(el('img'), { src: urlOf(a.id, a.view ? 'view' : 'thumb'), alt: '' }),
        Object.assign(el('figcaption'), { textContent: day(a.takenAt) }));
      prev.disabled = i === 0; next.disabled = i === all.length - 1; prev.onclick = () => { i--; draw(); }; next.onclick = () => { i++; draw(); };
      nav.append(prev, Object.assign(el('span'), { textContent: `${i + 1} / ${all.length}` }), next); view.replaceChildren(fig, nav);
    };
    draw();
  }

  function desk(host) {
    const paper = el('div', 'hs-letter'), text = el('textarea'), row = el('div', 'hs-row'), send = el('button', 'hs-btn', '편지함에 넣기');
    paper.append(Object.assign(el('h3'), { textContent: `${petName}에게` }), text); text.placeholder = '하고 싶은 말을 천천히 적어 보세요.'; text.setAttribute('aria-label', `${petName}에게 쓰는 편지`);
    send.onclick = async () => { const t = text.value.trim(); if (!t) { text.focus(); return; } await memory.addLetter(t); toast('편지를 편지함에 넣어 두었어요'); back(); };
    row.append(send); host.append(paper, row); setTimeout(() => text.focus(), 60);
  }

  function letters(host) {
    if (!S.letters.length) { host.append(el('p', 'hs-empty', '아직 보관한 편지가 없어요.<br>책상에서 첫 편지를 써 보세요.')); return; }
    for (const l of S.letters) {
      const b = el('button', 'hs-mail'); b.append(Object.assign(el('b'), { textContent: day(l.createdAt) }), Object.assign(el('span'), { textContent: l.text.split('\n')[0] }));
      b.onclick = () => show(day(l.createdAt), (h) => { const paper = el('div', 'hs-letter'); paper.append(Object.assign(el('h3'), { textContent: `${petName}에게` }), Object.assign(el('p'), { textContent: l.text })); h.append(paper); });
      host.append(b);
    }
  }

  const OPEN = { frame: () => show('액자', frame), shelf: () => show('추억 앨범', shelf), desk: () => show('편지 쓰기', desk), letters: () => show('편지함', letters) };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) OPEN[b.dataset.open](); });
  root.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.target.matches('textarea, input, [contenteditable]')) return; const lb = $('.sb-lb'); if (lb) lb.remove(); else if (stack.length) back(); else close(); });

  let lastFocus = null;
  function open() { lastFocus = document.activeElement; root.hidden = false; root.classList.remove('on'); void root.offsetWidth; root.classList.add('on'); refreshRoom(); $('.hs-exit').focus({ preventScroll: true }); memory.health(); }
  function close() { stack.length = 0; render(); root.hidden = true; lastFocus?.focus?.(); onClose(); }
  $('.hs-exit').onclick = close;
  refreshRoom();
  return { open, close, memory, el: root, show: OPEN, lightbox };
}
