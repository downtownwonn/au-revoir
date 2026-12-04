// Au revoir - house / memory: moments -> scrapbook albums. Pure functions, no DOM (node --test house/test).
//
// Stage 2 of the album pipeline. A composer (the LLM behind /api/compose, or composeByRule here) answers with
//   { albums: [{ albumId|null, title, theme, moments: [{ momentId, pages: [{ template, photoIds, caption, decor }] }],
//                questions: [{ photoId, question }] }] }
// The composer only CHOOSES from a fixed vocabulary (TEMPLATES, DECOR, THEMES); the renderer (album-view.js) owns every
// coordinate. repair() makes any answer safe to store (every photo placed exactly once, no unknown ids), and
// applyComposition() merges it into the stored albums without touching what the user edited.
export const TEMPLATES = { hero: 1, duo: 2, trio: 3, quad: 4, strip: 3 };
export const THEMES = { walk: '산책', trip: '여행', birthday: '생일', daily: '일상', play: '놀이', rest: '휴식', friends: '친구들', season: '계절', other: '추억' };
export const DECOR = ['tape', 'clip', 'paw', 'leaf', 'flower', 'star', 'heart'];

const SEASON = ['겨울', '겨울', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '겨울'];
export const josa = (word, a, b) => { const c = word.charCodeAt(word.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };
export const templateFor = (n, i = 0) => (n >= 4 ? 'quad' : n === 3 ? (i % 2 ? 'strip' : 'trio') : n === 2 ? 'duo' : 'hero');

/** Photos of one moment -> pages, in a 1 / 3 / 2 / 4 rhythm so a spread never repeats itself. */
export function layoutPages(photoIds, seed = 0) {
  const sizes = [1, 3, 2, 4, 3, 2], pages = [];
  for (let i = 0, k = 0; i < photoIds.length; k++) {
    const left = photoIds.length - i, n = Math.min(left, left === 5 ? 3 : sizes[(k + seed) % sizes.length]);
    pages.push({ template: templateFor(n, k + seed), photoIds: photoIds.slice(i, i + n), caption: '', decor: [DECOR[(k + seed) % DECOR.length]] });
    i += n;
  }
  return pages;
}

/** The composer without a model: it groups by what the metadata alone can say, titles by date, and ASKS for the rest. */
export function composeByRule({ moments, existingAlbums = [], petName = '우리 강아지' }) {
  const albums = new Map();
  for (const m of moments) {
    const d = new Date(m.start), season = `${d.getFullYear()}년 ${SEASON[d.getMonth()]}`;
    const key = m.albumId ? 'id:' + m.albumId : m.trip ? 'trip:' + m.id : 'daily:' + season;
    const title = m.trip ? `${d.getMonth() + 1}월의 여행${m.days > 1 ? ` · ${m.days}일` : ''}` : `${season}의 하루들`;
    const same = !m.albumId && !m.trip ? existingAlbums.find((a) => a.title === title && a.theme === 'daily') : null;
    if (!albums.has(key)) albums.set(key, { albumId: m.albumId ?? same?.id ?? null, title, theme: m.trip ? 'trip' : 'daily', moments: [], questions: [] });
    const A = albums.get(key);
    A.moments.push({ momentId: m.id, pages: layoutPages(m.assetIds, A.moments.length) });
    if (!A.albumId && !A.questions.length) A.questions.push({ photoId: m.assetIds[0],
      question: m.trip ? '어디로 떠난 여행이었나요?' : `이 무렵 ${petName}${josa(petName, '과', '와')} 자주 하던 일이 있었나요?` });
  }
  return { albums: [...albums.values()] };
}

/** Any composer answer -> a valid one: known ids only, each photo once, each moment in one album, slots match templates. */
export function repair(out, { moments, existingAlbums = [] }) {
  const byMoment = new Map(moments.map((m) => [m.id, m])), known = new Set(existingAlbums.map((a) => a.id)), seen = new Set(), albums = [];
  for (const A of Array.isArray(out?.albums) ? out.albums : []) {
    const al = { albumId: known.has(A.albumId) ? A.albumId : null, title: String(A.title ?? '').trim().slice(0, 40), theme: A.theme in THEMES ? A.theme : 'other', moments: [], questions: [] };
    for (const M of Array.isArray(A.moments) ? A.moments : []) {
      const m = byMoment.get(M.momentId); if (!m || seen.has(m.id)) continue; seen.add(m.id);
      const mine = new Set(m.assetIds), used = new Set(), pages = [];
      for (const P of Array.isArray(M.pages) ? M.pages : []) {
        const ids = [...new Set(Array.isArray(P.photoIds) ? P.photoIds : [])].filter((id) => mine.has(id) && !used.has(id)).slice(0, 4);
        if (!ids.length) continue; ids.forEach((id) => used.add(id));
        pages.push({ template: TEMPLATES[P.template] === ids.length ? P.template : templateFor(ids.length, pages.length), photoIds: ids,
          caption: String(P.caption ?? '').trim().slice(0, 80), decor: (Array.isArray(P.decor) ? P.decor : []).filter((d) => DECOR.includes(d)).slice(0, 2) });
      }
      const left = m.assetIds.filter((id) => !used.has(id));   // photos the composer skipped are still kept, on rule-made pages
      al.moments.push({ momentId: m.id, pages: [...pages, ...layoutPages(left, pages.length)] });
    }
    const photos = new Set(al.moments.flatMap((M) => byMoment.get(M.momentId).assetIds));
    for (const q of Array.isArray(A.questions) ? A.questions : []) if (photos.has(q.photoId) && String(q.question ?? '').trim()) al.questions.push({ photoId: q.photoId, question: String(q.question).trim().slice(0, 120) });
    if (al.moments.length) albums.push(al);
  }
  // a moment that already lives in an album stays there, whatever the composer said
  for (const al of [...albums]) for (const M of [...al.moments]) {
    const want = byMoment.get(M.momentId).albumId; if (!want || !known.has(want) || al.albumId === want) continue;
    al.moments.splice(al.moments.indexOf(M), 1);
    let home = albums.find((x) => x.albumId === want); if (!home) albums.push(home = { albumId: want, title: '', theme: 'other', moments: [], questions: [] });
    home.moments.push(M);
  }
  // moments the composer forgot: composed by rule, so no photo is ever lost
  const missing = moments.filter((m) => !seen.has(m.id));
  if (missing.length) albums.push(...composeByRule({ moments: missing, existingAlbums }).albums);
  const fallbackTitle = (al) => composeByRule({ moments: al.moments.map((M) => byMoment.get(M.momentId)) }).albums[0].title;
  return { albums: albums.filter((al) => al.moments.length).map((al) => ({ ...al, title: al.title || (al.albumId ? '' : fallbackTitle(al)) })) };
}

/** Merge a repaired composition into the stored albums. Existing pages, user captions and locked titles are never rewritten. */
export function applyComposition(stored, composed, { source = 'rule', now = Date.now(), uid = () => Math.random().toString(36).slice(2, 10), startOf = () => 0 } = {}) {
  const albums = stored.map((a) => ({ ...a, pages: [...a.pages], questions: [...a.questions] })), changed = [];
  for (const C of composed.albums) {
    let A = C.albumId ? albums.find((a) => a.id === C.albumId) : null;
    if (!A) { A = { id: 'a' + uid(), title: C.title, theme: C.theme, pages: [], questions: [], locks: {}, source, createdAt: now }; albums.push(A); }
    else if (C.title && !A.locks?.title && A.source === 'rule' && source !== 'rule') { A.title = C.title; A.theme = C.theme; A.source = source; }
    for (const M of C.moments) {
      const fresh = M.pages.map((p) => ({ id: 'p' + uid(), momentId: M.momentId, template: p.template, photoIds: p.photoIds, caption: p.caption, captionBy: p.caption ? 'ai' : null, decor: p.decor, locked: false }));
      let at = -1; A.pages.forEach((p, i) => { if (p.momentId === M.momentId) at = i; });               // after this moment's own pages,
      if (at < 0) { const later = A.pages.findIndex((p) => startOf(p.momentId) > startOf(M.momentId)); at = (later < 0 ? A.pages.length : later) - 1; }   // or in date order
      A.pages.splice(at + 1, 0, ...fresh);
    }
    for (const q of C.questions) {   // at most three open questions per album: an album should never read like a form
      if (A.questions.filter((x) => !x.answer).length >= 3) break;
      if (!A.questions.some((x) => x.photoId === q.photoId)) A.questions.push({ id: 'q' + uid(), photoId: q.photoId, text: q.question, answer: '' });
    }
    A.updatedAt = now; changed.push(A.id);
  }
  return { albums, changed };
}
