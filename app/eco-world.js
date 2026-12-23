// AU REVOIR - creatures per zone (2026-11-30, user): not one swarm over the whole world - each zone gets the creatures
// that belong there, and the whole world's density is 2/3 of the garden's (agents per unit of dry ground).
// Built from the same interaction anchors as the garden (flower heads, perches, leaves, measured on the real pieces) and
// from the zone's own walks (ant trails) and open ground (birds pecking); the garden keeps its own ecosystem as it is.
import { gardenMap } from '../world/eco/maps/garden.js';

// what lives where (shares of a zone's creatures)
export const ECO_WEIGHTS = {
  lawn: { bird: 0.35, butterfly: 0.2, bee: 0.1, ant: 0.3, ladybug: 0.05 },
  flowers: { bird: 0.1, butterfly: 0.4, bee: 0.35, ant: 0.05, ladybug: 0.1 },
  hill: { bird: 0.5, butterfly: 0.25, bee: 0.1, ant: 0.15, ladybug: 0 },
  forest: { bird: 0.5, butterfly: 0, bee: 0, ant: 0.3, ladybug: 0.03, dragonfly: 0.08 },
  lake: { bird: 0.35, butterfly: 0.2, bee: 0.05, ant: 0.1, ladybug: 0.05, dragonfly: 0.25 },
  coast: { gull: 0.14, ant: 0.2 },   // gulls: 1/6 of the first count (user)
};
// birds in a whiter pastel (2026-11-30: the garden's blue / yellow read too strong out here)
export const paler = (kinds) => kinds.map((k) => Object.fromEntries(Object.entries(k).map(([key, v]) => [key, typeof v === 'string' && v.startsWith('#') ? mixHex(v, '#ffffff', 0.42) : v])));
const mixHex = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const BIRDS = {   // pastel kinds per place
  forest: [{ name: 'peachbird', back: '#f3c6b0', belly: '#fff1e8', head: '#eab49c', wing: '#e2a98f', tail: '#d89e85' }, { name: 'bluebird', back: '#9fc6ea', belly: '#eef6fc', head: '#8bb8e2', wing: '#82acd6', tail: '#7aa3cd' }],
};
export function worldEcoMaps({ GL, heightAt, A, zoneAt, wetAt, walks, bounds, zones, density = 2 / 3, extra = {} }) {
  const base = gardenMap(GL, heightAt), B = base.species, gardenCount = ['bird', 'butterfly', 'bee', 'ant', 'ladybug'].reduce((a, k) => a + B[k].count, 0), gardenArea = 60 * 38;
  const perDry = gardenCount / gardenArea * density, area = {}, rnd = (() => { let s = 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let z = bounds.z0; z < bounds.z1; z += 2) for (let x = bounds.x0; x < bounds.x1; x += 2) if (wetAt(x, z) < 0) { const zn = zoneAt(x, z); area[zn] = (area[zn] || 0) + 4; }
  const inZ = (zone) => (p) => zoneAt(p[0], p[2]) === zone, maps = {};
  for (const zone of zones) {
    const W = ECO_WEIGHTS[zone]; if (!W) continue; const total = (area[zone] || 0) * perDry, n = (k) => Math.round(total * (W[k] ?? 0));
    // birds: perch sites (one per object with 3+ slots), single perches, open ground to peck
    const byOwner = new Map(); for (const a of A.list('perch')) { if (!inZ(zone)(a.pos) || extra.noPerch?.(a.pos)) continue; (byOwner.get(a.owner.id) || byOwner.set(a.owner.id, []).get(a.owner.id)).push(a); }
    const sites = [], perches = [];
    for (const [id, list] of byOwner) { if (list.length < 3) { perches.push(...list.map((a) => a.pos)); continue; } const slots = list.map((a) => a.pos), c = slots.reduce((s, p) => [s[0] + p[0] / slots.length, s[1] + p[1] / slots.length, s[2] + p[2] / slots.length], [0, 0, 0]);
      sites.push({ kind: 'perch', name: id, owner: id, slots, c }); perches.push(...slots); }
    if (extra.perches?.[zone]?.length) { const slots = extra.perches[zone]; for (let k = 0; k < slots.length; k += 6) { const sl = slots.slice(k, k + 6); if (sl.length < 3) break; const c = sl.reduce((q, p) => [q[0] + p[0] / sl.length, q[1] + p[1] / sl.length, q[2] + p[2] / sl.length], [0, 0, 0]); sites.push({ kind: 'perch', name: 'twigs', slots: sl, c }); perches.push(...sl); } }
    const ground = [];
    for (let k = 0; k < 400 && ground.length < 8; k++) { const x = bounds.x0 + rnd() * (bounds.x1 - bounds.x0), z = bounds.z0 + rnd() * (bounds.z1 - bounds.z0); if (zoneAt(x, z) !== zone || wetAt(x, z) > -2 || A.blocked(x, z, ['bush', 'stone', 'flowers', 'tree'], 1.5)) continue; const r = 1.6 + rnd(); ground.push([x, z, r]); sites.push({ kind: 'ground', name: 'ground', c: [x, heightAt(x, z), z], r }); }
    const flowers = [...A.list('flowerHead').map((a) => a.pos).filter(inZ(zone)), ...(extra.flowers?.[zone] ?? [])], leaves = A.list('leaf').map((a) => [...a.pos, 0.1]).filter((p) => zoneAt(p[0], p[2]) === zone);
    // ant trails: along the zone's walks, 1.2 beside them, in pieces, cut where something stands
    const trails = [];
    for (const pts of walks) { let cur = []; for (let i = 0; i < pts.length; i += 2) { const [x, z] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, px = x - dz / l * 1.2, pz = z + dx / l * 1.2;
      const ok = zoneAt(px, pz) === zone && wetAt(px, pz) < -0.5 && !A.blocked(px, pz, ['bush', 'stone', 'flowers', 'tree'], 0.1); if (ok) cur.push([px, pz]); if (!ok || cur.length >= 14) { if (cur.length > 4) trails.push(cur); cur = []; } } if (cur.length > 4) trails.push(cur); }
    const sp = {};
    if (!sites.some((x) => x.kind === 'perch') && perches.length) { const slots = perches.slice(0, 6), c = slots.reduce((q, p) => [q[0] + p[0] / slots.length, q[1] + p[1] / slots.length, q[2] + p[2] / slots.length], [0, 0, 0]); sites.push({ kind: 'perch', name: 'perches', slots, c }); }   // flocks need a perch site
    if (n('bird') > 0 && sites.some((x) => x.kind === 'perch')) sp.bird = { ...B.bird, count: n('bird'), max: n('bird') * 2, sites, perches, ground, kinds: paler(BIRDS[zone] ?? B.bird.kinds) };
    if (n('gull') > 0 && extra.beach?.length) sp.gull = { count: n('gull'), max: n('gull') * 2, spots: extra.beach, centres: extra.sea };
    if (n('dragonfly') > 0 && (extra.tips?.[zone]?.length ?? 0) > 3) sp.dragonfly = { count: n('dragonfly'), max: n('dragonfly') * 2, perches: extra.tips[zone] };
    if (n('butterfly') > 0 && flowers.length > 2) sp.butterfly = { ...B.butterfly, count: n('butterfly'), max: n('butterfly') * 2, flowers };
    if (n('bee') > 0 && flowers.length > 2) sp.bee = { ...B.bee, count: n('bee'), max: n('bee') * 2, flowers };
    if (n('ant') > 0 && trails.length) sp.ant = { ...B.ant, count: n('ant'), max: n('ant') * 2, trails };
    if (n('ladybug') > 0 && leaves.length) sp.ladybug = { ...B.ladybug, count: n('ladybug'), max: n('ladybug') * 2, leaves };
    maps[zone] = { name: 'zone ' + zone, scale: base.scale, species: sp, counts: Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, v.count])), area: area[zone] };
  }
  return maps;
}
