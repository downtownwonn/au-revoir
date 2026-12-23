// Au revoir - ecosystem MAP CONFIG for the A2 garden. Everything a map decides: which species, how many, where they
// perch / feed / walk, how wary they are. A forest / park / beach map is another file like this one (same keys).
// Positions come from the garden's own layout (layout.js), so moving a tree moves its birds.
export function gardenMap(L, heightAt, anchors = null) {
  if (anchors?.built) return anchorMap(L, heightAt, anchors);   // v3: positions from the built objects (interaction anchors)
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const gy = (x, z) => heightAt(x, z);
  // perches for birds: tree crowns (not the big blurred foreground trees), fence tops, mailbox, birdhouse, roof ridge,
  // bench back, lantern tops
  const perches = [];
  for (const [x, z, s] of L.TREES) { if (z > 8) continue; for (let k = 0; k < 2; k++) { const a = rnd() * 6.28; perches.push([x + Math.cos(a) * 1.1 * s, gy(x, z) + 7.6 * s, z + Math.sin(a) * 0.9 * s]); } }
  for (const [x, z, yaw] of L.GARDEN.fence) for (const u of [-1.4, 0.2, 1.6]) perches.push([x + Math.cos(yaw) * u, gy(x, z) + 1.34, z - Math.sin(yaw) * u]);
  perches.push([L.GARDEN.mailbox[0], gy(...L.GARDEN.mailbox) + 2.07, L.GARDEN.mailbox[1]]);
  perches.push([L.GARDEN.birdhouse[0], gy(...L.GARDEN.birdhouse) + 3.25, L.GARDEN.birdhouse[1]]);
  { const H = L.HOUSE, top = (H.wallH + H.roofH) * H.scale; perches.push([H.x - 1.5, gy(H.x, H.z) + top, H.z], [H.x + 1.6, gy(H.x, H.z) + top, H.z]); }
  perches.push([L.BENCH.x - 0.6, gy(L.BENCH.x, L.BENCH.z) + 1.62, L.BENCH.z - 0.33], [L.BENCH.x + 0.7, gy(L.BENCH.x, L.BENCH.z) + 1.62, L.BENCH.z - 0.33]);
  for (const [x, z] of L.GARDEN.lanterns) perches.push([x, gy(x, z) + 2.95, z]);
  // bird SITES for flocks: each a set of slots (a fence top row, the roof ridge, a crown, the bench back) or a lawn patch
  const sites = [];
  for (const [x, z, yaw] of L.GARDEN.fence) sites.push({ kind: 'perch', name: 'fence', slots: [-1.8, -1.1, -0.4, 0.3, 1.0, 1.7].map((u) => [x + Math.cos(yaw) * u, gy(x, z) + 1.34, z - Math.sin(yaw) * u]) });
  { const H = L.HOUSE, top = (H.wallH + H.roofH) * H.scale, y = gy(H.x, H.z) + top; sites.push({ kind: 'perch', name: 'roof', slots: [-2.4, -1.5, -0.6, 0.3, 1.2, 2.1].map((u) => [H.x + Math.cos(H.yaw) * u, y, H.z - Math.sin(H.yaw) * u]) }); }
  for (const [x, z, s] of L.TREES) { if (z > 8) continue; const y = gy(x, z) + 7.6 * s; sites.push({ kind: 'perch', name: 'tree', slots: [0, 1.3, 2.6, 3.9, 5.2].map((a) => [x + Math.cos(a) * 0.9 * s, y - 0.25 * Math.abs(Math.sin(a)), z + Math.sin(a) * 0.7 * s]) }); }
  sites.push({ kind: 'perch', name: 'bench', slots: [-0.8, -0.2, 0.4, 1.0].map((u) => [L.BENCH.x + u, gy(L.BENCH.x, L.BENCH.z) + 1.62, L.BENCH.z - 0.33]) });
  for (const st of sites) st.c = st.slots.reduce((a, p) => [a[0] + p[0] / st.slots.length, a[1] + p[1] / st.slots.length, a[2] + p[2] / st.slots.length], [0, 0, 0]);
  // ground patches where birds hop and peck: [x, z, radius] (lawn, meadow edge, by the trail)
  const ground = [[-8, -9, 3], [-4.5, -8, 2], [9, -4.5, 2.2], [3.2, -4.2, 1.3], [-10, -1.6, 1.2]];
  // flower heads for butterflies / bees: the cottage beds (+ a few points in the meadow)
  const flowers = [];
  for (const [x, z] of L.GARDEN.beds) for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, d = 0.2 + rnd() * 0.6; flowers.push([x + Math.cos(a) * d, gy(x, z) + 1.25 + rnd() * 0.35, z + Math.sin(a) * d]); }
  for (let k = 0; k < 14; k++) { const x = L.MEADOW.x0 + rnd() * (L.MEADOW.x1 - L.MEADOW.x0), z = L.MEADOW.z0 + rnd() * (L.MEADOW.z1 - L.MEADOW.z0); if (L.clear(x, z, 0.3)) flowers.push([x, gy(x, z) + 1.2 + rnd() * 0.3, z]); }
  // ant trails along the path edges (1.15 beside the trail / path centre line)
  const edge = (pl, from, to, side) => { const pts = pl.pts.slice(from, to), out = []; for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; out.push([pts[i][0] - dz / l * side, pts[i][1] + dx / l * side]); } return out; };
  for (const [x, z, r] of [[-8, -9, 3], [-4.5, -8, 2], [9, -4.5, 2.2], [3.2, -4.2, 1.3]]) sites.push({ kind: 'ground', name: 'lawn', c: [x, gy(x, z), z], r });
  const trails = [edge(L.TRAIL, 3, 14, 1.15), edge(L.PATH, 22, 30, -1.25)];
  // ladybug leaves: the top of the cottage bushes [x, y, z, roam radius]
  const leaves = L.GARDEN.beds.slice(0, 4).map(([x, z]) => [x + 0.55, gy(x, z) + 0.34, z + 0.35, 0.18]);   // on the broad base leaves of the flower beds (bush tops hid them under their cards)
  return {
    name: 'A2 garden',
    // FINAL SIZE (confirmed by the user 2026-11-28 on garden/sizes.html, its '100 %' column): 2 x the first experiment's
    // model size (v1 had no scale = 1). The comparison page's ?ecoscale only multiplies this for testing; the default is 1.
    scale: 2,
    species: {
      bird: { count: 5, max: 10, flockSize: 5, sites, perches, ground, flee: 3.0, wary: 5.5, awayChance: 0.15, kinds: [
        // main garden: pastel birds that belong to the paper garden (the brown sparrow / tit / robin read as foreign)
        { name: 'bluebird', back: '#9fc6ea', belly: '#eef6fc', head: '#8bb8e2', wing: '#82acd6', tail: '#7aa3cd' },
        { name: 'yellowbird', back: '#f5da86', belly: '#fff6d8', head: '#f1cd6c', wing: '#e8c25e', tail: '#ddb655' } ] },
      butterfly: { count: 5, max: 10, flowers, avoidDog: 2.6, passByDog: 0.12, kinds: [
        { name: 'white', color: '#f5efe4', shape: 'round' }, { name: 'lemon', color: '#f3d98a', shape: 'wing' }, { name: 'lilac', color: '#bdb4ea', shape: 'long' } ] },
      bee: { count: 3, max: 6, flowers, keepAway: 3.0 },
      ant: { count: 12, max: 18, groupSize: 6, trails },
      ladybug: { count: 2, max: 4, leaves },
    },
  };
}

// v3: everything from INTERACTION ANCHORS measured on the real garden objects (eco/anchors.js): butterflies / bees on real
// flower heads, birds on the real fence / roof / crown / bench tops, ladybugs on real bush leaves (outer top surface),
// ants along the path edges where no bush / stone / flower clump stands. The v2 layout-based map stays above (fallback).
function anchorMap(L, heightAt, A) {
  const v2 = gardenMap(L, heightAt), sp = v2.species;
  const inScene = (p) => p[2] < 8 && p[2] > -30 && Math.abs(p[0]) < 30;   // not the big blurred foreground / far hills
  const flowers = A.list('flowerHead').map((a) => a.pos).filter(inScene);
  const leaves = A.list('leaf').map((a) => [...a.pos, 0.1]).filter(inScene);
  // bird sites: one per object (its perch anchors = the slots); single perches (lantern, birdhouse, mailbox) as perches
  const byOwner = new Map(); for (const a of A.list('perch')) { if (!inScene(a.pos)) continue; (byOwner.get(a.owner.id) || byOwner.set(a.owner.id, []).get(a.owner.id)).push(a); }
  const sites = [], perches = [];
  for (const [id, list] of byOwner) { if (list[0].tags?.single) { perches.push(list[0].pos); continue; } if (list.length < 3) { perches.push(...list.map((a) => a.pos)); continue; }
    const slots = list.map((a) => a.pos), c = slots.reduce((s, p) => [s[0] + p[0] / slots.length, s[1] + p[1] / slots.length, s[2] + p[2] / slots.length], [0, 0, 0]);
    sites.push({ kind: 'perch', name: list[0].tags?.site || id, owner: id, slots, c }); perches.push(...slots); }
  for (const s of v2.species.bird.sites) if (s.kind === 'ground') sites.push(s);   // lawn patches: the ground itself is real
  // ant trails: the v2 path-edge lines, cut where an object stands on them (no walking through a bush or a stone)
  const trails = []; for (const tr of sp.ant.trails) { let cur = []; for (const p of tr) { if (A.blocked(p[0], p[1], ['bush', 'stone', 'flowers', 'tree'], 0.1)) { if (cur.length > 2) trails.push(cur); cur = []; } else cur.push(p); } if (cur.length > 2) trails.push(cur); }
  const out = { ...v2, name: 'A2 garden (anchors)', anchors: A.summary(), species: { ...sp,
    bird: { ...sp.bird, sites, perches },
    butterfly: { ...sp.butterfly, flowers },
    bee: { ...sp.bee, flowers },
    ant: { ...sp.ant, trails: trails.length ? trails : sp.ant.trails },
    ladybug: { ...sp.ladybug, leaves: leaves.length ? leaves : sp.ladybug.leaves } } };
  return out;
}
