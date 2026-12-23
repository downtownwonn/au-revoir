import * as THREE from 'three';
import { createWater, WATER_PRESETS, WATER_STYLES } from '../water-library/index.js';
import { rng, shade } from '../world/base/papercraft/lib/paperkit-2d.js';

const asset = new URL('./garden-geometry.json.gz', import.meta.url);
const version = 1;

export async function loadGardenGeometry() {
  try {
    const response = await fetch(asset);
    if (!response.ok) return null;
    const bytes = response.body.pipeThrough(new DecompressionStream('gzip'));
    const data = await new Response(bytes).json();
    if (data.version !== version) return null;
    const loader = new THREE.BufferGeometryLoader();
    return {
      terrain: data.terrain.map((geometry) => {
        const sheet = loader.parse(geometry);
        // The static batcher uses the extrusion's face and edge groups for shadow caps.
        sheet.type = 'ExtrudeGeometry';
        return sheet;
      }),
      surface: loader.parse(data.surface),
      bed: loader.parse(data.bed),
    };
  } catch (error) {
    console.warn('Garden geometry could not be loaded; rebuilding it.', error);
    return null;
  }
}

export function serializeGardenGeometry(sheets, water) {
  // BufferGeometry serialization stores the final attributes, including holes and custom water attributes.
  const serialize = (geometry) => new THREE.BufferGeometry().copy(geometry).toJSON();
  const bed = new THREE.BufferGeometry().copy(water.bed.geometry);
  const { position, aW } = bed.attributes;
  const depths = new Float32Array(position.count);
  for (let i = 0; i < depths.length; i++) {
    if (aW.getX(i) > 0) depths[i] = water.body.depthAt(position.getX(i), position.getZ(i));
  }
  bed.setAttribute('aBedDepth', new THREE.BufferAttribute(depths, 1));
  return { version, terrain: Array.from(sheets, serialize), surface: serialize(water.surface.geometry), bed: bed.toJSON() };
}

export function createBakedGardenWater(H, body, options, baked) {
  // Ask the official renderer for its materials and uniforms using a zero-cell rectangle.
  const { x0, z0 } = options.box;
  const water = createWater(H, body, { ...options, box: { x0, x1: x0, z0, z1: z0 } });
  water.params.box = options.box;
  water.surface.geometry.dispose();
  water.bed.geometry.dispose();
  water.surface.geometry = baked.surface;
  water.bed.geometry = baked.bed;

  const preset = WATER_PRESETS[options.preset];
  const style = WATER_STYLES[options.style];
  const { aW: distance, aBedDepth: depth, color } = baked.bed.attributes;
  baked.bed.deleteAttribute('aBedDepth');
  function recolorBed(palette) {
    // Match the official bed colour calculation in its original vertex order.
    const sand = new THREE.Color(palette.path);
    const wet = new THREE.Color(shade(palette.path, -0.1));   // as water-library createWater bedColors(): the sand darkened by 0.1 (2026-12-11)
    const deep = new THREE.Color(preset.bedDeep);
    const random = rng(5);
    const rgb = new THREE.Color();
    for (let i = 0; i < color.count; i++) {
      const w = distance.getX(i);
      if (w < 0) rgb.copy(sand).lerp(wet, 1 + w / 0.4);
      else rgb.copy(wet).lerp(deep, style.bedTint(w, depth.getX(i), preset));
      rgb.multiplyScalar(0.96 + random() * 0.08);
      color.setXYZ(i, rgb.r, rgb.g, rgb.b);
    }
    color.needsUpdate = true;
  }
  recolorBed(options.palette);
  const updatePalette = water.setPalette;
  water.setPalette = (palette) => {
    // Update the official shader uniforms without rebuilding the real bed.
    water.bed.geometry = new THREE.BufferGeometry();
    try {
      updatePalette(palette);
    } finally {
      water.bed.geometry.dispose();
      water.bed.geometry = baked.bed;
    }
    recolorBed(palette);
  };
  return water;
}
