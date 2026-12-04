// Au revoir - house / memory: the album pipeline, end to end (browser).
//   files -> hash (skip what is already known) -> EXIF / thumbnail / signature (ingest.js)
//         -> moments: segment() the first time, assign() afterwards (cluster.js)
//         -> compose ONLY the new photos: the LLM behind /api/compose, or the rule composer when there is none
//         -> repair() -> applyComposition() (compose.js) -> IndexedDB (store.js)
// Raw GPS never leaves the device: the composer is told "home", "near home" or "about N km from home".
import { openStore } from './store.js';
import { hashOf, ingest, toBase64 } from './ingest.js';
import { segment, assign, bursts, findHome, hasGeo, km } from './cluster.js';
import { composeByRule, repair, applyComposition } from './compose.js';

const MAX_IMAGES = 40;   // thumbnails per composer call; the rest go as metadata only
const pad = (n) => String(n).padStart(2, '0');
const local = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export async function createMemory({ store = openStore(), api = '/api', petName = '우리 강아지' } = {}) {
  const S = { assets: new Map(), moments: [], albums: [], letters: [], ai: null };
  const [assets, moments, albums, letters] = await Promise.all(['assets', 'moments', 'albums', 'letters'].map((s) => store.all(s)));
  for (const a of assets) S.assets.set(a.id, a);
  S.moments = moments.sort((a, b) => a.start - b.start); S.albums = albums.sort((a, b) => a.createdAt - b.createdAt); S.letters = letters.sort((a, b) => b.createdAt - a.createdAt);
  const listeners = new Set(), changed = () => listeners.forEach((fn) => fn(S));
  const byId = (id) => S.assets.get(id);

  /** Which composer answers: { ai: 'api' | 'claude-cli' | null }. A plain static server has no /api: the rule composer is used. */
  async function health() {
    try { const r = await fetch(`${api}/health`, { cache: 'no-store' }); S.ai = r.ok ? (await r.json()).ai ?? null : null; } catch { S.ai = null; }
    return S.ai;
  }

  function place(home, m) {
    if (!hasGeo(m)) return 'unknown';
    if (!home) return 'known';
    const d = km(home, m); return d < 1 ? 'home' : d < 30 ? 'near home' : `about ${Math.round(d / 10) * 10} km from home`;
  }

  async function request(delta, home) {
    const fresh = delta.flatMap((m) => m.assetIds.map(byId)), dup = bursts(fresh);
    let budget = MAX_IMAGES; const per = Math.max(2, Math.floor(MAX_IMAGES / Math.max(1, delta.length)));
    const out = [];
    for (const m of delta) {
      const photos = []; let used = 0;
      for (const id of m.assetIds) {
        const a = byId(id), p = { id, when: local(a.takenAt), whenFrom: a.takenSrc, kind: a.kind, orientation: a.w > a.h * 1.1 ? 'landscape' : a.h > a.w * 1.1 ? 'portrait' : 'square' };
        if (dup.has(id)) p.dupOf = dup.get(id);
        else if (budget > 0 && used < per) { p.image = await toBase64(a.thumb); budget--; used++; }
        p.seen = !!p.image; photos.push(p);
      }
      out.push({ id: m.id, albumId: m.albumId ?? null, from: local(m.start), to: local(m.end), days: m.days, trip: m.trip, place: place(home, m), photos });
    }
    return { petName, moments: out,
      existingAlbums: S.albums.map((a) => ({ id: a.id, title: a.title, theme: a.theme, pages: a.pages.length, askedAlready: a.questions.map((q) => q.text), from: local(Math.min(...a.pages.map((p) => byId(p.photoIds[0])?.takenAt ?? Infinity))) })) };
  }

  /**
   * Import files. onStep({ step, done, total }) reports progress; resolves to a report:
   * { added, duplicates, failed: [names], touched, created, albums: [ids], composer: 'api' | 'claude-cli' | 'rule', aiError }
   */
  async function addFiles(files, onStep = () => {}) {
    const report = { added: 0, duplicates: 0, failed: [], touched: 0, created: 0, albums: [], composer: 'rule', aiError: null };
    const fresh = []; let done = 0;
    for (const f of files) {
      onStep({ step: 'read', done: done++, total: files.length });
      try {
        const id = await hashOf(f);
        if (S.assets.has(id) || fresh.some((a) => a.id === id)) { report.duplicates++; continue; }
        fresh.push(await ingest(f, id));
      } catch { report.failed.push(f.name); }
    }
    report.added = fresh.length;
    if (!fresh.length) return report;

    onStep({ step: 'group' });
    for (const a of fresh) S.assets.set(a.id, a);
    const home = findHome([...S.assets.values()]), known = new Set(S.moments.map((m) => m.id));
    let next, touchedIds = [];
    if (!S.moments.length) next = segment(fresh, { home });
    else { const r = assign(fresh, S.moments, byId, { home }); next = r.moments; touchedIds = r.touched; }
    const freshIds = new Set(fresh.map((a) => a.id));
    // the delta: each touched or new moment, carrying ONLY its new photos
    const delta = next.filter((m) => touchedIds.includes(m.id) || !known.has(m.id)).map((m) => ({ ...m, assetIds: m.assetIds.filter((id) => freshIds.has(id)) }));
    report.touched = touchedIds.length; report.created = delta.length - touchedIds.length;

    let composed = null;
    if (await health()) {
      onStep({ step: 'compose', composer: S.ai });
      try {
        const r = await fetch(`${api}/compose`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await request(delta, home)) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
        composed = await r.json(); report.composer = S.ai;
      } catch (e) { report.aiError = String(e.message || e); }
    }
    if (!composed) { onStep({ step: 'compose', composer: 'rule' }); composed = composeByRule({ moments: delta, existingAlbums: S.albums, petName }); }
    const startOf = (id) => next.find((m) => m.id === id)?.start ?? 0;
    const merged = applyComposition(S.albums, repair(composed, { moments: delta, existingAlbums: S.albums }), { source: report.composer, startOf });
    for (const m of next) if (!m.albumId) m.albumId = merged.albums.find((a) => a.pages.some((p) => p.momentId === m.id))?.id ?? null;
    for (const a of fresh) a.momentId = next.find((m) => m.assetIds.includes(a.id))?.id ?? null;

    onStep({ step: 'save' });
    await store.putMany({ assets: fresh, moments: next.filter((m) => !known.has(m.id) || touchedIds.includes(m.id)), albums: merged.albums.filter((a) => merged.changed.includes(a.id)) });
    S.moments = next; S.albums = merged.albums; report.albums = merged.changed;
    changed();
    return report;
  }

  async function saveAlbum(album) { album.updatedAt = Date.now(); await store.put('albums', album); changed(); }
  /** Move one photo to another album (a new hero page at its end). An emptied page is removed; the user's choice is locked. */
  async function movePhoto(photoId, fromId, toId) {
    const from = S.albums.find((a) => a.id === fromId), to = S.albums.find((a) => a.id === toId); if (!from || !to || from === to) return;
    const page = from.pages.find((p) => p.photoIds.includes(photoId)); if (!page) return;
    page.photoIds = page.photoIds.filter((id) => id !== photoId);
    if (!page.photoIds.length) from.pages.splice(from.pages.indexOf(page), 1);
    else page.template = ({ 1: 'hero', 2: 'duo', 3: 'trio' })[page.photoIds.length] ?? page.template;
    to.pages.push({ id: 'p' + Math.random().toString(36).slice(2, 10), momentId: page.momentId, template: 'hero', photoIds: [photoId], caption: '', captionBy: null, decor: ['tape'], locked: true });
    await store.putMany({ albums: [from, to] }); changed();
  }
  async function addLetter(text) {
    const letter = { id: 'l' + Date.now().toString(36), text, createdAt: Date.now() };
    await store.put('letters', letter); S.letters.unshift(letter); changed(); return letter;
  }
  async function reset() { await store.clear(); S.assets.clear(); S.moments = []; S.albums = []; S.letters = []; changed(); }

  return { state: S, health, addFiles, saveAlbum, movePhoto, addLetter, reset, asset: byId, onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}
