// Au revoir - house: one album as a scrapbook. The composer chose a template, the photo order, a caption and up to two
// decorations per page (memory/compose.js); every coordinate is decided here. What the user changes (title, caption,
// arrangement, which album a photo belongs to) is locked, so a later import never rewrites it.
import { THEMES, TEMPLATES } from './memory/compose.js';

// slots: centre x / y (% of the page), width (% of the page width), tilt (deg), tallest height : width the slot takes
const SLOTS = {
  hero: [[50, 46, 86, -2, 1.2]],
  duo: [[39, 29, 58, -3, 0.95], [61, 66, 58, 2.5, 0.95]],
  trio: [[50, 29, 68, -1.5, 0.82], [28, 70, 42, 3, 1.15], [72, 71, 42, -3, 1.15]],
  quad: [[28, 27, 43, -3, 1.1], [72, 28, 43, 2, 1.1], [29, 68, 43, 2.5, 1.1], [71, 69, 43, -2, 1.1]],
  strip: [[44, 19, 52, -2, 0.72], [56, 47, 52, 1.5, 0.72], [45, 75, 52, -1, 0.72]],
};
const STICKER_AT = [[88, 12, 14], [11, 91, -12]];
const STICKERS = {
  paw: (c) => `<svg viewBox="0 0 40 40"><g fill="${c}"><ellipse cx="20" cy="27" rx="10" ry="8"/><ellipse cx="8" cy="16" rx="4" ry="5"/><ellipse cx="16" cy="9" rx="4" ry="5"/><ellipse cx="25" cy="9" rx="4" ry="5"/><ellipse cx="33" cy="16" rx="4" ry="5"/></g></svg>`,
  leaf: (c) => `<svg viewBox="0 0 40 40"><path d="M6 34C4 16 16 5 35 5c1 18-10 30-29 29z" fill="${c}"/><path d="M8 32C16 22 24 15 33 8" stroke="#fff8" stroke-width="2" fill="none"/></svg>`,
  flower: (c) => `<svg viewBox="0 0 40 40"><g fill="${c}">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="20" cy="9" rx="6" ry="8" transform="rotate(${a} 20 20)"/>`).join('')}</g><circle cx="20" cy="20" r="5" fill="#fbe2a0"/></svg>`,
  star: (c) => `<svg viewBox="0 0 40 40"><path d="M20 3l5 11 12 1.5-9 8.5 2.5 12L20 30 9.500 36 12 24 3 15.500 15 14z" fill="${c}"/></svg>`,
  heart: (c) => `<svg viewBox="0 0 40 40"><path d="M20 35C6 25 3 17 6 11c3-6 11-6 14 1 3-7 11-7 14-1 3 6 0 14-14 24z" fill="${c}"/></svg>`,
};
const TINT = { walk: '#cfe3bb', trip: '#bfd9ee', birthday: '#f7cfd6', daily: '#fbe2a0', play: '#fbd5c0', rest: '#e2d8f4', friends: '#f2b8c4', season: '#c3d8ae', other: '#ece8e0' };
const SHEETS = ['#f6efe2', '#f3ecdf', '#f7f1e6', '#f1ebe0'];
export const tintOf = (theme) => TINT[theme] ?? TINT.other;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5 | 0) >>> 0) / 2 ** 32;
export const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`; };
export function span(times) {
  const a = Math.min(...times), b = Math.max(...times), A = new Date(a), B = new Date(b);
  return day(a) === day(b) ? day(a) : A.getFullYear() === B.getFullYear() ? `${day(a)} – ${B.getMonth() + 1}. ${B.getDate()}` : `${day(a)} – ${day(b)}`;
}

/** Show one photo large. `extra` (a node) sits under it: the album view passes the "move to another album" control. */
export function lightbox(root, asset, urlOf, extra) {
  const box = el('div', 'sb-lb'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '사진 크게 보기');
  const close = el('button', 'hs-back', '✕'); close.setAttribute('aria-label', '닫기'); close.onclick = () => box.remove();
  const media = asset.kind === 'video' && asset.view ? Object.assign(el('video'), { src: urlOf(asset.id, 'view'), controls: true, playsInline: true }) : Object.assign(el('img'), { src: urlOf(asset.id, asset.view ? 'view' : 'thumb'), alt: '' });
  box.append(close, media, el('div', '', `${day(asset.takenAt)}${asset.takenSrc === 'file' ? ' (파일 날짜)' : ''}`));
  if (extra) box.append(extra);
  box.addEventListener('click', (e) => { if (e.target === box) box.remove(); });
  root.append(box); close.focus();
  return box;
}

export function renderAlbum(host, { album, memory, urlOf, toast, root }) {
  const asset = (id) => memory.asset(id), save = () => memory.saveAlbum(album);
  const editable = (node, onDone) => {
    try { node.contentEditable = 'plaintext-only'; } catch { node.contentEditable = 'true'; }   // older browsers reject the keyword
    node.spellcheck = false;
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); node.blur(); } });
    node.addEventListener('blur', () => onDone(node.textContent.trim()));
  };

  function page(p, index) {
    const art = el('article', 'sb-page'), r = rng(hash(p.id)), slots = SLOTS[p.template] ?? SLOTS.hero, first = asset(p.photoIds[0]);
    art.style.setProperty('--sheet', SHEETS[hash(album.id + index) % SHEETS.length]);
    art.style.setProperty('--tape', tintOf(album.theme) + 'cc');
    const before = asset(album.pages[index - 1]?.photoIds[0]);   // the date tag: only where the day changes
    if (first && (!before || day(before.takenAt) !== day(first.takenAt))) art.append(el('time', 'sb-date', day(first.takenAt)));
    p.photoIds.forEach((id, i) => {
      const a = asset(id), s = slots[i % slots.length]; if (!a) return;
      const ar = Math.min(s[4], Math.max(0.62, a.h / a.w)), fig = el('figure', 'sb-ph' + (a.kind === 'video' ? ' video' : '') + (i === 0 && p.decor.includes('tape') ? ' tape' : '') + (i === 0 && p.decor.includes('clip') && !p.decor.includes('tape') ? ' clip' : ''));
      fig.style.cssText = `left:${s[0] + (r() - 0.5) * 3}%;top:${s[1] + (r() - 0.5) * 2}%;width:${s[2]}%;aspect-ratio:1/${ar};--r:${(s[3] + (r() - 0.5) * 2.4).toFixed(1)}deg`;
      fig.append(Object.assign(el('img'), { src: urlOf(id, 'thumb'), alt: '', loading: 'lazy' }));
      fig.onclick = () => open(a);
      art.append(fig);
    });
    p.decor.filter((d) => STICKERS[d]).forEach((d, i) => {
      const st = el('div', 'sb-st', STICKERS[d](['#e59fb0', '#8fb283', '#b3a0dc', '#e9b949'][hash(p.id + d) % 4])), [x, y, rot] = STICKER_AT[i % 2];
      st.style.cssText = `left:${x}%;top:${y}%;--r:${rot}deg`; art.append(st);
    });
    const cap = el('p', 'sb-cap' + (p.captionBy === 'ai' ? ' ai' : '')); cap.textContent = p.caption; cap.dataset.ph = '한 줄 남기기';
    cap.setAttribute('aria-label', '이 페이지에 남길 글'); if (p.captionBy === 'ai') cap.title = '사진을 보고 AI가 적은 메모예요. 눌러서 고칠 수 있어요.';
    editable(cap, (text) => { if (text === p.caption) return; p.caption = text; p.captionBy = text ? 'user' : null; p.locked = true; cap.classList.remove('ai'); save(); });
    art.append(cap);
    if (p.photoIds.length > 1) {
      const tools = el('div', 'sb-tools'), b = el('button', '', '↻'); b.setAttribute('aria-label', '사진 배치 바꾸기');
      b.onclick = () => {   // the next arrangement: the other template of this size, then the next photo in the large slot
        const same = Object.keys(TEMPLATES).filter((t) => TEMPLATES[t] === p.photoIds.length), k = same.indexOf(p.template);
        if (k === same.length - 1) p.photoIds.push(p.photoIds.shift());
        p.template = same[(k + 1) % same.length]; p.locked = true; save(); art.replaceWith(page(p, index));
      };
      tools.append(b); art.append(tools);
    }
    return art;
  }

  function open(a) {
    const others = memory.state.albums.filter((x) => x.id !== album.id), sel = others.length ? el('select') : null;
    if (sel) {
      sel.setAttribute('aria-label', '다른 앨범으로 옮기기');
      sel.append(new Option('다른 앨범으로 옮기기…', ''), ...others.map((x) => new Option(x.title, x.id)));
      sel.onchange = async () => { if (!sel.value) return; const to = others.find((x) => x.id === sel.value); await memory.movePhoto(a.id, album.id, to.id); box.remove(); toast(`‘${to.title}’ 앨범으로 옮겼어요`); draw(); };
    }
    const box = lightbox(root, a, urlOf, sel);
  }

  function questions() {
    if (!album.questions.length) return null;
    const wrap = el('section', 'sb-qs', '<h4>사진만으로는 알 수 없어서, 여쭤보고 싶어요</h4>');
    for (const q of album.questions) {
      const card = el('div', 'sb-q' + (q.answer ? ' done' : '')), a = asset(q.photoId);
      card.append(Object.assign(el('img'), { src: a ? urlOf(a.id, 'thumb') : '', alt: '' }), Object.assign(el('p'), { textContent: q.text }));
      const form = el('form'), input = Object.assign(el('input'), { value: q.answer, placeholder: '답해 주시면 그 사진 곁에 적어 둘게요' }), ok = el('button', 'hs-btn', q.answer ? '고치기' : '남기기');
      input.setAttribute('aria-label', q.text);
      form.append(input, ok); form.onsubmit = (e) => {
        e.preventDefault(); const text = input.value.trim(); if (text === q.answer) return;
        q.answer = text;
        const p = album.pages.find((x) => x.photoIds.includes(q.photoId));   // the answer is the user's own words: it becomes that page's caption
        if (p && text && (!p.caption || p.captionBy !== 'user')) { p.caption = text.slice(0, 80); p.captionBy = 'user'; p.locked = true; }
        save(); toast(text ? '들려주신 이야기를 적어 두었어요' : '답을 지웠어요'); draw();
      };
      card.append(form); wrap.append(card);
    }
    return wrap;
  }

  function draw() {
    const photos = album.pages.flatMap((p) => p.photoIds).map(asset).filter(Boolean), keep = host.scrollTop;
    host.replaceChildren();
    if (!photos.length) { host.append(el('p', 'hs-empty', '이 앨범에는 이제 사진이 없어요.')); return; }
    const cover = el('div', 'sb-cover'), title = el('h3'); title.textContent = album.title; title.setAttribute('aria-label', '앨범 제목');
    editable(title, (text) => { if (!text) { title.textContent = album.title; return; } if (text === album.title) return; album.title = text; album.locks = { ...album.locks, title: true }; save(); toast('제목을 바꿨어요. 이 제목은 이제 그대로 지켜져요.'); });
    const chip = el('span', 'sb-theme'); chip.textContent = THEMES[album.theme] ?? THEMES.other; chip.style.setProperty('--c', tintOf(album.theme));
    const by = { api: 'Claude가 구성', 'claude-cli': 'Claude가 구성', rule: '날짜와 장소로 구성' }[album.source] ?? '';
    cover.append(chip, title, Object.assign(el('p'), { textContent: `${span(photos.map((a) => a.takenAt))} · ${photos.length}장${by ? ' · ' + by : ''}` }));
    host.append(cover, ...album.pages.map(page));
    const qs = questions(); if (qs) host.append(qs);
    host.scrollTop = keep;
  }
  draw();
}
