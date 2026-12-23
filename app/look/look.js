// Au revoir app - the owner's coat look: reading it from photos, the correction sliders, the saved format.
//
//   await autoLook(files, breed)   -> { auto, source: 'claude' | 'photo', summary }
//        Claude reads the photos when the server has a key (POST /api/look, world/serve.py); without a key, offline or on
//        any failure the browser reads it itself (app/look/photo.js: the main path for the demo). Never throws for a
//        readable photo.
//   uiFromAuto(auto)               -> slider values that reproduce the automatic look  { base, light, socks, spots }
//   composeLook(auto, ui)          -> the engine look (app/look/coat.js) for those slider values
//   normalizeLook(saved)           -> engine look from anything saved in 'au-revoir-look-<id>' (old { coatColor } too)
//
// Saved format (localStorage 'au-revoir-look-<breed>'): the engine look + coatColor (= base, older readers) + auto + ui + source.
import * as THREE from 'three';
import { imageCanvas } from '../memory-photos.js';
import { readCoat, loadSegmenter, colourName } from './photo.js';

const CREAM = '#f6efe3';
const HEX = /^#[\da-f]{6}$/i;
const hex = (c) => '#' + c.getHexString();
const lumOf = (h) => { const c = new THREE.Color(h); return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b; };
const mixHex = (a, b, t) => hex(new THREE.Color(a).lerp(new THREE.Color(b), t));

export function normalizeLook(saved) {
  if (!saved || typeof saved !== 'object') return null;
  if (!saved.base && !saved.regions && !saved.spots && !saved.pattern) return HEX.test(saved.coatColor ?? '') ? { base: saved.coatColor } : null;
  const { auto, ui, source, coatColor, summary, ...look } = saved;
  return look;
}

// ---- sliders -----------------------------------------------------------------------------------------------------------
export function uiFromAuto(a) {
  const r = a.regions || {};
  return {
    base: a.base || '#ffffff',
    light: r.chest || r.belly ? 1 : 0,
    socks: r.socks ? Math.min(1, Math.max(0.05, ((a.socksHeight ?? 0.25) - 0.08) / 0.45)) : 0,
    spots: !!(a.spots?.length || a.pattern?.type === 'brindle'),
  };
}

export function composeLook(a, ui) {
  const r = a.regions || {}, base = ui.base;
  const look = { base, regions: { ...r }, socksHeight: a.socksHeight ?? 0.25, saddleSize: a.saddleSize ?? 0.5, muzzleSize: a.muzzleSize ?? 0.5,
    pattern: { type: 'none', color: null, strength: 0.6 }, spots: [] };
  // chest + belly: from the main colour toward the photo's light colour (or cream)
  const lightTo = r.chest || r.belly || (lumOf(base) > 0.82 ? mixHex(base, '#ffffff', 0.6) : CREAM);
  look.regions.chest = ui.light > 0.02 ? mixHex(base, r.chest || lightTo, ui.light) : null;
  look.regions.belly = ui.light > 0.02 ? mixHex(base, r.belly || lightTo, ui.light) : null;
  // socks: how far up the legs
  look.regions.socks = ui.socks > 0.02 ? (r.socks || CREAM) : null;
  look.socksHeight = 0.08 + 0.45 * ui.socks;
  // markings: the photo's spots / brindle, or a default pair in a contrasting colour
  if (ui.spots) {
    if (a.pattern?.type === 'brindle') look.pattern = { ...a.pattern };
    const contrast = lumOf(base) > 0.45 ? '#3a2e28' : '#efe6da';
    look.spots = a.spots?.length ? a.spots.map((s) => ({ ...s })) : a.pattern?.type === 'brindle' ? []
      : [{ anchor: 'left_flank', size: 'large', color: contrast }, { anchor: 'right_eye_patch', size: 'medium', color: contrast }, { anchor: 'rump', size: 'medium', color: contrast }];
  }
  return look;
}

export function savedLook(auto, ui, source) {
  const look = composeLook(auto, ui);
  return { ...look, coatColor: look.base, auto, ui, source };
}

// ---- automatic look ----------------------------------------------------------------------------------------------------
export async function autoLook(files, breed, { timeoutMs = 45000 } = {}) {
  loadSegmenter();   // start fetching the small dog-outline model while the photos are read
  const canvases = [];
  for (const f of files.slice(0, 4)) canvases.push(await imageCanvas(f, 1280));
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    const images = canvases.map((c) => c.toDataURL('image/jpeg', 0.86));
    const res = await fetch('/api/look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ images, breed }), signal: ctl.signal })
      .finally(() => clearTimeout(timer));
    const j = res.ok ? await res.json() : null;
    if (j?.look && HEX.test(j.look.base ?? '')) return { auto: j.look, source: 'claude', summary: j.summary || '' };
  } catch { /* no server route, no key, offline, timeout: estimate in the browser */ }
  return estimateLook(canvases);
}

/** Browser-side estimate (the main path without a key): app/look/photo.js (dog segmentation, white balance, colour
 *  groups, clothes rejection, marking placement). */
export async function estimateLook(canvases) {
  const r = await readCoat(canvases);
  return { auto: r.auto, source: 'photo', summary: r.summary };
}
export { colourName };
