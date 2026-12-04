// Au revoir - house / memory: one picked file -> one asset (browser only).
// Everything here runs on the device: the content hash (so a file is analysed once, ever), EXIF date and GPS (exifr),
// a display copy and a thumbnail (the original stays in the user's gallery), and a small visual signature.
// The signature is an 8 x 8 colour layout: enough to spot bursts. An image embedding (SigLIP / CLIP) takes its place
// later without changing the callers (docs/handoff/house-memory-album-handoff.md).
import exifr from 'https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.esm.mjs';

const VIEW = 1280, THUMB = 384, VIDEO_KEEP = 80 * 2 ** 20;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hashOf(file) {
  const head = file.size > 32 * 2 ** 20 ? file.slice(0, 4 * 2 ** 20) : file;   // big videos: the first 4 MB and the size
  return hex(await crypto.subtle.digest('SHA-256', await head.arrayBuffer())).slice(0, 24) + (head === file ? '' : '-' + file.size.toString(36));
}

function draw(src, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const jpeg = (canvas, q) => new Promise((res) => canvas.toBlob(res, 'image/jpeg', q));
function signature(src, w, h) {
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data, sig = new Float32Array(192); let mean = 0;
  for (let i = 0, k = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) { sig[k] = d[i + ch] / 255; mean += sig[k++]; }
  mean /= 192; for (let i = 0; i < 192; i++) sig[i] -= mean;
  return sig;
}

function videoFrame(file) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
    v.onseeked = () => res({ src: v, w: v.videoWidth, h: v.videoHeight, done: () => URL.revokeObjectURL(url) });
    v.onerror = () => { URL.revokeObjectURL(url); rej(new Error('video')); };
  });
}

/** file -> asset. Throws when the browser cannot decode the file (e.g. HEIC outside Safari). */
export async function ingest(file, id) {
  const video = file.type.startsWith('video/');
  let meta = null;
  if (!video) { try { meta = await exifr.parse(file); } catch { /* no EXIF: the file date is used */ } }
  const exifDate = meta?.DateTimeOriginal ?? meta?.CreateDate;
  const shot = video ? await videoFrame(file) : await createImageBitmap(file, { imageOrientation: 'from-image' }).then((b) => ({ src: b, w: b.width, h: b.height, done: () => b.close() }));
  try {
    const thumb = await jpeg(draw(shot.src, shot.w, shot.h, THUMB), 0.72);
    const view = video ? (file.size <= VIDEO_KEEP ? file : null) : await jpeg(draw(shot.src, shot.w, shot.h, VIEW), 0.86);
    return {
      id, name: file.name, kind: video ? 'video' : 'image', w: shot.w, h: shot.h,
      takenAt: exifDate instanceof Date && !isNaN(exifDate) ? exifDate.getTime() : file.lastModified,
      takenSrc: exifDate instanceof Date && !isNaN(exifDate) ? 'exif' : 'file',
      lat: Number.isFinite(meta?.latitude) ? meta.latitude : null, lon: Number.isFinite(meta?.longitude) ? meta.longitude : null,
      thumb, view, sig: signature(shot.src, shot.w, shot.h), addedAt: Date.now(),
    };
  } finally { shot.done(); }
}

export const toBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
