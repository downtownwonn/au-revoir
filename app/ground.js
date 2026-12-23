// AU REVOIR - the printed ground in CHUNKS: one paper sheet per chunk (the garden's print resolution, 22 px/unit),
// built near the dog and dropped far away, so the print stays sharp anywhere in a large world. The draw is in world
// coordinates and every random mark is seeded per world (not per sheet), so the sheets meet without a seam.
// relight(origin): every built sheet is printed again on top and its colour spreads out from the origin with a wobbly
// edge (the pop-up's ground reveal); then the old sheets go.
import * as THREE from 'three';
import { paperMaterial } from '../world/base/papercraft/lib/paperkit-3d.js';

const bandOf = (pts, half) => {   // the harness's bandOf: a polygon round a polyline
  const Lf = [], Rt = [];
  pts.forEach(([x, z], i) => { const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], tx = bx - ax, tz = bz - az, n = Math.hypot(tx, tz) || 1, w = typeof half === 'function' ? half(i / Math.max(1, pts.length - 1)) : half;
    Lf.push([x - tz / n * w, z + tx / n * w]); Rt.push([x + tz / n * w, z - tx / n * w]); });
  return [...Lf, ...Rt.reverse()];
};

export function createChunkGround(H, { draw, cut = null, size = 32, ppu = 22, bounds, waters = [], radius = 52, keep = 80, ground = '#dde8c8' }) {
  const tiles = new Map(), P = H.paper, newU = () => ({ uR: { value: 1e5 }, uC: { value: new THREE.Vector2() } }); let U = newU(), upt = P.unitsPerTile ?? 5;
  const tile = document.createElement('canvas'); tile.width = tile.height = Math.round(upt * ppu); tile.getContext('2d').drawImage(P.sheet, 0, 0, tile.width, tile.height);
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshLambertMaterial({ color: ground })); beyond.rotation.x = -Math.PI / 2; beyond.position.y = -8; beyond.userData.dynamic = true; H.scene.add(beyond);
  const revealMat = (m, Uc) => { const prev = m.onBeforeCompile;   // each relight has its own uniforms: older sheets stay whole
    m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); Object.assign(sh.uniforms, Uc);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRv = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRv; uniform float uR; uniform vec2 uC;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ vec2 d = vRv - uC; float a = atan(d.y, d.x); float e = 1.2 * sin(a * 7.0) + 0.7 * sin(a * 13.0 + 1.3); if (length(d) + e > uR) discard; }'); };
    m.customProgramCacheKey = () => 'reveal'; return m; };
  function build(ix, iz, lift = 0, print = draw) {
    const x0 = ix * size, z0 = iz * size, W = size * ppu, c = document.createElement('canvas'); c.width = c.height = W;
    const g = c.getContext('2d'), X = (x) => (x - x0) * ppu, Z = (z) => (z - z0) * ppu, rect = { x0, z0, x1: x0 + size, z1: z0 + size };
    print({ g, ppu, X, Z, bandOf, rect });
    g.globalCompositeOperation = 'multiply'; const pat = g.createPattern(tile, 'repeat'), tw = tile.width;
    pat.setTransform(new DOMMatrix().translate(-((x0 * ppu) % tw + tw) % tw, -((z0 * ppu) % tw + tw) % tw)); g.fillStyle = pat; g.fillRect(0, 0, W, W);
    g.globalCompositeOperation = 'source-over'; cut?.({ g, ppu, X, Z, rect });   // holes last: the multiply would fill them in
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = H.renderer.capabilities.getMaxAnisotropy();
    const nm = P.normalMap.clone(); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(size / upt, size / upt); nm.offset.set(((x0 / upt) % 1 + 1) % 1, ((-z0 / upt) % 1 + 1) % 1); nm.needsUpdate = true;
    const mat = paperMaterial({ map: tex, normalMap: nm, normalScale: 0.9 }); mat.alphaTest = 0.5; if (lift) revealMat(mat, U);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x0 + size / 2, lift, z0 + size / 2); mesh.receiveShadow = true; mesh.userData.dynamic = true;
    for (const w of waters) { const b = w.body.box; if (b.x1 < x0 - 1 || b.x0 > x0 + size + 1 || b.z1 < z0 - 1 || b.z0 > z0 + size + 1) continue; w.cutGround(mesh, rect); }
    H.scene.add(mesh); return mesh;
  }
  const dropMesh = (m) => { H.scene.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.normalMap.dispose(); m.material.dispose(); };
  const B = bounds, M2 = size * 2, inB = (ix, iz) => (ix + 1) * size > B.x0 - M2 && ix * size < B.x1 + M2 && (iz + 1) * size > B.z0 - M2 && iz * size < B.z1 + M2;   // two chunks past the edge
  const want = (x, z, r) => { const out = []; for (let ix = Math.floor((x - r) / size); ix <= Math.floor((x + r) / size); ix++) for (let iz = Math.floor((z - r) / size); iz <= Math.floor((z + r) / size); iz++) {
    if (!inB(ix, iz)) continue; const cx = (ix + 0.5) * size, cz = (iz + 0.5) * size, d = Math.hypot(cx - x, cz - z); if (d < r + size * 0.7) out.push([d, ix, iz]); } return out.sort((a, b) => a[0] - b[0]); };
  let reveal = null;
  return {
    tiles,
    /** every frame: builds at most `budget` missing sheets near (x, z), nearest first; drops far ones */
    update(x, z, budget = 1, viewRadius = radius) {
      for (const [, ix, iz] of want(x, z, Math.max(radius, viewRadius))) {
        const k = `${ix},${iz}`;
        if (tiles.has(k)) continue;
        if (budget-- <= 0) break;
        if (reveal) reveal.old.set(k, build(ix, iz, 0, reveal.print));
        tiles.set(k, build(ix, iz, reveal ? .004 : 0));
      }
      for (const [k, m] of tiles) { const [ix, iz] = k.split(',').map(Number); if (Math.hypot((ix + 0.5) * size - x, (iz + 0.5) * size - z) > Math.max(keep, viewRadius) + size) {
        dropMesh(m); tiles.delete(k);
        if (reveal?.old.has(k)) { dropMesh(reveal.old.get(k)); reveal.old.delete(k); }
      } }
    },
    /** print every built sheet again in place (a new palette: the season) */
    reprint() { for (const k of [...tiles.keys()]) { const [ix, iz] = k.split(',').map(Number), old = tiles.get(k); tiles.set(k, build(ix, iz, reveal ? .004 : 0)); dropMesh(old); } },
    /** print every built sheet again (the new unlock state) and spread its colour from (ox, oz); revealR(t) gives the edge */
    relight(ox, oz, print = draw) {
      if (reveal) this.setReveal(0, true);
      U = newU(); U.uC.value.set(ox, oz); U.uR.value = 0;
      reveal = { old: new Map(tiles), print };
      for (const k of [...tiles.keys()]) { const [ix, iz] = k.split(',').map(Number); tiles.set(k, build(ix, iz, 0.004)); } },
    /** drive the reveal: r = radius now; done = drop the old sheets */
    setReveal(r, done = false) {
      if (!reveal) return;
      U.uR.value = done ? 1e5 : r;
      if (done) {
        for (const m of reveal.old.values()) dropMesh(m);
        for (const m of tiles.values()) m.position.y = 0;
        reveal = null;
      }
    },
  };
}
