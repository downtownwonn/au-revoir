// The owner's own photos for the house album (2026-12-10).
// Reads the first-run / in-house imports from IndexedDB (../memory-photos.js) and lays them out as album leaves in the
// same shape as the preview server's local JSON: { date, photos: [[wide, src, id, [ratio, cropX, cropY]]], notes }.
// One shooting date per leaf, at most 4 photos a leaf (a busy day is split evenly into leaves of 2–4), oldest first;
// photos without a date go together at the end.
// Loaded lazily: the house preview server (serve.py) serves app/house/ only and never reaches this module.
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

async function photoEntry(id) {
  if (cache.has(id)) return cache.get(id);
  const record = await (await photoStore()).readPhoto(id);
  if (!record?.blob) return null;
  let width = 4, height = 3;
  try {
    const bitmap = await createImageBitmap(record.blob);
    width = bitmap.width;
    height = bitmap.height;
    bitmap.close();
  } catch {}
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

export async function memorySpreads() {
  const listed = await (await photoStore()).listPhotos();
  const days = new Map();
  for (const { id, day } of listed) {
    const key = day || '';
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(id);
  }
  const order = [...days.keys()].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
  const spreads = [];
  for (const day of order) {
    const photos = [];
    for (const id of days.get(day).sort()) {
      const entry = await photoEntry(id).catch(() => null);
      if (!entry) continue;
      const ratio = printRatio(entry.width, entry.height);
      photos.push([entry.width > entry.height, entry.src, id, [ratio, 50, 50]]);
    }
    for (const leaf of photos.length ? splitDay(photos) : []) spreads.push({ date: dateLabel(day), photos: leaf, notes: [] });
  }
  return spreads;
}

const STYLE = `
.album-add {
  position: absolute; z-index: 5; right: 10px; bottom: calc(10px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column; align-items: flex-end; gap: 6px; max-width: 62%;
  font: 14px/1.3 system-ui, sans-serif; pointer-events: none;
}
.album-add > * { pointer-events: auto; }
.album-add label {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 999px;
  background: #f6ecdcf0; color: #4a3828; box-shadow: 0 2px 8px #0004; cursor: pointer;
}
.album-add label:focus-within { outline: 2px solid #8a6a48; outline-offset: 2px; }
.album-add input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.album-add .album-add-run { display: none; }
.album-add p { margin: 0; padding: 5px 10px; border-radius: 8px; background: #2f2419d0; color: #fbf3e6; }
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
  box.innerHTML = `<label>＋ 사진 넣기<input type="file" accept="image/*" multiple></label>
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
