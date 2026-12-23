// Au revoir app - reading a dog's coat from the owner's photos in the browser (no server, no key).
//
//   const r = await readCoat(canvases, { debug })   -> { auto: <engine look>, summary: '<Korean, plain words>', debug: [canvas] }
//
// 1. Which pixels are the dog: a small segmentation model (MediaPipe DeepLab v3, Pascal VOC "dog", 2.7 MB in
//    app/look/models/, the runtime from a pinned CDN version, loaded once, CPU; prefetched when the setup step opens). Without it (offline / slow / no dog found): the subject that differs from the photo's
//    border, largest connected piece. The mask is shrunk a little so the background never bleeds in.
// 2. Light colour: phone photos are often warm (lamps) or blue (shade, snow). The illuminant is estimated from the whole
//    photo (shades of grey) and from its brightest near-neutral pixels, and corrected part of the way.
// 3. Colour groups (k-means in Lab, lightness weighted less so shading does not split a coat). The coat colour is the LIT
//    side of the biggest group (75th lightness percentile), not its average with the shadows.
// 4. Clothes: a contrasting group that sits only on the middle of the body, never on the head or the feet, is clothing, not
//    a marking. With several photos a marking must show in at least half of them.
// 5. Where the markings are: head band / body / leg band of the dog's own outline, the head side found from the outline,
//    and connected patches for spots. Fine, fragmented dark streaks over the coat = brindle.
import * as THREE from 'three';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = new URL('./models/deeplab_v3.tflite', import.meta.url).href;   // MediaPipe's DeepLab v3 (Apache 2.0), served by the app: its own host is slow
const DOG = 12, ALSO = { cat: 0.85, sheep: 0.9, horse: 0.8, bird: 0.75, cow: 0.8 };   // Pascal VOC labels; a curly white poodle often reads as 'sheep' ([read-dog] also horse / bird / cow)
let segP = null;

export function loadSegmenter(timeoutMs = 30000) {
  segP ??= Promise.race([
    (async () => {
      const { FilesetResolver, ImageSegmenter } = await import(`${MP}/vision_bundle.mjs`);
      const fs = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
      return ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true });
    })(),
    new Promise((_, no) => setTimeout(() => no(new Error('segmenter timeout')), timeoutMs)),
  ]).catch((e) => { console.warn('look: no segmentation model, using the outline guess', e); segP = null; return null; });
  return segP;
}

// ---- colour helpers (sRGB 0..255 <-> linear <-> Lab) ------------------------------------------------------------------------
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
function lab(r, g, b) {   // linear rgb -> Lab (D65)
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
function labToHex([L, a, b]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = 0.95047 * inv(fx), Y = inv(fy), Z = 1.08883 * inv(fz);
  const r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, bb = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  return '#' + [r, g, bb].map((v) => toSrgb(v).toString(16).padStart(2, '0')).join('');
}
const dE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const chroma = (c) => Math.hypot(c[1], c[2]);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

// ---- one photo -------------------------------------------------------------------------------------------------------------
const GRID = 160;
export { readOne as readPhoto };   // [read-dog] one photo -> colour groups + where they sit + the dog's box (app/look/read-dog.js)
async function readOne(src, seg, debug) {
  const k = Math.min(1, GRID / Math.max(src.width, src.height)), W = Math.max(16, Math.round(src.width * k)), H = Math.max(16, Math.round(src.height * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, N = W * H;
  // 1. the dog's mask
  let m = null;
  if (seg) {
    try {
      const s = document.createElement('canvas'), ks = Math.min(1, 512 / Math.max(src.width, src.height));
      s.width = Math.round(src.width * ks); s.height = Math.round(src.height * ks); s.getContext('2d').drawImage(src, 0, 0, s.width, s.height);
      const res = seg.segment(s), conf = res.confidenceMasks, labels = seg.getLabels?.() || [];
      const di = labels.indexOf('dog') >= 0 ? labels.indexOf('dog') : DOG;
      const dm = conf[di].getAsFloat32Array(), mw = conf[di].width, mh = conf[di].height;
      const pi = labels.indexOf('person'), pm = pi >= 0 && conf[pi] ? conf[pi].getAsFloat32Array() : null;   // the owner's arm / lap is not the dog
      const extra = Object.entries(ALSO).map(([n, w]) => [labels.indexOf(n), w]).filter(([j]) => j >= 0 && conf[j]).map(([j, w]) => [conf[j].getAsFloat32Array(), w]);
      m = new Float32Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const j = Math.min(mh - 1, Math.floor(y / H * mh)) * mw + Math.min(mw - 1, Math.floor(x / W * mw));
        let v = dm[j]; for (const [a, w] of extra) v += w * a[j];   // dog + the animals it is mistaken for
        m[y * W + x] = pm && pm[j] > v ? 0 : Math.min(1, v);
      }
      res.close?.();
      let area = 0; for (let i = 0; i < N; i++) if (m[i] > 0.5) area++;
      if (area < 0.015 * N) return null;   // the model sees no dog in this photo: skip it (better than guessing)
    } catch (e) { console.warn('look: segmentation failed', e); m = null; }
  }
  const usedModel = !!m;
  if (!m) m = outlineGuess(px, W, H);
  let mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = m[i] > (usedModel ? 0.4 : 0.5) ? 1 : 0;
  mask = largestPiece(mask, W, H, 0.25);
  const core = erode(mask, W, H, Math.max(1, Math.round(Math.min(W, H) / 80)));   // keep off the outline (background bleed)
  const deep = erode(mask, W, H, Math.max(2, Math.round(Math.min(W, H) / 30)));   // a patch must reach in here (not background along the edge)
  // 2. illuminant: shades of grey over the photo + its brightest near-neutral pixels, corrected part of the way
  const lin = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) lin[i * 3 + q] = toLin(px[i * 4 + q]);
  { // exposure: a dim photo is brightened so its bright end (98th percentile, linear) reaches ~0.85
    const ls = []; for (let i = 0; i < N; i += 2) ls.push(0.2126 * lin[i * 3] + 0.7152 * lin[i * 3 + 1] + 0.0722 * lin[i * 3 + 2]);
    const kx = Math.min(2.5, Math.max(1, 0.85 / Math.max(0.05, pct(ls, 0.98))));
    if (kx > 1.02) for (let i = 0; i < N * 3; i++) lin[i] = Math.min(1, lin[i] * kx);
  }
  // [read-dog] shades of grey over the background only when there is enough of it: an orange dog filling the frame made the
  // whole photo 'orange light' and the correction washed its coat out to cream
  let nBg = 0; for (let i = 0; i < N; i++) if (!mask[i]) nBg++;
  const bgOnly = nBg > 0.2 * N, sog = [0, 0, 0], P = 6;
  for (let i = 0; i < N; i++) if (!bgOnly || !mask[i]) for (let q = 0; q < 3; q++) sog[q] += lin[i * 3 + q] ** P;
  for (let q = 0; q < 3; q++) sog[q] = (sog[q] / (bgOnly ? nBg : N)) ** (1 / P);
  const lum = (i) => 0.2126 * lin[i * 3] + 0.7152 * lin[i * 3 + 1] + 0.0722 * lin[i * 3 + 2];
  const order = [...Array(N).keys()].filter((i) => lum(i) < 0.97).sort((a, b) => lum(b) - lum(a)).slice(0, Math.max(10, Math.floor(0.03 * N)));
  const wp = [0, 0, 0]; for (const i of order) for (let q = 0; q < 3; q++) wp[q] += lin[i * 3 + q];
  const ill = [0, 1, 2].map((q) => 0.5 * sog[q] / (sog[0] + sog[1] + sog[2]) + 0.5 * wp[q] / (wp[0] + wp[1] + wp[2]));
  const gain = ill.map((v) => Math.min(1.25, Math.max(0.8, (1 / 3 / v))) ** (bgOnly ? 0.7 : 0.4));   // [read-dog] milder without a background
  const gy = 0.2126 * gain[0] + 0.7152 * gain[1] + 0.0722 * gain[2]; for (let q = 0; q < 3; q++) gain[q] /= gy;
  // dog pixels in Lab + where they sit in the dog's outline
  let x0 = W, x1 = 0, y0 = H, y1 = 0, cxAll = 0, nAll = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); cxAll += x; nAll++; }
  cxAll /= Math.max(1, nAll);
  const bh = Math.max(1, y1 - y0), bw = Math.max(1, x1 - x0);
  let cxTop = 0, nTop = 0; for (let y = y0; y <= y0 + 0.3 * bh; y++) for (let x = x0; x <= x1; x++) if (mask[y * W + x]) { cxTop += x; nTop++; }
  const face = nTop ? Math.sign(cxTop / nTop - cxAll) || 1 : 1;   // +1: the head is on the right of the photo
  const pts = [];   // [L, a, b, yRel, front(-1 rear .. +1 head), index]
  for (let i = 0; i < N; i++) if (core[i]) {
    const x = i % W, y = (i / W) | 0, cl = lab(lin[i * 3] * gain[0], lin[i * 3 + 1] * gain[1], lin[i * 3 + 2] * gain[2]);
    pts.push([cl[0], cl[1], cl[2], (y - y0) / bh, face * (x - (x0 + x1) / 2) / (bw / 2), i]);
  }
  if (pts.length < 30) return null;
  // 3. colour groups
  const groups = cluster(pts, 4);
  const lab3 = (gr) => [pct(gr.pts.map((p) => p[0]), 0.75), median(gr.pts.map((p) => p[1])), median(gr.pts.map((p) => p[2]))];
  for (const gr of groups) {
    gr.lab = lab3(gr); gr.share = gr.pts.length / pts.length;
    gr.head = gr.pts.filter((p) => p[3] < 0.3).length / Math.max(1, pts.filter((p) => p[3] < 0.3).length);   // share of the head band
    gr.legs = gr.pts.filter((p) => p[3] > 0.78).length / Math.max(1, pts.filter((p) => p[3] > 0.78).length);
    gr.mid = gr.pts.filter((p) => p[3] >= 0.3 && p[3] <= 0.78).length / Math.max(1, pts.filter((p) => p[3] >= 0.3 && p[3] <= 0.78).length);
    gr.y = median(gr.pts.map((p) => p[3])); gr.front = median(gr.pts.map((p) => p[4]));
    const set = new Uint8Array(N); for (const p of gr.pts) set[p[5]] = 1;
    let edge = 0; for (const p of gr.pts) { const i = p[5], x = i % W; if ((x > 0 && core[i - 1] && !set[i - 1]) || (x < W - 1 && core[i + 1] && !set[i + 1]) || (core[i - W] && !set[i - W]) || (core[i + W] && !set[i + W])) edge++; }
    gr.frag = edge / Math.max(1, gr.pts.length);   // 0 solid patch .. 1 thin streaks / speckles
    gr.patches = pieces(set, W, H).filter((pc) => pc.n >= 0.025 * pts.length && inside(pc, set, deep, W, H) > 0.35).map((pc) => ({ share: pc.n / pts.length, y: (pc.cy - y0) / bh, front: face * (pc.cx - (x0 + x1) / 2) / (bw / 2) }));
    // clothes: a solid block on the middle of the body only (not on the head, not on the feet)
    gr.clothes = gr.share > 0.05 && gr.head < 0.1 && gr.legs < 0.2 && gr.frag < 0.5 && gr.y > 0.25 && gr.y < 0.75;
  }
  groups.sort((a, b) => b.share - a.share);
  // a white coat in golden / warm light: the sunlit top reads white, the rest warm tan. A near-white group that sits HIGHER
  // in the outline than the warm main group is the lit side of the same coat (a real white chest / socks sits lower)
  const g1 = groups.find((g) => !g.clothes), gw = groups.find((g) => !g.clothes && g !== g1 && g.lab[0] > 82 && chroma(g.lab) < 10 && g.share > 0.15);
  if (g1 && gw && gw.y < g1.y - 0.05 && chroma(g1.lab) < 30 && g1.lab[2] > 0) {
    for (const g of [...groups]) if (g !== gw && !g.clothes && g.lab[0] > 45 && chroma(g.lab) < 32 && g.lab[2] > -5) { gw.pts.push(...g.pts); gw.share += g.share; groups.splice(groups.indexOf(g), 1); }
    groups.sort((a, b) => b.share - a.share);
  }
  // a light, near-neutral coat: its grey / warm-lit / blue-shaded parts are the same coat in other light, not markings
  const top0 = groups.find((g) => !g.clothes);
  if (top0 && top0.lab[0] > 55 && chroma(top0.lab) < 12) {   // (55: a white dog in shade / on snow)
    for (const g of [...groups]) if (g !== top0 && !g.clothes && g.lab[0] > 40 && chroma(g.lab) < 22 && Math.abs(g.lab[1]) < 12) { top0.pts.push(...g.pts); top0.share += g.share; groups.splice(groups.indexOf(g), 1); }
    top0.lab = [pct(top0.pts.map((p) => p[0]), 0.9), median(top0.pts.map((p) => p[1])), median(top0.pts.map((p) => p[2]))];   // its lit side
  }
  if (debug) debug.push(debugCanvas(px, W, H, mask, groups, usedModel));
  const Ls = pts.map((p) => p[0]);
  return { groups, face, usedModel, area: pts.length, box: { x0: x0 / W, y0: y0 / H, x1: (x1 + 1) / W, y1: (y1 + 1) / H }, stats: { q50: pct(Ls, 0.5), q90: pct(Ls, 0.9), q97: pct(Ls, 0.97), gain: gain.map((v) => +v.toFixed(2)), groups: groups.map((g) => [g.lab.map(Math.round), +g.share.toFixed(2), g.clothes]) } };
}

function cluster(pts, K) {
  const wL = 0.55, d2 = (p, c) => (wL * (p[0] - c[0])) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
  const byL = [...pts].sort((a, b) => a[0] - b[0]);
  let cent = Array.from({ length: K }, (_, j) => byL[Math.floor((j + 0.5) / K * (byL.length - 1))].slice(0, 3));
  const lab_ = new Int32Array(pts.length);
  for (let it = 0; it < 12; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => { let best = 0, bd = Infinity; cent.forEach((c, j) => { const d = d2(p, c); if (d < bd) { bd = d; best = j; } }); lab_[i] = best; const s = sum[best]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    cent = sum.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cent[j]));
  }
  let groups = cent.map((c, j) => ({ c, pts: pts.filter((_, i) => lab_[i] === j) })).filter((g) => g.pts.length);
  // merge groups that are the same coat in light and shade (same hue, lightness apart) or simply close
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
      const A = groups[a].c, B = groups[b].c, dab = Math.hypot(A[1] - B[1], A[2] - B[2]), dL = Math.abs(A[0] - B[0]);
      const lowChroma = chroma(A) < 12 && chroma(B) < 12;
      if (dab < 7 && dL < (lowChroma && Math.min(A[0], B[0]) > 45 ? 32 : 20) || dE(A, B) < 12) {
        const pa = groups[a].pts.concat(groups[b].pts), n = pa.length;
        groups[a] = { c: [0, 1, 2].map((q) => pa.reduce((s, p) => s + p[q], 0) / n), pts: pa }; groups.splice(b, 1); merged = true; break outer;
      }
    }
  }
  return groups;
}

// ---- several photos -> one look -------------------------------------------------------------------------------------------
export async function readCoat(canvases, { debug = false } = {}) {
  const seg = await loadSegmenter();
  const dbg = debug ? [] : null; let per = [];
  for (const c of canvases) { const r = await readOne(c, seg, dbg); if (r) per.push(r); }
  if (!per.length && seg) for (const c of canvases) { const r = await readOne(c, null, dbg); if (r) per.push(r); }   // no dog found by the model at all: guess the outline
  const plain = { base: '#ffffff', regions: {}, socksHeight: 0.25, saddleSize: 0.5, muzzleSize: 0.5, pattern: { type: 'none', color: null, strength: 0.6 }, spots: [] };
  if (!per.length) return { auto: plain, summary: '사진에서 강아지를 찾지 못해서 기본 색으로 시작해요.', debug: dbg };
  // the coat: each photo's biggest group that is not clothing; lightness = the brighter half of the photos (dim rooms make
  // a white dog look grey, never the other way round), hue = median
  let mains = per.map((r) => r.groups.find((g) => !g.clothes) || r.groups[0]);
  // the photos that agree on the coat (a dim, odd or wrongly cut photo is outvoted); ties: the bigger dog
  const same = (g, h) => dE(g.lab, h.lab) < 20 || (chroma(g.lab) < 12 && chroma(h.lab) < 12 && Math.abs(g.lab[0] - h.lab[0]) < 28);   // neutral coats: light and shade
  // ties: a neutral coat trusts its brightest photo (a photo only ever makes a white dog greyer), others the biggest dog
  const agree = mains.map((g, i) => mains.reduce((s, h, j) => s + (i !== j && same(g, h) ? 1 : 0), 0) + (chroma(g.lab) < 12 ? 0.004 * g.lab[0] : 0) + 0.0001 * Math.min(per[i].area, 3000) / 3000);
  const best = agree.indexOf(Math.max(...agree)), keepI = mains.map((g, i) => i === best || same(g, mains[best]));
  per = per.filter((_, i) => keepI[i]); mains = mains.filter((_, i) => keepI[i]);
  const ML = pct(mains.map((g) => g.lab[0]), mains.length > 1 ? 0.75 : 0.5), Ma = median(mains.map((g) => g.lab[1])), Mb = median(mains.map((g) => g.lab[2]));
  let M = [ML, Ma, Mb];
  if (chroma(M) < 10 && ML > 64) M = [Math.min(97, ML + 0.5 * (100 - ML)), Ma * 0.5, Mb * 0.5];   // a near-white coat (in shade / snow): white
  const look = structuredClone(plain); look.base = labToHex(M);
  const said = [`${colourName(look.base)} 털`];
  // markings: groups (not the coat, not clothing) that are found in at least half of the photos
  const cands = [];
  per.forEach((r, pi) => r.groups.forEach((g) => { if (g !== mains[pi] && !g.clothes && g.share >= 0.05 && dE(g.lab, M) > 16) cands.push({ ...g, pi }); }));
  const kinds = [];
  for (const g of cands.sort((a, b) => b.share - a.share)) {
    let kd = kinds.find((k) => dE(k.lab, g.lab) < 22);
    if (!kd) kinds.push(kd = { lab: g.lab, list: [] });
    if (!kd.list.some((x) => x.pi === g.pi)) kd.list.push(g);
  }
  const need = Math.max(1, Math.ceil(per.length / 2));
  const avg = (list, f) => list.reduce((s, g) => s + f(g), 0) / list.length;
  for (const kd of kinds.filter((k) => k.list.length >= need)) {
    const L = kd.list, S = [median(L.map((g) => g.lab[0])), median(L.map((g) => g.lab[1])), median(L.map((g) => g.lab[2]))], hex = labToHex(S);
    const share = avg(L, (g) => g.share), frag = avg(L, (g) => g.frag), head = avg(L, (g) => g.head), legs = avg(L, (g) => g.legs), mid = avg(L, (g) => g.mid), y = avg(L, (g) => g.y);
    const dL = S[0] - M[0];
    if (dL < -10 && frag > 0.55 && share > 0.08 && share < 0.55 && M[0] > 25 && M[0] < 80) {   // fine dark streaks over the coat
      look.pattern = { type: 'brindle', color: hex, strength: Math.min(0.9, 0.45 + share) }; said.push('줄무늬'); continue;
    }
    if (dL > 6) {
      const tan = chroma(S) > 16 && S[2] > 12 && S[1] > 2;
      if (M[0] < 38 && tan && share < 0.35) {   // black and tan points
        Object.assign(look.regions, { brows: hex, muzzle: hex, chest: hex, socks: hex }); look.socksHeight = 0.18 + 0.45 * Math.min(1, legs); look.muzzleSize = 0.45;
        said.push(`${colourName(hex)} 눈썹·주둥이·발`); continue;
      }
      const parts = [];
      if (mid > 0.1 || legs > 0.3 || share > 0.12) { look.regions.chest = hex; parts.push('가슴'); if (mid > 0.18 || share > 0.2) look.regions.belly = hex; }
      if (legs > 0.3) { look.regions.socks = hex; look.socksHeight = Math.min(0.6, 0.12 + 0.55 * legs); parts.push('발'); }
      if (head > 0.18 && head < 0.85) { look.regions.muzzle = hex; look.muzzleSize = Math.min(0.85, 0.3 + head); parts.push('주둥이'); }
      if ((M[0] < 38 && share > 0.25) || L.some((g) => g.patches.some((pc) => pc.front < -0.55 && pc.y < 0.45))) look.regions.tailTip = hex;   // a light patch up at the rear = the tail tip
      if (parts.length) said.push(`${colourName(hex)} ${parts.join('·')}`);
      continue;
    }
    if ((M[0] > 65 || dL > -12 || y > 0.5 || head > 0.25) && frag < 0.5) {   // patches on a light coat (or any solid contrasting patches): spots
      const seen = new Set();
      for (const g of L) for (const pc of g.patches.sort((a, b) => b.share - a.share).slice(0, 4)) {
        const side = per[g.pi].face > 0 ? 'right' : 'left', a = anchorAt(pc, side);   // head on the photo's right = we see its right side
        if (!a || seen.has(a) || look.spots.length >= 6 || (pc.share < 0.04 && L.length < 2)) continue;   // a small patch seen once: likely background
        seen.add(a); look.spots.push({ anchor: a, size: pc.share > 0.1 ? 'large' : pc.share > 0.035 ? 'medium' : 'small', color: hex });
      }
      if (look.spots.length) said.push(`${colourName(hex)} 얼룩`);
      continue;
    }
    // a darker back on a mid coat: the saddle (tricolour, black and tan "blanket")
    look.regions.saddle = hex; look.saddleSize = Math.min(0.85, 0.25 + 1.2 * share); said.push(`${colourName(hex)} 등`);
  }
  const how = per.some((r) => r.usedModel) ? '' : ' (강아지 윤곽을 어림했어요)';
  return { auto: look, summary: `사진에서 ${said.join(', ')}을(를) 읽었어요.${how}`, debug: dbg, stats: debug ? per.map((r) => r.stats) : undefined };
}

/** A patch's place on the dog -> one of the engine's spot anchors (the visible side of the dog in that photo). */
function anchorAt(pc, side) {
  const { y, front } = pc;
  if (front > 0.35 && y < 0.38) return y < 0.16 ? `${side}_ear` : `${side}_eye_patch`;
  if (y > 0.82) return front > 0 ? `front_${side}_leg` : `hind_${side}_leg`;
  if (front > 0.25) return y < 0.5 ? 'withers' : 'chest';
  if (front < -0.55) return y < 0.45 ? 'tail_base' : `${side}_hip`;
  if (front < -0.2) return y < 0.42 ? 'rump' : `${side}_hip`;
  return y < 0.4 ? 'back_middle' : `${side}_flank`;
}

// ---- masks -------------------------------------------------------------------------------------------------------------------
function outlineGuess(px, W, H) {   // the subject that differs from the photo's border
  const ring = [], bw = Math.max(1, Math.round(0.05 * Math.min(W, H)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < bw || y < bw || x >= W - bw || y >= H - bw) ring.push(y * W + x);
  const bg = [0, 1, 2].map((q) => median(ring.map((i) => px[i * 4 + q])));
  const m = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dx = (x / W - 0.5) * 2, dy = (y / H - 0.5) * 2, centre = 1 - Math.min(1, Math.hypot(dx, dy) / 1.25);
    m[i] = Math.hypot(px[i * 4] - bg[0], px[i * 4 + 1] - bg[1], px[i * 4 + 2] - bg[2]) > 40 && centre > 0.1 ? 1 : 0;
  }
  return m;
}
function inside(pc, set, deep, W, H) {   // share of a patch's pixels in the dog's deep interior
  let n = 0, d = 0; const st = [pc.seed], seen = new Uint8Array(W * H); seen[pc.seed] = 1;
  while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; n++; if (deep[i]) d++;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && set[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
  return d / Math.max(1, n);
}
function pieces(set, W, H) {
  const seen = new Uint8Array(W * H), out = [], st = [];
  for (let s = 0; s < W * H; s++) if (set[s] && !seen[s]) {
    let n = 0, sx = 0, sy = 0; st.push(s); seen[s] = 1;
    while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; n++; sx += x; sy += y;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && set[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
    out.push({ n, cx: sx / n, cy: sy / n, seed: s });
  }
  return out;
}
function largestPiece(mask, W, H, keepRatio) {   // the biggest connected piece (+ pieces at least keepRatio of it)
  const ps = pieces(mask, W, H); if (!ps.length) return mask;
  const big = Math.max(...ps.map((p) => p.n)), keep = new Uint8Array(W * H), st = [];
  for (const p of ps) if (p.n >= keepRatio * big) { st.push(p.seed); keep[p.seed] = 1;
    while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && mask[j] && !keep[j]) { keep[j] = 1; st.push(j); } } }
  return keep;
}
function erode(mask, W, H, r) {
  let a = mask;
  for (let k = 0; k < r; k++) { const b = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; b[i] = a[i] && a[i - 1] && a[i + 1] && a[i - W] && a[i + W] ? 1 : 0; }
    a = b; }
  let n = 0; for (let i = 0; i < W * H; i++) n += a[i];
  return n > 30 ? a : mask;
}
function debugCanvas(px, W, H, mask, groups, usedModel) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
  const own = new Int32Array(W * H).fill(-1); groups.forEach((gr, j) => gr.pts.forEach((p) => { own[p[5]] = j; }));
  for (let i = 0; i < W * H; i++) {
    const j = own[i], col = j >= 0 ? hexRgb(labToHex(groups[j].lab)) : null;
    for (let q = 0; q < 3; q++) im.data[i * 4 + q] = col ? (groups[j].clothes ? (q === 0 ? 255 : 0) : col[q]) : mask[i] ? 128 : px[i * 4 + q] * 0.35;
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); c.title = usedModel ? 'model' : 'outline';
  c.style.height = '300px'; c.style.imageRendering = 'pixelated';
  return c;
}
const hexRgb = (h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16));

export function colourName(h) {
  const c = new THREE.Color(h), s = {}; c.getHSL(s);
  if (s.l > 0.86) return '흰';
  if (s.l < 0.16) return '검은';
  if (s.s < 0.14) return s.l > 0.6 ? '밝은 회색' : '회색';
  if (s.h < 0.04 || s.h > 0.92) return s.l > 0.6 ? '분홍빛' : '붉은';
  if (s.h < 0.12) return s.l > 0.62 ? '크림색' : s.l > 0.38 ? '황갈색' : '갈색';
  if (s.h < 0.18) return s.l > 0.6 ? '노란 크림색' : '황금색';
  return '회갈색';
}
