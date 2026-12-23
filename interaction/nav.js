// Au revoir - interaction: the dog's OWN route planner (world-rules data, read only). Ordinary gaps need room for a body
// `wide` x the dog's width, so it never squeezes between a bench and a lantern; pass-through facilities (world-rules
// ground 'posts' = arch, 'deck' = bridge) and the ground right around them use the dog's real width, so it still walks
// under arches and over bridges. Any map: it only reads rules.objects / solids / decks / sdGround / deckAt.
// external (2026-12-01, app/): a map's own route planner { find(ax, az, bx, bz), roomy?(x, z) } (locked zones, boardwalks,
// bridges end to end); routes then come from it and no grid is built here. Without it nothing changes.
export function createNav(rules, { r, wide = 1.8, waterSd = null, cell = 0.5, margin = 2.5, external = null } = {}) {
  if (external) return { build() {}, zones: [], findPath: (ax, az, bx, bz) => external.find(ax, az, bx, bz), isRoomy: (x, z) => (external.roomy ? external.roomy(x, z) : true) };
  let G = null;
  const passKinds = new Set(), zones = [];
  function build() {
    passKinds.clear(); zones.length = 0;
    for (const { kind, rule } of rules.objects) if (rule.ground === 'posts' || rule.ground === 'deck') { passKinds.add(kind); passKinds.add(kind + '-rail'); }
    // zones round each facility: arch = round its two feet; bridge = along its span, a little past both ends
    const feet = {}; for (const f of rules.solids) if (passKinds.has(f.kind) && !f.kind.endsWith('-rail')) (feet[f.kind] ||= []).push(f);
    for (const list of Object.values(feet)) for (let i = 0; i + 1 < list.length; i += 2) { const a = list[i], b = list[i + 1];
      zones.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, R: Math.hypot(a.x - b.x, a.z - b.z) / 2 + margin }); }
    for (const d of rules.decks) for (let u = -d.half - margin; u <= d.half + margin; u += 1) zones.push({ x: d.x + d.dx * u, z: d.z + d.dz * u, R: d.inner + margin * 0.6 });
    const bound = new Map(rules.solids.map((f) => [f, f.type === 'box' ? Math.hypot(f.hx, f.hz) : f.r]));   // quick reject (world data untouched)
    // the grid: over the solids' extent
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of rules.solids) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
    x0 -= 6; x1 += 6; z0 -= 6; z1 += 6;
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), free = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, inPass = zones.some((q) => Math.hypot(x - q.x, z - q.z) < q.R);
      let d = waterSd && !rules.deckAt(x, z) ? waterSd(x, z) - r * 0.6 : Infinity;
      for (const f of rules.solids) { const B = bound.get(f) + r * wide; if (Math.abs(x - f.x) > B || Math.abs(z - f.z) > B) continue; const rr = inPass || passKinds.has(f.kind) ? r : r * wide; const s = rules.sdGround(f, x, z) - rr; if (s < d) d = s; if (d <= 0) break; }
      free[j * nx + i] = d > 0 ? 1 : 0;
    }
    G = { x0, z0, nx, nz, free };
  }
  const cellOf = (x, z) => [Math.floor((x - G.x0) / cell), Math.floor((z - G.z0) / cell)];
  const centre = (i, j) => [G.x0 + (i + 0.5) * cell, G.z0 + (j + 0.5) * cell];
  const isFree = (i, j) => i >= 0 && j >= 0 && i < G.nx && j < G.nz && G.free[j * G.nx + i] === 1;
  const nearestFree = (i, j) => { if (isFree(i, j)) return [i, j]; for (let rr = 1; rr < 30; rr++) for (let a = -rr; a <= rr; a++) for (const [p, q] of [[i + a, j - rr], [i + a, j + rr], [i - rr, j + a], [i + rr, j + a]]) if (isFree(p, q)) return [p, q]; return null; };
  const lineFree = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.5)); for (let k = 1; k < n; k++) if (!isFree(...cellOf(ax + (bx - ax) * k / n, az + (bz - az) * k / n))) return false; return true; };
  /** [[x, z], ...] from a to b (goal moved to the nearest roomy spot), or null */
  function findPath(ax, az, bx, bz) {
    if (!G) build();
    const s = nearestFree(...cellOf(ax, az)), g = nearestFree(...cellOf(bx, bz)); if (!s || !g) return null;
    const N = G.nx * G.nz, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), open = [], idx = (i, j) => j * G.nx + i;
    const h = (i, j) => { const dx = Math.abs(i - g[0]), dz = Math.abs(j - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    // binary heap of [f, i, j]
    const push = (e) => { open.push(e); let k = open.length - 1; while (k) { const p = (k - 1) >> 1; if (open[p][0] <= e[0]) break; open[k] = open[p]; k = p; } open[k] = e; };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k;
      if (l < open.length && open[l][0] < (m === k ? last[0] : open[m][0])) m = l; if (r < open.length && open[r][0] < (m === k ? last[0] : open[m][0])) m = r; if (m === k) break; open[k] = open[m]; k = m; } open[k] = last; } return top; };
    gs[idx(...s)] = 0; push([h(...s), s[0], s[1]]); let found = false;
    while (open.length) {
      const [, i, j] = pop(), id = idx(i, j); if (closed[id]) continue; closed[id] = 1;
      if (i === g[0] && j === g[1]) { found = true; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; const p = i + di, q = j + dj;
        if (!isFree(p, q) || (di && dj && (!isFree(i + di, j) || !isFree(i, j + dj)))) continue;
        const nid = idx(p, q), ng = gs[id] + (di && dj ? 1.414 : 1); if (ng < gs[nid]) { gs[nid] = ng; from[nid] = id; push([ng + h(p, q), p, q]); } }
    }
    if (!found) return null;
    const cells = []; for (let id = idx(...g); id !== -1; id = from[id]) cells.push([id % G.nx, Math.floor(id / G.nx)]); cells.reverse();
    const pts = cells.map(([i, j]) => centre(i, j)); pts[0] = [ax, az]; if (isFree(...cellOf(bx, bz))) pts[pts.length - 1] = [bx, bz];
    const out = [pts[0]]; let k = 0;
    while (k < pts.length - 1) { let m = pts.length - 1; while (m > k + 1 && !lineFree(pts[k][0], pts[k][1], pts[m][0], pts[m][1])) m--; out.push(pts[m]); k = m; }
    return out;
  }
  return { build, findPath, zones, isRoomy: (x, z) => (G || build(), isFree(...cellOf(x, z))) };
}
