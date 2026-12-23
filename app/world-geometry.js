// Au revoir app - the full world's water, baked (2026-12-11). The official water renderer (water-library) builds its surface
// and bed grids from the union body: ~28 s on a laptop for the whole world. This module stores those finished grids in
// app/world-geometry.bin.gz and puts them back into an official water (its own materials / uniforms), the same way
// garden-geometry.js does for the garden-only start. water-library/ itself is unchanged.
//   load:  loadWorldWater(key)  -> null when missing, broken, or baked from another layout (key) -> live build
//   bake:  /app/?world=1&unlock=1&intro=0&geometry=bake -> window.__worldWaterBake() downloads world-geometry.bin.gz
//   off:   ?geometry=live
// Redo the bake after changing T.WATERS, the water style / preset / cell, or the union join.
import * as THREE from 'three';
import { createWater, WATER_PRESETS, WATER_STYLES } from '../water-library/index.js';
import { rng, shade } from '../world/base/papercraft/lib/paperkit-2d.js';

const asset = new URL('./world-geometry.bin.gz', import.meta.url);
const VERSION = 1;
const TYPES = { Float32Array, Uint32Array, Uint16Array };

// a short fingerprint of everything the grids depend on (FNV-1a over the JSON)
export function waterKey(parts) {
  const s = JSON.stringify(parts); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return VERSION + ':' + h.toString(16) + ':' + s.length;
}

// ---- pack / unpack: [u32 header length][header JSON][4-byte aligned arrays] --------------------------------------------
function pack(key, geos) {
  const arrays = [], header = { key, geos: {} };
  let offset = 0;
  const add = (arr) => { const at = offset; arrays.push(arr); offset += Math.ceil(arr.byteLength / 4) * 4; return { type: arr.constructor.name, at, n: arr.length }; };
  for (const [name, g] of Object.entries(geos)) {
    const G = header.geos[name] = { attrs: {}, index: add(g.index.array) };
    for (const [a, attr] of Object.entries(g.attributes)) {
      if (attr.isInterleavedBufferAttribute) G.attrs[a] = { inter: add(attr.data.array), stride: attr.data.stride, size: attr.itemSize, off: attr.offset };
      else G.attrs[a] = { ...add(attr.array), size: attr.itemSize };
    }
  }
  const head = new TextEncoder().encode(JSON.stringify(header)), hl = Math.ceil(head.byteLength / 4) * 4;
  const out = new Uint8Array(4 + hl + offset); new DataView(out.buffer).setUint32(0, hl, true); out.set(head, 4);
  let o = 4 + hl; for (const arr of arrays) { out.set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), o); o += Math.ceil(arr.byteLength / 4) * 4; }
  return out;
}
function unpack(buf) {
  const hl = new DataView(buf).getUint32(0, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)).replace(/\0+$/, '').trim()), base = 4 + hl;
  const arr = ({ type, at, n }) => new TYPES[type](buf, base + at, n);
  const geos = {}, shared = new Map();
  for (const [name, G] of Object.entries(header.geos)) {
    const g = new THREE.BufferGeometry();
    for (const [a, A] of Object.entries(G.attrs)) {
      if (A.inter) { const k = A.inter.at; if (!shared.has(k)) shared.set(k, new THREE.InterleavedBuffer(arr(A.inter), A.stride)); g.setAttribute(a, new THREE.InterleavedBufferAttribute(shared.get(k), A.size, A.off)); }
      else g.setAttribute(a, new THREE.BufferAttribute(arr(A), A.size));
    }
    g.setIndex(new THREE.BufferAttribute(arr(G.index), 1)); g.computeBoundingSphere(); geos[name] = g;
  }
  return { key: header.key, geos };
}

export async function loadWorldWater(key) {
  try {
    const response = await fetch(asset);
    if (!response.ok) return null;
    const buf = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const data = unpack(buf);
    if (data.key !== key || !data.geos.surface || !data.geos.bed) { console.info('World water bake is from another layout; building it live.'); return null; }
    return data.geos;
  } catch (error) { console.warn('World water could not be loaded; building it live.', error); return null; }
}

// bake: the live water's grids (+ the bed's per-vertex depth, which the bed colours need) -> a gzip download
export async function bakeWorldWater(key, water) {
  const bed = water.bed.geometry, { position, aW } = bed.attributes, depth = new Float32Array(position.count);
  for (let i = 0; i < depth.length; i++) if (aW.getX(i) > 0) depth[i] = water.body.depthAt ? water.body.depthAt(position.getX(i), position.getZ(i)) : water.depth(aW.getX(i));
  const bedOut = new THREE.BufferGeometry(); for (const [a, attr] of Object.entries(bed.attributes)) if (a !== 'color' && a !== 'normal') bedOut.setAttribute(a, attr);
  bedOut.setAttribute('aBedDepth', new THREE.BufferAttribute(depth, 1)); bedOut.setIndex(bed.index);
  const surf = new THREE.BufferGeometry(); for (const [a, attr] of Object.entries(water.surface.geometry.attributes)) if (a !== 'normal') surf.setAttribute(a, attr); surf.setIndex(water.surface.geometry.index);
  const raw = pack(key, { surface: surf, bed: bedOut });
  const gz = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const a = document.createElement('a'); a.href = URL.createObjectURL(gz); a.download = 'world-geometry.bin.gz'; document.body.append(a); a.click(); a.remove();
  return { raw: raw.byteLength, gz: gz.size, surface: surf.attributes.position.count, bed: bedOut.attributes.position.count };
}

// an official water (createWater with an empty rectangle: its materials and uniforms) carrying the baked grids.
// The bed colours are rebuilt exactly as water-library/index.js createWater bedColors() does, in the same vertex order.
export function createBakedWorldWater(H, body, options, geos) {
  const { x0, z0 } = body.box;
  const water = createWater(H, body, { ...options, box: { x0, x1: x0, z0, z1: z0 } });
  const style = WATER_STYLES[options.style], P = { ...WATER_PRESETS[options.preset], ...options, box: undefined };
  for (const [mesh, g] of [[water.surface, geos.surface], [water.bed, geos.bed]]) { mesh.geometry.dispose(); g.computeVertexNormals(); mesh.geometry = g; }
  const bed = geos.bed, { aW, aBedDepth } = bed.attributes, color = new THREE.BufferAttribute(new Float32Array(aW.count * 3), 3);
  bed.setAttribute('color', color);
  const recolor = (palette) => {
    const sand = new THREE.Color(palette.path), wet = new THREE.Color(shade(palette.path, -0.1)), deep = new THREE.Color(options.colors?.bedDeep ?? P.bedDeep), rnd = rng(5), c = new THREE.Color();
    for (let i = 0; i < aW.count; i++) { const w = aW.getX(i);
      if (w < 0) c.copy(sand).lerp(wet, 1 + w / 0.4); else c.copy(wet).lerp(deep, style.bedTint(w, aBedDepth.getX(i), P));
      c.multiplyScalar(0.96 + rnd() * 0.08); color.setXYZ(i, c.r, c.g, c.b); }
    color.needsUpdate = true;
  };
  recolor(options.palette);
  const setPalette = water.setPalette;
  water.setPalette = (palette) => {   // the official uniforms; its bed rebuild runs on the empty rectangle, then the baked bed comes back recoloured
    const keep = water.bed.geometry; water.bed.geometry = new THREE.BufferGeometry();
    try { setPalette(palette); } finally { water.bed.geometry.dispose(); water.bed.geometry = keep; }
    recolor(palette);
  };
  return water;
}
