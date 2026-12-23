// Au revoir app - which of our six dogs this is, and its coat, from the owner's photos (2026-12-12).
//
//   const r = await readDog(images, { breed?, server? })   images = canvases / images / bitmaps / Files (any number; the
//        -> { breed, look, confidence, source, pattern,     first ~8 with a dog in them are used)
//             ko, tones, summary, scores }
//        breed:  dog-library id (milk / dachshund / corgi / pom / jindo / border-collie)
//        look:   engine look (app/look/coat.js) = the breed's preset (app/look/coat-presets.js) at the read tones
//        pattern: the preset id (e.g. 'red-white', 'neeun'), ko: its Korean name, tones: { role: 0..1 }
//        source: 'claude' (server key) | 'photo' (in the browser) | 'none' (no dog found: the breed's first coat)
//        confidence: 0..1 (how sure the breed AND the coat are)
//        options: breed = force the breed (only the coat is read), server = false skips the Claude request
//   readDog.ready()   start loading the in-browser models (dog outline + breed classifier); resolves when both are in
//
// Reading = choosing, never copying pixels: the breed, then one of that breed's real coats, then how deep its colours are
// (within the preset's range). Markings only ever sit where that breed has them, so a shadow, a tear stain, clothes or
// the owner's arm can never turn into a patch.
//   1. With a key on the server (POST /api/look, mode 'preset', world/serve.py -> app/look/look_api.py): Claude looks at
//      up to 4 photos and picks breed + preset + tones from the catalogue (structured output).
//   2. Otherwise, in the browser: the dog's outline (MediaPipe DeepLab, app/look/photo.js), its breed from an ImageNet
//      classifier on the dog's crop (MediaPipe EfficientNet-Lite0 int8, app/look/models/, Apache 2.0; poodles, corgis,
//      Pomeranians and border collies are ImageNet classes, the others are mapped from look-alike classes), and the coat
//      colour groups inside the outline matched against each preset of that breed (colours, how much of the coat each
//      takes, legs / head bands, streaks).
import { imageCanvas } from '../memory-photos.js';
import { loadSegmenter, readPhoto } from './photo.js';
import { PRESETS, BREED_IDS, presetLook, presetOf, catalogue } from './coat-presets.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';   // same pinned runtime as photo.js
const CLS_MODEL = new URL('./models/efficientnet_lite0.tflite', import.meta.url).href;
const MAX_PHOTOS = 8, SERVER_PHOTOS = 4;

// ---- breed classifier ---------------------------------------------------------------------------------------------------
let clsP = null;
function loadClassifier(timeoutMs = 30000) {
  clsP ??= Promise.race([
    (async () => {
      const { FilesetResolver, ImageClassifier } = await import(`${MP}/vision_bundle.mjs`);
      const fs = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
      return ImageClassifier.createFromOptions(fs, { baseOptions: { modelAssetPath: CLS_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', maxResults: 25 });
    })(),
    new Promise((_, no) => setTimeout(() => no(new Error('classifier timeout')), timeoutMs)),
  ]).catch((e) => { console.warn('read-dog: no breed classifier', e); clsP = null; return null; });
  return clsP;
}

// ImageNet class -> our breeds (weights). ImageNet has no dachshund or jindo: they come from look-alikes.
const MAP = {
  'toy poodle': { milk: 1 }, 'miniature poodle': { milk: 1 }, 'standard poodle': { milk: 1 },
  'maltese dog': { milk: 0.8, pom: 0.1 }, 'bedlington terrier': { milk: 0.7 }, 'lhasa': { milk: 0.5, pom: 0.15 }, 'shih-tzu': { milk: 0.5, pom: 0.2 },
  'west highland white terrier': { milk: 0.5, jindo: 0.1 }, 'sealyham terrier': { milk: 0.4 }, 'dandie dinmont': { milk: 0.4 }, 'tibetan terrier': { milk: 0.5 },
  'komondor': { milk: 0.4 }, 'kerry blue terrier': { milk: 0.4 }, 'lakeland terrier': { milk: 0.2 }, 'old english sheepdog': { milk: 0.3, 'border-collie': 0.2 },
  'pomeranian': { pom: 1 }, 'keeshond': { pom: 0.6, jindo: 0.2 }, 'chow': { pom: 0.5, jindo: 0.3 }, 'pekinese': { pom: 0.5, milk: 0.1 },
  'japanese spaniel': { pom: 0.3, 'border-collie': 0.1 }, 'papillon': { pom: 0.45, 'border-collie': 0.1 }, 'chihuahua': { pom: 0.3, dachshund: 0.2 },
  'yorkshire terrier': { pom: 0.3, dachshund: 0.2 }, 'silky terrier': { pom: 0.2, dachshund: 0.1 }, 'samoyed': { pom: 0.4, jindo: 0.45 }, 'schipperke': { pom: 0.3 },
  'pembroke': { corgi: 1 }, 'cardigan': { corgi: 1 },
  'border collie': { 'border-collie': 1 }, 'collie': { 'border-collie': 0.8 }, 'shetland sheepdog': { 'border-collie': 0.6, corgi: 0.1 },
  'appenzeller': { 'border-collie': 0.4 }, 'entlebucher': { 'border-collie': 0.4 }, 'bernese mountain dog': { 'border-collie': 0.4 }, 'greater swiss mountain dog': { 'border-collie': 0.25 },
  'english springer': { 'border-collie': 0.4 }, 'welsh springer spaniel': { 'border-collie': 0.3 }, 'brittany spaniel': { 'border-collie': 0.2 },
  'miniature pinscher': { dachshund: 0.7 }, 'basset': { dachshund: 0.7 }, 'beagle': { dachshund: 0.3, corgi: 0.1 }, 'redbone': { dachshund: 0.5, jindo: 0.1 },
  'black-and-tan coonhound': { dachshund: 0.55 }, 'doberman': { dachshund: 0.4 }, 'toy terrier': { dachshund: 0.5 }, 'bloodhound': { dachshund: 0.3 },
  'sussex spaniel': { dachshund: 0.4 }, 'vizsla': { dachshund: 0.3, jindo: 0.2 }, 'italian greyhound': { dachshund: 0.3 }, 'irish setter': { dachshund: 0.2 }, 'cocker spaniel': { dachshund: 0.2 },
  'bluetick': { dachshund: 0.6 }, 'walker hound': { dachshund: 0.4 }, 'english foxhound': { dachshund: 0.3, corgi: 0.1 }, 'border terrier': { dachshund: 0.3 },
  'irish terrier': { dachshund: 0.3, jindo: 0.1 }, 'norwich terrier': { corgi: 0.3, pom: 0.1 }, 'cairn': { pom: 0.2, corgi: 0.1 }, 'australian terrier': { pom: 0.15, dachshund: 0.15 },
  'dingo': { jindo: 1 }, 'eskimo dog': { jindo: 0.8 }, 'siberian husky': { jindo: 0.6 }, 'malamute': { jindo: 0.6 }, 'basenji': { jindo: 0.7, corgi: 0.1 },
  'norwegian elkhound': { jindo: 0.55 }, 'kuvasz': { jindo: 0.6, milk: 0.05 }, 'great pyrenees': { jindo: 0.5 }, 'white wolf': { jindo: 0.5 }, 'red wolf': { jindo: 0.4 },
  'coyote': { jindo: 0.45 }, 'timber wolf': { jindo: 0.35 }, 'labrador retriever': { jindo: 0.45 }, 'golden retriever': { jindo: 0.35 }, 'kelpie': { jindo: 0.4, 'border-collie': 0.2 },
  'german shepherd': { jindo: 0.4, dachshund: 0.1 }, 'ibizan hound': { jindo: 0.4 }, 'rhodesian ridgeback': { jindo: 0.4 }, 'chesapeake bay retriever': { jindo: 0.3 },
  'leonberg': { jindo: 0.2 }, 'saluki': { jindo: 0.2 }, 'malinois': { jindo: 0.3 }, 'mexican hairless': { jindo: 0.1 },
};
const keyOf = (n) => String(n || '').toLowerCase().replace(/_/g, ' ').trim();

function dogCrop(src, box) {   // square crop round the dog's box (+15 %), 256 px
  const W = src.width, H = src.height, bx0 = box.x0 * W, by0 = box.y0 * H, bx1 = box.x1 * W, by1 = box.y1 * H;
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, side = Math.min(Math.max(W, H), 1.15 * Math.max(bx1 - bx0, by1 - by0, 16));
  const x = Math.max(0, Math.min(W - side, cx - side / 2)), y = Math.max(0, Math.min(H - side, cy - side / 2));
  const c = document.createElement('canvas'); c.width = c.height = 256;
  c.getContext('2d').drawImage(src, x, y, Math.min(side, W), Math.min(side, H), 0, 0, 256, 256); return c;
}
function breedVotes(cls, crop) {
  const res = cls.classify(crop), cats = res.classifications?.[0]?.categories || [];
  const v = Object.fromEntries(BREED_IDS.map((b) => [b, 0])); let dogMass = 0;
  for (const c of cats) { const m = MAP[keyOf(c.categoryName || c.displayName)]; if (!m) continue; dogMass += c.score; for (const [b, w] of Object.entries(m)) v[b] += w * c.score; }
  return { v, dogMass, top: cats.slice(0, 3).map((c) => `${c.categoryName} ${c.score.toFixed(2)}`) };
}

// ---- colours ---------------------------------------------------------------------------------------------------------------
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function hexLab(h) {
  const [r, g, b] = [1, 3, 5].map((o) => toLin(parseInt(h.slice(o, o + 2), 16)));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
// Shade keeps a colour's chromaticity (a / L, b / L) and lowers its lightness, so a group is compared with a range colour
// after scaling it up (or down) to that colour's lightness, and being darker than the range (shade, a dim room) counts
// less than being lighter. Orange fur in shade stays orange instead of reading as chocolate; black stays black.
function shadeDist(p, q) {
  const k = Math.min(1.7, Math.max(0.8, q[0] / Math.max(p[0], 5))), dL = p[0] - q[0];
  return Math.hypot(dL < 0 ? 0.22 * dL : 0.45 * dL, k * p[1] - q[1], k * p[2] - q[2]);
}
/** distance from a Lab colour to a role's colour range (segment, a little extended) + where on it (0 light .. 1 deep) */
function toRange(p, [A, B]) {
  let best = { dist: Infinity, t: 0 };
  for (let i = 0; i <= 20; i++) {
    const t = -0.35 + 1.7 * i / 20, q = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1]), A[2] + t * (B[2] - A[2])], d = shadeDist(p, q);
    if (d < best.dist) best = { dist: d, t };
  }
  return best;
}
const rangeCache = new Map();
const rangesOf = (p) => { if (!rangeCache.has(p)) rangeCache.set(p, Object.fromEntries(Object.entries(p.roles).map(([r, [a, b]]) => [r, [hexLab(a), hexLab(b)]]))); return rangeCache.get(p); };

/** How badly one photo's colour groups fit one preset (0 = perfect), + the tone each role is seen at. */
function fitPhoto(groups, p) {
  // a one-colour coat: its neutral groups that differ only in lightness are the same fur in light and shade -> one group at
  // the lit side's colour (a white dog half in shadow is not a grey dog)
  if (Object.keys(p.roles).length === 1) {
    const neu = groups.filter((g) => g.lab[0] > 35 && Math.hypot(g.lab[1], g.lab[2]) < 12);
    if (neu.length > 1) {
      const lit = neu.reduce((a, g) => (g.lab[0] > a.lab[0] ? g : a)), sh = neu.reduce((s, g) => s + g.share, 0);
      groups = [{ ...lit, share: sh, legs: Math.min(1, neu.reduce((s, g) => s + g.legs, 0)), head: Math.min(1, neu.reduce((s, g) => s + g.head, 0)) }, ...groups.filter((g) => !neu.includes(g))];
    }
  }
  const R = rangesOf(p), roles = Object.keys(R), got = Object.fromEntries(roles.map((r) => [r, { share: 0, legs: 0, head: 0, frag: 0, t: 0, w: 0 }]));
  let misfit = 0;
  for (const g of groups) {
    let best = null;
    for (const r of roles) { const m = toRange(g.lab, R[r]); if (!best || m.dist < best.dist) best = { r, ...m }; }
    // the colour counts by where it sits too: clothes, harnesses and a hug cover the body, rarely the head and the feet
    misfit += (0.45 * g.share + 0.35 * Math.min(1, g.head) + 0.2 * Math.min(1, g.legs)) * Math.min(best.dist, 32) / 32;
    const o = got[best.r]; o.share += g.share; o.legs += g.legs; o.head += g.head; o.frag += g.frag * g.share; o.t += best.t * g.share; o.w += g.share;
  }
  let comp = 0, bands = 0;
  for (const e of p.expect) {
    const o = got[e.role]; comp += Math.abs(o.share - e.share);
    if (e.legs != null) bands += 0.45 * Math.max(0, e.legs - Math.min(1, o.legs));
    if (e.head != null) bands += 0.45 * Math.abs(e.head - Math.min(1, o.head));
    const frag = o.w ? o.frag / o.w : 0;
    if (e.frag != null) bands += 0.8 * Math.max(0, e.frag - frag);
    else if (o.share > 0.15 && frag > 0.62 && e.role !== 'main') bands += 0.35 * (frag - 0.62) / 0.38;   // streaks where the preset has a solid patch
  }
  return { cost: misfit + 0.6 * comp + bands + 0.035 * (p.prior || 0), got };
}

/** Pick the breed's preset for the photos' colour groups; tones = where each role's colours sit in its range. */
function fitPresets(perPhoto, breed, weights = null) {
  const wt = (i) => (weights ? weights[i] : 1);
  const scored = PRESETS[breed].map((p) => {
    const fits = perPhoto.map((groups, i) => ({ ...fitPhoto(groups, p), w: wt(i) }));
    // weighted mean over the photos (a photo that clearly shows a dog counts more); one odd photo of 3+ is outvoted
    const use = [...fits].sort((a, b) => a.cost - b.cost).slice(0, fits.length >= 3 ? fits.length - 1 : fits.length);
    const W = use.reduce((a, f) => a + f.w, 0) || 1;
    const tones = {};
    for (const r of Object.keys(p.roles)) { let s = 0, w = 0; for (const f of fits) { s += f.w * f.got[r].t; w += f.w * f.got[r].w; } if (w > 0.02) tones[r] = Math.max(0, Math.min(1, s / w)); }
    return { p, cost: use.reduce((a, f) => a + f.w * f.cost, 0) / W, tones };
  }).sort((a, b) => a.cost - b.cost);
  return scored;
}

// ---- inputs ----------------------------------------------------------------------------------------------------------------
async function toCanvas(x, maxEdge) {
  if (!x) return null;
  if (typeof Blob !== 'undefined' && x instanceof Blob) return imageCanvas(x, maxEdge).catch(() => null);
  const w = x.naturalWidth || x.videoWidth || x.width, h = x.naturalHeight || x.videoHeight || x.height; if (!w || !h) return null;
  const k = Math.min(1, maxEdge / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(x, 0, 0, c.width, c.height); return c;
}
function shrinkJpeg(c, edge = 768) {
  const k = Math.min(1, edge / Math.max(c.width, c.height)), s = document.createElement('canvas');
  s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
  return s.toDataURL('image/jpeg', 0.85);
}

function result(breed, id, tones, source, confidence, extra = {}) {
  const p = presetOf(breed, id) || PRESETS[breed][0];
  return { breed, look: presetLook(breed, p.id, tones), confidence: +Math.max(0, Math.min(1, confidence)).toFixed(2), source, pattern: p.id, ko: p.ko, tones, ...extra };
}

// ---- server (Claude) --------------------------------------------------------------------------------------------------------
async function askServer(canvases, breed, timeoutMs) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch('/api/look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ mode: 'preset', images: canvases.slice(0, SERVER_PHOTOS).map((c) => shrinkJpeg(c)), catalogue: catalogue(), breed: breed || null }) });
    if (!res.ok) return null;
    const j = await res.json(), b = breed || j.breed;
    if (!PRESETS[b] || !presetOf(b, j.preset)) return null;
    const p = presetOf(b, j.preset), tones = {};
    for (const r of Object.keys(p.roles)) if (typeof j.tones?.[r] === 'number') tones[r] = Math.max(0, Math.min(1, j.tones[r]));
    return result(b, p.id, tones, 'claude', typeof j.confidence === 'number' ? j.confidence : 0.7, { summary: j.summary || '' });
  } catch { return null; } finally { clearTimeout(timer); }
}

// ---- main -------------------------------------------------------------------------------------------------------------------
export async function readDog(images, { breed: forced = null, server = true, timeoutMs = 45000, debug = false } = {}) {
  const list = Array.from(images || []).slice(0, 24);
  const segP = loadSegmenter(), clsP0 = loadClassifier();   // the classifier also tells a dog photo from a photo of something else
  const canvases = [];
  for (const x of list) { const c = await toCanvas(x, 1280); if (c) canvases.push(c); if (canvases.length >= 2 * MAX_PHOTOS) break; }
  if (forced && !PRESETS[forced]) forced = null;
  if (!canvases.length) return result(forced || 'milk', null, {}, 'none', 0, { summary: '' });
  if (server) { const s = await askServer(canvases, forced, timeoutMs); if (s) return s; }

  // in the browser: dog outline + colour groups per photo, breed votes from the dog's crop
  const [seg, cls] = await Promise.all([segP, clsP0]);
  const per = [], weights = [], votes = Object.fromEntries(BREED_IDS.map((b) => [b, 0])), dbg = [];
  let mass = 0, outline = false;
  const add = (r, c) => {
    const groups = r.groups.filter((g) => !g.clothes), tot = groups.reduce((s, g) => s + g.share, 0) || 1;
    per.push(groups.map((g) => ({ lab: g.lab, share: g.share / tot, legs: g.legs, head: g.head, frag: g.frag })).filter((g) => g.share >= 0.03));
    let w = 1;
    if (cls) {
      try { const bv = breedVotes(cls, dogCrop(c, r.box)); for (const b of BREED_IDS) votes[b] += bv.v[b]; mass += bv.dogMass; w = Math.min(1, Math.max(0.2, 1.5 * bv.dogMass)); if (debug) dbg.push(bv.top); }
      catch (e) { console.warn('read-dog: classify failed', e); }
    }
    weights.push(w);
  };
  for (const c of canvases) {
    if (per.length >= MAX_PHOTOS) break;
    const r = await readPhoto(c, seg, null);
    if (r) add(r, c);
  }
  if (!per.length && cls) {   // the outline model found the dog in no photo: photos the classifier calls a dog are read by the subject's outline
    for (const c of canvases.slice(0, MAX_PHOTOS)) {
      let bv = null; try { bv = breedVotes(cls, dogCrop(c, { x0: 0, y0: 0, x1: 1, y1: 1 })); } catch { /* skip */ }
      if (!bv || bv.dogMass < 0.3) continue;
      const r = await readPhoto(c, null, null); if (r) { add(r, c); outline = true; }
    }
  }
  if (!per.length) {   // no dog anywhere: the breed from the whole photos (if they look like dogs), its most common coat
    if (cls && !forced) for (const c of canvases.slice(0, MAX_PHOTOS)) { try { const bv = breedVotes(cls, dogCrop(c, { x0: 0, y0: 0, x1: 1, y1: 1 })); for (const b of BREED_IDS) votes[b] += bv.v[b]; mass += bv.dogMass; } catch { /* skip */ } }
    const order0 = [...BREED_IDS].sort((a, b) => votes[b] - votes[a]), b0 = forced || (mass > 0.3 ? order0[0] : 'milk');
    return result(b0, null, {}, 'none', forced ? 0.2 : 0.2 * Math.min(1, mass), { summary: '' });
  }
  const total = BREED_IDS.reduce((s, b) => s + votes[b], 0);
  const order = [...BREED_IDS].sort((a, b) => votes[b] - votes[a]);
  const breed = forced || (total > 0 ? order[0] : 'milk');
  const breedConf = forced ? 1 : total > 0 ? (votes[order[0]] / total) * Math.min(1, mass / (0.4 * per.length)) : 0.15;
  const fits = fitPresets(per, breed, weights), best = fits[0], margin = fits[1] ? fits[1].cost - best.cost : 0.3;
  const coatConf = Math.min(1, 0.55 + 1.5 * margin) * Math.max(0.3, 1 - 0.8 * best.cost) * (outline ? 0.6 : 1);
  return result(breed, best.p.id, best.tones, 'photo', breedConf * coatConf, {
    summary: '', scores: { breeds: Object.fromEntries(order.map((b) => [b, total ? +(votes[b] / total).toFixed(3) : 0])), presets: fits.map((f) => [f.p.id, +f.cost.toFixed(3)]), photos: per.length },
    ...(debug ? { debug: { top: dbg, groups: per } } : {}),
  });
}
readDog.ready = () => Promise.all([loadSegmenter(), loadClassifier()]).then(([s, c]) => ({ segmenter: !!s, classifier: !!c }));
export default readDog;
