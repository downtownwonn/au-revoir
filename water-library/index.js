// AU REVOIR - OFFICIAL WATER (adopted 2026-11-29). The confirmed look of water-experiment/ (styles B / D / E,
// foam and sparkle halved, smooth banks), unchanged, as one module for every stream / pond / lake / sea.
//   shallow (= B)  translucent surface over a shallow sandy bed (stones show through)
//   surface (= D)  opaque light-shader surface: flow lines, shore foam, ripples, rain rings, sparkle
//   carved  (= E)  carved bed with sloped banks + the D surface, clear at the shore and deeper in colour offshore
// Usage and integration notes: water-library/README.md. Frozen reference: water-experiment/ (read-only).
import * as THREE from 'three';
import * as P2 from '../world/base/papercraft/lib/paperkit-2d.js';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';

// ---- per place: depth, colours, waves (the stream / sea values are the confirmed ones; pond / lake start from them) --
export const WATER_PRESETS = {
  stream: { maxDepth: 0.9, slope: 0.55, surf: 0, flow: [1, 0], stretch: [0.35, 1.1], waveHeight: 0.25, cell: 0.35, deep: (C) => P2.shade(C.waterDk, -0.2), bedDeep: '#9bbcbd' },
  sea: { maxDepth: 3.6, slope: 3.2, surf: 1, flow: [0.25, 1], stretch: [1.0, 0.22], waveHeight: 1, cell: 0.8, deep: (C) => P2.mix(C.waterDk, '#7fa9db', 0.55), bedDeep: '#8fb0c6' },
};
// starting values only (to be tuned with the user when the place is made): calm stream water / a sea without surf
WATER_PRESETS.pond = { ...WATER_PRESETS.stream, flow: [0.25, 0.1] };
WATER_PRESETS.lake = { ...WATER_PRESETS.sea, surf: 0, flow: [0.2, 0.15] };

export const WATER_STYLES = {
  shallow: { surfY: -0.1, defines: { W_CUT: 1, W_ALPHA: 1 }, minW: 0, alpha: [0.32, 0.5], shadeDepth: 0.4, deep: (C) => C.waterDk, waveHeight: 0,
    bedY: (w) => (w < 0 ? -0.1 * Math.max(0.1, 1 + w / 0.4) : -0.1 - 0.32 * (1 - Math.exp(-w / 0.25))), bedTint: () => 0.25 },
  surface: { surfY: -0.06, defines: { W_RIM: 1 }, minW: -0.45, bedY: null },
  carved: { surfY: -0.18, defines: { W_CUT: 1, W_ALPHA: 1 }, minW: 0, alpha: [0.18, 0.96], shallow: (C) => P2.mix(C.water, '#dff1ea', 0.45),
    bedY: (w, d) => (w < 0 ? -0.18 * Math.max(0.1, 1 + w / 0.4) : -0.18 - d), bedTint: (w, d, P) => Math.min(1, d / P.maxDepth) * 0.9 },
};
WATER_STYLES.B = WATER_STYLES.shallow; WATER_STYLES.D = WATER_STYLES.surface; WATER_STYLES.E = WATER_STYLES.carved;

// ---- bodies: one distance function w(x, z) (> 0 in the water, = distance from the shore) ---------------------------
// Bound short runs of consecutive segments once. Most runs cannot contain the nearest shore point.
function nearestOnPath(pts) {
  const runs = [];
  for (let start = 0; start < pts.length - 1; start += 16) {
    const end = Math.min(start + 16, pts.length - 1);
    const points = pts.slice(start, end + 1);
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
    runs.push({ start, end, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
  }
  return (x, z) => {
    let best = { d: 1e9, t: 0, s: 1, i: 0 };
    // Distance to any vertex bounds the search, including for queries far offshore.
    let limit = best.d;
    for (const run of runs) {
      const [px, pz] = pts[run.start];
      limit = Math.min(limit, Math.abs(x - px) + Math.abs(z - pz));
    }
    for (const run of runs) {
      if (x < run.x0 - limit || x > run.x1 + limit || z < run.z0 - limit || z > run.z1 + limit) continue;
      for (let i = run.start; i < run.end; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - ax - dx * u, z - az - dz * u);
        if (d < best.d) {
          best = { d, t: (i + u) / (pts.length - 1), s: dx * (z - az) - dz * (x - ax), i };
          limit = Math.min(limit, d);
        }
      }
    }
    return best;
  };
}
const clean = (pts) => { const o = []; for (const p of pts) { const q = o[o.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) o.push(p); }
  while (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-3) o.pop(); return o; };
const normalAt = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], n = Math.hypot(tx, tz) || 1; return [tz / n, -tx / n, tx / n, tz / n]; };
const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

/**
 * waterBody(shape):
 *   { kind: 'stream', line: [[x, z], ...], half: number | (t 0..1) => number }   a band round a centre line
 *   { kind: 'shore', line, far, xLimit = 49 }   the water on the line's right-hand side (walking along it: west->east = water to the north), out to z = far
 *   { kind: 'pond', outline: [[x, z], ...] }   a closed outline (pond, lake)
 * -> { kind, pts, w(x, z), contour(off, inset), near, normalAt, box }
 */
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
export function waterBody(S) {
  if (S.kind === 'union') {   // several bodies as ONE water: smooth joins (stream into lake, outflow into sea), one surface, one bed
    const k = S.k ?? 2.5, parts = S.parts.map((p) => ({ body: waterBody(p.shape), P: { ...WATER_PRESETS[p.preset ?? 'stream'], ...(p.params || {}) } }));
    const hit = (b, x, z, m) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
    const ws = (x, z) => parts.map(({ body }) => (hit(body.box, x, z, k + 1) ? body.w(x, z) : -1e3));
    const w = (x, z) => ws(x, z).reduce((a, b) => smax(a, b, k), -1e3);
    const dOf = (P, ww) => (ww <= 0 ? 0 : P.maxDepth * (1 - Math.exp(-ww / P.slope)));
    const depthAt = (x, z) => { const v = ws(x, z); return v.reduce((a, ww, i) => smax(a, dOf(parts[i].P, ww), 0.6), 0); };
    // colour / clearness: each part's depth relative to its own deepest, on the union's scale (a stream reads like a stream)
    const shadeAt = (x, z) => { const v = ws(x, z); return (S.shadeMax ?? 3.6) * v.reduce((a, ww, i) => smax(a, dOf(parts[i].P, ww) / parts[i].P.maxDepth, 0.15), 0); };
    const paramsAt = (x, z) => { const v = ws(x, z), m = Math.max(...v); let t = 0; const o = { flow: [0, 0], stretch: [0, 0], surf: 0, wave: 0 };
      v.forEach((ww, i) => { const e = Math.exp((ww - m) * 1.5), P = parts[i].P; t += e; o.flow[0] += P.flow[0] * e; o.flow[1] += P.flow[1] * e; o.stretch[0] += P.stretch[0] * e; o.stretch[1] += P.stretch[1] * e; o.surf += P.surf * e; o.wave += P.waveHeight * e; });
      o.flow = o.flow.map((q) => q / t); o.stretch = o.stretch.map((q) => q / t); o.surf /= t; o.wave /= t; return o; };
    const bx = parts.map((p) => p.body.box), box = { x0: Math.min(...bx.map((b) => b.x0)), x1: Math.max(...bx.map((b) => b.x1)), z0: Math.min(...bx.map((b) => b.z0)), z1: Math.max(...bx.map((b) => b.z1)) };
    return { ...S, parts, w, depthAt, shadeAt, paramsAt, box, contours: (off) => parts.map((p) => p.body.contour(off)), near: (x, z) => parts[0].body.near(x, z), normalAt: (i) => parts[0].body.normalAt(i) };
  }
  if (S.kind === 'pond') {
    const ring = S.outline, pts = P2.pathLine([...ring, ring[0], ring[1]]).pts;
    let area = 0; for (let i = 0; i < ring.length; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length]; area += x0 * z1 - x1 * z0; }
    const sgn = area > 0 ? -1 : 1, poly = clean(pts), near = nearestOnPath(pts);
    const w = (x, z) => { const d = near(x, z).d; return inPoly(poly, x, z) ? d : -d; };
    const contour = (off) => clean(pts.map(([x, z], i) => { const [nx, nz] = normalAt(pts, i); return [x + sgn * nx * off, z + sgn * nz * off]; }));
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    return { ...S, pts, w, contour, near, normalAt: (i) => normalAt(pts, i), box: { x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs) - 1, z1: Math.max(...zs) + 1 } };
  }
  const pts = P2.pathLine(S.line).pts, half = typeof S.half === 'function' ? S.half : () => S.half;
  const near = nearestOnPath(pts);
  if (S.kind === 'stream') {
    const w = (x, z) => { const n = near(x, z); return half(n.t) - n.d; };
    const contour = (off) => { const Lf = [], Rt = [];
      pts.forEach(([x, z], i) => { const t = i / (pts.length - 1), h = half(t), o = typeof off === 'function' ? off(t, h) : off, hw = Math.max(0.04, h - o), [nx, nz] = normalAt(pts, i);
        Lf.push([x + nx * hw, z + nz * hw]); Rt.push([x - nx * hw, z - nz * hw]); });
      return clean([...Lf, ...Rt.reverse()]); };
    let hm = 0; for (let k = 0; k <= 100; k++) hm = Math.max(hm, half(k / 100));
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    return { ...S, pts, w, contour, near, normalAt: (i) => normalAt(pts, i), box: { x0: Math.min(...xs) - hm - 1, x1: Math.max(...xs) + hm + 1, z0: Math.min(...zs) - hm - 1, z1: Math.max(...zs) + hm + 1 } };
  }
  const lim0 = S.xLimit ?? 49;
  const w = (x, z) => { const n = near(x, z); return n.s < 0 ? n.d : -n.d; };
  const contour = (off, inset = 0) => { const lim = lim0 - inset, line = pts.map(([x, z], i) => { const [nx, nz] = normalAt(pts, i); return [Math.max(-lim, Math.min(lim, x + nx * off)), z + nz * off]; });
    const fz = S.far + Math.sign(S.far - line[0][1]) * (1 + inset);   // closes on the far side, whichever way the line runs
    return clean([...line, [line[line.length - 1][0], fz], [line[0][0], fz]]); };
  const zs = pts.map((p) => p[1]);
  return { ...S, pts, w, contour, near, normalAt: (i) => normalAt(pts, i), box: { x0: -lim0 - 1, x1: lim0 + 1, z0: Math.min(S.far, Math.min(...zs) - 3), z1: Math.max(S.far, Math.max(...zs) + 3) } };
}

// cut the water (and its bank) out of a printed ground sheet: the water sits below the page. Call again after a reprint.
export function cutGround(sheet, bounds, body, off = -0.4) {
  const tex = sheet.material.map, c = tex.image, G = bounds, g = c.getContext('2d'), kx = c.width / (G.x1 - G.x0), kz = c.height / (G.z1 - G.z0), rnd = P2.rng(9);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.beginPath();
  for (const pts of body.contours ? body.contours(off) : [body.contour(off)]) {   // each outline filled on its own (windings differ)
    g.beginPath(); pts.forEach(([x, z], i) => { const j = (rnd() - 0.5) * 0.06; (i ? g.lineTo : g.moveTo).call(g, (x + j - G.x0) * kx, (z + j - G.z0) * kz); }); g.closePath(); g.fill(); }
  g.restore();
  sheet.material.alphaTest = 0.5; sheet.material.needsUpdate = true; tex.needsUpdate = true;
}

// a grid over the body: y = yOf(w, x, z, d), attributes aW / aD (+ vertex colours; + per-vertex flow for a union);
// cells kept where some corner has w > minW; only the vertices in use are kept
function grid(body, depth, { cell, x0, x1, z0, z1, minW, yOf, colorOf = null }) {
  const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell), V = (nx + 1) * (nz + 1), W = new Float32Array(V);
  for (let j = 0, v = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, v++) W[v] = body.w(x0 + i * cell, z0 + j * cell);
  const map = new Int32Array(V).fill(-1), idx = [], used = [];
  const id = (v) => { if (map[v] < 0) { map[v] = used.length; used.push(v); } return map[v]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
    if (Math.max(W[a], W[b], W[d], W[e]) > minW) idx.push(id(a), id(d), id(b), id(b), id(d), id(e)); }
  const n = used.length, pos = new Float32Array(n * 3), aW = new Float32Array(n), aD = new Float32Array(n), col = colorOf ? new Float32Array(n * 3) : null, c = new THREE.Color();
  const fl = body.paramsAt ? new Float32Array(n * 6) : null;
  used.forEach((v, k) => { const i = v % (nx + 1), j = Math.floor(v / (nx + 1)), x = x0 + i * cell, z = z0 + j * cell, w = W[v], d = body.depthAt ? (w > 0 ? body.depthAt(x, z) : 0) : depth(w);
    aW[k] = w; aD[k] = body.shadeAt && w > 0 ? body.shadeAt(x, z) : d; pos[k * 3] = x; pos[k * 3 + 1] = yOf(w, x, z, d); pos[k * 3 + 2] = z;
    if (col) { colorOf(w, x, z, c, d); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
    if (fl) { const P = body.paramsAt(x, z); fl.set([P.flow[0], P.flow[1], P.stretch[0], P.stretch[1], P.surf, P.wave], k * 6); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aW', new THREE.BufferAttribute(aW, 1)); geo.setAttribute('aD', new THREE.BufferAttribute(aD, 1));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (fl) { const ib = new THREE.InterleavedBuffer(fl, 6); geo.setAttribute('aFlow', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('aSW', new THREE.InterleavedBufferAttribute(ib, 2, 4)); }
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}

// ---- the shader (the paper Lambert material + flow lines, shore foam, ripples, rain rings, sparkle) -----------------
// waveSize / waveSpeed / sparkle = 1 give exactly the confirmed look
const FRAG_DECL = /* glsl */`
uniform float uTime, uSun, uRain, uWind, uMaxD, uA0, uA1, uSurf, uWaveSpeed, uWaveSize, uSpark;
uniform vec3 uShallow, uDeep, uRim, uFoam; uniform vec2 uFlow, uStretch; uniform vec4 uRip[4];
varying float vW; varying float vD; varying vec2 vP; varying vec4 vFl; varying vec2 vSW;
float wh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`;
const FRAG_MAIN = /* glsl */`
float wSpark = 0.;
{
#ifdef W_CUT
  if (vW < 0.0) discard;
#endif
  float wT = uTime * uWaveSpeed; vec2 wP = vP / uWaveSize;
#ifdef W_VFLOW
  vec2 wFlow = vFl.xy, wStr = vFl.zw; float wSurf = vSW.x;
#else
  vec2 wFlow = uFlow, wStr = uStretch; float wSurf = uSurf;
#endif
  float dk = smoothstep(0., uMaxD, vD);
  vec3 col = mix(uShallow, uDeep, pow(dk, 0.8));
  vec2 fd = normalize(wFlow + 1e-4), q = vec2(dot(wP, fd), dot(wP, vec2(-fd.y, fd.x)));
  vec2 pq = q * wStr - vec2(length(wFlow) * wT * 0.35, 0.);
  float n = wn(pq);
#if WQ > 0
  n = n * 0.65 + wn(pq * 2.3 + vec2(0., wT * 0.12 * (0.5 + uWind))) * 0.35;
#endif
  float ln = smoothstep(0.035, 0.0, abs(n - 0.62));
  col = mix(col, uFoam, ln * 0.11 * (0.45 + 0.55 * dk) * (0.7 + 0.6 * uWind));
  float fe = 0.28 + 0.16 * wSurf * sin(wT * 1.1 + wP.x * 0.6 + wP.y * 0.3) + 0.1 * wn(wP * 1.7);
  float foam = smoothstep(fe + 0.07, fe, vW) * step(0., vW);
#if WQ > 1
  float fe2 = 1.1 + 0.5 * sin(wT * 0.8 + wP.x * 0.4);
  foam = max(foam, 0.15 * wSurf * smoothstep(0.08, 0., abs(vW - fe2 - 0.2 * wn(wP * 2.1))));
#endif
  col = mix(col, uFoam, foam * 0.22);
  float rip = 0.;
  if (uRain > 0.) { vec2 id = floor(vP / 1.1), c = (id + 0.25 + 0.5 * vec2(wh(id + 3.1), wh(id + 7.7))) * 1.1;
    float a = fract(uTime * 0.9 + wh(id)), r = length(vP - c);
    rip += step(wh(id + 11.), uRain) * smoothstep(0.05, 0., abs(r - a * 0.55)) * (1. - a); }
  for (int i = 0; i < 4; i++) { vec4 R = uRip[i]; float age = uTime - R.z; if (age < 0. || age > 3.) continue;
    float d = length(vP - R.xy), rr = age * 1.5, f = (1. - age / 3.) * R.w;
    rip += f * (smoothstep(0.12, 0., abs(d - rr)) + 0.6 * smoothstep(0.1, 0., abs(d - rr * 0.62))); }
  rip = clamp(rip, 0., 1.);
  col = mix(col, uFoam, rip * 0.75);
#if WQ > 0
  float s = wn(wP * 5.2 + vec2(wT * 0.5, -wT * 0.3)) * wn(wP * 6.1 - vec2(wT * 0.37, wT * 0.45));
  wSpark = smoothstep(0.68, 0.74, s) * uSun * uSpark * (1. - 0.85 * uRain) * smoothstep(0.2, 0.8, vW) * (1. - ln);
#endif
#ifdef W_RIM
  if (vW < 0.0) { col = uRim; wSpark = 0.; }
#endif
  diffuseColor.rgb = col;
#ifdef W_ALPHA
  diffuseColor.a = max(mix(uA0, uA1, smoothstep(0., uMaxD * 0.7, vD)), max(foam * 0.25, rip) * 0.9);
#endif
}`;
const WQ = { low: 0, medium: 1, high: 2 };
function waterMaterial(shared, own, defines, wq) {
  const m = paperMaterial({ color: '#ffffff' }), base = m.onBeforeCompile;
  m.defines = { WQ: wq, ...defines };
  if (defines.W_ALPHA) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = (sh, r) => {
    base(sh, r); Object.assign(sh.uniforms, shared, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aW; attribute float aD; varying float vW; varying float vD; varying vec2 vP; varying vec4 vFl; varying vec2 vSW; uniform float uTime, uWave, uWaveSpeed, uWaveSize;
#ifdef W_VFLOW
attribute vec4 aFlow; attribute vec2 aSW;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vW = aW; vD = aD; vP = position.xz;
  float wWave = uWave;
#ifdef W_VFLOW
  vFl = aFlow; vSW = aSW; wWave = uWave * aSW.y;
#endif
#if WQ > 0
  { vec2 wp = position.xz / uWaveSize; float wt = uTime * uWaveSpeed;
  transformed.y += wWave * smoothstep(0.2, 2.0, aD) * (0.09 * sin(dot(wp, vec2(0.15, 0.62)) - wt * 1.25) + 0.045 * sin(dot(wp, vec2(-0.55, 0.9)) - wt * 1.9)); }
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_MAIN)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * wSpark * 0.85;');
  };
  return m;
}

// ---- one system per world: time, sun, rain, wind, ripples (the dog's splash hook) and the quality tier -------------
export function createWaterSystem({ quality = 'high' } = {}) {
  const uniforms = { uTime: { value: 0 }, uSun: { value: 1 }, uRain: { value: 0 }, uWind: { value: 0.5 }, uRip: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
  const mats = new Set(); let k = 0, q = quality;
  return {
    uniforms, mats, get quality() { return q; },
    /** every frame: t (s), sun = key light / its day intensity (0..1.2), rain 0..1 (0.55 = the confirmed rain), wind 0..1 */
    update({ t, sun, rain, wind } = {}) { if (t != null) uniforms.uTime.value = t; if (sun != null) uniforms.uSun.value = sun; if (rain != null) uniforms.uRain.value = rain; if (wind != null) uniforms.uWind.value = wind; },
    /** a ripple ring at (x, z): 4 at a time, each ~3 s (the dog stepping in, a stone thrown, ...) */
    splash(x, z, amp = 1) { uniforms.uRip.value[k++ % 4].set(x, z, uniforms.uTime.value, amp); },
    /** perfkit tiers: low = no swell / sparkle, 1 noise layer; medium = + swell, sparkle; high = + second sea foam line */
    setQuality(level) { q = level; for (const m of mats) { m.defines.WQ = WQ[level] ?? 2; m.needsUpdate = true; } },
  };
}

/**
 * createWater(H or { scene }, body, { system, palette, style = 'carved', preset = 'stream', ...overrides })
 * overrides (all optional): maxDepth, slope, cell, box, flow [x, z] (direction x speed), stretch, surf (sea foam swell 0/1),
 *   waveHeight (swell), waveSize (1 = confirmed; 2 = patterns twice as large), waveSpeed (1 = confirmed), sparkle (1),
 *   alpha [shore, deep], colors { shallow, deep, rim, foam, bedDeep }
 * -> { group, surface, bed, w, depth, bedY(w), surfaceY, cutGround(sheet, bounds), setPalette(C), rulesDist(margin) }
 */
export function createWater(H, body, { system, palette: C, style = 'carved', preset = 'stream', colors = {}, ...over } = {}) {
  const S = WATER_STYLES[style], P = { ...WATER_PRESETS[preset], ...over }, col = (c) => new THREE.Color(c);
  const depth = (w) => (w <= 0 ? 0 : P.maxDepth * (1 - Math.exp(-w / P.slope)));   // (a union gives its own depth per point)
  const box = { cell: P.cell, ...body.box, ...(P.box || {}) };
  const group = new THREE.Group(); group.userData.dynamic = true; group.name = 'water';
  const hex = (Cp) => ({ shallow: colors.shallow ?? (S.shallow ? S.shallow(Cp) : Cp.water), deep: colors.deep ?? (S.deep ? S.deep(Cp) : P.deep(Cp)), rim: colors.rim ?? Cp.waterRim,
    foam: colors.foam ?? '#ffffff', bedDeep: colors.bedDeep ?? P.bedDeep, sand: Cp.path });
  let K = hex(C);
  const own = { uMaxD: { value: S.shadeDepth ?? P.maxDepth }, uA0: { value: (P.alpha ?? S.alpha ?? [0.3, 0.6])[0] }, uA1: { value: (P.alpha ?? S.alpha ?? [0.3, 0.6])[1] }, uSurf: { value: P.surf },
    uWave: { value: S.waveHeight ?? (body.paramsAt ? 1 : P.waveHeight) }, uWaveSize: { value: P.waveSize ?? 1 }, uWaveSpeed: { value: P.waveSpeed ?? 1 }, uSpark: { value: P.sparkle ?? 1 },
    uShallow: { value: col(K.shallow) }, uDeep: { value: col(K.deep) }, uRim: { value: col(K.rim) }, uFoam: { value: col(K.foam) },
    uFlow: { value: new THREE.Vector2(...P.flow) }, uStretch: { value: new THREE.Vector2(...P.stretch) } };
  const mat = waterMaterial(system.uniforms, own, body.paramsAt ? { ...S.defines, W_VFLOW: 1 } : S.defines, WQ[system.quality] ?? 2); system.mats.add(mat);
  const surfaceY = S.surfY, surface = new THREE.Mesh(grid(body, depth, { ...box, minW: S.minW, yOf: () => surfaceY }), mat);
  surface.receiveShadow = true; surface.renderOrder = 2; surface.userData.dynamic = true; group.add(surface);
  const bedY = S.bedY ? (w, x, z, d) => S.bedY(w, d ?? depth(w)) : null;
  let bed = null;
  const bedColors = () => { const sand = col(K.sand), wet = col(P2.shade(K.sand, -0.1)), deepB = col(K.bedDeep), rnd = P2.rng(5);
    return (w, x, z, c, d) => { if (w < 0) c.copy(sand).lerp(wet, 1 + w / 0.4); else c.copy(wet).lerp(deepB, S.bedTint(w, d ?? depth(w), P)); c.multiplyScalar(0.96 + rnd() * 0.08); }; };
  if (bedY) { bed = new THREE.Mesh(grid(body, depth, { ...box, minW: -0.45, yOf: bedY, colorOf: bedColors() }), paperMaterial({ vertexColors: true })); bed.receiveShadow = true; bed.userData.dynamic = true; group.add(bed); }
  H.scene.add(group);
  return {
    group, surface, bed, body, w: body.w, depth, bedY, surfaceY, params: P,
    cutGround: (sheet, bounds = H.bounds, off = -0.4) => cutGround(sheet, bounds, body, off),
    /** a theme / season repaint: colours from the palette again (the bed's vertex colours are rebuilt) */
    setPalette(Cp) { K = hex(Cp); own.uShallow.value.set(K.shallow); own.uDeep.value.set(K.deep); own.uRim.value.set(K.rim); own.uFoam.value.set(K.foam);
      if (bed) { const g = grid(body, depth, { ...box, minW: -0.45, yOf: bedY, colorOf: bedColors() }); bed.geometry.dispose(); bed.geometry = g; } },
    /** world-rules setWater: distance to the water (negative = in it); margin > 0 lets the dog stand a little in */
    rulesDist: (margin = 0) => (x, z) => -body.w(x, z) - margin,
    dispose() { H.scene.remove(group); surface.geometry.dispose(); bed?.geometry.dispose(); mat.dispose(); system.mats.delete(mat); },
  };
}
