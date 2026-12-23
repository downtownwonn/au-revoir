// AU REVOIR - path finding over the whole world (the world rules' own findPath covers the garden's box only).
// A walk grid (1 unit cells): a cell is free when the dog's body circle there clears every solid and the water (the world
// rules' capsuleClear: water counts as land on a bridge deck) and its zone is open. Bridge decks are narrower than a
// cell, so their centre lines are stamped free. A* (8 directions) then string-pulled by line of sight, so the dog walks
// over the bridge first and only then on to the goal.
export function createNav(RULES, { bounds, cell = 1, r, blocked = () => false, decks = [], chains = [] }) {
  let G = null;
  const ix = (x) => Math.floor((x - bounds.x0) / cell), iz = (z) => Math.floor((z - bounds.z0) / cell);
  const cx = (i) => bounds.x0 + (i + 0.5) * cell, cz = (j) => bounds.z0 + (j + 0.5) * cell;
  function* buildSteps(changed = null) {
    const nx = Math.ceil((bounds.x1 - bounds.x0) / cell), nz = Math.ceil((bounds.z1 - bounds.z0) / cell);
    const incremental = G && changed;
    const free = incremental ? G.free.slice() : new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = cx(i), z = cz(j);
      if ((i & 15) === 15) yield;
      if (!incremental || changed(x, z)) {
        free[j * nx + i] = !blocked(x, z) && RULES.capsuleClear(x, z, 0, 0, r * 1.15) > 0 ? 1 : 0;
      }
    }
    for (const [x, z, yaw, span] of decks) for (let s = -span * 0.62; s <= span * 0.62; s += cell * 0.4) {   // the deck's centre line (and its ends onto the banks)
      for (const w of [-0.5, 0, 0.5]) { const px = x + Math.sin(yaw) * s + Math.cos(yaw) * w, pz = z + Math.cos(yaw) * s - Math.sin(yaw) * w; if (blocked(px, pz)) continue; const i = ix(px), j = iz(pz); if (i >= 0 && j >= 0 && i < nx && j < nz) free[j * nx + i] = 1; } }   // a band, so slanted decks stay joined
    G = { nx, nz, free };
  }
  function build() { for (const step of buildSteps()) {} }
  const ok = (i, j) => i >= 0 && j >= 0 && i < G.nx && j < G.nz && G.free[j * G.nx + i] === 1;
  const sight = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / (cell * 0.4)); for (let k = 1; k < n; k++) { const t = k / n; if (!ok(ix(a[0] + (b[0] - a[0]) * t), iz(a[1] + (b[1] - a[1]) * t))) return false; } return true; };
  const nearestFree = (i, j, R = 14) => { if (ok(i, j)) return [i, j]; for (let r2 = 1; r2 <= R; r2++) { let best = null, bd = Infinity;
    for (let dj = -r2; dj <= r2; dj++) for (let di = -r2; di <= r2; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r2 || !ok(i + di, j + dj)) continue; const d = di * di + dj * dj; if (d < bd) { bd = d; best = [i + di, j + dj]; } }
    if (best) return best; } return null; };
  /** [[x, z], ...] from (ax, az) to the free spot nearest (bx, bz), or null */
  function find(ax, az, bx, bz) {
    if (!G) build();
    const s = nearestFree(ix(ax), iz(az), 4) ?? nearestFree(ix(ax), iz(az), 16), e = nearestFree(ix(bx), iz(bz)); if (!s || !e) return null;
    const N = G.nx * G.nz, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const key = (i, j) => j * G.nx + i, h = (i, j) => { const dx = Math.abs(i - e[0]), dz = Math.abs(j - e[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const heap = [], push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r2 = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const k0 = key(...s), k1 = key(...e); gs[k0] = 0; push(k0, h(...s));
    while (heap.length) { const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === k1) break;
      const i = k % G.nx, j = (k / G.nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!ok(ni, nj) || (di && dj && (!ok(i + di, j) || !ok(i, j + dj)))) continue;
        const nk = key(ni, nj), g = gs[k] + (di && dj ? 1.414 : 1); if (g < gs[nk]) { gs[nk] = g; from[nk] = k; push(nk, g + h(ni, nj)); } } }
    if (from[k1] < 0 && k1 !== k0) return null;
    const cells = []; for (let k = k1; k >= 0; k = from[k]) { cells.push([cx(k % G.nx), cz((k / G.nx) | 0)]); if (k === k0) break; }
    cells.reverse(); cells[0] = [ax, az]; if (e[0] === ix(bx) && e[1] === iz(bz)) cells[cells.length - 1] = [bx, bz];
    const out = [cells[0]]; let a = 0;   // string pulling
    while (a < cells.length - 1) { let b = cells.length - 1; while (b > a + 1 && !sight(cells[a], cells[b])) b--; out.push(cells[b]); a = b; }
    // a bridge is walked end to end: a leg that crosses a deck goes to the deck's near end first, along the deck, out of
    // its far end, and only then on (else the dog cuts across from mid-deck and runs into the rail)
    // (a boardwalk of many decks is walked along its band, not end to end)
    const crossing = (a, b) => { for (const [x, z, yaw, span, chain] of decks) { if (chain) continue; const ux = Math.sin(yaw), uz = Math.cos(yaw), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3);
      for (let k = 0; k <= n; k++) { const t = k / n, px = a[0] + (b[0] - a[0]) * t - x, pz = a[1] + (b[1] - a[1]) * t - z; if (Math.abs(px * ux + pz * uz) < span * 0.5 && Math.abs(px * uz - pz * ux) < 1.6) return [x, z, ux, uz, span]; } } return null; };
    const res = [out[0]];
    for (let i = 1; i < out.length; i++) { const a2 = res[res.length - 1], b2 = out[i], d = crossing(a2, b2);
      if (d) { const [x, z, ux, uz, span] = d, h = span * 0.5 + 1.3, e1 = [x + ux * h, z + uz * h], e2 = [x - ux * h, z - uz * h], near = Math.hypot(e1[0] - a2[0], e1[1] - a2[1]) < Math.hypot(e2[0] - a2[0], e2[1] - a2[1]);
        const ax = a2[0] - x, az = a2[1] - z, onDeck = Math.abs(ax * ux + az * uz) < span * 0.5 + 0.5 && Math.abs(ax * uz - az * ux) < 1.6;
        if (onDeck) { const toB = Math.hypot(e1[0] - b2[0], e1[1] - b2[1]) < Math.hypot(e2[0] - b2[0], e2[1] - b2[1]) ? e1 : e2; res.push(toB); }   // already on it: out by the end facing the goal
        else { const [p1, p2] = near ? [e1, e2] : [e2, e1]; if (Math.hypot(p1[0] - a2[0], p1[1] - a2[1]) > 0.6) res.push(p1); res.push(p2); } }
      res.push(b2); }
    // a boardwalk (a chain of decks) is walked node by node through its bends
    const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); };
    const near = (ch, p) => { let bi = 0, bd = Infinity; ch.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const fin = [res[0]];
    let along = null;   // the chain just walked: points still on it are skipped
    for (let i = 1; i < res.length; i++) { const a2 = fin[fin.length - 1], b2 = res[i];
      if (along && i < res.length - 1 && along.some((q, k) => k < along.length - 1 && segD(b2, q, along[k + 1]) < 1.6)) continue; along = null;
      for (const ch of chains) { let touch = false; const n = Math.ceil(Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) / 0.5);
        for (let k = 0; k <= n && !touch; k++) { const p = [a2[0] + (b2[0] - a2[0]) * k / n, a2[1] + (b2[1] - a2[1]) * k / n]; for (let q = 0; q < ch.length - 1 && !touch; q++) touch = segD(p, ch[q], ch[q + 1]) < 1.3; }
        if (!touch) continue; const onCh = (p) => { for (let q = 0; q < ch.length - 1; q++) if (segD(p, ch[q], ch[q + 1]) < 1.5) return true; return false; };
        const endOf = (p) => (Math.hypot(ch[0][0] - p[0], ch[0][1] - p[1]) < Math.hypot(ch[ch.length - 1][0] - p[0], ch[ch.length - 1][1] - p[1]) ? 0 : ch.length - 1);
        const segOf = (p) => { let bq = 0, bd = Infinity; for (let q = 0; q < ch.length - 1; q++) { const d = segD(p, ch[q], ch[q + 1]); if (d < bd) { bd = d; bq = q; } } return bq; };
        const ib = onCh(b2) ? near(ch, b2) : endOf(b2); let ia = endOf(a2);
        if (onCh(a2)) { const q = segOf(a2); ia = ib > q ? q + 1 : q; }   // on it already: on to the next node toward the goal
        if (ia === ib && onCh(a2)) { along = ch; fin.push(ch[ia]); continue; } if (ia === ib) continue; const st = ia < ib ? 1 : -1;
        if (!onCh(a2)) { const o = ch[ia], q = ch[ia + st], l = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1, ent = [o[0] + (o[0] - q[0]) / l * 1.5, o[1] + (o[1] - q[1]) / l * 1.5]; if (Math.hypot(ent[0] - a2[0], ent[1] - a2[1]) > 0.6) fin.push(ent); }   // the entrance first
        along = ch; for (let k = ia; k !== ib + st; k += st) if (Math.hypot(ch[k][0] - fin[fin.length - 1][0], ch[k][1] - fin[fin.length - 1][1]) > 0.4) fin.push(ch[k]); }
      if (i < res.length - 1 && fin.length > 1 && Math.hypot(b2[0] - fin[fin.length - 1][0], b2[1] - fin[fin.length - 1][1]) < 2.5) continue;   // a step beside a node: skip it
      fin.push(b2); }
    return fin;
  }
  return { build, buildSteps, find, get grid() { return G; } };
}
