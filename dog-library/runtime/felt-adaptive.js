// Au revoir - dog-pipeline runtime: felt B (felt-material-experiment/felt.js) + featureByLuminance switch (dark coats).
// Au revoir - reusable WOOL FELT look for any (Meshy-style) dog GLB.
//   makeFeltMaterial(srcMaterial, opts)  -> B: matte felt surface (whitened base colour without baked crevice
//                                           shadows, softened sculpt normals, procedural micro-fibre normals in
//                                           object space (no UV seams), sheen for the soft fibre glow; eyes / nose
//                                           detected by darkness keep their own colour and a little gloss)
//   buildFeltFuzz(mesh, opts)            -> C: a light shell-fuzz layer: the mesh decimated by vertex clustering,
//                                           drawn N times in ONE instanced draw call, each shell pushed out along
//                                           the normal; fibres are an object-space noise field, so they are
//                                           continuous across Meshy's fragmented UV atlas; eyes / nose get no fuzz
// Both work from the GLB's own mesh + base colour texture only, so they apply to other dog models unchanged.
import * as THREE from 'three';

// ---------------------------------------------------------------------------------------------------------------------
// shared GLSL: hash + value noise in 3D, a fibre field
const NOISE = /* glsl */`
float fh(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), f.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), f.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), f.x), f.y), f.z); }
// felt: fine tangled fibres = high-frequency noise stretched along a slowly varying random direction
float fibres(vec3 p, float freq){
  vec3 d = normalize(vec3(vnoise(p * 7.0) - 0.5, vnoise(p * 7.0 + 31.0) - 0.5, vnoise(p * 7.0 + 57.0) - 0.5) + 1e-3);
  vec3 q = p * freq; q -= d * dot(q, d) * 0.85;          // squash along d: streaks = short fibres
  return vnoise(q) * 0.6 + vnoise(q * 2.13 + 11.0) * 0.4;
}
`;

// ---------------------------------------------------------------------------------------------------------------------
/** Whiten the base colour toward felt, lift baked crevice shadows, keep eyes / nose (very dark) as they are. */
export function feltBaseTexture(srcTex, { felt = '#f8f3ec', amount = 0.78, keepBelow = 0.36, liftShadows = 0.75, size = 2048 } = {}) {
  const img = srcTex.image, c = document.createElement('canvas'); c.width = c.height = Math.min(size, img.width);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data, F = new THREE.Color(felt), fr = F.r * 255, fg = F.g * 255, fb = F.b * 255;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gg = a[i + 1], b = a[i + 2], L = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;
    if (L < keepBelow) continue;                                          // eyes, nose, pads: untouched
    const k = Math.min(1, (L - keepBelow) / 0.12);                        // soft edge round them
    const lift = L < 0.72 ? liftShadows * (0.72 - L) / 0.5 : 0;            // baked crevice shadows -> lighter
    const t = Math.min(1, amount + lift) * k;
    a[i] = r + (fr - r) * t; a[i + 1] = gg + (fg - gg) * t; a[i + 2] = b + (fb - b) * t;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = srcTex.flipY; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** B: the felt surface material. */
export function makeFeltMaterial(src, { normalScale = 0.3, fibreFreq = 170, fibreBump = 0.4, sheen = 1.0, sheenRoughness = 0.7,
  sheenColor = '#fff6ee', base = null, featureByLuminance = true } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    map: base || src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness: 1, metalness: 0, sheen, sheenRoughness, sheenColor: new THREE.Color(sheenColor), side: THREE.FrontSide,
  });
  m.userData.uniforms = { uFreq: { value: fibreFreq }, uBump: { value: fibreBump }, uFeatLum: { value: featureByLuminance ? 1 : 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nuniform float uFreq; uniform float uBump; uniform float uFeatLum;\nfloat featureMask = 0.0;\n' + NOISE)
      // eyes / nose: dark in the base colour -> no fibres, a little gloss, no sheen
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lumB = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\nfeatureMask = (1.0 - smoothstep(0.07, 0.15, lumB)) * uFeatLum;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, featureMask);')
      // micro-fibre normal: gradient of the fibre field in object space, faded on the eyes / nose
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(vObj), dy = dFdy(vObj);
          float f0 = fibres(vObj, uFreq), fx = fibres(vObj + dx, uFreq), fy = fibres(vObj + dy, uFreq);
          vec3 vdx = dFdx(-vViewPosition), vdy = dFdy(-vViewPosition);
          vec3 grad = (fx - f0) * normalize(cross(vdy, normal)) + (fy - f0) * normalize(cross(normal, vdx));
          float aa = clamp(1.6 - length(fwidth(vObj)) * uFreq * 1.2, 0.0, 1.0);   // fade fibres that would be smaller than a pixel
          normal = normalize(normal - grad * uBump * aa * (1.0 - featureMask) * 6.0);
          diffuseColor.rgb *= mix(1.0, 0.94 + 0.1 * f0, (1.0 - featureMask) * aa);   // faint fibre tone variation
        }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= (1.0 - featureMask);');
  };
  m.customProgramCacheKey = () => 'felt-surface-adaptive';
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
/** Vertex-clustering decimation: merge vertices in cells of `cell` units; per-vertex colour sampled from the base
 *  texture (averaged per cell, so UV-atlas seams do not matter). Fast (one pass), good enough for a fuzz carrier. */
export function clusterDecimate(geo, cell, colorImage = null) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index;
  const map = new Map(), P = [], N = [], Cc = [], cnt = [], remap = new Int32Array(pos.count);
  let px = null, W = 0, Hh = 0;
  if (colorImage && uv) { const c = document.createElement('canvas'); W = c.width = Math.min(1024, colorImage.width); Hh = c.height = Math.min(1024, colorImage.height); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(colorImage, 0, 0, W, Hh); px = g.getImageData(0, 0, W, Hh).data; }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell);
    let j = map.get(k);
    if (j === undefined) { j = cnt.length; map.set(k, j); P.push(0, 0, 0); N.push(0, 0, 0); Cc.push(0, 0, 0); cnt.push(0); }
    remap[i] = j; cnt[j]++;
    P[j * 3] += x; P[j * 3 + 1] += y; P[j * 3 + 2] += z;
    N[j * 3] += nor.getX(i); N[j * 3 + 1] += nor.getY(i); N[j * 3 + 2] += nor.getZ(i);
    if (px) { const u = uv.getX(i), v = uv.getY(i), tx = Math.min(W - 1, Math.max(0, Math.floor(u * W))), ty = Math.min(Hh - 1, Math.max(0, Math.floor(v * Hh))), o = (ty * W + tx) * 4;   // glTF UVs: v down, no flip
      Cc[j * 3] += px[o] / 255; Cc[j * 3 + 1] += px[o + 1] / 255; Cc[j * 3 + 2] += px[o + 2] / 255; }
  }
  const n = cnt.length;
  for (let j = 0; j < n; j++) { for (let a = 0; a < 3; a++) { P[j * 3 + a] /= cnt[j]; Cc[j * 3 + a] /= cnt[j]; } const l = Math.hypot(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]) || 1; for (let a = 0; a < 3; a++) N[j * 3 + a] /= l; }
  const tris = [], seen = new Set();
  const I = idx ? idx.array : null, T = idx ? idx.count : pos.count;
  for (let t = 0; t < T; t += 3) {
    const a = remap[I ? I[t] : t], b = remap[I ? I[t + 1] : t + 1], c = remap[I ? I[t + 2] : t + 2];
    if (a === b || b === c || a === c) continue;
    const key = a < b ? (a < c ? `${a},${Math.min(b, c)},${Math.max(b, c)}` : `${c},${a},${b}`) : (b < c ? `${b},${Math.min(a, c)},${Math.max(a, c)}` : `${c},${b},${a}`);
    if (seen.has(key)) continue; seen.add(key); tris.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('furColor', new THREE.Float32BufferAttribute(Cc, 3));
  out.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(tris, 1) : new THREE.Uint16BufferAttribute(tris, 1));
  return out;
}

/** C: shell fuzz over a mesh. One InstancedMesh, `shells` instances = layers (gl_InstanceID). */
export function buildFeltFuzz(mesh, { cell = 0.012, shells = 12, length = 0.018, freq = 120, density = 0.42, felt = '#f8f3ec', tint = 0.2, curl = 0.6 } = {}) {
  const img = mesh.material.map ? mesh.material.map.image : null;
  const geo = clusterDecimate(mesh.geometry, cell, img);
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: false, alphaToCoverage: true, side: THREE.DoubleSide });
  const U = { uLen: { value: length }, uShells: { value: shells }, uFreq: { value: freq }, uDensity: { value: density }, uFelt: { value: new THREE.Color(felt) }, uTint: { value: tint }, uCurl: { value: curl } };
  mat.userData.uniforms = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 furColor;\nuniform float uLen; uniform float uShells;\nvarying vec3 vBase; varying float vLayer; varying vec3 vFur;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = (float(gl_InstanceID) + 1.0) / uShells;
        vBase = position; vFur = furColor;
        transformed += normalize(objectNormal) * uLen * vLayer * (0.85 + 0.3 * fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFreq; uniform float uDensity; uniform vec3 uFelt; uniform float uTint; uniform float uCurl;\nvarying vec3 vBase; varying float vLayer; varying vec3 vFur;\n' + NOISE)
      .replace('#include <alphatest_fragment>', `
        float lumF = dot(vFur, vec3(0.299, 0.587, 0.114));
        if (lumF < 0.45) discard;                                  // eyes / nose / dark pads: no fuzz
        // fibres wander a little as they leave the surface (felt is tangled, not straight hair)
        vec3 q = vBase + uCurl * 0.004 * vLayer * vec3(sin(vBase.y * 90.0 + vLayer * 4.0), cos(vBase.z * 80.0 + vLayer * 3.0), sin(vBase.x * 85.0 - vLayer * 5.0));
        float f = fibres(q, uFreq);
        float thr = mix(1.0 - uDensity, 1.02, pow(vLayer, 0.8));   // thinner toward the tips
        float w = 0.08 + fwidth(f) * 1.5;
        float a = smoothstep(thr - w, thr + w, f) * (0.75 - 0.4 * vLayer);
        if (a < 0.02) discard;
        diffuseColor.a = a;
        diffuseColor.rgb = mix(pow(vFur, vec3(2.2)), uFelt, uTint) * mix(0.7, 0.95, vLayer);   // furColor is sRGB: to linear; each shell is lit fully, keep them a step darker than the surface   // each shell is lit fully: keep them darker than the surface or the stack clips to white   // roots in the fibres' own shade, tips catch light
      `);
  };
  mat.customProgramCacheKey = () => 'felt-fuzz';
  const im = new THREE.InstancedMesh(geo, mat, shells);
  const I = new THREE.Matrix4(); for (let i = 0; i < shells; i++) im.setMatrixAt(i, I);
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
  im.userData.info = { vertices: geo.attributes.position.count, triangles: geo.index.count / 3, shells };
  return im;
}
