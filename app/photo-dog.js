// Is the dog in this photo? (2026-12-12, house album, user)
// The album leaves out a day whose photos show no dog at all. Each photo is checked once with the DeepLab model the
// look reader already serves (app/look/photo.js `loadSegmenter`, MediaPipe 0.10.14, app/look/models/deeplab_v3.tflite)
// and the answer is kept with the photo record (app/memory-photos.js `hasDog`).
//
//   await photoHasDog(blob)  -> true | false, or null when the model could not run (the album then keeps the photo)
//
// Same reading as the coat reader: dog + the animals a dog is mistaken for (a curly white poodle often reads as 'sheep'),
// the owner's arm / lap is not the dog, and the dog must cover at least 1.5 % of the picture.
import { loadSegmenter } from './look/photo.js';

const ALSO = { cat: 0.85, sheep: 0.9, horse: 0.8, bird: 0.75, cow: 0.8 };
const EDGE = 512, MIN_AREA = 0.015;

// [house5] (2026-12-14) the dog's share of the picture (0..1), or null when the model could not run; the album's tidying
// prefers photos where the dog is clearly in the picture.
export async function photoHasDog(blob) {
  const share = await photoDogShare(blob);
  return share === null ? null : share >= MIN_AREA;
}
export const DOG_MIN_AREA = MIN_AREA;

export async function photoDogShare(blob) {
  const seg = await loadSegmenter();
  if (!seg) return null;
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    const k = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const res = seg.segment(canvas), conf = res.confidenceMasks, labels = seg.getLabels?.() || [];
    try {
      const at = (name, fallback) => { const i = labels.indexOf(name); return conf[i >= 0 ? i : fallback]; };
      const dog = at('dog', 12).getAsFloat32Array();
      const person = labels.includes('person') ? at('person').getAsFloat32Array() : null;
      const extra = Object.entries(ALSO).filter(([n]) => labels.includes(n)).map(([n, w]) => [at(n).getAsFloat32Array(), w]);
      let area = 0;
      for (let j = 0; j < dog.length; j++) {
        let v = dog[j];
        for (const [a, w] of extra) v += w * a[j];
        if (v > 0.5 && !(person && person[j] > v)) area++;
      }
      return area / dog.length;
    } finally { res.close?.(); }
  } catch (error) {
    console.warn('album: dog check failed, keeping the photo', error);
    return null;
  } finally { bitmap?.close?.(); }
}

// [album-pre] (2026-12-15) the same reading in a worker (app/photo-dog-worker.js), so the map never waits for DeepLab
// (100–240 ms per photo on the main thread). The picture is decoded and scaled off the main thread
// (createImageBitmap with a resize). If the worker can't run (no dynamic import in workers, the runtime didn't load),
// the main-thread reading above is used from then on.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';   // the same pinned runtime as look/photo.js
const WORKER_MODEL = new URL('./look/models/deeplab_v3.tflite', import.meta.url).href;
let worker = null, workerBroken = typeof Worker === 'undefined', asked = 0;
const answers = new Map();
function dogWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./photo-dog-worker.js', import.meta.url));
  worker.onmessage = ({ data }) => { answers.get(data.id)?.(data); answers.delete(data.id); };
  worker.onerror = () => { for (const done of answers.values()) done({ share: null, error: 'worker' }); answers.clear(); };
  return worker;
}
async function askWorker(blob) {
  const probe = await createImageBitmap(blob);
  const k = Math.min(1, EDGE / Math.max(probe.width, probe.height));
  const size = { resizeWidth: Math.max(1, Math.round(probe.width * k)), resizeHeight: Math.max(1, Math.round(probe.height * k)) };
  probe.close();
  const bitmap = await createImageBitmap(blob, { ...size, resizeQuality: 'high' });
  const id = ++asked;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { answers.delete(id); resolve({ share: null, error: 'timeout' }); }, 60000);
    answers.set(id, (data) => { clearTimeout(timer); resolve(data); });
    dogWorker().postMessage({ id, bitmap, model: WORKER_MODEL, mp: MP }, [bitmap]);
  });
}
export async function photoDogShareOff(blob) {
  if (!workerBroken) {
    try {
      const { share, error } = await askWorker(blob);
      if (Number.isFinite(share)) return share;
      console.warn('album: dog check worker failed, using the main thread', error);
    } catch (error) { console.warn('album: dog check worker failed, using the main thread', error); }
    workerBroken = true;
    worker?.terminate(); worker = null;
  }
  return photoDogShare(blob);
}
