// Au revoir - custom look ("맞춤 외형") engine. App copy (2026-12-11) of custom-look-experiment/coat.js (experiment v1, 2026-12-06; the experiment stays as it is).
// App change: fragments outside a spot skip its noise lookup (lines marked [app]; same picture, less work per pixel).
// Colour / pattern only: the breed's model, UVs, rig, motions and felt material stay as they are. One extra layer is
// chained onto the dog material (like eyes / details / mouth do): it recolours the coat per body region and paints
// spots / brindle in the dog's REST pose (bind-space positions), so the marks stay on the body while it moves.
//
//   const ctl = applyCoat(dog, rig, look)      dog = dog-library loadDog() result, rig = breeds/<id>/rig.json
//   ctl.set(look)                              change the look live (no recompile)
//   ctl.setEnabled(false)                      show the breed's own coat
//
// look = {
//   base: '#d9b38c',                                  main coat colour (null = keep the breed's own colours)
//   regions: { chest, belly, socks, muzzle, brows, ears, saddle, tailTip }: '#rrggbb' | null
//   socksHeight: 0..1 (share of the leg from the ground), saddleSize: 0..1, muzzleSize: 0..1
//   pattern: { type: 'none' | 'brindle', color, strength 0..1 }
//   spots: [{ anchor: <ANCHORS key>, size: 'small' | 'medium' | 'large', color }]   (up to 8)
//   [app 2026-12-12] regions.blaze (white stripe up the face centre) + blazeWidth 0..1, regions.collar (ring round the
//   neck) + collarWidth 0..1, pattern.type 'merle' (blue merle / dapple blotches, painted before the white regions),
//   saddleHead 0..1 (0 = the saddle stays off the head), marks: '#rrggbb' = the colour for the breed texture's own
//   marking class (its second colour: the corgi's cream, the collie's white, the dachshund's tan), so the breed's natural
//   marking layout is kept and only recoloured
//   [app 2026-12-13] the eyes, the nose leather, the mouth / tongue and the paw pads are never recoloured (per-pixel masks
//   from the found eyes, the nose tip and the texture's own dark / pink features), and no coat is paper-white: the
//   brightest coat is compressed softly below white (the fur shading stays) and very light coats lean warm
// }
import * as THREE from 'three';

export const REGION_KEYS = ['chest', 'belly', 'socks', 'muzzle', 'brows', 'ears', 'saddle', 'tailTip', 'blaze', 'collar'];   // [app] + blaze, collar
export const ANCHOR_KEYS = ['head_top', 'forehead', 'left_eye_patch', 'right_eye_patch', 'left_ear', 'right_ear', 'muzzle',
  'withers', 'back_middle', 'rump', 'left_flank', 'right_flank', 'chest', 'belly', 'left_hip', 'right_hip',
  'tail_base', 'tail_tip', 'front_left_leg', 'front_right_leg', 'hind_left_leg', 'hind_right_leg'];
const MAX_SPOTS = 8;
const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;

/** Per-vertex region data (bind pose), computed once from the rig and the eyes the runtime found. */
function buildRegionData(sk, rig, eyesInfo) {
  const G = sk.geometry, P = G.attributes.position, N = G.attributes.normal, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
  const names = sk.skeleton.bones.map((b) => b.name);
  const B = Object.fromEntries(rig.bones.map((b) => [b.name, new THREE.Vector3(...b.pos)]));
  const n2 = rig.n2, hl = n2.headLandmarks, ground = n2.ground, hipsY = B.hips.y, legH = hipsY - ground;
  const headLen = hl.zNose - hl.zBack, headH = hl.yTop - hl.yJaw;
  const eyes = (eyesInfo?.eyes || []).filter((e) => e.centre);
  const eyeY = eyes.length ? eyes.reduce((a, e) => a + e.centre[1], 0) / eyes.length : hl.yJaw + 0.62 * headH;
  const eyeZ = eyes.length ? eyes.reduce((a, e) => a + e.centre[2], 0) / eyes.length : hl.zBack + 0.75 * headLen;
  const snout = new THREE.Vector3(...(n2.snout || [0, eyeY - 0.2 * headH, hl.zNose]));
  // torso centre line: hips -> chest (y as a function of z)
  const zH = B.hips.z, zC = B.chest.z, spineY = (z) => B.hips.y + (B.chest.y - B.hips.y) * Math.min(1, Math.max(0, (z - zH) / (zC - zH)));
  const torsoHalf = 0.5 * (hipsY - ground) * 0.9;
  const foreZ = B.legFL_upper.z, hindZ = B.legBL_upper.z, foreHalf = Math.abs(B.legFL_upper.x);
  const top = (i) => { let b = -1, w = 0; for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > w) { w = SW.getComponent(i, c); b = SI.getComponent(i, c); } return names[b] || ''; };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const n = P.count;
  const A = new Float32Array(n * 4), Bv = new Float32Array(n * 4), Cv = new Float32Array(n * 2);   // [app 2026-12-13] C: mouth zone, pad zone   // A: chest, belly, legH (9 = not a leg), headZ (-5 = not head) | B: up, tailTip, keep, headY
  const p = new THREE.Vector3(), nr = new THREE.Vector3();
  // [app] the torso's real cross-section per z slice (top / bottom / half width of the mesh itself), so "up" and "side"
  // mean the same on every breed: a corgi's spine bones sit near its back, a jindo's in the middle
  const isTorsoName = (b) => ['hips', 'spine1', 'spine2', 'chest', 'neck'].includes(b) || b.endsWith('_scap');
  const tops = new Array(n); let zMin = 1e9, zMax = -1e9;
  for (let i = 0; i < n; i++) { tops[i] = top(i); if (isTorsoName(tops[i])) { const z = P.getZ(i); if (z < zMin) zMin = z; if (z > zMax) zMax = z; } }
  const NB = 48, bin = (z) => Math.min(NB - 1, Math.max(0, Math.floor((z - zMin) / (zMax - zMin + 1e-6) * NB)));
  const yLo = new Float32Array(NB).fill(1e9), yHi = new Float32Array(NB).fill(-1e9), xHalf = new Float32Array(NB);
  for (let i = 0; i < n; i++) if (isTorsoName(tops[i])) { const k = bin(P.getZ(i)), y = P.getY(i); yLo[k] = Math.min(yLo[k], y); yHi[k] = Math.max(yHi[k], y); xHalf[k] = Math.max(xHalf[k], Math.abs(P.getX(i))); }
  for (let k = 0; k < NB; k++) if (yHi[k] < yLo[k]) { const j = k > 0 ? k - 1 : k + 1; yLo[k] = yLo[j]; yHi[k] = yHi[j]; xHalf[k] = xHalf[j]; }   // (filled left to right)
  const sec = (z) => { const k = bin(z), a = Math.max(0, k - 1), c = Math.min(NB - 1, k + 1);   // a little smoothed along z
    const lo = (yLo[a] + 2 * yLo[k] + yLo[c]) / 4, hi = (yHi[a] + 2 * yHi[k] + yHi[c]) / 4, w = (xHalf[a] + 2 * xHalf[k] + xHalf[c]) / 4;
    return { mid: (lo + hi) / 2, half: Math.max(1e-4, (hi - lo) / 2), w: Math.max(1e-4, w) }; };
  // [app 2026-12-13] the nose leather: the front-most point of the head near the midline, then how far the texture's dark
  // leather reaches round it (shells of growing distance while most of the shell is dark)
  const texL = texLuminance(sk), nose = findNose(P, tops, texL, { headLen, headH, snout });
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i); nr.fromBufferAttribute(N, i);
    const b = tops[i], isLeg = b.startsWith('leg') && !b.endsWith('_scap'), isHead = b === 'head' || b === 'jaw' || b === 'tongue';
    const isTail = b.startsWith('tail'), isTorso = ['hips', 'spine1', 'spine2', 'chest', 'neck'].includes(b) || b.endsWith('_scap');
    // [app] position in the torso cross-section: cu -1 underside .. +1 back, cs = side / half width
    const cx = isTorso ? sec(p.z) : null, cu = cx ? (p.y - cx.mid) / cx.half : 0, cs = cx ? Math.abs(p.x) / cx.w : 1;
    // chest / throat bib: the front of the torso below the middle, narrowing up the throat (no normals: fur shards make them noisy)
    let chest = 0;
    const foreTop = !isTorso && b.startsWith('legF') && b.endsWith('_upper');   // breeds without shoulder bones skin the chest front to the upper fore legs
    if ((isTorso || foreTop) && p.z > foreZ - 0.1 * n2.bodyLength && p.z < zMax) {
      const neck = b === 'neck', zf = (p.z - foreZ) / n2.bodyLength, c2 = foreTop ? sec(p.z) : cx;
      const u2 = foreTop ? (p.y - c2.mid) / c2.half : cu, s2 = foreTop ? Math.abs(p.x) / c2.w : cs;
      chest = sm(-0.1, 0.0, zf) * sm(neck ? -0.05 : 0.2, neck ? -0.35 : -0.15, u2) * (1 - sm(neck ? 0.45 : 0.55, neck ? 0.75 : 0.9, s2)) * (foreTop ? sm(-1.25, -0.9, u2) : 1);
    }
    // belly: the underside between the leg pairs
    let belly = 0;
    if (isTorso && b !== 'neck' && p.z > hindZ - 0.02 * n2.bodyLength && p.z < foreZ + 0.02 * n2.bodyLength) belly = sm(-0.3, -0.6, cu) * (1 - sm(0.7, 0.95, cs));
    const lh = isLeg ? Math.max(0, (p.y - ground) / legH) : 9;     // non-leg = 9 (a triangle between a leg and the body never blends down to 'sock' height)
    const hz = isHead ? (p.z - hl.zBack) / headLen : -5, hy = isHead ? (p.y - hl.yJaw) / headH : 0;
    // "up" in the torso cross-section (saddle / back): -1 belly .. +1 back
    const up = isTorso ? cu : isTail ? 1 : isHead ? (p.y - eyeY) / (0.5 * headH) : isLeg ? (b.endsWith('_upper') ? (p.y - sec(p.z).mid) / sec(p.z).half : -3) : 0;
    const tailTip = b === 'tail3' ? 1 : b === 'tail2' ? 0.35 : 0;
    // keep: the tongue always keeps its colours. [app 2026-12-13] the eyes and the nose are kept per pixel in the shader
    // (a per-vertex sphere, smoothed below, left a ring of the old fur round the eyes and missed the nose tip)
    const keep = b === 'tongue' ? 1 : 0;
    // [app 2026-12-13] zones where the texture's own dark (or pink) pixels are features, not fur: the mouth (jaw, lips
    // below the nose) and the soles
    const mouth = b === 'jaw' || b === 'tongue' || (isHead && p.z > eyeZ && p.y < nose.c.y - 0.5 * nose.r && Math.abs(p.x) < 0.35 * headLen) ? 1 : 0;
    const pad = isLeg ? (1 - sm(0.06, 0.1, lh)) * sm(0.15, -0.25, nr.y) : 0;
    Cv[i * 2] = mouth; Cv[i * 2 + 1] = pad;
    A.set([chest, belly, lh, hz], i * 4); Bv.set([up, tailTip, keep, hy], i * 4);
  }
  smoothRegions(P, A, Bv, 0.012 * n2.bodyLength, 2);
  G.setAttribute('lookA', new THREE.BufferAttribute(A, 4)); G.setAttribute('lookB', new THREE.BufferAttribute(Bv, 4)); G.setAttribute('lookC', new THREE.BufferAttribute(Cv, 2));
  // anchors for spots (bind space): centre + a base radius
  const headC = new THREE.Vector3(0, (hl.yTop + hl.yJaw) / 2, (hl.zBack + hl.zNose) / 2), W = 0.5 * foreHalf + 0.5 * Math.abs(B.legBL_upper.x);
  const eyeL = eyes.find((e) => e.side === 'L' || e.centre[0] > 0), eyeR = eyes.find((e) => e.side === 'R' || e.centre[0] < 0);
  const ePos = (e, sx) => e ? new THREE.Vector3(...e.centre) : new THREE.Vector3(sx * 0.18 * headLen, eyeY, eyeZ);
  const mid = (a, b, t = 0.5) => a.clone().lerp(b, t);
  const hipsC = B.hips, chestC = B.chest, torsoTop = (z) => sec(z).mid + 0.85 * sec(z).half;   // [app] cross-section
  const leg = (k) => { const up = B[`leg${k}_upper`], lo = B[`leg${k}_lower`] || up; return mid(up, lo, 0.6); };
  const anchors = {
    head_top: [new THREE.Vector3(0, hl.yTop - 0.05 * headH, hl.zBack + 0.35 * headLen), 0.32 * headLen],
    forehead: [new THREE.Vector3(0, eyeY + 0.15 * headH, eyeZ - 0.02 * headLen), 0.2 * headLen],
    left_eye_patch: [ePos(eyeL, 1), 0.2 * headLen], right_eye_patch: [ePos(eyeR, -1), 0.2 * headLen],
    left_ear: [new THREE.Vector3(0.3 * headLen, hl.yTop - 0.1 * headH, hl.zBack + 0.25 * headLen), 0.3 * headLen],
    right_ear: [new THREE.Vector3(-0.3 * headLen, hl.yTop - 0.1 * headH, hl.zBack + 0.25 * headLen), 0.3 * headLen],
    muzzle: [snout.clone().add(new THREE.Vector3(0, -0.05 * headH, -0.12 * headLen)), 0.25 * headLen],
    withers: [new THREE.Vector3(0, torsoTop(foreZ), foreZ - 0.05 * n2.bodyLength), 0.16 * n2.bodyLength],
    back_middle: [new THREE.Vector3(0, torsoTop((foreZ + hindZ) / 2), (foreZ + hindZ) / 2), 0.18 * n2.bodyLength],
    rump: [new THREE.Vector3(0, torsoTop(hindZ), hindZ - 0.04 * n2.bodyLength), 0.16 * n2.bodyLength],
    left_flank: [new THREE.Vector3(sec((foreZ + hindZ) / 2).w, sec((foreZ + hindZ) / 2).mid + 0.2 * sec((foreZ + hindZ) / 2).half, (foreZ + hindZ) / 2), 0.17 * n2.bodyLength],
    right_flank: [new THREE.Vector3(-sec((foreZ + hindZ) / 2).w, sec((foreZ + hindZ) / 2).mid + 0.2 * sec((foreZ + hindZ) / 2).half, (foreZ + hindZ) / 2), 0.17 * n2.bodyLength],
    chest: [new THREE.Vector3(0, chestC.y - 0.2 * legH, foreZ + 0.06 * n2.bodyLength), 0.14 * n2.bodyLength],
    belly: [new THREE.Vector3(0, sec((foreZ + hindZ) / 2).mid - 0.9 * sec((foreZ + hindZ) / 2).half, (foreZ + hindZ) / 2), 0.16 * n2.bodyLength],
    left_hip: [new THREE.Vector3(sec(hindZ).w, sec(hindZ).mid, hindZ), 0.14 * n2.bodyLength],
    right_hip: [new THREE.Vector3(-sec(hindZ).w, sec(hindZ).mid, hindZ), 0.14 * n2.bodyLength],
    tail_base: [B.tail0.clone(), 0.08 * n2.bodyLength], tail_tip: [B.tail3.clone(), 0.08 * n2.bodyLength],
    front_left_leg: [leg('FL'), 0.08 * n2.bodyLength], front_right_leg: [leg('FR'), 0.08 * n2.bodyLength],
    hind_left_leg: [leg('BL'), 0.09 * n2.bodyLength], hind_right_leg: [leg('BR'), 0.09 * n2.bodyLength],
  };
  // brows: small dots above each eye (black-and-tan dogs)
  const brows = [ePos(eyeL, 1), ePos(eyeR, -1)].map((e) => e.clone().add(new THREE.Vector3(0, 0.12 * headH, -0.04 * headLen)));
  // [app] blaze: half width from the eyes' spacing; collar: a band across the neck, chest -> atlas (head joint)
  const eyeX = eyes.length ? eyes.reduce((a, e) => a + Math.abs(e.centre[0]), 0) / eyes.length : 0.18 * headLen;
  const atlas = new THREE.Vector3(...(n2.atlas || [0, hl.yJaw, hl.zBack])), neckD = atlas.clone().sub(B.chest).normalize();
  const neckP = B.chest.clone().lerp(atlas, 0.62);
  const eyeC = [0, 1].map((k) => (eyes[k] ? new THREE.Vector4(...eyes[k].centre, eyes[k].r) : new THREE.Vector4(0, 0, 0, 0)));   // [app 2026-12-13]
  return { eyeC, nose, anchors, brows, browR: 0.075 * headLen, eyeZn: (eyeZ - hl.zBack) / headLen, scale: n2.bodyLength, eyeX, neckP, neckD, neckLen: atlas.distanceTo(B.chest) };
}

/** [app 2026-12-13] Linear luminance of the dog texture under each vertex (UV lookup), or null without a texture. */
function texLuminance(sk) {
  const img = sk.material.map?.image, UV = sk.geometry.attributes.uv; if (!img || !UV) return null;
  const c = document.createElement('canvas'), W = c.width = Math.min(1024, img.width), H = c.height = Math.min(1024, img.height);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data;
  const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const out = new Float32Array(UV.count);
  for (let i = 0; i < UV.count; i++) {
    const x = Math.min(W - 1, Math.max(0, Math.floor(UV.getX(i) * W))), y = Math.min(H - 1, Math.max(0, Math.floor(UV.getY(i) * H))), o = (y * W + x) * 4;
    out[i] = 0.299 * toLin(px[o]) + 0.587 * toLin(px[o + 1]) + 0.114 * toLin(px[o + 2]);
  }
  return out;
}

/** [app 2026-12-13] The nose leather in bind space: { c: centre, r: radius }. The tip = the front-most head vertex near the
 *  midline and the snout's height; the leather = the dark vertices round it, out to where a shell is no longer mostly dark. */
function findNose(P, tops, texL, { headLen, headH, snout }) {
  let tip = null; const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    if (tops[i] !== 'head') continue; v.fromBufferAttribute(P, i);
    if (Math.abs(v.x) < 0.1 * headLen && v.y > snout.y - 0.15 * headH && v.y < snout.y + 0.45 * headH && (!tip || v.z > tip.z)) tip = v.clone();
  }
  if (!tip) return { c: snout.clone(), r: 0.1 * headLen };
  const DARK = 0.05, R = 0.22 * headLen, NS = 22, dark = new Float32Array(NS), all = new Float32Array(NS), c = new THREE.Vector3(); let m = 0;
  if (texL) for (let i = 0; i < P.count; i++) {
    if (tops[i] !== 'head') continue; v.fromBufferAttribute(P, i); const d = v.distanceTo(tip); if (d > R) continue;
    const k = Math.min(NS - 1, Math.floor(d / R * NS)); all[k]++; if (texL[i] < DARK) { dark[k]++; if (d < 0.14 * headLen) { c.add(v); m++; } }
  }
  if (!m) return { c: tip.clone().add(new THREE.Vector3(0, 0, -0.04 * headLen)), r: 0.1 * headLen };
  c.divideScalar(m);
  let reach = 0; for (let k = 0; k < NS; k++) { if (all[k] < 3) continue; if (dark[k] / all[k] < 0.45 && k >= 3) break; reach = (k + 1) / NS * R; }
  return { c, r: Math.min(0.17 * headLen, Math.max(0.06 * headLen, reach - c.distanceTo(tip) * 0.5)) };
}

/** Average chest, belly, tailTip and keep over each vertex's spatial neighbourhood (a grid of cell `h`), `iters` times.
 *  Meshy fur is made of many small shards with their own normals; without this the region edges break into thin lines. */
function smoothRegions(P, A, Bv, h, iters) {
  const n = P.count, key = (x, y, z) => `${Math.floor(x / h)},${Math.floor(y / h)},${Math.floor(z / h)}`, cells = new Map();
  for (let i = 0; i < n; i++) { const k = key(P.getX(i), P.getY(i), P.getZ(i)); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(i); }
  const ch = [[A, 0], [A, 1], [Bv, 0], [Bv, 1], [Bv, 2]];   // [app] + up (no seam where the torso meets a leg / the tail)
  for (let it = 0; it < iters; it++) {
    const sum = new Float32Array(n * 5), cnt = new Float32Array(n);
    for (const [k, list] of cells) {
      const [cx, cy, cz] = k.split(',').map(Number), nb = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const c = cells.get(`${cx + dx},${cy + dy},${cz + dz}`); if (c) nb.push(c); }
      const acc = [0, 0, 0, 0, 0]; let m = 0;
      for (const c of nb) for (const j of c) { ch.forEach(([arr, o], q) => { acc[q] += arr[j * 4 + o]; }); m++; }
      for (const i of list) { for (let q = 0; q < 5; q++) sum[i * 5 + q] = acc[q]; cnt[i] = m; }
    }
    for (let i = 0; i < n; i++) ch.forEach(([arr, o], q) => { arr[i * 4 + o] = 0.35 * arr[i * 4 + o] + 0.65 * sum[i * 5 + q] / cnt[i]; });
  }
}

/** Felt look: soften a picked colour (a little toward warm white, a little less saturated) so it sits in the pastel world. */
export function feltColor(hex, soft = 0.18) {
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * 0.78, hsl.l); c.lerp(new THREE.Color('#f7efe4'), soft * (hsl.l < 0.2 ? 1.4 : 1));
  // [app 2026-12-13] no paper-white: a near-white leans to a warm cream off-white (a white dog, not a blank)
  const w = THREE.MathUtils.smoothstep(lum(c), 0.82, 0.96); if (w > 0) c.lerp(new THREE.Color('#ece2d1'), 0.75 * w);
  return c;
}

/** Chain the coat layer onto the dog material. Returns a controller. */
export function applyCoat(dog, rig, look = null) {
  const sk = dog.skinned, mat = sk.material;
  const R = buildRegionData(sk, rig, dog.eyes?.info);
  const breedFur = measureCoatRef(sk), breedCol = measureCoatRef.colour;   // [app] + the breed coat's own colour (sRGB)
  const two = measureTwoTone(sk);   // [app] the texture's main / marking colours (linear), or null for a one-colour coat
  const U = {
    uCoatOn: { value: 0 }, uBase: { value: new THREE.Color() }, uBaseOn: { value: 0 }, uRef: { value: 0.75 },
    uReg: { value: Array.from({ length: REGION_KEYS.length }, () => new THREE.Vector4(0, 0, 0, 0)) },   // rgb + on, order = REGION_KEYS
    uMarksOn: { value: 0 }, uMarks: { value: new THREE.Color() }, uOwnA: { value: two ? two.a : new THREE.Color() }, uOwnB: { value: two ? two.b : new THREE.Color(1, 1, 1) },
    uEyeC: { value: R.eyeC }, uNose: { value: new THREE.Vector4(R.nose.c.x, R.nose.c.y, R.nose.c.z, R.nose.r) },   // [app 2026-12-13] features kept per pixel
    uSaddleHead: { value: 1 }, uEyeX: { value: R.eyeX }, uBlazeW: { value: 0.5 }, uNeckP: { value: R.neckP }, uNeckD: { value: R.neckD }, uNeckW: { value: 0.2 * R.neckLen }, uNeckLen: { value: R.neckLen },   // [app]
    uSockH: { value: 0.25 }, uSaddle: { value: 0.35 }, uMuzzleZ: { value: 0.72 }, uEyeZn: { value: R.eyeZn },
    uBrow: { value: R.brows }, uBrowR: { value: R.browR },
    uSpot: { value: Array.from({ length: MAX_SPOTS }, () => new THREE.Vector4(0, 0, 0, 0)) },   // centre xyz + radius (0 = off)
    uSpotCol: { value: Array.from({ length: MAX_SPOTS }, () => new THREE.Color()) },
    uPat: { value: 0 }, uPatCol: { value: new THREE.Color() }, uPatAmt: { value: 0.6 }, uScale: { value: R.scale },
  };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  let lidUniform = null;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); Object.assign(sh.uniforms, U); lidUniform = sh.uniforms.uLidColor || null;
    if (lidUniform && !origLid) { origLid = lidUniform.value.clone(); if (look?.base) lidUniform.value.set(look.base); }   // eyelids in the new coat colour
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lookA; attribute vec4 lookB; attribute vec2 lookC;\nvarying vec4 vLookA; varying vec4 vLookB; varying vec2 vLookC; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLookA = lookA; vLookB = lookB; vLookC = lookC; vRest = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLookA; varying vec4 vLookB; varying vec2 vLookC; varying vec3 vRest;
      uniform vec4 uEyeC[2]; uniform vec4 uNose; float coatFeat = 0.0;   // [app 2026-12-13]
      uniform float uCoatOn, uBaseOn, uRef, uSockH, uSaddle, uMuzzleZ, uEyeZn, uBrowR, uPat, uPatAmt, uScale;
      uniform float uMarksOn; uniform vec3 uMarks, uOwnA, uOwnB;
      uniform float uSaddleHead, uEyeX, uBlazeW, uNeckW, uNeckLen; uniform vec3 uNeckP, uNeckD;
      uniform vec3 uBase, uPatCol; uniform vec4 uReg[${REGION_KEYS.length}]; uniform vec3 uBrow[2]; uniform vec4 uSpot[${MAX_SPOTS}]; uniform vec3 uSpotCol[${MAX_SPOTS}];
      float lkH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float lkN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(lkH(i), lkH(i + vec3(1,0,0)), f.x), mix(lkH(i + vec3(0,1,0)), lkH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(lkH(i + vec3(0,0,1)), lkH(i + vec3(1,0,1)), f.x), mix(lkH(i + vec3(0,1,1)), lkH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      // right after the texture is read (before the felt / eyelid / pad layers, which keep painting on top)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (uCoatOn > 0.5) {
        vec3 src = diffuseColor.rgb;
        float L = dot(src, vec3(0.299, 0.587, 0.114));
        // fur detail from the breed's own texture: brightness relative to its coat, kept but softened (marks of the
        // breed's own pattern fade so a new colour reads evenly; very dark / bright texels are clamped)
        float det = clamp(L / max(uRef, 0.05), 0.82, 1.18); det = pow(det, 0.75);
        vec3 col = src; float w;
        if (uBaseOn > 0.5) col = uBase * det;
        if (uMarksOn > 0.5) {   // [app] the texture's marking class (second colour) -> the look's marks colour, each class with its own detail
          vec3 ab = uOwnB - uOwnA; float t = dot(src - uOwnA, ab) / max(dot(ab, ab), 1e-5), mk = smoothstep(0.3, 0.62, t);
          float rA = max(dot(uOwnA, vec3(0.299, 0.587, 0.114)), 0.02), rB = max(dot(uOwnB, vec3(0.299, 0.587, 0.114)), 0.02);
          float dA = pow(clamp(L / rA, 0.82, 1.18), 0.75), dB = pow(clamp(L / rB, 0.85, 1.12), 0.75);
          col = mix(uBaseOn > 0.5 ? uBase * dA : src, uMarks * dB, mk);
        }
        float legH = vLookA.z, hz = vLookA.w, up = vLookB.x, hy = vLookB.w;
        // regions (order: chest, belly, socks, muzzle, brows, ears, saddle, tailTip)
        float nz = lkN(vRest * (9.0 / uScale)) - 0.5;                                    // soft, slightly ragged edges
        // [app] merle / dapple: irregular dark blotches on the coloured coat, under the white regions painted below
        if (uPat > 1.5) {
          vec3 q = vRest / uScale;
          float m = lkN(q * 7.0 + 1.3) + 0.55 * lkN(q * 16.0 + 7.1) + 0.25 * lkN(q * 33.0);
          col = mix(col, uPatCol * det, uPatAmt * smoothstep(1.02, 1.1, m));
        }
        w = uReg[6].w * smoothstep(uSaddle - 0.12, uSaddle + 0.12, up + 0.25 * nz);
        if (hz >= 0.0) w *= smoothstep(uMuzzleZ + 0.05, uMuzzleZ - 0.05, hz);              // saddle stops before the muzzle
        if (hz >= 0.0) w *= uSaddleHead;
        w *= smoothstep(5.0, 8.5, legH);                                                  // [app] never down the legs (a blob on the shoulder)                                                  // [app] 0 = the head keeps the main colour (red-headed tricolour)
        col = mix(col, uReg[6].rgb * det, clamp(w, 0.0, 1.0));
        w = uReg[0].w * smoothstep(0.25, 0.65, vLookA.x + 0.3 * nz); col = mix(col, uReg[0].rgb * det, w);
        w = uReg[1].w * smoothstep(0.25, 0.65, vLookA.y + 0.3 * nz); col = mix(col, uReg[1].rgb * det, w);
        if (legH < 1.5) { w = uReg[2].w * smoothstep(uSockH + 0.05, uSockH - 0.05, legH + 0.08 * nz); col = mix(col, uReg[2].rgb * det, w); }
        if (hz >= 0.0) {
          w = uReg[3].w * smoothstep(uMuzzleZ - 0.06, uMuzzleZ + 0.06, hz + 0.08 * nz) * smoothstep(0.62, 0.45, hy); col = mix(col, uReg[3].rgb * det, w);
          w = uReg[5].w * smoothstep(uEyeZn - 0.12, uEyeZn - 0.3, hz) * smoothstep(0.55, 0.8, hy); col = mix(col, uReg[5].rgb * det, w);
        }
        for (int i = 0; i < 2; i++) { float d = distance(vRest, uBrow[i]); col = mix(col, uReg[4].rgb * det, uReg[4].w * smoothstep(uBrowR, 0.6 * uBrowR, d)); }
        w = uReg[7].w * smoothstep(0.2, 0.6, vLookB.y + 0.3 * nz); col = mix(col, uReg[7].rgb * det, w);
        // [app] collar: a ring across the neck (not the head, not the legs)
        if (uReg[9].w > 0.0 && hz < 0.0 && legH > 1.5) {
          float t = abs(dot(vRest - uNeckP, uNeckD)) + 0.06 * uNeckLen * nz;
          col = mix(col, uReg[9].rgb * det, uReg[9].w * smoothstep(uNeckW, 0.75 * uNeckW, t));
        }
        // [app] blaze: a stripe up the face centre from the nose to the forehead, widening onto the muzzle
        if (uReg[8].w > 0.0 && hz >= 0.0) {
          float bw = uEyeX * (0.18 + 0.5 * uBlazeW) * (1.0 + 1.2 * smoothstep(uEyeZn, uEyeZn + 0.2, hz));
          w = smoothstep(bw, 0.7 * bw, abs(vRest.x) + 0.05 * uEyeX * nz) * smoothstep(uEyeZn - 0.42, uEyeZn - 0.28, hz) * smoothstep(0.2, 0.35, hy);
          col = mix(col, uReg[8].rgb * det, uReg[8].w * w);
        }
        // brindle: thin stripes round the body, broken by noise (not on the head / belly)
        if (uPat > 0.5 && uPat < 1.5 && legH > 0.18) {   // [app] fine, broken, wavy streaks (real brindle), not regular tiger bars; lighter on the head
          vec3 q = vRest / uScale;
          float s = sin(q.z * 210.0 + 14.0 * lkN(q * 3.0) + 5.0 * lkN(q * 14.0) + 9.0 * q.y * (lkN(q * 2.0) - 0.3));
          float broken = smoothstep(0.3, 0.7, lkN(vec3(q.x, q.y * 4.0, q.z * 1.5) * 8.0 + 3.7));
          float stripe = smoothstep(0.15, 0.75, s) * (0.45 + 0.55 * broken) * smoothstep(-0.95, -0.4, up) * (hz >= 0.0 ? 0.55 : 1.0) * uPatAmt;
          col = mix(col, uPatCol * det, stripe);
        }
        // spots: soft blobs with a ragged edge
        for (int i = 0; i < ${MAX_SPOTS}; i++) {
          if (uSpot[i].w <= 0.0) continue;
          float d0 = distance(vRest, uSpot[i].xyz) / uSpot[i].w;
          if (d0 > 1.2) continue;                                                           // [app] outside the spot even with the ragged edge: skip the noise (same picture)
          float d = d0 + 0.35 * (lkN(vRest * (14.0 / uScale) + float(i) * 7.1) - 0.5);
          col = mix(col, uSpotCol[i] * det, smoothstep(1.0, 0.8, d));
        }
        // [app] dark coats keep their fibre detail: a small additive part of the breed texture's detail (felt, not paint)
        col += (det - 1.0) * 0.05 * (1.0 - smoothstep(0.04, 0.3, dot(col, vec3(0.299, 0.587, 0.114))));
        // [app 2026-12-13] no paper-white coat: above a knee the brightness is compressed (slope 0.5), so the brightest
        // fur stays clearly below white and its shading still shows; the hue is kept
        float cl = dot(col, vec3(0.299, 0.587, 0.114));
        if (cl > 0.5) col *= (0.5 + (cl - 0.5) * 0.5) / cl;
        // [app 2026-12-13] features keep the breed model's own colours: the eyeballs (+ a dark rim), the nose leather, the
        // texture's dark / pink pixels in the mouth and its dark pixels on the soles (pads); the tongue (vertex keep)
        float fd = 1.0 - smoothstep(0.035, 0.085, L);                                     // the texture's dark features
        float fp = smoothstep(0.55, 0.8, src.b / max(src.g, 1e-4)) * smoothstep(1.6, 2.2, src.r / max(src.g, 1e-4)) * step(0.05, src.r);   // pink (mouth), not tan
        float fe = 1.0 - smoothstep(0.07, 0.17, L);                                       // eyes: a brown iris is lighter than a nose
        float feat = clamp(vLookB.z, 0.0, 1.0);
        for (int i = 0; i < 2; i++) {
          if (uEyeC[i].w <= 0.0) continue;
          float d = distance(vRest, uEyeC[i].xyz) / uEyeC[i].w;
          // the eye sphere holds lid fur too: only its dark (iris / pupil / rim) pixels; a breed whose own fur is dark round
          // the eyes (dachshund, collie: dark coat reference) keeps no rim, or that fur would ring the eyes on a new colour
          float rim = uRef < 0.12 ? 1.08 : 1.5;
          feat = max(feat, max(1.0 - smoothstep(0.3, 0.45, d), fe * (1.0 - smoothstep(rim - 0.22, rim, d))));
        }
        float dn = distance(vRest, uNose.xyz) / uNose.w;
        feat = max(feat, max(1.0 - smoothstep(0.35, 0.55, dn), fd * (1.0 - smoothstep(0.95, 1.2, dn))));
        feat = max(feat, vLookC.x * max(fd, fp));
        feat = max(feat, clamp(vLookC.y, 0.0, 1.0) * fd);
        coatFeat = feat;
        diffuseColor.rgb = mix(col, src, feat);
      }`)
      // [app 2026-12-13] the kept features stay glossy / fibre-free on dark coats too (the felt's own mask goes by brightness)
      .replace('featureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum;', 'featureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum; if (uCoatOn > 0.5) featureMask = max(featureMask, coatFeat);');
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '+coat';
  mat.needsUpdate = true;
  const origFeat = mat.userData.uniforms?.uFeatLum?.value ?? 1, origSheen = mat.sheenColor?.clone();
  let origLid = null, origSole = null;

  function set(lk) {
    look = lk;
    if (lidUniform && !origLid) origLid = lidUniform.value.clone();
    if (!lk) { if (origSole) dog.details.uniforms.uSoleFur.value.copy(origSole); U.uCoatOn.value = 0; if (mat.userData.uniforms?.uFeatLum) mat.userData.uniforms.uFeatLum.value = origFeat; if (origSheen) mat.sheenColor.copy(origSheen); if (lidUniform && origLid) lidUniform.value.copy(origLid); return; }
    U.uCoatOn.value = 1;
    const ownCol = two ? two.a.clone().convertLinearToSRGB() : breedCol;   // [app] a two-tone texture: compare with its main (back) colour, not the median (a pom's light ruff made a cream pom 'own')
    const own = lk.base && ownCol && ((c) => (c.r - ownCol.r) ** 2 + (c.g - ownCol.g) ** 2 + (c.b - ownCol.b) ** 2)(new THREE.Color(lk.base)) < 0.012;   // [app] ≈ the breed's own coat: keep its texture
    U.uBaseOn.value = lk.base && !own ? 1 : 0; if (lk.base) U.uBase.value.copy(feltColor(lk.base)).convertSRGBToLinear();
    REGION_KEYS.forEach((k, i) => { const c = lk.regions?.[k]; const v = U.uReg.value[i]; if (c) { const cc = feltColor(c).convertSRGBToLinear(); v.set(cc.r, cc.g, cc.b, 1); } else v.w = 0; });
    U.uSockH.value = lk.socksHeight ?? 0.22; U.uSaddle.value = 0.65 - 1.1 * (lk.saddleSize ?? 0.5); U.uMuzzleZ.value = 0.9 - 0.35 * (lk.muzzleSize ?? 0.5);
    const pt = lk.pattern || {}; U.uPat.value = pt.type === 'brindle' ? 1 : pt.type === 'merle' ? 2 : 0;
    U.uMarksOn.value = lk.marks && two ? 1 : 0; if (lk.marks) U.uMarks.value.copy(feltColor(lk.marks)).convertSRGBToLinear();
    U.uBlazeW.value = lk.blazeWidth ?? 0.5; U.uSaddleHead.value = lk.saddleHead ?? 1; U.uNeckW.value = (0.12 + 0.3 * (lk.collarWidth ?? 0.5)) * R.neckLen; U.uPatAmt.value = pt.strength ?? 0.6; if (pt.color) U.uPatCol.value.copy(feltColor(pt.color)).convertSRGBToLinear();
    const sizeK = { small: 0.6, medium: 1.0, large: 1.6 };
    U.uSpot.value.forEach((v, i) => {
      const s = lk.spots?.[i], a = s && R.anchors[s.anchor];
      if (!a) { v.w = 0; return; }
      v.set(a[0].x, a[0].y, a[0].z, a[1] * (sizeK[s.size] ?? 1)); U.uSpotCol.value[i].copy(feltColor(s.color || '#222')).convertSRGBToLinear();
    });
    // dark coats: the felt layer must not treat dark FUR as eyes / nose (gloss, no fibres); a dark sheen tint
    const baseL = lk.base ? lum(new THREE.Color(lk.base)) : 1;
    if (mat.userData.uniforms?.uFeatLum) mat.userData.uniforms.uFeatLum.value = baseL < 0.3 ? 0 : origFeat;
    if (mat.sheenColor && lk.base) mat.sheenColor.set(lk.base).multiplyScalar(baseL < 0.3 ? 1.4 : 1.2);
    if (lidUniform && lk.base) lidUniform.value.set(lk.base);
    // [app 2026-12-13] the sole fur round the pads (pom) in the coat colour, not the breed's own
    const sole = dog.details?.uniforms?.uSoleFur?.value;
    if (sole && sole.w > 0.5) { if (!origSole) origSole = sole.clone(); const sc = lk.base ? feltColor(lk.regions?.socks || lk.base) : null; if (sc) { sc.convertSRGBToLinear(); sole.set(sc.r, sc.g, sc.b, 1); } else sole.copy(origSole); }
  }
  U.uRef.value = breedFur;   // the breed coat's typical brightness (linear), measured from its own texture
  set(look);
  return { set, setEnabled: (on) => set(on ? look : null), regions: R, uniforms: U, twoTone: !!two, two, setRef: (v) => { U.uRef.value = v; } };
}

/** The breed coat's typical brightness: median linear luminance of the texture under torso / neck vertices. */
function measureCoatRef(sk) {
  const img = sk.material.map?.image, G = sk.geometry, UV = G.attributes.uv, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
  if (!img || !UV) return 0.5;
  const names = sk.skeleton.bones.map((b) => b.name), torso = new Set(['spine1', 'spine2', 'chest', 'hips']);
  const c = document.createElement('canvas'), W = c.width = Math.min(512, img.width), H = c.height = Math.min(512, img.height);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data;
  const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const Ls = [], cs = [];
  for (let i = 0; i < UV.count; i += 7) {
    let b = -1, w = 0; for (let k = 0; k < 4; k++) if (SW.getComponent(i, k) > w) { w = SW.getComponent(i, k); b = SI.getComponent(i, k); }
    if (!torso.has(names[b])) continue;
    const x = Math.min(W - 1, Math.max(0, Math.floor(UV.getX(i) * W))), y = Math.min(H - 1, Math.max(0, Math.floor(UV.getY(i) * H))), o = (y * W + x) * 4;
    Ls.push(0.299 * toLin(px[o]) + 0.587 * toLin(px[o + 1]) + 0.114 * toLin(px[o + 2])); cs.push([px[o], px[o + 1], px[o + 2]]);
  }
  if (!Ls.length) return 0.5;
  const med = (k) => cs.map((c) => c[k]).sort((a, b) => a - b)[cs.length >> 1] / 255;
  measureCoatRef.colour = new THREE.Color(med(0), med(1), med(2));   // (sRGB, as the picker shows it)
  Ls.sort((a, b) => a - b); return Math.max(0.03, Ls[Math.floor(Ls.length / 2)]);
}

/** [app] The breed texture's two coat colours (linear rgb): k-means (2) over texels under the mesh's vertices.
 *  { a: main (the colour on the back: lookB.x 'up' > 0.5), b: marking colour } or null for a one-colour coat. */
function measureTwoTone(sk) {
  const img = sk.material.map?.image, G = sk.geometry, UV = G.attributes.uv; if (!img || !UV) return null;
  const c = document.createElement('canvas'), W = c.width = Math.min(512, img.width), H = c.height = Math.min(512, img.height);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data;
  const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const pts = [], UP = G.attributes.lookB, HZ = G.attributes.lookA;   // back of the torso: 0.5 < up < 0.95 (the tail is 1), not head (hz -5)
  for (let i = 0; i < UV.count; i += 3) {
    const x = Math.min(W - 1, Math.max(0, Math.floor(UV.getX(i) * W))), y = Math.min(H - 1, Math.max(0, Math.floor(UV.getY(i) * H))), o = (y * W + x) * 4;
    pts.push([toLin(px[o]), toLin(px[o + 1]), toLin(px[o + 2]), UP && HZ.getW(i) < -4 && UP.getX(i) < 0.95 ? UP.getX(i) : 0]);
  }
  if (pts.length < 50) return null;
  const L = (p) => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
  // drop the darkest / brightest 3 % (eyes, nose, specks), seed with the 25th / 75th lightness percentiles
  pts.sort((p, q) => L(p) - L(q)); const core = pts.slice(Math.floor(0.03 * pts.length), Math.ceil(0.97 * pts.length));
  let C = [core[Math.floor(0.25 * core.length)].slice(), core[Math.floor(0.75 * core.length)].slice()], n = [0, 0];
  for (let it = 0; it < 10; it++) {
    const S = [[0, 0, 0], [0, 0, 0]]; n = [0, 0];
    for (const p of core) { const k = (p[0] - C[0][0]) ** 2 + (p[1] - C[0][1]) ** 2 + (p[2] - C[0][2]) ** 2 < (p[0] - C[1][0]) ** 2 + (p[1] - C[1][1]) ** 2 + (p[2] - C[1][2]) ** 2 ? 0 : 1; n[k]++; for (let q = 0; q < 3; q++) S[k][q] += p[q]; }
    C = S.map((s, k) => (n[k] ? s.map((v) => v / n[k]) : C[k]));
  }
  const lab = (p) => { const c3 = new THREE.Color(p[0], p[1], p[2]).convertLinearToSRGB(), h = {}; c3.getHSL(h); return [c3.r, c3.g, c3.b]; };
  const sa = lab(C[0]), sb = lab(C[1]), d = 255 * Math.hypot(sa[0] - sb[0], sa[1] - sb[1], sa[2] - sb[2]);
  if (d < 40 || Math.min(n[0], n[1]) < 0.08 * core.length) return null;
  const back = [0, 0];   // which colour lies on the back
  for (const p of core) if (p[3] > 0.5) back[(p[0] - C[0][0]) ** 2 + (p[1] - C[0][1]) ** 2 + (p[2] - C[0][2]) ** 2 < (p[0] - C[1][0]) ** 2 + (p[1] - C[1][1]) ** 2 + (p[2] - C[1][2]) ** 2 ? 0 : 1]++;
  const [a, b] = back[0] + back[1] > 20 ? (back[0] >= back[1] ? [C[0], C[1]] : [C[1], C[0]]) : n[0] >= n[1] ? [C[0], C[1]] : [C[1], C[0]];
  return { a: new THREE.Color(a[0], a[1], a[2]), b: new THREE.Color(b[0], b[1], b[2]), n, back };
}
