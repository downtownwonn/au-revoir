// AU REVOIR - WORLD RULES: who may overlap what, for every map (see garden/RULES.md).
// One table (KIND_RULES) says what each KIND of map piece is; the shapes are MEASURED from the built meshes, so a new map
// only registers its pieces (wrapKit) and every rule applies:
//   ground 'solid'  the dog walks round it (bush, bench, fence, stone, lantern, cottage, mailbox, birdhouse, tree trunk)
//   ground 'soft'   the dog pushes through; the plants part to both sides and stand up again ~2 s later (flowers, reeds)
//   ground 'posts'  only its feet are solid (an arch: walk through the opening)
//   ground 'deck'   walkable on top: the dog follows the deck's measured height; its edges (rails) are solid (bridge)
//   water           not walkable (setWater): crossed only on a deck
//   air             flying creatures are kept outside it (tree crown, bush, cottage)
//   cover           rain / snow do not fall below it (tree crown while in leaf, cottage roof)
import * as THREE from 'three';

export const KIND_RULES = {
  bush: { ground: 'solid', shape: 'circle', air: 'ellipsoid' },
  tree: { ground: 'trunk', air: 'crown', cover: 'crown' },
  cottage: { ground: 'solid', shape: 'box', air: 'box', cover: 'box' },
  fence: { ground: 'solid', shape: 'box' },
  bench: { ground: 'solid', shape: 'box' },
  lantern: { ground: 'solid', shape: 'circle' },
  mailbox: { ground: 'solid', shape: 'circle' },
  birdhouse: { ground: 'solid', shape: 'circle' },
  stone: { ground: 'solid', shape: 'circle' },
  roseArch: { ground: 'posts' },
  stoneBridge: { ground: 'deck', rail: 0.4 },
  flowers: { ground: 'soft' },
  reeds: { ground: 'soft' },
};
export const KINDS = Object.keys(KIND_RULES);

/** the dog's body for the rules: a capsule along its heading (from its measured size) */
export const dogBody = (length, width) => ({ half: length * 0.36, r: width * 0.42 });

export function createWorldRules({ cell = 4, heightAt = () => 0 } = {}) {
  const objects = [];   // { kind, obj, rule }
  const solids = [], airs = [], covers = [], decks = [];
  let waterSd = null;   // (x, z) -> signed distance to water (negative = in the water)
  const grid = new Map(), key = (i, j) => i * 100003 + j;
  const addToGrid = (item, x0, z0, x1, z1) => { for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(item); } };
  const near = (x, z, r) => { const out = new Set(); for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const it of grid.get(key(i, j)) || []) out.add(it); return out; };

  // ---- shapes measured from the meshes ------------------------------------------------------------------------------
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), M = new THREE.Matrix4();
  // bounds of an object's meshes in the object's own frame (x / z extents before its yaw and position)
  function localBounds(obj, filter = null) {
    const b = new THREE.Box3(); obj.updateMatrixWorld(true); inv.copy(obj.matrixWorld).invert();
    obj.traverse((m) => { if (!m.isMesh || (filter && !filter(m))) return; m.geometry.computeBoundingBox(); const g = m.geometry.boundingBox; M.multiplyMatrices(inv, m.matrixWorld);
      for (let k = 0; k < 8; k++) { v.set(k & 1 ? g.max.x : g.min.x, k & 2 ? g.max.y : g.min.y, k & 4 ? g.max.z : g.min.z).applyMatrix4(M); b.expandByPoint(v); } });
    return b;
  }
  const worldBox = (meshes) => { const b = new THREE.Box3(); for (const m of meshes) b.expandByObject(m); return b; };
  function footprintOf(obj, rule) {
    const b = localBounds(obj), s = obj.scale.x, yaw = obj.rotation.y, c = new THREE.Vector3((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2).multiplyScalar(s).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(obj.position);
    const hx = (b.max.x - b.min.x) / 2 * s, hz = (b.max.z - b.min.z) / 2 * s;
    if (rule.shape === 'box') return { type: 'box', x: c.x, z: c.z, hx, hz, yaw, top: obj.position.y + b.max.y * s };
    return { type: 'circle', x: c.x, z: c.z, r: Math.min(hx, hz) * (rule.ground === 'solid' && obj.userData.kind === 'bush' ? 0.85 : 0.9), top: obj.position.y + b.max.y * s };
  }

  function build() {
    solids.length = airs.length = covers.length = decks.length = 0; grid.clear(); nav = null;
    for (const o of objects) {
      const { obj, rule, kind } = o; obj.userData.kind = kind; obj.updateMatrixWorld(true);
      if (rule.ground === 'solid') { const f = footprintOf(obj, rule); f.kind = kind; solids.push(f); }
      if (rule.ground === 'trunk') {   // the trunk: the thickest cylinder
        const trunk = obj.children.filter((m) => m.isMesh && m.geometry.type === 'CylinderGeometry').sort((a, b) => b.geometry.parameters.radiusBottom - a.geometry.parameters.radiusBottom)[0];
        if (trunk) { const p = new THREE.Vector3(); trunk.getWorldPosition(p); solids.push({ type: 'circle', kind, x: p.x, z: p.z, r: trunk.geometry.parameters.radiusBottom * obj.scale.x * 1.1, top: p.y * 2 }); }
      }
      if (rule.ground === 'posts') {   // two feet at the ends of the arch's width
        const b = localBounds(obj), s = obj.scale.x, yaw = obj.rotation.y, up = new THREE.Vector3(0, 1, 0);
        for (const lx of [b.min.x + 0.15, b.max.x - 0.15]) { const p = new THREE.Vector3(lx * s, 0, (b.min.z + b.max.z) / 2 * s).applyAxisAngle(up, yaw).add(obj.position); solids.push({ type: 'circle', kind, x: p.x, z: p.z, r: 0.28 * s, top: 3 }); }
      }
      if (rule.air === 'crown' || rule.cover === 'crown') {
        const crown = obj.children.filter((m) => m.isMesh && m.geometry.type !== 'CylinderGeometry'), b = worldBox(crown), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
        const vol = { type: 'sphere', kind, x: c.x, y: c.y, z: c.z, r: (sz.x + sz.y + sz.z) / 6 * 0.92, probe: crown[0] };   // probe: hidden crown (winter) = no cover
        if (rule.air) airs.push(vol); if (rule.cover) covers.push(vol);
      }
      if (rule.ground === 'deck') {   // a bridge: walk on top, rails along both long edges
        const b = localBounds(obj), s = obj.scale.x, yaw = obj.rotation.y, up = new THREE.Vector3(0, 1, 0);
        const alongX = (b.max.x - b.min.x) >= (b.max.z - b.min.z), half = (alongX ? b.max.x - b.min.x : b.max.z - b.min.z) / 2 * s, wide = (alongX ? b.max.z - b.min.z : b.max.x - b.min.x) / 2 * s;
        const c = new THREE.Vector3((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2).multiplyScalar(s).applyAxisAngle(up, yaw).add(obj.position);
        const dyaw = yaw + (alongX ? Math.PI / 2 : 0);   // the span direction as a heading (sin, cos)
        const dx = Math.sin(dyaw), dz = Math.cos(dyaw), inner = wide - rule.rail;
        // the deck's height along its centre line, measured by rays straight down onto the bridge's own meshes
        const ray = new THREE.Raycaster(), heights = [], N = 48;
        for (let k = 0; k <= N; k++) { const u = -half + 2 * half * k / N; ray.set(new THREE.Vector3(c.x + dx * u, 60, c.z + dz * u), new THREE.Vector3(0, -1, 0));
          const hit = ray.intersectObject(obj, true)[0]; heights.push(hit ? hit.point.y : heightAt(c.x + dx * u, c.z + dz * u)); }
        decks.push({ kind, x: c.x, z: c.z, dx, dz, half, inner, heights });
        for (const side of [-1, 1]) {   // the rails: thin boxes along the long edges (yaw of the box = across the span)
          const off = (inner + rule.rail / 2) * side; solids.push({ type: 'box', kind: kind + '-rail', x: c.x + dz * off, z: c.z - dx * off, hx: rule.rail / 2, hz: half, yaw: dyaw, top: 3 });
        }
      }
      if (rule.air === 'ellipsoid') { const b = worldBox([obj]), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()); airs.push({ type: 'ellipsoid', kind, x: c.x, y: c.y, z: c.z, rx: sz.x / 2, ry: sz.y / 2, rz: sz.z / 2 }); }
      if (rule.air === 'box' || rule.cover === 'box') { const f = footprintOf(obj, { shape: 'box' }), vol = { ...f, type: 'obb', kind, y0: obj.position.y, y1: f.top };
        if (rule.air) airs.push(vol); if (rule.cover) covers.push(vol); }
    }
    for (const f of solids) { const R = f.type === 'box' ? Math.hypot(f.hx, f.hz) : f.r; addToGrid(f, f.x - R, f.z - R, f.x + R, f.z + R); }
    for (const a of airs) { const R = a.type === 'sphere' ? a.r : a.type === 'ellipsoid' ? Math.max(a.rx, a.rz) : Math.hypot(a.hx, a.hz); addToGrid(a, a.x - R, a.z - R, a.x + R, a.z + R); }
    for (const c of covers) { const R = c.type === 'sphere' ? c.r : Math.hypot(c.hx, c.hz); addToGrid(c, c.x - R, c.z - R, c.x + R, c.z + R); }
    return api.stats();
  }

  // ---- ground: signed distance from a point to a footprint (negative = inside) ----------------------------------------
  const sdGround = (f, x, z) => {
    if (f.type === 'circle') return Math.hypot(x - f.x, z - f.z) - f.r;
    const dx = x - f.x, dz = z - f.z, c = Math.cos(-f.yaw), s = Math.sin(-f.yaw), lx = Math.abs(dx * c + dz * s) - f.hx, lz = Math.abs(-dx * s + dz * c) - f.hz;
    return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
  };
  const solidsNear = (x, z, r) => [...near(x, z, r)].filter((it) => solids.includes(it));
  /** the deck under (x, z), its walkable band only: { deck, u (along), w (across) } or null */
  const deckAt = (x, z, band = 0) => { for (const d of decks) { const rx = x - d.x, rz = z - d.z, u = rx * d.dx + rz * d.dz, w = rx * d.dz - rz * d.dx;
    if (Math.abs(u) <= d.half && Math.abs(w) <= d.inner + band) return { deck: d, u, w }; } return null; };
  /** the height the dog stands at: the deck's top where there is a deck, else the ground */
  function groundY(x, z) {
    const h = heightAt(x, z), on = deckAt(x, z, 0.3); if (!on) return h;
    const { deck: d, u } = on, f = (u + d.half) / (2 * d.half) * (d.heights.length - 1), i = Math.max(0, Math.min(d.heights.length - 2, Math.floor(f)));
    return Math.max(h, d.heights[i] + (d.heights[i + 1] - d.heights[i]) * (f - i));
  }
  // water: a signed distance; on a deck the water does not count (you cross on the bridge)
  const waterAt = (x, z) => (waterSd && !deckAt(x, z) ? waterSd(x, z) : Infinity);
  /** smallest clearance between a capsule (centre, yaw, half length, radius) and any solid footprint */
  function capsuleClear(x, z, yaw, half, r) {
    let best = Infinity; const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let k = -1; k <= 1; k += 0.5) { const px = x + fx * half * k, pz = z + fz * half * k;
      for (const f of solidsNear(x, z, half + r + 2)) best = Math.min(best, sdGround(f, px, pz) - r);
      best = Math.min(best, waterAt(px, pz) - r * 0.6); }   // the body may stand a little over the bank, not in the water
    return best;
  }
  /** the dog's heading: the wanted direction if the way ahead is clear, else the nearest clear one (keeps its side) */
  let lastSide = 1;
  function steerDog(x, z, wantYaw, body, look = 2.6) {
    const clearAlong = (yaw) => { const fx = Math.sin(yaw), fz = Math.cos(yaw); for (let s = 0.4; s <= look; s += 0.4) if (capsuleClear(x + fx * s, z + fz * s, yaw, body.half, body.r) < 0.12) return false; return true; };
    if (clearAlong(wantYaw)) return wantYaw;
    for (let k = 1; k <= 9; k++) for (const side of [lastSide, -lastSide]) { const y = wantYaw + side * k * 0.26; if (clearAlong(y)) { lastSide = side; return y; } }
    return wantYaw;
  }
  /** push a capsule out of any solid it went into (a hard limit after moving) */
  function pushOut(pos, yaw, body) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let it = 0; it < 3; it++) { let moved = false;
      for (const f of solidsNear(pos.x, pos.z, body.half + body.r + 2)) for (let k = -1; k <= 1; k += 0.5) {
        const px = pos.x + fx * body.half * k, pz = pos.z + fz * body.half * k, d = sdGround(f, px, pz) - body.r;
        if (d < 0) { const e = 0.01, gx = (sdGround(f, px + e, pz) - sdGround(f, px - e, pz)) / (2 * e), gz = (sdGround(f, px, pz + e) - sdGround(f, px, pz - e)) / (2 * e), gl = Math.hypot(gx, gz) || 1;
          pos.x -= gx / gl * d; pos.z -= gz / gl * d; moved = true; } }
      for (let k = -1; k <= 1; k += 0.5) { const px = pos.x + fx * body.half * k, pz = pos.z + fz * body.half * k, d = waterAt(px, pz) - body.r * 0.6;
        if (d < 0 && d > -50) { const e = 0.02, gx = (waterAt(px + e, pz) - waterAt(px - e, pz)) / (2 * e), gz = (waterAt(px, pz + e) - waterAt(px, pz - e)) / (2 * e), gl = Math.hypot(gx, gz);
          if (gl > 1e-6 && isFinite(gl)) { pos.x -= gx / gl * d; pos.z -= gz / gl * d; moved = true; } } }
      if (!moved) break; }
    return pos;
  }

  // ---- air: keep a flying point outside the volumes ------------------------------------------------------------------
  const airPush = (p, margin = 0.25) => {
    let pushed = false;
    for (const a of near(p.x, p.z, 1)) {
      if (!airs.includes(a)) continue;
      if (a.type === 'sphere') { const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z, d = Math.hypot(dx, dy, dz), R = a.r + margin; if (d < R && d > 1e-6) { const k = R / d; p.set(a.x + dx * k, a.y + dy * k, a.z + dz * k); pushed = true; } }
      else if (a.type === 'ellipsoid') { const ux = (p.x - a.x) / (a.rx + margin), uy = (p.y - a.y) / (a.ry + margin), uz = (p.z - a.z) / (a.rz + margin), d = Math.hypot(ux, uy, uz);
        if (d < 1 && d > 1e-6) { p.set(a.x + ux / d * (a.rx + margin), a.y + uy / d * (a.ry + margin), a.z + uz / d * (a.rz + margin)); pushed = true; } }
      else if (a.type === 'obb' && p.y < a.y1 + margin && sdGround(a, p.x, p.z) < margin) { p.y = a.y1 + margin; pushed = true; }   // over the roof
    }
    return pushed;
  };
  /** true when the point is inside a volume (checks) */
  const inAir = (p) => { for (const a of near(p.x, p.z, 1)) { if (!airs.includes(a)) continue;
    if (a.type === 'sphere' && Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < a.r) return a;
    if (a.type === 'ellipsoid' && Math.hypot((p.x - a.x) / a.rx, (p.y - a.y) / a.ry, (p.z - a.z) / a.rz) < 1) return a;
    if (a.type === 'obb' && p.y < a.y1 && sdGround(a, p.x, p.z) < 0) return a; } return null; };

  // ---- cover: the height under which rain / snow do not fall at (x, z), or -Infinity ---------------------------------
  function coverAt(x, z) {
    let top = -Infinity;
    for (const c of near(x, z, 0)) { if (!covers.includes(c)) continue;
      if (c.type === 'sphere') { if (c.probe && !c.probe.visible) continue; const d = Math.hypot(x - c.x, z - c.z); if (d < c.r) top = Math.max(top, c.y + Math.sqrt(c.r * c.r - d * d) * 0.85); }
      else if (sdGround(c, x, z) < 0) top = Math.max(top, c.y1); }
    return top;
  }

  // ---- paths: a walk grid (0.5 cells) over the garden; a cell is free when a body circle there clears every solid and the
  // water; A* (8 neighbours), then straightened by line of sight -------------------------------------------------------
  let nav = null;
  const NAV = { cell: 0.5, x0: -30, x1: 30, z0: -24, z1: 22 };
  function buildNav(r) {
    const nx = Math.round((NAV.x1 - NAV.x0) / NAV.cell), nz = Math.round((NAV.z1 - NAV.z0) / NAV.cell), free = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = NAV.x0 + (i + 0.5) * NAV.cell, z = NAV.z0 + (j + 0.5) * NAV.cell; let d = waterAt(x, z) - r * 0.6;
      for (const f of solidsNear(x, z, r + 1)) d = Math.min(d, sdGround(f, x, z) - r); free[j * nx + i] = d > 0 ? 1 : 0; }
    nav = { nx, nz, free, r };
  }
  const cellOf = (x, z) => [Math.floor((x - NAV.x0) / NAV.cell), Math.floor((z - NAV.z0) / NAV.cell)];
  const centre = (i, j) => [NAV.x0 + (i + 0.5) * NAV.cell, NAV.z0 + (j + 0.5) * NAV.cell];
  const isFree = (i, j) => i >= 0 && j >= 0 && i < nav.nx && j < nav.nz && nav.free[j * nav.nx + i] === 1;
  const nearestFree = (i, j) => { if (isFree(i, j)) return [i, j]; for (let rr = 1; rr < 30; rr++) for (let a = -rr; a <= rr; a++) for (const [p, q] of [[i + a, j - rr], [i + a, j + rr], [i - rr, j + a], [i + rr, j + a]]) if (isFree(p, q)) return [p, q]; return null; };
  const lineFree = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (NAV.cell * 0.5)); for (let k = 1; k < n; k++) { const [i, j] = cellOf(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!isFree(i, j)) return false; } return true; };
  /** a walkable path from (ax, az) to (bx, bz) for a body of radius r: [[x, z], ...] (the goal moved to the nearest free spot), or null */
  function findPath(ax, az, bx, bz, r) {
    if (!nav || Math.abs(nav.r - r) > 1e-6) buildNav(r);
    const s = nearestFree(...cellOf(ax, az)), g = nearestFree(...cellOf(bx, bz)); if (!s || !g) return null;
    const N = nav.nx * nav.nz, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), open = [], idx = (i, j) => j * nav.nx + i;
    const h = (i, j) => { const dx = Math.abs(i - g[0]), dz = Math.abs(j - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gs[idx(...s)] = 0; open.push([h(...s), s[0], s[1]]); const closed = new Uint8Array(N); let found = false;
    while (open.length) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, i, j] = open.splice(bi, 1)[0], id = idx(i, j); if (closed[id]) continue; closed[id] = 1;
      if (i === g[0] && j === g[1]) { found = true; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; const p = i + di, q = j + dj; if (!isFree(p, q) || (di && dj && (!isFree(i + di, j) || !isFree(i, j + dj)))) continue;
        const nid = idx(p, q), ng = gs[id] + (di && dj ? 1.414 : 1); if (ng < gs[nid]) { gs[nid] = ng; from[nid] = id; open.push([ng + h(p, q), p, q]); } }
    }
    if (!found) return null;
    const cells = []; for (let id = idx(...g); id !== -1; id = from[id]) cells.push([id % nav.nx, Math.floor(id / nav.nx)]); cells.reverse();
    const pts = cells.map(([i, j]) => centre(i, j)); pts[0] = [ax, az];
    if (isFree(...cellOf(bx, bz))) pts[pts.length - 1] = [bx, bz];
    const out = [pts[0]]; let k = 0;   // straighten: jump to the farthest point still in plain sight
    while (k < pts.length - 1) { let m = pts.length - 1; while (m > k + 1 && !lineFree(pts[k][0], pts[k][1], pts[m][0], pts[m][1])) m--; out.push(pts[m]); k = m; }
    return out;
  }

  const api = {
    objects, solids, airs, covers,
    register(kind, obj) { const rule = KIND_RULES[kind]; if (obj && rule) objects.push({ kind, obj, rule }); return obj; },
    /** wrap a piece kit so each piece it builds is registered under its kind (call before the map is built) */
    wrapKit(kit, kinds = KINDS) { for (const k of kinds) { const f = kit[k]; if (typeof f !== 'function') continue; kit[k] = (...a) => api.register(k, f(...a)); } return kit; },
    build, sdGround, capsuleClear, steerDog, pushOut, airPush, inAir, coverAt, groundY, deckAt, findPath, decks,
    /** water as a signed distance (x, z) -> metres outside (negative = inside); crossed only on decks */
    setWater(fn) { waterSd = fn; nav = null; },
    isWater: (x, z) => waterAt(x, z) < 0,
    stats: () => ({ objects: objects.length, solids: solids.length, air: airs.length, covers: covers.length, decks: decks.length, water: !!waterSd }),
  };
  return api;
}
