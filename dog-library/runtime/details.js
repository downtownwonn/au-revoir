// Au revoir - body details painted by the felt material itself (no texture re-bake, no extra mesh, no extra draw call):
//   BELLY  pale pink skin on the sparsely-furred middle of the belly (between the legs, on the underside only), soft
//          edge into the white fur, thin white hairs left over it (the felt fibre field). It faces down: hidden while
//          standing, seen when the dog sits, lies or rolls.
//   PADS   paw pads on all four soles: one big (slightly tri-lobed) metacarpal pad and four toe pads in an arc, white fur
//          between them; pads are smoother (no fibres, a little sheen-free gloss) than the fur.
// Everything is in BIND space (the shader's object-space position before skinning), so the pattern rides with the
// skin through every animation. Where things are comes from the rig report + the mesh (sole vertices per foot, belly
// line, leg positions); WHAT they look like comes from a config (colours, extents) - the per-dog settings.
// createDetails(skinnedMesh, feltMaterial, rigReport, config) -> { config, info, setEnabled(bool) }
import * as THREE from 'three';

export const DEFAULT_DETAILS = {
  belly: { color: '#f1c4bd', amount: 0.7, width: 0.5, length: 0.6, hair: 0.45, edge: 0.55 },   // width / length: fractions of the gap between the legs
  pads: { color: '#4b3129', amount: 1.0, scale: 1.0, gloss: 0.45 },
};

export function createDetails(sk, mat, rig, cfg = {}) {
  const C = { belly: { ...DEFAULT_DETAILS.belly, ...(cfg.belly || {}) }, pads: { ...DEFAULT_DETAILS.pads, ...(cfg.pads || {}), ...(rig.pawPaint?.padScale ? { scale: rig.pawPaint.padScale } : {}) } };   // padScale (rig.json pawPaint, per dog): bigger / smaller drawn pads
  const g = sk.geometry, P = g.attributes.position, ground = rig.n2.ground, L = rig.n2.bodyLength;
  const bone = (n) => new THREE.Vector3(...rig.bones.find((b) => b.name === n).pos);
  // soles: the mesh vertices within 2.5 cm of the floor, grouped by the nearest foot (toe positions from the rig)
  const feet = ['FL', 'FR', 'BL', 'BR'].map((k) => ({ k, toe: new THREE.Vector3(...rig.n2.legs[k].toe), pts: [] }));
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y > ground + 0.025) continue; let best = null, bd = 1e9; for (const f of feet) { const d = Math.hypot(v.x - f.toe.x, v.z - f.toe.z); if (d < bd) { bd = d; best = f; } } if (bd < 0.25) best.pts.push(v.clone()); }
  const pads = feet.map((f) => { const c = f.pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(Math.max(1, f.pts.length));
    const rx = Math.max(0.05, Math.sqrt(f.pts.reduce((a, p) => a + (p.x - c.x) ** 2, 0) / Math.max(1, f.pts.length)) * 1.9), rz = Math.max(0.05, Math.sqrt(f.pts.reduce((a, p) => a + (p.z - c.z) ** 2, 0) / Math.max(1, f.pts.length)) * 1.9);
    return { k: f.k, centre: c, rx, rz, soleVerts: f.pts.length }; });
  // belly: between the fore and hind legs, under the belly line
  const zF = bone('legFL_upper').z, zB = bone('legBL_upper').z, xl = Math.abs(bone('legFL_upper').x) + Math.abs(bone('legBL_upper').x);
  const belly = { zc: (zF + zB) / 2 + 0.02 * L, hz: (zF - zB) / 2 * C.belly.length, hx: xl / 2 * C.belly.width, yTop: rig.landmarks.bellyY };
  const U = {
    uBelly: { value: new THREE.Vector4(belly.zc, belly.hz, belly.hx, belly.yTop) }, uBellyCol: { value: new THREE.Color(C.belly.color) }, uBellyAmt: { value: C.belly.amount }, uBellyHair: { value: C.belly.hair }, uBellyEdge: { value: C.belly.edge },
    uPads: { value: pads.map((p) => new THREE.Vector4(p.centre.x, p.centre.z, p.rx * C.pads.scale, p.rz * C.pads.scale)) }, uGround: { value: ground }, uPadCol: { value: new THREE.Color(C.pads.color) }, uPadAmt: { value: C.pads.amount }, uPadGloss: { value: C.pads.gloss }, uPadStyle: { value: rig.pawPaint ? 1 : 0 },   // 1: clean bean pads (paw-paint.mjs cleared the sole paint)
    uDetailsOn: { value: 1 }, uSoleFur: { value: new THREE.Vector4(...(C.pads.soleFur ? new THREE.Color(C.pads.soleFur).toArray() : [0, 0, 0]), C.pads.soleFur ? 1 : 0) },   // [dog-pipeline] soleFur (pom)
  };
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDetP; varying vec3 vDetN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvDetN = objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDetP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vDetP; varying vec3 vDetN; uniform vec4 uBelly; uniform vec3 uBellyCol; uniform float uBellyAmt, uBellyHair, uBellyEdge; uniform vec4 uPads[4]; uniform float uGround; uniform vec3 uPadCol; uniform float uPadAmt, uPadGloss, uDetailsOn, uPadStyle; uniform vec4 uSoleFur;
      float padShape(vec2 q) {   // q: sole coords (x across, y = toward the toes), unit = paw radius
        float m = 0.0;
        vec2 c = (q - vec2(0.0, -0.28)) / vec2(0.46, 0.36); float main = length(c) - 1.0;
        main += 0.12 * cos(3.0 * atan(c.x, -c.y));                                   // gently tri-lobed at the back
        m = max(m, 1.0 - smoothstep(-0.12, 0.04, main));
        for (int i = 0; i < 4; i++) { float a = (float(i) - 1.5) * 0.52; vec2 p = vec2(sin(a) * 0.5, 0.2 + cos(a) * 0.32 - abs(float(i) - 1.5) * 0.06);
          vec2 d = (q - p) / vec2(0.17, 0.2); m = max(m, 1.0 - smoothstep(0.82, 1.06, length(d))); }
        return m; }
      // style 1 (breed-experiment, jindo): one rounded heart-shaped metacarpal pad and four plump oval toe beans with
      // clear fur gaps; returns the pad mask, rim shading is done by the caller
      float padShape2(vec2 q) {
        vec2 c = (q - vec2(0.0, -0.2)) / vec2(0.5, 0.36); float a = atan(c.x, -c.y);
        float main = length(c) - (1.0 + 0.1 * cos(2.0 * a) - 0.12 * exp(-a * a * 6.0) * step(0.0, c.y));   // wide at the back, a soft notch at the front
        float m = 1.0 - smoothstep(-0.08, 0.03, main);
        for (int i = 0; i < 4; i++) { float t = float(i) - 1.5, ang = t * 0.55; vec2 p = vec2(sin(ang) * 0.52, 0.07 + cos(ang) * 0.4 - abs(t) * 0.1);
          vec2 d = (q - p) / vec2(0.16, 0.2); m = max(m, 1.0 - smoothstep(0.85, 1.0, length(d))); }
        return m; }`)
      .replace('#include <roughnessmap_fragment>', `
      float detPad = 0.0;
      if (uDetailsOn > 0.5) {
        // belly skin: underside, between the legs, soft edge, white hairs over it
        vec2 be = vec2(vDetP.x / uBelly.z, (vDetP.z - uBelly.x) / uBelly.y);
        float bm = (1.0 - smoothstep(1.0 - uBellyEdge, 1.0, length(be))) * smoothstep(0.15, 0.6, -normalize(vDetN).y) * (1.0 - smoothstep(uBelly.w - 0.12, uBelly.w, vDetP.y));
        float hair = smoothstep(0.35, 0.75, fibres(vDetP * 1.6, uFreq));
        diffuseColor.rgb = mix(diffuseColor.rgb, uBellyCol, bm * uBellyAmt * (1.0 - uBellyHair * hair));
        // paw pads on the soles
        if (vDetP.y < uGround + 0.045) {
          /* [dog-pipeline] soleFur: dark-painted sole -> coat colour (its own mask ends at uGround + 0.03) */ if (uSoleFur.w > 0.5) { float soleM = smoothstep(0.2, 0.7, -normalize(vDetN).y) * (1.0 - smoothstep(uGround + 0.012, uGround + 0.03, vDetP.y)), darkT = 1.0 - smoothstep(0.1, 0.22, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));
            diffuseColor.rgb = mix(diffuseColor.rgb, uSoleFur.rgb * (0.85 + 0.15 * fibres(vDetP * 0.8, uFreq)), soleM * darkT); }
          for (int k = 0; k < 4; k++) { vec4 pd = uPads[k]; vec2 q = vec2((vDetP.x - pd.x) / pd.z, (vDetP.z - pd.y) / pd.w);
            if (dot(q, q) < 1.6) detPad = max(detPad, uPadStyle > 0.5 ? padShape2(q) : padShape(q)); }
          detPad *= (uPadStyle > 0.5 ? smoothstep(0.05, 0.4, -normalize(vDetN).y) * (1.0 - smoothstep(uGround + 0.02, uGround + 0.04, vDetP.y)) : smoothstep(0.2, 0.7, -normalize(vDetN).y) * (1.0 - smoothstep(uGround + 0.012, uGround + 0.03, vDetP.y))) * uPadAmt;
          diffuseColor.rgb = mix(diffuseColor.rgb, uPadCol * (0.9 + 0.2 * fibres(vDetP * 0.5, uFreq)), detPad);
          featureMask = max(featureMask, detPad);   // pads: no fibres, no sheen (the felt shader reads featureMask)
        }
      }
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 1.0 - uPadGloss, detPad);`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '+details';
  mat.needsUpdate = true;
  return { config: C, info: { pads: pads.map((p) => ({ k: p.k, centre: p.centre.toArray().map((x) => +x.toFixed(3)), rx: +p.rx.toFixed(3), rz: +p.rz.toFixed(3), soleVerts: p.soleVerts })), belly: Object.fromEntries(Object.entries(belly).map(([k, x]) => [k, +x.toFixed(3)])) }, setEnabled: (on) => { U.uDetailsOn.value = on ? 1 : 0; }, uniforms: U };
}
