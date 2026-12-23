let database;
let metadata;
let sha256Module;

function openPhotos() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('au-revoir-memory-photos', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' }).createIndex('day', 'day');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => { database = null; throw error; });
  return database;
}

async function photoRequest(mode, action) {
  const db = await openPhotos();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('photos', mode);
    const request = action(transaction.objectStore('photos'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(request.error ?? transaction.error);
  });
}

export const readPhoto = (id) => photoRequest('readonly', (store) => store.get(id));

// [album-pre] (2026-12-15, user: "앨범도 미리 로딩해두게") the album is prepared in the background while the map runs.
// photosVersion() changes on every write (an import, a dog check / measure), so a prepared album knows when it is stale.
// setWorkGate(fn): the dog check awaits fn() before each step (app/house/album-prep.js: map idle, not during an unlock or
// the opening; at once while the house is open). Until a gate is set, the check waits for one (at most 30 s).
let version = 0;
export const photosVersion = () => version;
let workGate = null, gateSet;
const gateReady = new Promise((resolve) => { gateSet = resolve; });
export function setWorkGate(fn) { workGate = fn; gateSet(); }
export async function waitForPhotoWork() {
  if (!workGate) await Promise.race([gateReady, new Promise((resolve) => setTimeout(resolve, 30000))]);
  if (workGate) await workGate();
}
// (2026-12-23, app/backup.js) every record with its picture; replacing them all is one transaction (all or nothing)
export const allPhotoRecords = () => photoRequest('readonly', (store) => store.getAll());
export async function replacePhotoRecords(records) {
  await photoRequest('readwrite', (store) => { const cleared = store.clear(); for (const record of records) store.put(record); return cleared; });
  version++;
}
export async function clearPhotos() {
  await photoRequest('readwrite', (store) => store.clear());
  version++;
}

// (2026-12-12, house album) each listed photo carries `hasDog`: true / false once checked, undefined until then or when
// the check could not run (the album keeps it).
export async function listPhotos() {
  const db = await openPhotos();
  return new Promise((resolve, reject) => {
    const photos = [];
    const request = db.transaction('photos').objectStore('photos').index('day').openCursor(null, 'prev');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(photos); return; }
      const { hasDog, dogShare, minute, look } = cursor.value;   // [house5] + what the album's tidying chooses by
      photos.push({ id: cursor.primaryKey, day: cursor.key, hasDog: hasDog ?? undefined, dogShare, minute, look });
      cursor.continue();
    };
  });
}

// Is the dog in it? (2026-12-12, house album, user) Each photo is checked once, in the background, right after an import
// and for older photos when the album first opens (app/photo-dog.js, the look reader's DeepLab model). The answer is kept
// in the record as `hasDog`. A failed check leaves the photo unchecked (kept); it is tried again on a later run.
let dogCheck = null, dogRecheck = false;
// (2026-12-13, house round 3) progress of the check for the album's loading bar: { done, total, msEach, running }.
// msEach = the measured time per photo (the model's first load included in the first one).
export const dogProgress = { done: 0, total: 0, msEach: 0, running: false };
const dogWatchers = new Set();
export function onDogProgress(fn) { dogWatchers.add(fn); return () => dogWatchers.delete(fn); }
const tellDogs = () => { for (const fn of dogWatchers) { try { fn(dogProgress); } catch {} } };
export function checkDogs() {
  if (dogCheck) { dogRecheck = true; return dogCheck; }   // photos added meanwhile: one more pass afterwards
  dogCheck = (async () => {
    let changed = 0;
    try {
      // [house5] also photos without the cheap picture measures (sharpness, exposure, a small hash for near-duplicates)
      const pending = (await listPhotos()).filter((photo) => typeof photo.hasDog !== 'boolean' || !photo.look?.tiny);   // (2026-12-16) re-measure for the colour layout
      Object.assign(dogProgress, { done: 0, total: pending.length, msEach: 0, running: pending.length > 0 });
      if (pending.length) tellDogs();
      const needsDog = pending.some((photo) => typeof photo.hasDog !== 'boolean');
      const { photoDogShareOff: photoDogShare, DOG_MIN_AREA } = needsDog ? await import('./photo-dog.js?v=2') : {};   // [album-pre] off the main thread
      let t0 = performance.now(), waited = 0;
      for (const { id } of pending) {
        let w = performance.now(); await waitForPhotoWork(); waited += performance.now() - w;   // [album-pre]
        const record = await readPhoto(id);
        if (record?.blob) {
          const update = {};
          if (!record.look?.tiny) { const look = await photoLook(record.blob); if (look) update.look = look; }
          if (typeof record.hasDog !== 'boolean' && photoDogShare) {
            w = performance.now(); await waitForPhotoWork(); waited += performance.now() - w;   // [album-pre]
            const share = await photoDogShare(record.blob);
            if (share !== null) Object.assign(update, { hasDog: share >= DOG_MIN_AREA, dogShare: Math.round(share * 1000) / 1000 });
          }
          if (Object.keys(update).length) {
            let written = false;
            await photoRequest('readwrite', (store) => {
              const current = store.get(id);
              current.onsuccess = () => {
                if (!current.result) return;   // the album may have been reset while the check was running
                store.put({ ...current.result, ...update });
                written = true;
              };
              return current;
            });
            if (written) { changed++; version++; }
          }
        }
        dogProgress.done++;
        dogProgress.msEach = (performance.now() - t0 - waited) / dogProgress.done;   // [album-pre] the pace of the work, not of the waiting
        tellDogs();
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } catch (error) {
      console.warn('album: dog checks stopped', error);
    } finally { dogCheck = null; dogProgress.running = false; tellDogs(); }
    if (dogRecheck) { dogRecheck = false; changed += await checkDogs(); }
    return changed;
  })();
  return dogCheck;
}

// [house5] (2026-12-14, user: the album should tidy itself) cheap measures for choosing a day's best photos, kept with the
// record as `look`: { m: mean brightness 0..1, clip: share of burnt-out / black pixels, sharp: mean |Laplacian| (edge
// detail), hash: 64-bit difference hash (hex) for near-duplicates }. null when the picture can't be decoded.
const LOOK_EDGE = 256;
export async function photoLook(blob) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    const k = Math.min(1, LOOK_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(9, Math.round(bitmap.width * k)), h = Math.max(8, Math.round(bitmap.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, w, h);
    const px = context.getImageData(0, 0, w, h).data, gray = new Float32Array(w * h);
    let sum = 0, clip = 0;
    for (let i = 0; i < gray.length; i++) {
      const v = (.299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]) / 255;
      gray[i] = v; sum += v;
      if (v > .97 || v < .03) clip++;
    }
    let lap = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]);
    }
    // difference hash on a 9 x 8 thumbnail
    const small = document.createElement('canvas');
    small.width = 9; small.height = 8;
    const sc = small.getContext('2d', { willReadFrequently: true });
    sc.drawImage(canvas, 0, 0, 9, 8);
    const t = sc.getImageData(0, 0, 9, 8).data, lum = (x, y) => t[(y * 9 + x) * 4] * .3 + t[(y * 9 + x) * 4 + 1] * .59 + t[(y * 9 + x) * 4 + 2] * .11;
    let hash = '';
    for (let y = 0; y < 8; y++) {
      let nibble = 0, bits = 0;
      for (let x = 0; x < 8; x++) {
        nibble = nibble << 1 | (lum(x, y) > lum(x + 1, y) ? 1 : 0);
        if (++bits === 4) { hash += nibble.toString(16); nibble = 0; bits = 0; }
      }
    }
    // (2026-12-16) the colour layout on an 8 x 8 thumbnail, each channel minus its mean: two shots of the same moment
    // (a burst, a few frames of the same pose) come out close; the album keeps only one of them (album-source.js sameShot)
    const tc = document.createElement('canvas');
    tc.width = 8; tc.height = 8;
    const tx = tc.getContext('2d', { willReadFrequently: true });
    tx.drawImage(canvas, 0, 0, 8, 8);
    const tp = tx.getImageData(0, 0, 8, 8).data, mean = [0, 0, 0];
    for (let i = 0; i < 64; i++) for (let c = 0; c < 3; c++) mean[c] += tp[i * 4 + c] / 64;
    const tiny = [];
    for (let i = 0; i < 64; i++) for (let c = 0; c < 3; c++) tiny.push(Math.round(tp[i * 4 + c] - mean[c]));
    const r3 = (v) => Math.round(v * 1000) / 1000;
    return { m: r3(sum / gray.length), clip: r3(clip / gray.length), sharp: r3(lap / Math.max(1, (w - 2) * (h - 2)) * 100), hash, tiny };
  } catch { return null; }
  finally { bitmap?.close?.(); }
}

export async function imageCanvas(file, maxEdge) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

async function photoDay(file) {   // [house5] -> { day, minute } (minute of the day from the EXIF time; null when unknown)
  try {
    metadata ??= import('https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.esm.mjs');
    const { default: exifr } = await metadata;
    // (2026-12-10) the lite build throws on a pick list ('undefined is not iterable'), so every photo came out undated
    const tags = await exifr.parse(file);
    const date = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.DateTime;
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return { day: '', minute: null };
    return { day: [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-'),
      minute: date.getHours() * 60 + date.getMinutes() };
  } catch { return { day: '', minute: null }; }
}

async function addPhoto(file) {
  const buffer = await file.arrayBuffer();
  // Plain HTTP on a local Wi-Fi address does not provide SubtleCrypto.
  const bytes = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
    : (await (sha256Module ??= import('https://cdn.jsdelivr.net/npm/@noble/hashes@1.8.0/esm/sha256.js'))).sha256(new Uint8Array(buffer));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (await photoRequest('readonly', (store) => store.getKey(id))) return 'duplicate';
  const canvas = await imageCanvas(file, 1280);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  if (!blob) throw new Error('Image encoding failed');
  const { day, minute } = await photoDay(file);
  try {
    await photoRequest('readwrite', (store) => store.add({ id, day, minute, blob }));
    version++;   // [album-pre]
  } catch (error) {
    if (error?.name === 'ConstraintError') return 'duplicate';
    throw error;
  }
  return 'added';
}

export async function importPhotos(files, progress) {
  const result = { added: 0, duplicate: 0, failed: 0 };
  for (const [index, file] of files.entries()) {
    try { result[await addPhoto(file)]++; }
    catch (error) {
      if (error?.name === 'QuotaExceededError') {
        result.full = true;
        break;
      }
      result.failed++;
    }
    progress(index + 1, files.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (result.added) checkDogs();   // (2026-12-12, house album) in the background
  return result;
}

// The same intake control can be mounted in the welcome flow and the house.
export function bindPhotoImport(input, button, status, onDone = () => {}) {
  let files = [];
  input.addEventListener('change', () => {
    files = Array.from(input.files);
    button.disabled = !files.length;
    status.textContent = files.length ? `${files.length}장 선택했어요.` : '';
  });
  button.addEventListener('click', async () => {
    button.disabled = input.disabled = true;
    status.textContent = '사진을 준비하고 있어요.';
    try {
      const result = await importPhotos(files, (done, total) => { status.textContent = `${total}장 중 ${done}장 확인했어요.`; });
      status.textContent = [`${result.added}장 추가`, result.duplicate && `중복 ${result.duplicate}장`, result.failed && `읽지 못한 사진 ${result.failed}장`, result.full && '저장 공간이 부족해 멈췄어요.'].filter(Boolean).join(' · ');
      onDone();
    } finally {
      input.disabled = false;
      input.value = '';
      files = [];
    }
  });
}
