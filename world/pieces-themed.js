// Au revoir - PIECES, version A2: "Sculpted Layered Paper" -- THEMED COPY (garden-theme-experiment).
// Generated from newmodel-pipeline/garden6/pieces-sculpt.js by make-pieces-themed.py; geometry, placement and random
// streams are unchanged. The difference: colours are RECIPES, not hex strings. C is a proxy whose values are tokens
// ({ id, f(palette) -> hex }); mix / shade build derived tokens. Every material remembers its token, so
// K.setPalette(P) recolours the built garden in place (no rebuild, no new random draws). Prints that bake colour into a
// texture (the cottage's folded walls / roof, the bridge) are rebuilt in place with the same seeds.
// Same interface as pieces-layered.js (A), different construction: every piece is assembled from cut sheets of
// solid pastel card with real thickness and a tiny bevel, oriented in 3D: crowns are clusters of scalloped discs
// facing outward round a volume (no visible slotted cross), flowers stand on their own stems with separate petals,
// roofs carry real overlapping shingle strips, stones and the ground rise as stacked contour sheets.
// No printed outlines, no printed shadows: depth comes from geometry and light.
import * as THREE from 'three';
import * as P2 from './base/papercraft/lib/paperkit-2d.js';
import { paperMaterial, boxFold } from './base/papercraft/lib/paperkit-3d.js';
import { bridge } from './base/papercraft/examples/built-ground.js';

const TAU = Math.PI * 2;

// flowerLite (2026-12-01, world-map, opt-in): flower cards with half the outline points (17 -> 9 per side) and no bevel rings
// (same outline, thickness and lighter cut edge; about 1/4 of the triangles). Off by default: existing maps are unchanged.
export function makePieces(H, palette, { heightAt = () => 0, flowerLite = false } = {}) {
  const { scene, paper } = H;

  // ---- colour recipes ------------------------------------------------------------------------------------------------
  let cur = palette;
  const tok = (id, f) => ({ id, f, toString: () => id });   // toString: material / geometry cache keys stay per recipe
  const res = (c, P = cur) => (typeof c === 'string' ? c : c.f(P));
  // crown keys a palette may leave out: then they read the colour the original pieces used (identical look)
  const CROWN_FALLBACK = { crown0a: (P) => P.roseDk, crown0b: (P) => P.rose, crown0c: (P) => P.pink, crown0d: (P) => P.blush, spark0: (P) => P.ivory,
    crown1a: (P) => P.sageDk, crown1b: (P) => P.sage, crown1c: (P) => P.sageLt, crown1d: (P) => P.mint, spark1: (P) => P.butter,
    crown2a: (P) => P2.mix(P.lav, P.rose, 0.5), crown2b: (P) => P.pink, crown2c: (P) => P.blush, crown2d: (P) => P.lavLt, spark2: (P) => P.ivory };
  const C = new Proxy({}, { get: (_, k) => tok(String(k), (P) => P[k] ?? CROWN_FALLBACK[k]?.(P)) });
  const mix = (a, b, t) => tok(`mix(${a},${b},${t})`, (P) => P2.mix(res(a, P), res(b, P), t));
  const shade = (c, k) => tok(`shade(${c},${k})`, (P) => P2.shade(res(c, P), k));
  const tinted = [];        // [material, token]
  const reprints = [];      // () => void: rebuild a texture-printed piece in the current palette

  // ---- materials and sheets -----------------------------------------------------------------------------------------
  const mats = new Map();
  const mat = (color, { emissive = null, ei = 0.8, flat = false } = {}) => {
    const key = color + (emissive || '') + ei + flat;
    if (!mats.has(key)) {
      const m = paperMaterial({ color: res(color), emissive, emissiveIntensity: ei });   // smooth dyed card: no texture, colour and light only
      m.flatShading = flat; mats.set(key, m); if (typeof color !== 'string') tinted.push([m, color]);
    }
    return mats.get(key);
  };
  const edgeMat = (color) => mat(mix(color, '#ffffff', 0.28));   // dyed-through card: the cut edge a touch lighter
  const geos = new Map();
  const sheetGeo = (key, pts, t, lite = false) => {
    const k = key && key + ':' + t + (lite ? ':lite' : '');
    if (k && geos.has(k)) return geos.get(k);
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: !lite, bevelThickness: Math.min(0.02, t * 0.3), bevelSize: Math.min(0.02, t * 0.3), bevelSegments: 1, curveSegments: 4 });
    geo.translate(0, 0, -t / 2); geo.computeVertexNormals();
    if (k) geos.set(k, geo);
    return geo;
  };
  /** one sheet of card: pts in its own plane (x right, y up), facing +z */
  const sheet = (pts, color, { t = 0.06, key = null, emissive = null, lite = false } = {}) => {
    const m = new THREE.Mesh(sheetGeo(key, pts, t, lite), [mat(color, { emissive }), edgeMat(color)]);
    m.castShadow = m.receiveShadow = true; return m;
  };
  const box = (w, h, d, color, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, o)); m.castShadow = m.receiveShadow = true; return m; };
  const tube = (r0, r1, h, color, seg = 7) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat(color, { flat: true })); m.castShadow = m.receiveShadow = true; return m; };
  const place = (node, x, z, { yaw = 0, scale = 1, y = null } = {}) => { node.position.set(x, y ?? heightAt(x, z), z); node.rotation.y = yaw; node.scale.setScalar(scale); scene.add(node); return node; };

  // ---- outlines -----------------------------------------------------------------------------------------------------
  const ellipse = (rx, ry, n = 24, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
  const scallop = (r, lobes = 8, depth = 0.13, n = 64) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = Math.abs(Math.cos(a * lobes / 2)); return [Math.cos(a) * r * (1 - depth + depth * Math.pow(k, 0.5)), Math.sin(a) * r * (1 - depth + depth * Math.pow(k, 0.5))]; });
  const petal = (L, W, n = 16) => { const R = [], Lf = []; for (let i = 0; i <= n; i++) { const t = i / n, w = W / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.75); R.push([w, t * L]); Lf.unshift([-w, t * L]); } return [...R, ...Lf.slice(1, -1)]; };
  const blossom = (r, n = 5) => Array.from({ length: 80 }, (_, i) => { const a = i / 80 * TAU, k = 0.55 + 0.45 * Math.pow(Math.abs(Math.cos(a * n / 2)), 0.7); return [Math.cos(a) * r * k, Math.sin(a) * r * k]; });
  const rng = P2.rng;
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

  // ---- a cluster of outward-facing discs over an ellipsoid: crowns and bushes ----------------------------------------
  function discCluster(g, { cx = 0, cy, rx, ry, rz, n, size, tones, r, upper = -1, lobes = 8 }) {
    for (let i = 0; i < n; i++) {
      const yy = 1 - 2 * (i + 0.5) / n; if (yy < upper) continue;
      const rr = Math.sqrt(1 - yy * yy), th = i * 2.399963 + r() * 0.3;
      const d = new THREE.Vector3(Math.cos(th) * rr, yy, Math.sin(th) * rr);
      const k = 0.78 + r() * 0.18, s = size * (0.8 + r() * 0.4);
      const tone = tones[Math.min(tones.length - 1, Math.max(0, Math.floor((yy + 1) / 2 * tones.length + (r() - 0.5))))];
      const m = sheet(scallop(s, lobes + Math.floor(r() * 3), 0.12), shade(tone, (r() - 0.5) * 0.05), { t: 0.07 });
      m.position.set(cx + d.x * rx * k, cy + d.y * ry * k, d.z * rz * k);
      m.lookAt(m.position.clone().add(d.multiplyScalar(2)).add(g.position)); m.rotateZ(r() * TAU);
      g.add(m);
    }
    for (let j = 0; j < 4; j++) {   // filler sheets inside, so no gap shows the sky of the page through the crown
      const m = sheet(scallop(size * 1.5, 9, 0.1), shade(tones[0], -0.04), { t: 0.07 });
      m.position.set(cx + (r() - 0.5) * rx * 0.6, cy + (r() - 0.5) * ry * 0.5, (r() - 0.5) * rz * 0.6); m.rotation.set(r() - 0.5, r() * TAU, 0); g.add(m);
    }
  }

  // ================= TREES ===========================================================================================
  const TREE_TONES = [
    { tones: [C.crown0a, C.crown0b, C.crown0c, C.crown0d], spark: C.spark0 },   // season experiment: own keys per crown,
    { tones: [C.crown1a, C.crown1b, C.crown1c, C.crown1d], spark: C.spark1 },   // falling back to the original keys
    { tones: [C.crown2a, C.crown2b, C.crown2c, C.crown2d], spark: C.spark2 },   // (CROWN_FALLBACK) when a palette has none
  ];
  function tree(x, z, { scale = 1, variant = 0, seed = 1 } = {}) {
    const r = rng(100 + seed * 7 + variant), g = new THREE.Group(), T = TREE_TONES[variant];
    const th = 4.4 + r() * 0.5;
    const trunk = tube(0.26, 0.42, th, C.wood); trunk.position.y = th / 2; g.add(trunk);
    for (const s of [-1, 1]) { const b = tube(0.1, 0.18, 2.0, C.wood, 6); b.position.set(s * 0.55, th - 0.2, 0); b.rotation.z = -s * 0.65; g.add(b); }
    const cy = th + 1.4;
    discCluster(g, { cy, rx: 2.5, ry: 2.0, rz: 2.2, n: 30, size: 0.95, tones: T.tones, r });
    for (let i = 0; i < 12; i++) {   // small blossoms standing proud of the crown
      const a = r() * TAU, yy = r() * 1.6 - 0.4, d = new THREE.Vector3(Math.cos(a), yy * 0.6, Math.sin(a)).normalize();
      const m = sheet(blossom(0.32), T.spark, { t: 0.05, key: 'bl32' });
      m.position.set(d.x * 2.6, cy + d.y * 2.2, d.z * 2.4); m.lookAt(m.position.clone().add(d)); g.add(m);
    }
    return place(g, x, z, { scale, yaw: r() * TAU });
  }

  // ================= BUSH ============================================================================================
  let bushN = 0;
  function bush(x, z, { scale = 1, yaw = 0 } = {}) {
    const r = rng(300 + bushN++ * 13), g = new THREE.Group();
    discCluster(g, { cy: 0.75, rx: 1.7, ry: 1.1, rz: 1.3, n: 22, size: 0.72, tones: [C.sageDk, C.sage, C.sageLt, C.mint], r, upper: -0.35 });
    const fl = bushN % 2 ? [C.pink, C.ivory] : [C.ivory, C.blush];
    for (let i = 0; i < 6; i++) {
      const a = r() * TAU, d = new THREE.Vector3(Math.cos(a), 0.35 + r() * 0.5, Math.sin(a)).normalize();
      const m = sheet(blossom(0.26), fl[i % 2], { t: 0.05, key: 'bl26' }); m.position.set(d.x * 1.7, 0.75 + d.y * 1.15, d.z * 1.35); m.lookAt(m.position.clone().add(d)); g.add(m);
      const c = sheet(ellipse(0.08, 0.08, 10), C.butter, { t: 0.05, key: 'ctr8' }); c.position.copy(m.position).addScaledVector(d, 0.05); c.quaternion.copy(m.quaternion); g.add(c);
    }
    return place(g, x, z, { scale, yaw });
  }

  // ================= FLOWERS: individual flowers, each on its own stem with separate petals ========================
  const FLOWER = {
    cosmos: { petals: [C.pink, C.rose, C.blush], n: 6, L: 0.42, W: 0.3, centre: C.butter },
    daisy: { petals: [C.ivory, '#fff4e4'], n: 9, L: 0.38, W: 0.16, centre: C.butter },
    tulip: { petals: [C.rose, C.pink, C.peach], n: 4 },
    lavender: { petals: [C.lav, C.lavDk, C.lavLt] },
  };
  const stemCol = shade(C.sageDk, -0.05);
  const fp = (L, W) => petal(L, W, flowerLite ? 8 : 16), FL = flowerLite;   // flower petals / leaves (flowerLite)
  function oneFlower(kind, h, r) {
    const F = FLOWER[kind], g = new THREE.Group(), lean = (r() - 0.5) * 0.25, col = pick(r, F.petals);
    const stem = tube(0.035, 0.045, h, stemCol, 5); stem.position.y = h / 2; g.add(stem);
    for (let i = 0; i < 2; i++) {   // two leaves on the stem, leaning out
      const lf = new THREE.Group(), m = sheet(fp(0.55 + r() * 0.2, 0.22), i ? C.sage : C.sageLt, { t: 0.04, key: 'leaf' + i, lite: FL });
      lf.add(m); lf.position.y = h * (0.18 + i * 0.22); lf.rotation.set(0, r() * TAU, 0); m.rotation.z = (i ? 1 : -1) * 0.95; g.add(lf);
    }
    const head = new THREE.Group(); head.position.y = h; g.add(head);
    if (kind === 'lavender') {
      for (let k = 0; k < 7; k++) for (let j = 0; j < 3; j++) {
        const p = new THREE.Group(), m = sheet(fp(0.2, 0.13), k > 4 ? C.lavLt : col, { t: 0.04, key: 'lv' + (k > 4) + col, lite: FL });
        p.add(m); p.position.y = k * 0.13 - 0.05; p.rotation.y = j / 3 * TAU + k * 0.7; m.rotation.z = -0.6; head.add(p);
      }
    } else if (kind === 'tulip') {
      for (let j = 0; j < F.n; j++) { const p = new THREE.Group(), m = sheet(fp(0.5, 0.36), j % 2 ? col : shade(col, 0.06), { t: 0.05, key: 'tu' + col + j % 2, lite: FL }); m.position.z = 0.1; m.rotation.x = -0.18; p.add(m); p.rotation.y = j / F.n * TAU; head.add(p); }
    } else {
      const face = new THREE.Group(); face.rotation.x = -0.75 - r() * 0.3; face.rotation.z = r() * TAU; head.add(face);   // faces up and toward the viewer
      for (let j = 0; j < F.n; j++) { const p = new THREE.Group(), m = sheet(fp(F.L, F.W), j % 2 ? col : shade(col, 0.04), { t: 0.035, key: kind + col + j % 2, lite: FL }); m.rotation.x = 0.32; p.add(m); p.rotation.z = j / F.n * TAU; face.add(p); }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 12), mat(F.centre)); c.rotation.x = Math.PI / 2; c.position.z = 0.05; c.castShadow = true; face.add(c);
    }
    g.rotation.z = lean; g.rotation.x = (r() - 0.5) * 0.2;
    return g;
  }
  let fN = 0;
  function flowers(kind, x, z, { scale = 1, yaw = 0 } = {}) {
    const r = rng(500 + fN++ * 31), g = new THREE.Group(), n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + r(), d = i === 0 ? 0 : 0.35 + r() * 0.45;
      const f = oneFlower(kind, (kind === 'lavender' ? 1.0 : 1.1) + r() * 0.7, r); f.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.add(f);
    }
    for (let i = 0; i < 3; i++) { const lf = new THREE.Group(), m = sheet(fp(0.7, 0.32), C.sageLt, { t: 0.04, key: 'baseleaf', lite: FL }); m.rotation.z = 1.15; lf.add(m); lf.rotation.y = i / 3 * TAU + r(); g.add(lf); }
    return place(g, x, z, { scale, yaw });
  }

  // ================= STONES: stacked rounded sheets, like a layered paper pebble ===================================
  let sN = 0;
  function stone(x, z, { scale = 1, yaw = 0 } = {}) {
    const r = rng(700 + sN++ * 7), g = new THREE.Group(), w = 1.3 + r() * 0.4, d = 0.8 + r() * 0.3;
    for (let k = 0; k < 4; k++) {
      const s = 1 - k * 0.2, m = sheet(ellipse(w * s, d * s, 28).map(([a, b]) => [a + k * 0.08, b]), k % 2 ? C.stone : shade(C.stoneDk, 0.02), { t: 0.2 });
      m.rotation.x = -Math.PI / 2; m.position.y = 0.1 + k * 0.2; g.add(m);
    }
    return place(g, x, z, { scale, yaw });
  }

  // ================= REEDS: long blades fanned round a tuft =========================================================
  let rN = 0;
  function reeds(x, z, { scale = 1 } = {}) {
    const r = rng(800 + rN++ * 5), g = new THREE.Group();
    for (let i = 0; i < 9; i++) { const p = new THREE.Group(), m = sheet(petal(1.4 + r() * 1.0, 0.24), i % 3 ? C.sage : C.sageDk, { t: 0.04, key: 'reed' + (i % 3 ? 1 : 0) }); m.rotation.z = (r() - 0.5) * 0.7; p.add(m); p.rotation.y = r() * TAU; g.add(p); }
    return place(g, x, z, { scale });
  }

  // ================= TERRAIN: contour sheets (called by the scene with the outlines) ================================
  function terrainSheet(pts, color, y, t) {
    const m = sheet(pts.map(([x, z]) => [x, -z]), color, { t }); m.rotation.x = -Math.PI / 2; m.position.y = y + t / 2; scene.add(m); return m;
  }
  const hills = () => null;   // A2: far hills are contour terrain (scene.js)

  // ================= THE COTTAGE ====================================================================================
  function cottage(x, z, { w, d, wallH, roofH, yaw, scale = 1 }) {
    const plain = (c) => (P) => P.fill(res(c));
    const fold = () => boxFold({ w, d, wallH, roofH, overhang: 0.35, paper, seed: 71, edgeWidth: 0, thickness: 0.1,
      paints: { front: plain(C.wall), gable: plain(C.wallDk), roof: plain(C.roofDk) }, print: { pxPerUnit: 16, effects: 0 } });
    const g = fold();
    // the shingles, ridge and dormer are added INTO the fold's parts below, so the fold is never replaced: a reprint builds
    // a twin fold (same params and seed -> same mesh order) and moves only its printed materials onto the original meshes
    const meshesOf = (o) => { const out = []; o.traverse((m) => { if (m.isMesh) out.push(m); }); return out; };
    const foldMeshes = meshesOf(g);
    reprints.push(() => { const twin = meshesOf(fold()); if (twin.length !== foldMeshes.length) throw new Error('cottage reprint: fold structure changed');
      foldMeshes.forEach((m, i) => { for (const mt of [].concat(m.material)) { mt.map?.dispose(); mt.dispose(); } m.material = twin[i].material; twin[i].geometry.dispose(); }); });
    const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); return m; };
    const doorX = 1.35, doorW = 1.35, doorH = 2.55, winX = -1.75;
    // the stone base course: a row of rounded blocks standing proud of the wall
    for (let bx = -w / 2 + 0.3; bx < w / 2; bx += 0.62) add(sheet(P2.shape.rect(0.56, 0.36).map(([a, b]) => [a, b]), bx % 1.2 > 0.6 ? C.stone : C.stoneDk, { t: 0.1, key: 'base' + (bx % 1.2 > 0.6) }), bx, 0.02, 0.09);
    // window: an ivory frame sheet, a glowing pane, mullions, a sill
    const winPts = P2.shape.rect(1.6, 1.35);
    add(sheet(P2.shape.rect(1.95, 1.7), C.ivory, { t: 0.08 }), winX, 1.08, 0.1);
    add(sheet(winPts, '#ffe8a8', { t: 0.04, emissive: '#ffd27a' }), winX, 1.25, 0.15);
    add(box(0.09, 1.35, 0.06, C.ivory), winX, 1.25 + 0.675, 0.19); add(box(1.6, 0.09, 0.06, C.ivory), winX, 1.25 + 0.68, 0.19);
    add(box(2.1, 0.14, 0.35, C.ivory), winX, 1.05, 0.25);
    // flower box with real flowers in it
    { const fb = box(1.8, 0.4, 0.45, C.wood); add(fb, winX, 0.82, 0.38); const r = rng(77);
      for (let i = 0; i < 7; i++) { const m = sheet(blossom(0.2), [C.pink, C.ivory, C.rose][i % 3], { t: 0.05, key: 'bl20' }); m.rotation.x = -0.6; add(m, winX - 0.75 + i * 0.25, 1.12 + r() * 0.1, 0.42 + r() * 0.1);
        const l = sheet(ellipse(0.2, 0.13, 12), C.sage, { t: 0.04, key: 'fbl' }); l.rotation.x = -0.9; add(l, winX - 0.62 + i * 0.25, 1.06, 0.5); } }
    // arched door: a stone frame, the wooden door, a paw relief, a knob
    const arch = (ww, hh) => { const p = [[-ww / 2, 0], [ww / 2, 0]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; p.push([Math.cos(a) * ww / 2, hh - ww / 2 + Math.sin(a) * ww / 2]); } return p; };
    add(sheet(arch(doorW + 0.4, doorH + 0.2), C.stone, { t: 0.08 }), doorX, 0, 0.1);
    add(sheet(arch(doorW, doorH), C.wood, { t: 0.08 }), doorX, 0, 0.17);
    { const pw = new THREE.Group(); const pad = sheet(ellipse(0.27, 0.22, 20), shade(C.wood, 0.1), { t: 0.05 }); pad.position.set(0, -0.1, 0); pw.add(pad);
      for (const [dx, dy] of [[-0.27, 0.18], [-0.1, 0.31], [0.1, 0.31], [0.27, 0.18]]) { const t2 = sheet(ellipse(0.09, 0.11, 14), shade(C.wood, 0.1), { t: 0.05, key: 'toe' }); t2.position.set(dx, dy, 0); pw.add(t2); }
      add(pw, doorX, 1.55, 0.24); }
    { const k = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), mat(C.butter)); add(k, doorX + 0.45, 1.05, 0.26); }
    // porch hood: a real little gable on brackets
    { const hood = new THREE.Group(), hw = 1.2, ph = 0.6, L = Math.hypot(hw, ph), ang = Math.atan2(ph, hw);
      for (const s of [-1, 1]) { const sl = box(L + 0.1, 0.09, 0.9, C.roof); sl.position.set(s * hw / 2, ph / 2, 0.45); sl.rotation.z = -s * ang; hood.add(sl); }
      const tri = sheet([[-hw + 0.05, 0], [hw - 0.05, 0], [0, ph - 0.05]], C.wall, { t: 0.06 }); tri.position.z = 0.86; hood.add(tri);
      for (const s of [-1, 1]) { const br = box(0.12, 0.5, 0.6, C.ivory); br.position.set(s * 0.95, -0.25, 0.3); hood.add(br); }
      add(hood, doorX, doorH + 0.15, 0); }
    // climbing roses: blossoms and leaves at several depths up the wall
    { const r = rng(83);
      for (const [vx, vh] of [[doorX + 1.15, 3.4], [-w / 2 + 0.35, 2.8]]) for (let y = 0.4; y < vh; y += 0.28) {
        const l = sheet(petal(0.32, 0.2), r() < 0.5 ? C.sage : C.sageLt, { t: 0.04, key: 'rl' }); l.rotation.z = (r() - 0.5) * 3; add(l, vx + (r() - 0.5) * 0.5, y, 0.12 + r() * 0.1);
        if (r() < 0.55) { const b = sheet(blossom(0.2), r() < 0.6 ? C.pink : C.ivory, { t: 0.05, key: 'bl20' }); b.rotation.x = -0.25; add(b, vx + (r() - 0.5) * 0.45, y + 0.08, 0.24 + r() * 0.1); }
      } }
    // roof: real overlapping shingle strips on the front slope, each lower row a little proud of the one above
    { const RF = g.userData.parts.roofFront, o = 0.35, S = Math.hypot(d / 2, roofH), rows = 9, rh = (S + o) / rows, W = w + 2 * o, tw = 0.56, r = rng(51);
      for (let k = 0; k < rows; k++) {
        const top = S - k * rh, bot = top - rh * 1.45, pts = [[-W / 2, top], [W / 2, top]];
        for (let xx = W / 2; xx > -W / 2 + 1e-6; xx -= tw) { const x1 = Math.max(-W / 2, xx - tw); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; pts.push([xx - (xx - x1) * i / 6, bot + 0.18 - Math.sin(a) * 0.18]); } }
        const m = sheet(pts, shade(C.roof, (r() - 0.5) * 0.04 + (k % 2 ? 0.025 : 0)), { t: 0.07 });
        m.position.z = 0.1 + (rows - k) * 0.07; m.rotation.x = -0.06; RF.add(m);
      }
      const ridge = box(W, 0.18, 0.3, C.lavLt); ridge.position.set(0, S, 0.15); RF.add(ridge);
    }
    // dormer in the front slope: a small box with an arched glowing window and its own little gable
    { const zz = -d * 0.22, ry = wallH + (-zz) / (d / 2) * roofH, dg = new THREE.Group(), dw = 1.6, dh = 1.4;
      dg.add(at(box(dw, dh + 0.9, 1.2, C.wall), 0, dh / 2 - 0.45, -0.6));   // (2026-12-09) the wall runs on down into the slope, so the raised dormer still meets it
      const win = sheet(arch(0.7, 0.95), '#ffe8a8', { t: 0.04, emissive: '#ffd27a' }); win.position.set(0, 0.3, 0.03); dg.add(win);
      const wf = sheet(arch(0.95, 1.15), C.ivory, { t: 0.04 }); wf.position.set(0, 0.2, 0.01); dg.add(wf);
      const L = Math.hypot(dw / 2 + 0.2, 0.75), ang = Math.atan2(0.75, dw / 2 + 0.2);
      for (const s of [-1, 1]) { const sl = box(L, 0.08, 1.5, C.roof); sl.position.set(s * (dw / 2 + 0.2) / 2, dh + 0.37, -0.55); sl.rotation.z = -s * ang; dg.add(sl); }
      const tri = sheet([[-dw / 2, 0], [dw / 2, 0], [0, 0.72]], C.wall, { t: 0.05 }); tri.position.set(0, dh, 0.02); dg.add(tri);
      add(dg, winX + 0.3, ry - 0.6, zz + 1.05); }   // (2026-12-09, user) out of the shingles, a little forward, not too high: the whole window and its frame show (was ry - 0.55, zz + 0.1)
    // chimney on the ridge: a stone box with a peach cap
    { const ch = new THREE.Group(); ch.add(at(box(0.9, 2.4, 0.9, C.stone), 0, 0.5, 0)); ch.add(at(box(1.15, 0.3, 1.15, C.peach), 0, 1.8, 0));
      ch.position.set(-1.95, 0, -0.2); g.userData.ridge.add(ch); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    return place(g, x, z, { yaw, scale });
  }

  // ================= FENCE, MAILBOX, LANTERN, BENCH, BIRDHOUSE ======================================================
  function fence(x, z, yaw) {
    const g = new THREE.Group(), n = 7, sp = 0.62, w = n * sp, pk = [[-0.17, 0], [0.17, 0], [0.17, 1.15], ...Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [Math.cos(a) * 0.17, 1.15 + Math.sin(a) * 0.17]; }).slice(1, -1), [-0.17, 1.15]];
    for (let i = 0; i < n; i++) { const m = sheet(pk, C.ivory, { t: 0.08, key: 'picket' }); m.position.set(-w / 2 + sp / 2 + i * sp, 0, 0.1); g.add(m); }
    for (const y of [0.4, 0.95]) { const rl = box(w + 0.1, 0.16, 0.1, shade(C.ivory, -0.04)); rl.position.set(0, y, -0.02); g.add(rl); }
    return place(g, x, z, { yaw });
  }
  function mailbox(x, z) {
    const g = new THREE.Group(); g.add(at(tube(0.1, 0.12, 1.3, C.wood, 6), 0, 0.65, 0));
    g.add(at(box(1.0, 0.5, 0.6, C.stone), 0, 1.5, 0));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 16, 1, false, 0, Math.PI), mat(C.ivory)); top.rotation.z = Math.PI / 2; top.rotation.y = 0; top.position.set(0, 1.75, 0); top.castShadow = true; g.add(top);
    const pad = sheet(ellipse(0.12, 0.1, 16), C.wood, { t: 0.04 }); pad.position.set(0.5, 1.45, 0); pad.rotation.y = Math.PI / 2; g.add(pad);
    g.add(at(box(0.06, 0.45, 0.1, C.roseDk), -0.3, 1.9, 0.32));
    return place(g, x, z, { yaw: 0.4, scale: 1.1 });
  }
  const lanterns = [];
  function lantern(x, z) {
    const g = new THREE.Group(); g.add(at(tube(0.07, 0.1, 1.8, C.woodDk, 6), 0, 0.9, 0));
    g.add(at(box(0.42, 0.5, 0.42, '#fff0c4', { emissive: '#ffd27a', ei: 1.1 }), 0, 2.0, 0));
    for (const y of [1.74, 2.27]) g.add(at(box(0.52, 0.06, 0.52, C.woodDk), 0, y, 0));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.35, 4), mat(C.roofDk)); cap.rotation.y = Math.PI / 4; cap.position.y = 2.47; cap.castShadow = true; g.add(cap);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    lanterns.push(g); return place(g, x, z, { scale: 1.15 });
  }
  function bench(x, z, yaw) {
    const g = new THREE.Group();
    for (const s of [-1, 1]) { g.add(at(box(0.16, 0.7, 0.7, C.woodDk), s * 1.1, 0.35, 0)); g.add(at(box(0.14, 1.4, 0.14, C.woodDk), s * 1.1, 0.7, -0.33)); }
    for (let k = 0; k < 3; k++) g.add(at(box(2.6, 0.08, 0.2, C.wood), 0, 0.72, -0.24 + k * 0.24));
    for (let k = 0; k < 2; k++) g.add(at(box(2.6, 0.2, 0.07, C.wood), 0, 1.05 + k * 0.3, -0.36));
    return place(g, x, z, { yaw, scale: 1.05 });
  }
  function birdhouse(x, z) {
    const g = new THREE.Group(); g.add(at(tube(0.08, 0.1, 2.2, C.wood, 6), 0, 1.1, 0));
    g.add(at(box(0.7, 0.7, 0.6, C.lavLt), 0, 2.5, 0));
    for (const s of [-1, 1]) { const sl = box(0.6, 0.06, 0.8, C.roof); sl.position.set(s * 0.24, 2.98, 0); sl.rotation.z = -s * 0.75; g.add(sl); }
    const hole = sheet(ellipse(0.12, 0.12, 16), '#7a6a8c', { t: 0.03 }); hole.position.set(0, 2.55, 0.31); g.add(hole);
    return place(g, x, z, { yaw: 0.3 });
  }

  // ================= ROSE ARCH: two arched trellis sheets with rungs, roses and leaves in 3D ========================
  function roseArch(x, z, yaw) {
    const g = new THREE.Group(), R = 1.75, P = 0.24, H0 = 2.3, r = rng(13);
    const archPts = []; archPts.push([-R - P / 2, 0], [-R + P / 2, 0]);
    for (let i = 0; i <= 20; i++) { const a = Math.PI - i / 20 * Math.PI; archPts.push([Math.cos(a) * (R - P / 2), H0 + Math.sin(a) * (R - P / 2)]); }
    archPts.push([R - P / 2, 0], [R + P / 2, 0]);
    for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI; archPts.push([Math.cos(a) * (R + P / 2), H0 + Math.sin(a) * (R + P / 2)]); }
    for (const zz of [-0.4, 0.4]) { const m = sheet(archPts, C.ivory, { t: 0.08 }); m.position.z = zz; g.add(m); }
    const at = (t) => t < 0.15 ? [-R, H0 * t / 0.15] : t > 0.85 ? [R, H0 * (1 - t) / 0.15] : [Math.cos(Math.PI * (1 - (t - 0.15) / 0.7)) * R, H0 + Math.sin(Math.PI * (1 - (t - 0.15) / 0.7)) * R];
    for (let i = 0; i <= 10; i++) { const [px, py] = at(i / 10); const rg = box(0.1, 0.1, 0.8, C.ivory); rg.position.set(px, py, 0); g.add(rg); }
    for (let i = 0; i < 60; i++) {
      const [px, py] = at(0.03 + r() * 0.94), zz = (r() - 0.5) * 1.1, out = new THREE.Vector3(px, py - H0 * 0.6, zz * 2).normalize();
      const leaf = r() < 0.55, m = leaf ? sheet(petal(0.36, 0.22), r() < 0.5 ? C.sage : C.sageLt, { t: 0.04, key: 'rl' }) : sheet(blossom(0.26), pick(r, [C.pink, C.ivory, C.rose]), { t: 0.05, key: 'bl26' + i % 3 });
      m.position.set(px + out.x * 0.15, Math.max(0.3, py + out.y * 0.15), zz + out.z * 0.15); m.lookAt(m.position.clone().add(out)); m.rotateZ(r() * TAU); g.add(m);
    }
    return place(g, x, z, { yaw });
  }

  // ================= BRIDGE: the kit's built bridge (deck + leaning parapets), clean flat colour, rounded copings ==
  function stoneBridge(x, z, yaw, span) {
    const build = () => { const node = bridge({ span, width: 3.0, paper, colors: { stone: res(C.stone), wood: res(C.wood) }, seed: 93, railH: 0.9, edgeWidth: 0, thickness: 0.12,
        print: { pxPerUnit: 16, effects: 0 }, paints: { deck: (P) => P.fill(res(C.pathStone)), side: (P) => P.fill(res(C.stone)) } });
      node.userData.follow?.(1);
      node.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      return place(node, x, z, { yaw, y: 0 }); };
    let node = build();
    reprints.push(() => { const old = node; node = build(); scene.remove(old); disposeTree(old); });
    return node;
  }

  // lily pads: real thin discs floating on the stream
  function pad(x, z, s = 1) { const m = sheet(blossom(0.5, 1).map(([a, b]) => [a, b]), C.pad, { t: 0.04, key: 'pad' }); m.rotation.x = -Math.PI / 2; m.rotation.z = s * 3; m.position.set(x, 0.04, z); m.scale.setScalar(s); scene.add(m); return m; }

  // ---- palette switching ---------------------------------------------------------------------------------------------
  function disposeTree(o) { o.traverse((m) => { if (!m.isMesh) return; m.geometry?.dispose(); for (const mt of [].concat(m.material)) { if (!mt || tinted.some(([t]) => t === mt)) continue; mt.map?.dispose(); mt.dispose(); } }); }
  /** recolour everything built so far for palette P (a full colour table, same keys as config.js C) */
  function setPalette(P) {
    cur = P;
    for (const [m, t] of tinted) m.color.set(res(t));
    for (const f of reprints) f();
  }
  return { tree, bush, flowers, stone, reeds, hills, cottage, fence, mailbox, lantern, bench, birdhouse, roseArch, stoneBridge, terrainSheet, pad, lanterns,
    C, mix, shade, res, setPalette, stats: () => ({ tintedMaterials: tinted.length, reprinted: reprints.length }),
    colors: () => tinted.map(([m]) => m.color.getHexString()) };   // creation order: identical across builds (for checks)
}
