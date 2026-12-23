// Au revoir - Papercraft Prototype A2: LOOK CONFIG (palette, light, lens, camera).
// A2 direction (overrides the skill's vintage defaults, per the brief and ref/reference.png): a modern, premium
// sculpted-paper world. Clean bright pastel colour stock (no sepia, no fibre stains), no printed brown cut lines or
// printed shadows: depth comes from real geometry (thickness, bevelled edges, stacked sheets, contour terrain) and
// light. Almost no tilt-shift. A lower camera (38 deg) so volumes and depth read.
//
// PAPER SPEC (A2)
// STOCK    smooth coloured card, dyed through (edges the same hue, a touch lighter), fibre ~0, tiny bevel.
// PALETTE  page #f1f2e6, lawn #d5e4bf / #c4d9ad / #b4cc9c (contour steps lighter upward), sage crowns #a9c49a #c3d8ae
//          #dbe8c6, blossom #f7cfd6 #f2b8c4 #fde3e6, lavender #c8b8e8 #b3a0dc, ivory #fffaf1, butter #fbe2a0,
//          cream wall #fbf3e4, roof lilac #c4b3e6, wood #e2bf98, water #bfd9ee, stone #ece8e0.
// LIGHT    key #fff5ea 2.6 from upper left; fill #e9ecff 1.05; sky #f6f4ff over #d9e0c8; shadow tint lavender #9890c8.
// LENS     fov 26, pitch 38, max blur 2.5 px (near-zero DOF), no grain, no chromatic aberration, no vignette.

export const C = {
  ground: '#dde8c8', page: '#dde8c8', lawn: '#d5e4bf', lawn2: '#c4d9ad', lawn3: '#b4cc9c', lawn4: '#a8c391', meadow: '#e3e9cf',
  sage: '#a9c49a', sageDk: '#8fb283', sageLt: '#c3d8ae', mint: '#dbe8c6',
  pink: '#f7cfd6', rose: '#f2b8c4', roseDk: '#e59fb0', blush: '#fde3e6', peach: '#fbd5c0',
  lav: '#c8b8e8', lavDk: '#b3a0dc', lavLt: '#e2d8f4',
  ivory: '#fffaf1', butter: '#fbe2a0', wall: '#fbf3e4', wallDk: '#f0e4d0',
  roof: '#c4b3e6', roofDk: '#ad9bd6', wood: '#e2bf98', woodDk: '#cfa47c',
  stone: '#ece8e0', stoneDk: '#dcd6cc', path: '#f8f2e6', pathStone: '#ebe3d4',
  water: '#bfd9ee', waterDk: '#a9c9e6', waterRim: '#f6f6f0', pad: '#b9d4a4',
};

export const LIGHT = {
  key: '#fff3e6', keyIntensity: 2.9, keyDir: [-0.8, 1.0, 0.6],
  fill: '#e9ecff', fillIntensity: 0.8, fillDir: [0.45, 0.5, 1.0],
  sky: '#f6f4ff', ground: '#d9e0c8', skyIntensity: 0.45,
  leak: '#9890c8', softness: 0.3, maxPenumbra: 1.2, shadowExtent: 48, distance: 100,
};

export const LENS = {
  focusBand: 0.9, ramp: 1.2, maxBlur: 2.5, nearGain: 1.0, depthWeight: 0.6,
  haze: '#eef0fa', hazeStart: 40, hazeEnd: 110, hazeAmount: 0.18,
  ao: 0.9, aoTint: '#7c74b0', shadowTint: '#5c5688', shadowLift: 0.06, greenDesat: 0,
  exposure: 0.92, contrast: 1.1, saturation: 1.1, tint: [1.0, 1.0, 1.0],
  vignette: 0, grain: 0, chroma: 0, sharpen: 0.12, edgeLine: 0, falloff: 0.06, falloffTint: 0.02,
};

export const VIEW = { pitch: 38, dist: 52, target: [0.5, 1.2, -5.5], fov: 26 };
export const FOCUS = [-1, 1.5, -5];
export const STOCK = '#ffffff';
