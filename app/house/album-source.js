// The owner's own photos for the house album (2026-12-10).
// Reads the first-run / in-house imports from IndexedDB (../memory-photos.js) and lays them out as album leaves in the
// same shape as the preview server's local JSON: { date, photos: [[wide, src, id, [ratio, cropX, cropY]]], notes }.
// One shooting date per leaf, at most 4 photos a leaf (a busy day is split evenly into leaves of 2–4), oldest first;
// photos without a date go together at the end.
// (2026-12-12, user) A day none of whose photos shows the dog is left out; a photo without the dog stays when the same day
// has one with it, and a single-photo day stays when the dog is in it. The check runs once per photo (memory-photos.js
// `checkDogs`, DeepLab); unchecked photos and failed checks count as "maybe the dog" and are kept.
// [house5] (2026-12-14, user: "앨범이 알아서 정리될 줄 알았다") A dated day shows at most 4 photos on ONE leaf: the best ones
// (`pickBest`: the dog clearly in it, sharp, well exposed, no near-duplicates, spread over the day). The others stay saved and
// open from a small "+N" on the leaf (`more`). Photos without a date are still split into leaves of 2–4 as before.
// Loaded lazily: the house preview server (serve.py) serves app/house/ only and never reaches this module.
import { templateNote } from './album-notes.js?v=2';

const photoStore = () => import('../memory-photos.js');
const PRINT_RATIOS = [3 / 2, 2 / 3, 4 / 5, 5 / 4, 1];
const UNDATED = '날짜 모름';
const cache = new Map();   // id -> { src, width, height } (object URLs live as long as the page)

// The print ratio that keeps the most of the source picture.
function printRatio(width, height) {
  const source = width / height;
  let best = 1, kept = 0;
  for (const ratio of PRINT_RATIOS) {
    const share = Math.min(ratio / source, source / ratio);
    if (share > kept + 1e-6) { best = ratio; kept = share; }
  }
  return best;
}

// [album-pre] (2026-12-15) what is cheap to keep across launches, in localStorage: each photo's pixel size (so a reload
// needs no decode to lay out a print) and each day's chosen photos with the signature of what they were chosen from
// (the day's ids + their measures). A day whose signature is unchanged keeps its pick; an added photo touches only its day.
const PREP_KEY = 'aurevoir.album.prep.v1';
const WARM_LEAVES = 6;
let kept = null, keptTimer = 0;
function keep() {
  if (kept) return kept;
  try { kept = JSON.parse(localStorage.getItem(PREP_KEY)); } catch {}
  if (!kept || kept.v !== 1) kept = { v: 1, dims: {}, days: {} };
  return kept;
}
function saveKept() {
  clearTimeout(keptTimer);
  keptTimer = setTimeout(() => { try { localStorage.setItem(PREP_KEY, JSON.stringify(kept)); } catch {} }, 300);
}

async function photoEntry(id) {
  if (cache.has(id)) return cache.get(id);
  const record = await (await photoStore()).readPhoto(id);
  if (!record?.blob) return null;
  let [width, height] = keep().dims[id] || [0, 0];
  if (!width) {
    width = 4; height = 3;
    try {
      const bitmap = await createImageBitmap(record.blob);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close();
      keep().dims[id] = [width, height]; saveKept();   // [album-pre]
    } catch {}
  }
  const entry = { src: URL.createObjectURL(record.blob), width, height };
  cache.set(id, entry);
  return entry;
}

function dateLabel(day) {
  const [year, month, date] = day.split('-').map(Number);
  return year && month && date ? `${year}. ${month}. ${date}.` : UNDATED;
}

// n photos -> leaves of at most 4, as even as possible (5 -> 3 + 2, 7 -> 4 + 3, 9 -> 3 + 3 + 3).
function splitDay(photos) {
  const leaves = Math.ceil(photos.length / 4), out = [];
  for (let i = 0, start = 0; i < leaves; i++) {
    const size = Math.round((photos.length - start) / (leaves - i));
    out.push(photos.slice(start, start + size));
    start += size;
  }
  return out;
}

// ---- [house5] choosing a day's best photos. Each photo's measures come from memory-photos.js (`look`, `dogShare`,
// `hasDog`, `minute`); missing ones count as average, so an unchecked album still gets a sensible pick.
export const LEAF_MAX = 4;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } }
  return d;
}
// (2026-12-16, owner) near-duplicates are left out, not just scored down: a day of one burst shows fewer photos.
// Same moment = taken within the same minute or the next (one sitting, one burst), or, without a time, the colour
// layouts are close (memory-photos.js `look.tiny`). Measured on the owner's photos: frames of one sitting a few seconds
// apart differ as much in layout (0.08-0.20) as photos of different days (0.087 and up), so the clock decides; only an
// almost identical layout (<= 0.06) counts as the same shot without it.
function layoutDiff(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length / 255;
}
function sameShot(p, c) {
  if (Number.isFinite(p.minute) && Number.isFinite(c.minute) && Math.abs(p.minute - c.minute) <= 1) return true;
  if (hamming(p.look?.hash, c.look?.hash) <= 10) return true;
  return layoutDiff(p.look?.tiny, c.look?.tiny) <= .06;
}
export function pickBest(photos, max = LEAF_MAX) {
  // sharpness is judged within the day (one camera, one light): rank 0..1
  const sharps = photos.map((p) => p.look?.sharp).filter(Number.isFinite).sort((a, b) => a - b);
  const sharpRanks = new Map();
  if (sharps.length > 1) sharps.forEach((v, i) => { if (!sharpRanks.has(v)) sharpRanks.set(v, i / (sharps.length - 1)); });
  const score = (p) => {
    const dog = p.hasDog === true ? 1 : p.hasDog === false ? 0 : .55;
    const share = Number.isFinite(p.dogShare) ? clamp01((p.dogShare - .015) / .2) : .4;
    let expo = .5;
    if (p.look) expo = (1 - clamp01(Math.abs(p.look.m - .48) / .36)) * (1 - .6 * clamp01((p.look.clip - .04) * 4));
    return 2 * dog + 1.2 * share + (sharpRanks.get(p.look?.sharp) ?? .5) + .8 * expo;
  };
  const pool = photos.map((p) => ({ p, s: score(p) })), chosen = [];
  while (chosen.length < max && pool.length) {
    let best = 0, bestValue = -Infinity;
    const times = chosen.map((c) => c.minute).filter(Number.isFinite);
    pool.forEach(({ p, s }, i) => {
      let value = s;
      if (chosen.some((c) => sameShot(p, c))) return;   // the same shot again: never
      if (Number.isFinite(p.minute) && times.length) value += .6 * clamp01(Math.min(...times.map((t) => Math.abs(t - p.minute))) / 90);
      if (value > bestValue) { bestValue = value; best = i; }
    });
    if (bestValue === -Infinity) break;   // only repeats of chosen shots are left
    chosen.push(pool.splice(best, 1)[0].p);
  }
  const byTime = (a, b) => (a.minute ?? 1e9) - (b.minute ?? 1e9) || a.id.localeCompare(b.id);
  return { chosen: chosen.sort(byTime), rest: pool.map(({ p }) => p).sort(byTime) };
}

// [house5] the rest of a day (the "+N" sheet): [{ id, src, wide }]
export async function photoSources(ids) {
  const out = [];
  for (const id of ids) {
    const entry = await photoEntry(id).catch(() => null);
    if (entry) out.push({ id, src: entry.src, wide: entry.width > entry.height });
  }
  return out;
}

const DOG_WAIT = 4000;   // ms the first open waits for the check of older photos before showing what it has

// [album-pre] a day's signature: its photos and every measure the pick depends on
const daySig = (photos) => 'dedupe3|' + photos.map((p) => [p.id, p.hasDog, p.dogShare, p.minute, p.look?.hash, p.look?.tiny ? 't' : '', p.look?.sharp, p.look?.m, p.look?.clip].join(':')).sort().join('|');

// The leaves from the listed photos. step(): awaited before each photo is read (the background preparation's gate).
async function buildSpreads(listed, { onProgress = () => {}, step, name = '' } = {}) {
  const days = new Map();
  for (const photo of listed) {
    const key = photo.day || '';
    if (!days.has(key)) days.set(key, { photos: [], dog: false });
    days.get(key).photos.push(photo);
    if (photo.hasDog !== false) days.get(key).dog = true;
  }
  for (const [key, { dog }] of days) if (!dog) days.delete(key);
  const order = [...days.keys()].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
  // [house5] a dated day keeps its best 4 (a no-dog photo only when nothing better is there); undated photos as before
  const picks = keep().days, seen = new Set();
  for (const day of order) {
    if (step) await step();
    const entry = days.get(day);
    entry.count = entry.photos.length;
    entry.minutes = entry.photos.map((p) => p.minute).filter(Number.isFinite);
    if (day) {
      const sig = daySig(entry.photos), known = picks[day];   // [album-pre] an unchanged day keeps its pick
      if (known?.sig === sig) { entry.ids = known.ids; entry.more = known.more; }
      else {
        const { chosen, rest } = pickBest(entry.photos);
        entry.ids = chosen.map((p) => p.id);
        entry.more = rest.map((p) => p.id);
        picks[day] = { sig, ids: entry.ids, more: entry.more };
      }
      seen.add(day);
    } else { entry.ids = entry.photos.map((p) => p.id).sort(); entry.more = []; }
  }
  for (const day of Object.keys(picks)) if (!seen.has(day)) delete picks[day];
  saveKept();
  const spreads = [], total = order.reduce((n, day) => n + days.get(day).ids.length, 0), t0 = performance.now();
  let read = 0, fresh = 0;
  for (const [n, day] of order.entries()) {
    const photos = [];
    const { ids, more, count, minutes } = days.get(day);
    for (const id of ids) {
      const known = cache.has(id);
      if (!known && step) await step();
      const entry = await photoEntry(id).catch(() => null);
      read++; if (!known) fresh++;
      if (!known || read === total) onProgress({ stage: 'photos', done: read, total, eta: fresh ? (total - read) * (performance.now() - t0) / read / 1000 : 0 });
      if (!entry) continue;
      const ratio = printRatio(entry.width, entry.height);
      photos.push([entry.width > entry.height, entry.src, id, [ratio, 50, 50]]);
    }
    // [house5] `day` / `facts` for the automatic note (album-notes.js), `more` = the day's other photos
    const facts = { day, count, minutes, first: n === 0 };
    const date = dateLabel(day);
    const note = templateNote(facts, name);
    if (day) { if (photos.length) spreads.push({ date, day, photos, notes: [], more, facts, note, noteName: name }); }
    else for (const leaf of photos.length ? splitDay(photos) : []) spreads.push({ date, day, photos: leaf, notes: [], more: [], facts, note, noteName: name });
  }
  return spreads;
}

// [album-pre] the prepared album: the leaves built after every photo was checked, valid while no photo changed since
let prepared = null, store = null;
const decoded = new Map();   // src -> a decoded Image, kept so the first leaves show without a decode
export function preparedSpreads() {
  return prepared && store && prepared.version === store.photosVersion() && !store.dogProgress.running ? prepared.spreads : null;
}
function keepPrepared(version, spreads) {
  prepared = { version, spreads };
  const live = new Set(spreads.slice(0, WARM_LEAVES).flatMap((leaf) => leaf.photos.map(([, src]) => src)));
  for (const src of decoded.keys()) if (!live.has(src)) decoded.delete(src);
}

// Decode the first leaves' pictures (the first spreads the owner sees). step() before each.
async function predecode(spreads, step) {
  for (const leaf of spreads.slice(0, WARM_LEAVES)) {
    for (const [, src] of leaf.photos) {
      if (decoded.has(src)) continue;
      if (step) await step();
      const image = new Image();
      image.src = src;
      try { await image.decode(); decoded.set(src, image); } catch {}
    }
  }
}
export const decodedCount = () => decoded.size;

// The whole preparation in the background: the dog check + picture measures (memory-photos.js, gated by its work gate),
// the day picks, the leaves, then the first leaves decoded. step(): awaited between pieces of work. Resolves to the spreads.
let prepRun = null;
export function prepareAlbum({ step, name } = {}) {
  prepRun ??= (async () => {
    store ??= await photoStore();
    for (let pass = 0; pass < 4; pass++) {
      if (preparedSpreads()) return prepared.spreads;
      await store.checkDogs();
      const version = store.photosVersion();
      if (preparedSpreads()) return prepared.spreads;
      const spreads = await buildSpreads(await store.listPhotos(), { step, name: name?.() });
      if (version !== store.photosVersion() || store.dogProgress.running) continue;   // photos changed meanwhile: again
      await predecode(spreads, step);
      if (version !== store.photosVersion() || store.dogProgress.running) continue;
      keepPrepared(version, spreads);
      return spreads;
    }
    return prepared?.spreads ?? null;
  })().finally(() => { prepRun = null; });
  return prepRun;
}
export const preparing = () => Boolean(prepRun);

// onLater(): called once when photos still being checked after DOG_WAIT finish and change something (re-read the album).
// onProgress({ stage, done, total, eta }) (2026-12-13, house round 3): the loading bar. stage 'dogs' = the dog check
// (seconds left from its measured pace), 'photos' = reading the pictures for the leaves.
export async function memorySpreads(onLater, onProgress = () => {}) {
  store ??= await photoStore();
  const ready = preparedSpreads();   // [album-pre] prepared in the background: nothing to wait for
  if (ready) return ready;
  const checking = store.checkDogs();
  const dogEta = ({ done, total, msEach }) => (total - done) * (msEach || 1500) / 1000;
  const stopWatch = store.onDogProgress((p) => { if (p.running) onProgress({ stage: 'dogs', done: p.done, total: p.total, eta: dogEta(p) }); });
  if (store.dogProgress.running) onProgress({ stage: 'dogs', ...store.dogProgress, eta: dogEta(store.dogProgress) });
  const done = await Promise.race([checking.then(() => true), new Promise((resolve) => setTimeout(resolve, DOG_WAIT, false))]);
  stopWatch();
  if (!done && onLater) checking.then((changed) => { if (changed) onLater(); });
  return preparedSpreads() ?? buildSpreads(await store.listPhotos(), { onProgress });
}

// (2026-12-13) the dog check's progress while the album is open: fn({ done, total, msEach, running }); resolves to unsubscribe.
export async function watchDogCheck(fn) {
  const store = await photoStore();
  return store.onDogProgress(fn);
}

const STYLE = `
.album-add {
  position: absolute; z-index: 5; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column; align-items: flex-end; gap: 6px; max-width: 62%;
  font: 14px/1.3 system-ui, sans-serif; pointer-events: none;
}
.album-add > * { pointer-events: auto; }
/* (2026-12-13, user) just a round "+", no words: a small paper disc like the room's other paper pieces */
.album-add label {
  display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%;
  background: #f6ecdc radial-gradient(circle at 34% 28%, #fffaf0 0 30%, transparent 72%);
  color: #6b4c33; box-shadow: 0 0 0 1.5px #e3cfae inset, 0 2px 6px #0000004d, 0 1px 1px #00000033; cursor: pointer;
  -webkit-tap-highlight-color: transparent; transition: scale .12s ease-out;
}
.album-add label:active { scale: .93; }
.album-add label svg { width: 22px; height: 22px; display: block; }
.album-add label:focus-within { outline: 2px solid #8a6a48; outline-offset: 2px; }
.album-add input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.album-add .album-add-run { display: none; }
.album-add p { margin: 0; padding: 5px 10px; border-radius: 3px; background: #f6ecdcf2; color: #4a3828; box-shadow: 0 2px 6px #0000004d;
  font: 15px/1.3 AlbumHand, AlbumHandFull, 'Malgun Gothic', cursive; rotate: -1deg; }
.album-add p:empty { display: none; }
.album:not([open]) .album-add { display: none; }`;

// A small "사진 넣기" chip on the album's floor. Picking photos imports them at once (bindPhotoImport) and calls
// onAdded so the album shows them without a reload.
export function mountPhotoAdd(album, onAdded) {
  const root = album.getRootNode();
  const style = document.createElement('style');
  style.textContent = STYLE;
  (root.head ?? root).append(style);
  const box = document.createElement('div');
  box.className = 'album-add';
  box.innerHTML = `<label aria-label="사진 넣기" title="사진 넣기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.2v13.6M5.2 12h13.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><input type="file" accept="image/*" multiple></label>
    <button class="album-add-run" type="button" disabled tabindex="-1"></button><p role="status"></p>`;
  album.append(box);
  const input = box.querySelector('input'), run = box.querySelector('button'), status = box.querySelector('p');
  let clearTimer;
  input.disabled = true;
  photoStore().then(({ bindPhotoImport }) => {
    bindPhotoImport(input, run, status, () => {
      onAdded();
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { status.textContent = ''; }, 4000);
    });
    // Added after bindPhotoImport's own change listener, which enables the button: import right away.
    input.addEventListener('change', () => { clearTimeout(clearTimer); if (!run.disabled) run.click(); });
    input.disabled = false;
  }, () => { box.hidden = true; });
  album.addEventListener('close', () => { clearTimeout(clearTimer); status.textContent = ''; });
  return box;
}
