// Au revoir - dog-pipeline runtime eyelids v4 (make_eyes4.py): each eye detected on its own (size / facing / lid coverage / symmetry check, head-relative); low confidence -> the character's verified eyes; refuses to guess.
// Au revoir - eyelids v2 (see make_eyes2.py: left eye from the right one, refined on the texture). v1 = eyes.js.
// Au revoir - eyelids for a Meshy-style dog: the eyes are NOT separate meshes, they are dark painted bulges of the one
// face mesh (checked: one primitive, the eye = dark texels on a small raised patch). So a lid is built from both:
//   1. a morph target "eyeClose": the dark bulge sinks a little (no black ball sticking out under a lid) and the fur
//      just above the eye comes down a touch (an upper lid)
//   2. a shader lid on the existing felt material: inside the eye patch, everything outside the still-open band
//      between the upper and lower lid lines takes the colour of the fur AROUND that eye (sampled from the texture),
//      and a thin dark lash line follows the closing upper lid. Fully closed: no black left, a soft lash crease.
// Found automatically: the eye patches are the dark texels on head-weighted vertices away from the nose tip, split by
// side; the patch centre / radius, the lid colour (fur ring 1.5-2.5 r) and the "up" axis come from the rest pose.
// createEyes(skinnedMesh, feltMaterial, rigReport) -> { set(v 0..1), info }
import * as THREE from 'three';

export function createEyes(sk, mat, rig, opts = {}) {
  const g = sk.geometry, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const img = mat.map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
  const tex = (u, v) => { const x = Math.min(cv.width - 1, Math.max(0, Math.floor(u * cv.width))), y = Math.min(cv.height - 1, Math.max(0, Math.floor(v * cv.height))), o = (y * cv.width + x) * 4; return [px[o] / 255, px[o + 1] / 255, px[o + 2] / 255]; };
  const headJ = sk.skeleton.bones.findIndex((b) => b.name === 'head'), snout = new THREE.Vector3(...rig.n2.snout), atlas = new THREE.Vector3(...rig.n2.atlas);
  const isHead = (i) => { for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === headJ && SW.getComponent(i, c) > 0.9) return true; return false; };
  const p = new THREE.Vector3(), dark = { 1: [], [-1]: [] };
  const eyes = [];
  // ---- v3 detection (see make_eyes3.py) -----------------------------------------------------------------------------
  const hl = rig.n2.headLandmarks, headLen = hl.zNose - hl.zBack, headH = hl.yTop - hl.yJaw; let failed = null;
  const I = g.index.array, bary = []; for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5 - a; b++) bary.push([a / 5, b / 5, 1 - a / 5 - b / 5]);
  const nn = new THREE.Vector3();   // N (normals) is declared above
  let BANDLO = 0.45; const inBand = (q) => q.y > hl.yJaw + BANDLO * headH && q.y < hl.yTop - 0.08 * headH && q.z > atlas.z + 0.1 * (hl.zNose - atlas.z) && q.z < atlas.z + 0.7 * (hl.zNose - atlas.z) && Math.abs(q.x - snout.x) > 0.06 * headLen && Math.abs(q.x - snout.x) < 0.45 * headLen;
  const lidCol = (c, r) => { const col = [0, 0, 0]; let k = 0; for (let i = 0; i < P.count; i += 2) { if (!isHead(i)) continue; const d = p.fromBufferAttribute(P, i).distanceTo(c); if (d > 1.6 * r && d < 2.8 * r) { const t = tex(UV.getX(i), UV.getY(i)); col[0] += t[0]; col[1] += t[1]; col[2] += t[2]; k++; } } return col.map((x) => x / Math.max(1, k)); };
  if (opts.manual?.length) { for (const e of opts.manual) { const c = new THREE.Vector3(...e.centre); eyes.push({ side: e.side, centre: c, r: e.r * (e.lidScale ?? 1), lidTop: e.lidTop ?? 1.3, browDrop: e.browDrop, fillR: e.fill || 0, verts: 0, lid: lidCol(c, e.r), manual: true }); } }
  else {
    const samples = { 1: [], [-1]: [] }, A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), q = new THREE.Vector3();
    const collect = () => { samples[1].length = 0; samples[-1].length = 0; for (let t = 0; t < I.length; t += 3) { const ia = I[t], ib = I[t + 1], ic = I[t + 2]; if (!isHead(ia)) continue; A.fromBufferAttribute(P, ia); if (!inBand(A)) continue;
      nn.fromBufferAttribute(N, ia); if (nn.z < -0.2) continue;   // facing the back of the head: not an eye
      Bv.fromBufferAttribute(P, ib); Cv.fromBufferAttribute(P, ic);
      for (const [wa, wb, wc] of bary) { const u = UV.getX(ia) * wa + UV.getX(ib) * wb + UV.getX(ic) * wc, vv = UV.getY(ia) * wa + UV.getY(ib) * wb + UV.getY(ic) * wc, col = tex(u, vv);
        q.set(0, 0, 0).addScaledVector(A, wa).addScaledVector(Bv, wb).addScaledVector(Cv, wc); samples[Math.sign(q.x - snout.x) || 1].push({ p: q.clone(), l: 0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2] }); } }
    }; collect();
    const pickOnce = (S, FR) => { if (S.length < 50) return { fail: 'too few samples in the eye band' };
      // dark = clearly darker than the band's median: at most the darkest 4 %, and at least 0.15 below the median (a light
      // face's eyes can be < 4 % of the band; a dark face's eyes are only the very darkest part)
      const ls = S.map((x) => x.l).sort((a, b) => a - b), med = ls[Math.floor(ls.length / 2)], p1 = ls[Math.floor(ls.length * 0.01)], p4 = ls[Math.floor(ls.length * FR)], cut = med - p4 >= 0.06 ? p4 : med - 0.15;
      if (med - p1 < 0.06 || ls.filter((l) => l <= cut).length < 12) return { fail: `no contrast in the eye band (darkest 1 % ${p1.toFixed(2)} vs median ${med.toFixed(2)})` };
      const dark = S.filter((x) => x.l <= cut), cell = 0.03 * headLen, grid = new Map(); for (const d of dark) { const k = `${Math.floor(d.p.x / cell)},${Math.floor(d.p.y / cell)},${Math.floor(d.p.z / cell)}`; (grid.get(k) || grid.set(k, []).get(k)).push(d); }
      const seen = new Set(), clusters = []; for (const k of grid.keys()) { if (seen.has(k)) continue; const c = [], st = [k]; seen.add(k); while (st.length) { const kk = st.pop(); c.push(...grid.get(kk)); const [a, b, cc] = kk.split(',').map(Number); for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (let dc = -1; dc <= 1; dc++) { const nk = `${a + da},${b + db},${cc + dc}`; if (grid.has(nk) && !seen.has(nk)) { seen.add(nk); st.push(nk); } } } clusters.push(c); }
      clusters.sort((a, b) => b.length - a.length); const C0 = clusters[0], c = C0.reduce((m, x) => m.add(x.p), new THREE.Vector3()).divideScalar(C0.length);
      const ds = C0.map((x) => x.p.distanceTo(c)).sort((a, b) => a - b), r = ds[Math.floor(ds.length * 0.95)] * 1.1;
      if (r > 0.09 * headLen) return { fail: `dark patch too large for an eye (r ${r.toFixed(3)} > ${(0.09 * headLen).toFixed(3)}): dark fur round the eye?` };
      return { c, r: Math.max(r, 0.025 * headLen), n: C0.length, lum: C0.reduce((m, x) => m + x.l, 0) / C0.length }; };   // lum: how dark this dog's eye is (for the mirror refinement)
    const pickSide = (S) => { let r = null; for (const fr of [0.04, 0.02, 0.01, 0.005]) { r = pickOnce(S, fr); if (!r.fail || !r.fail.startsWith('dark patch too large')) return { ...r, darkFrac: fr }; } return r; };
    // v4: each side is detected ON ITS OWN; symmetry only checks (never copies) the other side. Every tolerance is a
    // fraction of the head length. Per side checks: size, surface facing (the patch looks outward / forward, not into the
    // mouth or up the skull), lid coverage (enough skin vertices round the centre for a lid to close over), symmetry.
    let L = pickSide(samples[1]), Rr = pickSide(samples[-1]);
    if (L.fail && Rr.fail && /no contrast|too few/.test(L.fail + Rr.fail)) { BANDLO = 0.15; collect(); L = pickSide(samples[1]); Rr = pickSide(samples[-1]); }   // a lower band (fluffy crown)
    const facing = (E, sd) => { let k = 0, ok = 0; for (let i = 0; i < P.count; i += 2) { if (!isHead(i)) continue; p.fromBufferAttribute(P, i); if (p.distanceTo(E.c) > E.r) continue; nn.fromBufferAttribute(N, i); k++; if (nn.x * sd > -0.1 && nn.y > -0.6) ok++; } return { frac: k ? ok / k : 0, verts: k }; };
    const conf = {};
    for (const [sd, E] of [[1, L], [-1, Rr]]) { if (E.fail) { conf[sd] = { ok: false, why: E.fail }; continue; }
      const f = facing(E, sd), why = [];
      if (f.frac < 0.6) why.push(`surface faces away (${(100 * f.frac).toFixed(0)} % outward)`);
      if (f.verts < 12) why.push(`too few skin vertices for a lid (${f.verts})`);
      conf[sd] = { ok: !why.length, why: why.join('; '), facing: +f.frac.toFixed(2), lidVerts: f.verts, rRel: +(E.r / headLen).toFixed(3) }; }
    if (!L.fail && !Rr.fail) { const c = L.c.clone(); c.x = 2 * snout.x - c.x; const asym = c.distanceTo(Rr.c) / headLen, dr = Math.abs(L.r - Rr.r) / headLen;
      for (const sd of [1, -1]) Object.assign(conf[sd], { asym: +asym.toFixed(3) });
      if (asym > 0.12 || dr > 0.04) for (const sd of [1, -1]) { conf[sd].ok = false; conf[sd].why = (conf[sd].why ? conf[sd].why + '; ' : '') + `left / right disagree (${asym.toFixed(3)} x head length)`; } }
    for (const [sd, E] of [[1, L], [-1, Rr]]) if (conf[sd].ok) eyes.push({ side: sd, centre: E.c, r: E.r, verts: E.n, lid: lidCol(E.c, E.r), conf: conf[sd] });
    // low confidence on a side -> the character's verified eye for that side (opts.verified), else no lid on that side
    for (const sd of [1, -1]) if (!conf[sd].ok) { const v = opts.verified?.find((e) => e.side === sd);
      if (v) { const c = new THREE.Vector3(...v.centre); eyes.push({ side: sd, centre: c, r: v.r, verts: 0, lid: lidCol(c, v.r), verifiedFallback: true, conf: conf[sd] }); }
      else eyes.push(null), eyes.pop(), (failed = (failed ? failed + ' | ' : '') + `side ${sd}: ${conf[sd].why}`); }
    if (eyes.length) failed = null;   // a side without a lid is reported in info.sides, the other side still works
    var sidesInfo = conf;
  }
  if (failed) eyes.length = 0;
  // per-vertex lid data + morph
  const lidA = new Float32Array(P.count * 3).map((_, i) => (i % 3 === 2 ? 9 : 0)), delta = new Float32Array(P.count * 3), nrm = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); let best = null, bd = 1e9; for (const e of eyes) { const d = p.distanceTo(e.centre) / e.r; if (d < bd) { bd = d; best = e; } }
    if (best?.fillR && isHead(i)) { const df = p.distanceTo(best.centre) / best.fillR; if (df < 1.4) lidA[i * 3 + 2] = df; }
    if (!best || bd > 1.6 || !isHead(i)) continue;
    const mask = 1 - THREE.MathUtils.smoothstep(bd, 1.1, 1.5), v = (p.y - best.centre.y) / best.r;
    lidA[i * 3] = mask; lidA[i * 3 + 1] = v; lidA[i * 3 + 2] = best.fillR ? p.distanceTo(best.centre) / best.fillR : 9;
    nrm.fromBufferAttribute(N, i);
    if (bd < 1.1) { const k = 0.3 * best.r * (1 - bd * bd / 1.21); delta[i * 3] -= nrm.x * k; delta[i * 3 + 1] -= nrm.y * k; delta[i * 3 + 2] -= nrm.z * k; }   // the bulge sinks
    else if (v > 0.2) { const k = 0.22 * (best.browDrop ?? 1) * best.r * (1 - THREE.MathUtils.smoothstep(bd, 1.1, 1.6)); delta[i * 3 + 1] -= k; }   // the fur above comes down a touch
  }
  g.setAttribute('eyeLid', new THREE.BufferAttribute(lidA, 3));
  g.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)]; g.morphTargetsRelative = true; sk.updateMorphTargets();
  // shader lid, chained after the felt patch
  const lid0 = eyes.length ? eyes.reduce((a, e) => a.map((x, k) => x + e.lid[k] / eyes.length), [0, 0, 0]) : [0.9, 0.88, 0.85];
  const U = { uEyeFill: { value: eyes.some((e) => e.fillR) ? 1 : 0 }, uEyeCol: { value: new THREE.Color(opts.eyeColor || '#2b1c14') }, uLidTop: { value: eyes.length ? Math.min(...eyes.map((e) => e.lidTop ?? 1.3)) : 1.3 }, uEyeClose: { value: 0 }, uLidColor: { value: new THREE.Color().setRGB(lid0[0] * 0.95, lid0[1] * 0.93, lid0[2] * 0.92, THREE.SRGBColorSpace) } };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 eyeLid; varying vec3 vEyeLid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeLid = eyeLid;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEyeLid; uniform float uEyeFill; uniform vec3 uEyeCol; uniform float uEyeClose; uniform vec3 uLidColor; uniform float uLidTop;')
      .replace('featureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum;', `featureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum;
        if (uEyeFill > 0.5 && vEyeLid.z < 1.05) { float lt = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, uEyeCol * (0.75 + 0.5 * clamp(0.5 - vEyeLid.y, 0.0, 1.0)), smoothstep(0.28, 0.42, lt) * smoothstep(0.38, 0.48, (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(1e-3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)))) * (1.0 - smoothstep(0.9, 1.05, vEyeLid.z))); }   /* only saturated (fur) texels: the white catch-light stays */
        if (vEyeLid.x > 0.001) {
                    float c = uEyeClose, up = mix(uLidTop, -0.22, c), lo = mix(-uLidTop, -0.22, c);
          float cover = max(smoothstep(up - 0.07, up + 0.07, vEyeLid.y) * (1.0 - smoothstep(uLidTop + 0.02, uLidTop + 0.12, vEyeLid.y)), (1.0 - smoothstep(lo - 0.07, lo + 0.07, vEyeLid.y)) * smoothstep(-uLidTop - 0.12, -uLidTop - 0.02, vEyeLid.y)) * vEyeLid.x * smoothstep(0.0, 0.06, c);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLidColor * (0.9 + 0.1 * smoothstep(-0.2, 0.8, vEyeLid.y)), cover);
          float lash = vEyeLid.x * (1.0 - smoothstep(0.0, 0.11, abs(vEyeLid.y - up))) * smoothstep(0.05, 0.2, c);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.14), lash * 0.8);
          lumB = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); featureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum;
        }`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '+eyelid';
  mat.needsUpdate = true;
  const set = (v) => { if (!eyes.length) return; U.uEyeClose.value = v; if (sk.morphTargetInfluences) sk.morphTargetInfluences[0] = v; };
  return { set, info: { method: opts.manual?.length ? (opts.manualSource || 'manual') : 'structure v4', sides: typeof sidesInfo !== 'undefined' ? sidesInfo : null, failed, eyes: eyes.map((e) => ({ side: e.side, centre: e.centre.toArray().map((x) => +x.toFixed(3)), r: +e.r.toFixed(3), verts: e.verts, manual: !!e.manual, verifiedFallback: !!e.verifiedFallback, conf: e.conf, lid: e.lid.map((x) => +x.toFixed(2)) })) } };
}
