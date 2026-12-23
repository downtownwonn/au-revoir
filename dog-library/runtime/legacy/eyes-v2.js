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

export function createEyes(sk, mat, rig) {
  const g = sk.geometry, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const img = mat.map.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data;
  const tex = (u, v) => { const x = Math.min(cv.width - 1, Math.max(0, Math.floor(u * cv.width))), y = Math.min(cv.height - 1, Math.max(0, Math.floor(v * cv.height))), o = (y * cv.width + x) * 4; return [px[o] / 255, px[o + 1] / 255, px[o + 2] / 255]; };
  const headJ = sk.skeleton.bones.findIndex((b) => b.name === 'head'), snout = new THREE.Vector3(...rig.n2.snout), atlas = new THREE.Vector3(...rig.n2.atlas);
  const isHead = (i) => { for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === headJ && SW.getComponent(i, c) > 0.9) return true; return false; };
  const p = new THREE.Vector3(), dark = { 1: [], [-1]: [] };
  for (let i = 0; i < P.count; i++) {
    if (!isHead(i)) continue; p.fromBufferAttribute(P, i); if (p.z < atlas.z || p.distanceTo(snout) < 0.16) continue;   // face, not the nose
    const c = tex(UV.getX(i), UV.getY(i)), lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    if (lum < 0.16 && Math.abs(p.x - snout.x) > 0.04) dark[Math.sign(p.x - snout.x)].push(i);
  }
  const eyes = [];
  for (const sd of [1, -1]) {
    const ids = dark[sd]; if (ids.length < 5) continue;
    const c = new THREE.Vector3(); for (const i of ids) c.add(p.fromBufferAttribute(P, i)); c.divideScalar(ids.length);
    const ds = ids.map((i) => p.fromBufferAttribute(P, i).distanceTo(c)).sort((a, b) => a - b), r = Math.max(0.012, ds[Math.floor(ds.length * 0.9)]);
    // lid colour: the fur ring round this eye
    const col = [0, 0, 0]; let n = 0;
    for (let i = 0; i < P.count; i += 2) { if (!isHead(i)) continue; const d = p.fromBufferAttribute(P, i).distanceTo(c); if (d > 1.5 * r && d < 2.5 * r) { const t = tex(UV.getX(i), UV.getY(i)); if (t[0] + t[1] + t[2] > 1.2) { col[0] += t[0]; col[1] += t[1]; col[2] += t[2]; n++; } } }
    eyes.push({ side: sd, centre: c, r, verts: ids.length, lid: col.map((x) => x / Math.max(1, n)) });
  }
  // v2: the better eye (most dark vertices) is the template; the other is its mirror image, then both are refined on the
  // texture (dense samples inside the triangles round the eye)
  const I = g.index.array, bary = [];
  for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6 - a; b++) bary.push([a / 6, b / 6, 1 - a / 6 - b / 6]);
  const refine = (c0, r0) => { const pts = [], q = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3();
    for (let t = 0; t < I.length; t += 3) { const ia = I[t], ib = I[t + 1], ic = I[t + 2]; A.fromBufferAttribute(P, ia); if (A.distanceTo(c0) > 2.2 * r0) continue; Bv.fromBufferAttribute(P, ib); Cv.fromBufferAttribute(P, ic);
      for (const [wa, wb, wc] of bary) { const u = UV.getX(ia) * wa + UV.getX(ib) * wb + UV.getX(ic) * wc, v = UV.getY(ia) * wa + UV.getY(ib) * wb + UV.getY(ic) * wc, col = tex(u, v);
        if (0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2] < 0.16) { q.set(0, 0, 0).addScaledVector(A, wa).addScaledVector(Bv, wb).addScaledVector(Cv, wc); if (q.distanceTo(c0) < 2 * r0) pts.push(q.clone()); } } }
    if (pts.length < 12) return { c: c0, r: r0, samples: pts.length };
    const c = pts.reduce((m, p2) => m.add(p2), new THREE.Vector3()).divideScalar(pts.length), ds = pts.map((p2) => p2.distanceTo(c)).sort((x, y) => x - y);
    const shift = c.clone().sub(c0), lim = 0.4 * r0; if (shift.length() > lim) shift.setLength(lim);
    const r = Math.min(1.4 * r0, Math.max(0.8 * r0, ds[Math.floor(ds.length * 0.95)] * 1.08));
    return { c: c0.clone().add(shift), r, samples: pts.length }; };
  if (eyes.length) {
    eyes.sort((a, b) => b.verts - a.verts); const T = eyes[0], tr = refine(T.centre, T.r); T.centre = tr.c; T.r = tr.r; T.samples = tr.samples;
    const mc = T.centre.clone(); mc.x = 2 * snout.x - mc.x; const mr = refine(mc, T.r);
    eyes.length = 1; eyes.push({ side: -T.side, centre: mr.c, r: mr.r, verts: dark[-T.side]?.length || 0, lid: T.lid, mirrored: true, samples: mr.samples });
  }
  // per-vertex lid data + morph
  const lidA = new Float32Array(P.count * 2), delta = new Float32Array(P.count * 3), nrm = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); let best = null, bd = 1e9; for (const e of eyes) { const d = p.distanceTo(e.centre) / e.r; if (d < bd) { bd = d; best = e; } }
    if (!best || bd > 1.6 || !isHead(i)) continue;
    const mask = 1 - THREE.MathUtils.smoothstep(bd, 1.1, 1.5), v = (p.y - best.centre.y) / best.r;
    lidA[i * 2] = mask; lidA[i * 2 + 1] = v;
    nrm.fromBufferAttribute(N, i);
    if (bd < 1.1) { const k = 0.3 * best.r * (1 - bd * bd / 1.21); delta[i * 3] -= nrm.x * k; delta[i * 3 + 1] -= nrm.y * k; delta[i * 3 + 2] -= nrm.z * k; }   // the bulge sinks
    else if (v > 0.2) { const k = 0.22 * best.r * (1 - THREE.MathUtils.smoothstep(bd, 1.1, 1.6)); delta[i * 3 + 1] -= k; }   // the fur above comes down a touch
  }
  g.setAttribute('eyeLid', new THREE.BufferAttribute(lidA, 2));
  g.morphAttributes.position = [new THREE.BufferAttribute(delta, 3)]; g.morphTargetsRelative = true; sk.updateMorphTargets();
  // shader lid, chained after the felt patch
  const lid = eyes.length ? eyes.reduce((a, e) => a.map((x, k) => x + e.lid[k] / eyes.length), [0, 0, 0]) : [0.9, 0.88, 0.85];
  const U = { uEyeClose: { value: 0 }, uLidColor: { value: new THREE.Color(lid[0] * 0.95, lid[1] * 0.93, lid[2] * 0.92) } };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 eyeLid; varying vec2 vEyeLid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeLid = eyeLid;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEyeLid; uniform float uEyeClose; uniform vec3 uLidColor;')
      .replace('featureMask = 1.0 - smoothstep(0.07, 0.15, lumB);', `featureMask = 1.0 - smoothstep(0.07, 0.15, lumB);
        if (vEyeLid.x > 0.001) {
          float c = uEyeClose, up = mix(1.3, -0.22, c), lo = mix(-1.3, -0.22, c);
          float cover = max(smoothstep(up - 0.07, up + 0.07, vEyeLid.y), 1.0 - smoothstep(lo - 0.07, lo + 0.07, vEyeLid.y)) * vEyeLid.x * smoothstep(0.0, 0.06, c);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLidColor * (0.9 + 0.1 * smoothstep(-0.2, 0.8, vEyeLid.y)), cover);
          float lash = vEyeLid.x * (1.0 - smoothstep(0.0, 0.11, abs(vEyeLid.y - up))) * smoothstep(0.05, 0.2, c);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.14), lash * 0.8);
          lumB = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); featureMask = 1.0 - smoothstep(0.07, 0.15, lumB);
        }`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '+eyelid';
  mat.needsUpdate = true;
  const set = (v) => { U.uEyeClose.value = v; if (sk.morphTargetInfluences) sk.morphTargetInfluences[0] = v; };
  return { set, info: { eyes: eyes.map((e) => ({ side: e.side, centre: e.centre.toArray().map((x) => +x.toFixed(3)), r: +e.r.toFixed(3), verts: e.verts, mirrored: !!e.mirrored, textureSamples: e.samples, lid: e.lid.map((x) => +x.toFixed(2)) })) } };
}
