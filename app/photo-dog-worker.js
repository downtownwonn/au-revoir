// [album-pre] (2026-12-15) the album's dog check off the main thread. A classic worker (MediaPipe's wasm loader needs
// importScripts, which module workers lack) running the same DeepLab model and the same reading as app/photo-dog.js.
// Message in: { id, bitmap (ImageBitmap, transferred, already scaled to <= 512 px), model (URL), mp (runtime base URL) }.
// Message out: { id, share } (the dog's share of the picture 0..1) or { id, share: null, error } when it could not run.
// One DeepLab pass took 100–240 ms on the main thread (Iris Xe, quiet machine): longer than a map frame may stall.
const ALSO = { cat: 0.85, sheep: 0.9, horse: 0.8, bird: 0.75, cow: 0.8 };
let segP = null;

function load(model, mp) {
  segP ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import(`${mp}/vision_bundle.mjs`);
    const fs = await FilesetResolver.forVisionTasks(`${mp}/wasm`);
    return ImageSegmenter.createFromOptions(fs, {
      baseOptions: { modelAssetPath: model, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true,
    });
  })().catch((error) => { segP = null; throw error; });
  return segP;
}

self.onmessage = async ({ data }) => {
  const { id, bitmap, model, mp } = data;
  try {
    const seg = await load(model, mp);
    const res = seg.segment(bitmap), conf = res.confidenceMasks, labels = seg.getLabels?.() || [];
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
      self.postMessage({ id, share: area / dog.length });
    } finally { res.close?.(); }
  } catch (error) {
    self.postMessage({ id, share: null, error: String(error?.message || error) });
  } finally { bitmap?.close?.(); }
};
