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

export async function listPhotos() {
  const db = await openPhotos();
  return new Promise((resolve, reject) => {
    const photos = [];
    const request = db.transaction('photos').objectStore('photos').index('day').openKeyCursor(null, 'prev');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { resolve(photos); return; }
      photos.push({ id: cursor.primaryKey, day: cursor.key });
      cursor.continue();
    };
  });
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

async function photoDay(file) {
  try {
    metadata ??= import('https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.esm.mjs');
    const { default: exifr } = await metadata;
    // (2026-12-10) the lite build throws on a pick list ('undefined is not iterable'), so every photo came out undated
    const tags = await exifr.parse(file);
    const date = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.DateTime;
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return '';
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  } catch { return ''; }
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
  const day = await photoDay(file);
  try {
    await photoRequest('readwrite', (store) => store.add({ id, day, blob }));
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
