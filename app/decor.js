// AU REVOIR - small props that dress the wider world (2026-11-30), in the garden's paper style. Each builder fills a group
// made by the scene (prop()) with paper pieces; the scene registers solids. H = { THREE, pm, put, C, P2, rnd }.
export function decorKit(H) {
  const { THREE, pm, put, C, P2 } = H, r = H.rnd;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
  const plank = (g, w, h, d, col, x, y, z, ry = 0, rx = 0, rz = 0) => { const m = put(g, pm(box(w, h, d), col), x, y, z, ry); m.rotation.x = rx; m.rotation.z = rz; return m; };
  const arrowGeo = (w, h) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2 - h / 2, -h / 2), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2 - h / 2, h / 2), new THREE.Vector2(-w / 2, h / 2)]);
    return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03); };
  return {
    // a wooden signpost with two or three pastel arrows pointing different ways
    signpost(g, n = 3) { put(g, pm(cyl(0.07, 0.08, 2.3, 7), C.woodDk), 0, 1.15, 0); const cap = put(g, pm(new THREE.ConeGeometry(0.11, 0.14, 7), C.wood), 0, 2.37, 0);
      const cols = [C.butter, C.mint ?? C.sageLt, C.blush, C.lavLt ?? C.lav];
      for (let i = 0; i < n; i++) { const b = new THREE.Group(); b.position.y = 1.95 - i * 0.36; b.rotation.y = i * 2.1 + r() * 0.5; g.add(b); const a = put(b, pm(arrowGeo(1.0, 0.26), cols[i % cols.length]), 0.48, 0, 0); a.rotation.z = (r() - 0.5) * 0.08;
        for (const dx of [0.2, 0.55]) put(b, pm(cyl(0.012, 0.012, 0.01, 5), C.woodDk), dx, 0, 0.04).rotation.x = Math.PI / 2; } return g; },
    // a stone well with a little shingled roof, a crank and a bucket
    well(g) { for (let k = 0; k < 4; k++) { const ring = put(g, pm(cyl(0.95, 1.0, 0.24, 18), k % 2 ? C.stone : P2.shade(C.stone, -0.05)), 0, 0.12 + k * 0.24, 0); ring.rotation.y = k * 0.3; }
      { const rim = put(g, pm(new THREE.TorusGeometry(0.86, 0.11, 6, 20), P2.shade(C.stone, 0.03)), 0, 0.98, 0); rim.rotation.x = Math.PI / 2; }
      put(g, pm(cyl(0.8, 0.8, 0.02, 20), P2.mix('#7fa9d8', '#5f82b4', 0.3)), 0, 0.93, 0); put(g, pm(cyl(0.22, 0.22, 0.021, 12), '#d8e8f6'), 0.25, 0.935, -0.2);
      for (const sx of [-0.85, 0.85]) put(g, pm(box(0.12, 1.6, 0.12), C.woodDk), sx, 1.7, 0);
      for (const sd of [-1, 1]) { const rf = put(g, pm(box(2.1, 0.06, 0.95), C.roseDk), 0, 2.72, sd * 0.38); rf.rotation.x = sd * 0.62; }
      const ax = put(g, pm(cyl(0.05, 0.05, 1.8, 6), C.wood), 0, 2.05, 0); ax.rotation.z = Math.PI / 2; put(g, pm(cyl(0.025, 0.025, 0.6, 4), '#c9b8a6'), 0, 1.75, 0);
      put(g, pm(cyl(0.16, 0.13, 0.24, 9), C.wood), 0, 1.35, 0); const crank = put(g, pm(box(0.05, 0.36, 0.05), C.woodDk), 1.0, 1.9, 0); return g; },
    // a stone bird bath with a little bird on its rim
    birdbath(g) { put(g, pm(cyl(0.3, 0.38, 0.12, 12), C.stone), 0, 0.06, 0); put(g, pm(cyl(0.1, 0.16, 0.8, 10), C.stone), 0, 0.5, 0);
      const bowl = put(g, pm(new THREE.SphereGeometry(0.55, 16, 6, 0, 6.29, Math.PI / 2, Math.PI / 2), C.stone, { side: THREE.DoubleSide }), 0, 1.05, 0); bowl.scale.y = 0.45;
      put(g, pm(cyl(0.5, 0.5, 0.02, 16), P2.mix('#bcd6ee', C.ivory, 0.3)), 0, 0.99, 0);
      const bd = new THREE.Group(); bd.position.set(0.48, 1.05, 0); bd.rotation.y = -0.6; g.add(bd); const bb = put(bd, pm(new THREE.SphereGeometry(0.1, 8, 6), C.blush), 0, 0.1, 0); bb.scale.set(1, 0.9, 1.3);
      put(bd, pm(new THREE.SphereGeometry(0.065, 8, 6), C.blush), 0, 0.2, 0.09); put(bd, pm(new THREE.ConeGeometry(0.025, 0.07, 5), C.butter), 0, 0.2, 0.17).rotation.x = Math.PI / 2; return g; },
    // a wooden planter box
    planter(g, w = 1.6) { for (const [x, z, ww, dd] of [[0, -0.32, w, 0.06], [0, 0.32, w, 0.06], [-w / 2, 0, 0.06, 0.7], [w / 2, 0, 0.06, 0.7]]) plank(g, ww, 0.42, dd, C.wood, x, 0.21, z);
      put(g, pm(box(w - 0.08, 0.04, 0.6), P2.mix(C.woodDk, '#7d6a5c', 0.4)), 0, 0.38, 0); return g; },
    // three beehives: stacked pastel boxes on a stand, a little roof, the entrance slot
    beehives(g) { const cols = [C.butter, C.blush, C.mint ?? C.sageLt];
      for (let i = 0; i < 3; i++) { const x = (i - 1) * 1.15, h = new THREE.Group(); h.position.set(x, 0, (r() - 0.5) * 0.3); h.rotation.y = (r() - 0.5) * 0.2; g.add(h);
        plank(h, 0.8, 0.28, 0.8, C.woodDk, 0, 0.14, 0); for (let k = 0; k < 2; k++) plank(h, 0.72, 0.36, 0.72, P2.shade(cols[i], k ? -0.04 : 0), 0, 0.46 + k * 0.37, 0);
        plank(h, 0.86, 0.06, 0.86, C.ivory, 0, 1.03, 0); const rf = put(h, pm(new THREE.ConeGeometry(0.62, 0.3, 4), C.roseDk), 0, 1.2, 0); rf.rotation.y = Math.PI / 4;
        plank(h, 0.3, 0.04, 0.02, '#5d5566', 0, 0.33, 0.37); } return g; },
    // a wild bees' nest hanging from a branch: a teardrop of stacked paper rings, a dark entrance, a twig
    hive(g) { const prof = [0.05, 0.16, 0.24, 0.29, 0.31, 0.3, 0.27, 0.22, 0.15, 0.07]; put(g, pm(cyl(0.025, 0.03, 0.9, 5), C.woodDk), 0, 0.45, 0);
      prof.forEach((rr, k) => put(g, pm(cyl(rr, prof[k + 1] ?? 0.02, 0.09, 12), k % 2 ? P2.mix('#e9c97a', C.butter, 0.3) : P2.mix('#d9b366', C.butter, 0.25)), 0, -k * 0.085, 0, k * 0.4));
      const hole = put(g, pm(cyl(0.06, 0.06, 0.02, 10), '#5d5566'), 0, -0.55, 0.27); hole.rotation.x = Math.PI / 2 - 0.3; return g; },
    // a wooden wheelbarrow tipped on its legs, heaped with flowers (the scene adds the flowers)
    wheelbarrow(g) { const tray = new THREE.Group(); tray.position.y = 0.55; tray.rotation.x = -0.12; g.add(tray);
      plank(tray, 0.9, 0.06, 1.2, C.wood, 0, 0, 0); for (const sd of [-1, 1]) { plank(tray, 0.06, 0.4, 1.2, C.wood, sd * 0.47, 0.2, 0, 0, 0, sd * -0.25); plank(tray, 0.06, 0.06, 1.0, C.woodDk, sd * 0.32, -0.05, -1.0); }
      plank(tray, 0.95, 0.4, 0.06, C.wood, 0, 0.2, 0.6, 0, -0.3); plank(tray, 0.9, 0.4, 0.06, C.wood, 0, 0.2, -0.6, 0, 0.3);
      const wh = put(g, pm(cyl(0.3, 0.3, 0.1, 14), C.woodDk), 0, 0.3, 0.75); wh.rotation.z = Math.PI / 2; for (const sd of [-1, 1]) put(g, pm(box(0.06, 0.5, 0.06), C.woodDk), sd * 0.32, 0.25, -0.35);
      for (let k = 0; k < 8; k++) { const b = put(tray, pm(new THREE.SphereGeometry(0.17, 8, 6), [C.blush, C.butter, C.lav, C.ivory][k % 4]), (r() - 0.5) * 0.6, 0.35 + r() * 0.12, (r() - 0.5) * 0.9); b.scale.y = 0.7; }
      for (let k = 0; k < 6; k++) put(tray, pm(new THREE.SphereGeometry(0.2, 7, 5), C.sage), (r() - 0.5) * 0.6, 0.25, (r() - 0.5) * 0.9).scale.y = 0.6; return g; },
    // an A-frame wooden swing; returns the seat group (the scene sways it)
    swing(g) { for (const sx of [-1.1, 1.1]) for (const sz of [-1, 1]) { const l = put(g, pm(box(0.12, 2.9, 0.12), C.wood), sx + sx * 0.0, 1.35, sz * 0.5); l.rotation.x = -sz * 0.33; }
      const top = put(g, pm(cyl(0.08, 0.08, 2.5, 8), C.woodDk), 0, 2.72, 0); top.rotation.z = Math.PI / 2;
      const seat = new THREE.Group(); seat.position.y = 2.68; g.add(seat); for (const sx of [-0.38, 0.38]) put(seat, pm(cyl(0.018, 0.018, 1.95, 4), '#d9c8b4'), sx, -0.98, 0);
      plank(seat, 0.95, 0.07, 0.38, C.blush, 0, -1.96, 0); return seat; },
    // a picnic table with benches either side
    picnicTable(g) { plank(g, 2.2, 0.08, 0.9, C.wood, 0, 0.78, 0); for (const sd of [-1, 1]) { plank(g, 2.2, 0.06, 0.34, C.wood, 0, 0.45, sd * 0.82);
        for (const sx of [-0.85, 0.85]) { plank(g, 0.08, 0.86, 0.08, C.woodDk, sx, 0.4, sd * 0.28, 0, sd * 0.35); plank(g, 0.07, 0.45, 0.07, C.woodDk, sx, 0.22, sd * 0.82); } } return g; },
    // a beach lounger (striped canvas on a wooden frame) and a towel beside it
    lounger(g, col) { const fr = new THREE.Group(); g.add(fr); plank(fr, 0.7, 0.06, 1.3, C.wood, 0, 0.3, 0.3); const back = plank(fr, 0.7, 0.06, 0.9, C.wood, 0, 0.55, -0.55, 0, -0.7);
      plank(fr, 0.62, 0.03, 1.2, col, 0, 0.345, 0.3); const bk = plank(fr, 0.62, 0.03, 0.82, col, 0, 0.59, -0.53, 0, -0.7);
      for (const [x, z] of [[-0.3, 0.9], [0.3, 0.9], [-0.3, -0.2], [0.3, -0.2]]) plank(fr, 0.05, 0.3, 0.05, C.woodDk, x, 0.15, z);
      plank(g, 0.7, 0.015, 1.5, P2.mix(col, C.ivory, 0.5), 1.05, 0.01, 0.1, 0.15); return g; },
    // a sandcastle: a round keep, four little towers with flags, a bucket and a spade beside it
    sandcastle(g) { const sand = P2.mix('#ecdcb8', C.ivory, 0.2), sand2 = P2.shade(sand, -0.05);
      put(g, pm(cyl(0.75, 0.9, 0.4, 14), sand2), 0, 0.2, 0); put(g, pm(cyl(0.45, 0.55, 0.5, 12), sand), 0, 0.65, 0);
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; put(g, pm(box(0.14, 0.14, 0.14), sand), Math.cos(a) * 0.42, 0.95, Math.sin(a) * 0.42, -a); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.4, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; put(g, pm(cyl(0.16, 0.2, 0.6, 9), sand), x, 0.3, z); put(g, pm(new THREE.ConeGeometry(0.19, 0.25, 9), sand2), x, 0.72, z);
        put(g, pm(cyl(0.01, 0.01, 0.35, 3), C.woodDk), x, 0.98, z); const f = put(g, pm(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.18, -0.05), new THREE.Vector2(0, -0.1)])), [C.rose, C.butter, C.lav, C.mint ?? C.sageLt][i], { side: THREE.DoubleSide }), x, 1.15, z); f.rotation.y = r() * 6; }
      const bk = put(g, pm(cyl(0.2, 0.15, 0.3, 10), C.sky ?? '#a9c8e8'), 1.3, 0.15, 0.4); bk.rotation.z = 0.25; const sp = put(g, pm(box(0.14, 0.02, 0.24), C.rose), 1.2, 0.02, -0.4, 0.7); put(g, pm(cyl(0.015, 0.015, 0.5, 4), C.rose), 1.05, 0.03, -0.62).rotation.set(Math.PI / 2, 0, 0.7); return g; },
    // a starfish (five rounded arms) or a scallop shell, flat on the sand
    starfish(g, col) { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28, rr = i % 2 ? 0.07 : 0.22; pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr)); }
      const m = put(g, pm(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), col), 0, 0.03, 0); m.rotation.x = -Math.PI / 2; return g; },
    shell(g, col) { const m = put(g, pm(new THREE.SphereGeometry(0.14, 10, 4, 0, Math.PI, 0, Math.PI / 2), col, { side: THREE.DoubleSide }), 0, 0.01, 0); m.scale.set(1, 0.45, 1); return g; },
    // a lifebuoy leaning on a post, crates, a coil of rope (by the lighthouse)
    harbour(g) { put(g, pm(cyl(0.1, 0.1, 1.4, 7), C.woodDk), 0, 0.7, 0); const lb = put(g, pm(new THREE.TorusGeometry(0.34, 0.11, 8, 18), C.ivory), 0, 0.9, 0.14); 
      for (let k = 0; k < 4; k += 2) { const q = put(g, pm(new THREE.TorusGeometry(0.342, 0.113, 8, 4, Math.PI / 4), C.rose), 0, 0.9, 0.14); q.rotation.z = k * Math.PI / 2; }
      for (const [x, z, s, y] of [[1.1, 0.2, 0.7, 0], [1.75, 0.0, 0.6, 0], [1.4, 0.15, 0.55, 0.7]]) { const c = put(g, pm(box(s, s, s), C.wood), x, y + s / 2, z, r() * 0.4); for (const dy of [-0.2, 0.2]) put(g, pm(box(s + 0.02, 0.05, s + 0.02), C.woodDk), x, y + s / 2 + dy * s, z, c.rotation.y); }
      for (let k = 0; k < 3; k++) { const t = put(g, pm(new THREE.TorusGeometry(0.28 - k * 0.07, 0.04, 5, 16), '#d9c8b4'), -0.8, 0.04 + k * 0.03, 0.3); t.rotation.x = Math.PI / 2; } return g; },
    // a stack of split logs under a little roof
    woodpile(g) { for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) { const l = put(g, pm(cyl(0.16, 0.16, 1.2, 7), i % 2 ? C.wood : P2.mix(C.woodDk, '#8c7b70', 0.4)), (i - (5 - row) / 2) * 0.33, 0.16 + row * 0.28, 0); l.rotation.x = Math.PI / 2; }
      for (const sx of [-1.2, 1.2]) put(g, pm(box(0.08, 1.4, 0.08), C.woodDk), sx, 0.7, -0.5); const rf = put(g, pm(box(2.6, 0.06, 1.4), C.roseDk), 0, 1.45, -0.05); rf.rotation.x = 0.3; return g; },
    // a kite high in the wind on a long string from a stake: returns the kite group (the scene moves it)
    kite(g, col, col2) { put(g, pm(cyl(0.04, 0.03, 0.5, 5), C.woodDk), 0, 0.25, 0); const k = new THREE.Group(); g.add(k);
      const sh = new THREE.Shape([new THREE.Vector2(0, 0.7), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, -0.9), new THREE.Vector2(-0.5, 0)]);
      const face = new THREE.Mesh(new THREE.ShapeGeometry(sh), H.paper({ color: col, side: THREE.DoubleSide })); k.add(face);
      const half = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0.7), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, -0.9)])), H.paper({ color: col2, side: THREE.DoubleSide })); half.position.z = 0.005; k.add(half);
      const tail = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.12, 0), new THREE.Vector2(0, 0.08), new THREE.Vector2(0.12, 0), new THREE.Vector2(0, -0.08)])), H.paper({ color: i % 2 ? col : col2, side: THREE.DoubleSide })); k.add(b); tail.push(b); }
      const str = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#8c8094' })); g.add(str);
      return { k, tail, str }; },
  };
}
