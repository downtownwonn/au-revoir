// Backup of everything the owner made (2026-12-23): photos, letters, notes, the dog's profile and the garden's progress,
// in one ordinary .zip (stored, not compressed). photos/ and letters/ open without the app; data.json brings it all back.
import { allPhotoRecords, replacePhotoRecords } from './memory-photos.js';

const FORMAT = 'au-revoir-backup', VERSION = 1, LAST = 'au-revoir-last-backup';
const OWN = /^(au-revoir-|aurevoir\.)/, SKIP = /^(au-revoir-(weather-cache|timelapse-backup|last-backup)|aurevoir\.album\.prep\.)/;
const LETTER = 'aurevoir.house.letter.v1:';
const two = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

// ---- zip --------------------------------------------------------------------------------------------------------------
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const STAMP = [0, (1 << 5) | 1];   // a fixed 1980-01-01: the real dates are in the names
function header(fields) {   // [size, value] pairs, little endian
  const bytes = new Uint8Array(fields.reduce((n, [size]) => n + size, 0)), view = new DataView(bytes.buffer);
  let at = 0; for (const [size, value] of fields) { size === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true); at += size; }
  return bytes;
}
async function zip(files, progress) {
  const parts = [], central = []; let at = 0, directory = 0;
  for (const [index, [name, blob]] of files.entries()) {
    const path = new TextEncoder().encode(name), crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, STAMP[0]], [2, STAMP[1]], [4, crc], [4, blob.size], [4, blob.size], [2, path.length], [2, 0]];
    const local = header([[4, 0x04034b50], ...common]), entry = header([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    parts.push(local, path, blob); central.push(entry, path);
    at += local.length + path.length + blob.size; directory += entry.length + path.length;
    if (at > 4e9 || files.length > 65000) throw new Error('too large');
    progress?.(index + 1, files.length);
  }
  return new Blob([...parts, ...central, header([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directory], [4, at], [2, 0]])], { type: 'application/zip' });
}
async function unzip(file) {
  const read = async (from, to) => new DataView(await file.slice(from, to).arrayBuffer());
  const base = Math.max(0, file.size - 65557), tail = await read(base, file.size);
  let end = tail.byteLength - 22; while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true);
  const dir = await read(start, start + size), out = new Map(); let at = 0;
  for (let i = 0; i < count; i++) {
    if (dir.getUint32(at, true) !== 0x02014b50) throw new Error('broken zip');
    const method = dir.getUint16(at + 10, true), crc = dir.getUint32(at + 16, true), packed = dir.getUint32(at + 20, true);
    const n = dir.getUint16(at + 28, true), skip = dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true), local = dir.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, n));
    out.set(name, async (type) => {
      const head = await read(local, local + 30), from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      let blob = file.slice(from, from + packed, type);
      if (method === 8) blob = new Blob([await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()], { type });   // zipped again by hand
      const bytes = await blob.arrayBuffer();
      if (crc32(new Uint8Array(bytes)) !== crc) throw new Error('damaged: ' + name);
      return new Blob([bytes], { type });
    });
    at += 46 + n + skip;
  }
  return out;
}

// ---- make -------------------------------------------------------------------------------------------------------------
export async function makeBackup(progress) {
  const storage = {}, files = [], photos = [], used = new Set();
  for (const key of Object.keys(localStorage)) if (OWN.test(key) && !SKIP.test(key)) storage[key] = localStorage.getItem(key);
  const free = (name, ext) => { let path = `${name}.${ext}`; for (let n = 2; used.has(path); n++) path = `${name}-${n}.${ext}`; used.add(path); return path; };
  for (const { blob, ...record } of await allPhotoRecords()) {
    const path = free(`photos/${record.day || '날짜 모름'}`, blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg');
    photos.push({ ...record, file: path, type: blob.type }); files.push([path, blob]);
  }
  let letters = 0;
  for (const [key, raw] of Object.entries(storage)) if (key.startsWith(LETTER)) try {
    const { createdAt, text } = JSON.parse(raw), date = new Date(createdAt);
    files.push([free(`letters/${Number.isNaN(+date) ? '날짜 모름' : dayOf(date)}`, 'txt'), new Blob(['\ufeff' + text], { type: 'text/plain' })]); letters++;
  } catch {}
  const now = new Date();
  files.unshift(['data.json', new Blob([JSON.stringify({ format: FORMAT, version: VERSION, createdAt: now.toISOString(), storage, photos })], { type: 'application/json' })]);
  return { file: new File([await zip(files, progress)], `au-revoir-${dayOf(now)}.zip`, { type: 'application/zip' }), photos: photos.length, letters };
}
// Called from a tap: the share sheet where files can be shared (iPhone: "파일에 저장"), else a download. false = cancelled.
export async function saveBackup(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return done(); }
    catch (error) { if (error.name === 'AbortError') return false; }
  }
  const link = document.createElement('a'), url = URL.createObjectURL(file);
  link.href = url; link.download = file.name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return done();
}
function done() { try { localStorage.setItem(LAST, new Date().toISOString()); } catch {} return true; }
export function lastBackup() { const d = new Date(localStorage.getItem(LAST) || NaN); return Number.isNaN(+d) ? '' : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; }

// ---- bring back -------------------------------------------------------------------------------------------------------
// Reads and checks every file first; nothing on the device changes until restoreBackup().
export async function readBackup(file, progress) {
  const entries = await unzip(file), data = JSON.parse(await (await entries.get('data.json')('application/json')).text());
  if (data.format !== FORMAT || !(data.version <= VERSION) || !data.storage || !Array.isArray(data.photos)) throw new Error('not a backup');
  const storage = Object.entries(data.storage).filter(([key, value]) => OWN.test(key) && !SKIP.test(key) && typeof value === 'string'), records = [];
  for (const [index, { file: path, type, ...record }] of data.photos.entries()) {
    if (typeof record.id !== 'string') throw new Error('broken photo');
    records.push({ ...record, blob: await entries.get(path)(type) }); progress?.(index + 1, data.photos.length);
  }
  return { createdAt: new Date(data.createdAt), storage, records, letters: storage.filter(([key]) => key.startsWith(LETTER)).length };
}
export async function restoreBackup({ storage, records }) {
  const own = () => Object.keys(localStorage).filter((key) => OWN.test(key) && key !== LAST), before = own().map((key) => [key, localStorage.getItem(key)]);
  const write = (entries) => { for (const key of own()) localStorage.removeItem(key); for (const [key, value] of entries) localStorage.setItem(key, value); };
  try { write(storage); await replacePhotoRecords(records); write(storage); }   // again: the running app may have saved meanwhile
  catch (error) { write(before); throw error; }
  Storage.prototype.setItem = () => {};   // this page still holds the old state: nothing may write it back before the reload
  location.reload();
}
