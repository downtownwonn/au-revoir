// Au revoir - ecosystem core: small paper creatures that live their own day in any map.
//   const eco = createEcosystem({ scene, camera, heightAt, map: GARDEN_MAP, species: [bird, butterfly, bee, ant, ladybug] })
//   every frame: eco.update(dt, heroPosition)      eco.setVisible(name, on) / eco.setCount(name, n) / eco.speed = 1.2
// Design (see README):
//  - SPECIES = appearance (paper parts: shared geometries + one material per colour role, drawn as InstancedMesh) +
//    behaviour (a small state machine per agent with random timers). Each species file exports { name, create(ctx, cfg) }.
//  - MAP config = which species, how many, where they live (perches, flowers, trails, leaves), how often / how fast.
//    A forest, park or beach is a new map config; no code change.
//  - The HERO (the dog) is only read: its position (and later its heading) drives simple distance reactions. Nothing here
//    touches the dog. Agents expose `pos` and `kind`, so a future dog behaviour can look at / sniff them (ctx.agents()).
//  - Cost: no skinning, no shadows (a shared soft contact blot instead), tiny canvas textures; agents outside the camera
//    view update 4x less often and write no matrices.
// Shared helpers for species files are exported below (rng, paper materials, instanced part sets, contact blots).
import * as THREE from 'three';

export const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export const range = (r, [a, b]) => a + (b - a) * r();

// paper: matte, double sided, lit by the scene; one material per colour (shared by every instance of that part)
const matCache = new Map();
export function paperMat(color, { map = null, side = THREE.DoubleSide, opacity = 1, vc = false } = {}) {
  const k = `${color}|${map?.uuid || ''}|${opacity}|${vc}`; if (matCache.has(k)) return matCache.get(k);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, side, map, flatShading: true, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, vertexColors: vc });
  matCache.set(k, m); return m;
}
// a cut outline -> a flat card geometry (thin: papercraft law 1, a sheet with an edge)
export function cardGeo(pts, { thick = 0.012, mirror = false } = {}) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(mirror ? -x : x, y)));
  return thick > 0 ? new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2) : new THREE.ShapeGeometry(shape);
}
// a folded paper volume: a low-poly faceted solid (reads as folded card, not as a smooth plastic toy)
export const foldGeo = (sx, sy, sz, detail = 0) => new THREE.IcosahedronGeometry(1, detail).scale(sx, sy, sz);

// an instanced PART SET: one InstancedMesh per part; parts are placed from the agent matrix x the part's local matrix
export function partSet(ctx, parts, n, scale = 1) {
  const meshes = parts.map((p) => { const m = new THREE.InstancedMesh(p.geo, p.mat, n); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.count = n; m.name = p.name; ctx.group.add(m); return m; });
  const A = new THREE.Matrix4(), L = new THREE.Matrix4(), M = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0), SC = new THREE.Matrix4().makeScale(scale, scale, scale);
  return {
    meshes,
    // write agent i: base = its world matrix; locals[j] = part j's local matrix (or null = hidden)
    write(i, base, locals) { A.multiplyMatrices(base, SC); for (let j = 0; j < meshes.length; j++) { const l = locals[j]; meshes[j].setMatrixAt(i, l ? M.multiplyMatrices(A, l) : hide); } },   // scale: the map's creature size
    hide(i) { for (const m of meshes) m.setMatrixAt(i, hide); },
    colour(j, i, c) { meshes[j].setColorAt(i, c); },
    commit() { for (const m of meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
    setCount(c) { for (const m of meshes) m.count = c; },
    dispose() { for (const m of meshes) { ctx.group.remove(m); m.dispose(); } },
  };
}
// soft contact blots under creatures near the ground (one InstancedMesh for a whole species, no real shadows)
let blotTex = null;
export function blotSet(ctx, n, color = '#5b4a6a') {
  if (!blotTex) { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); blotTex = new THREE.CanvasTexture(c); }
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, map: blotTex, transparent: true, depthWrite: false, opacity: 0.5 }), n);
  m.renderOrder = 1; m.frustumCulled = false; ctx.group.add(m); const M = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
  return { mesh: m, set(i, x, y, z, s) { if (s <= 0) m.setMatrixAt(i, hide); else m.setMatrixAt(i, M.makeScale(s, 1, s).setPosition(x, y + 0.02, z)); }, commit() { m.instanceMatrix.needsUpdate = true; }, setCount(c) { m.count = c; }, dispose() { ctx.group.remove(m); m.dispose(); } };
}
// a tiny canvas texture (never high-resolution): draw(g, w, h)
export function tinyTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; return t; }

export function createEcosystem({ scene, camera, heightAt, map, species, seed = 11, constrain = null }) {
  const group = new THREE.Group(); group.name = 'ecosystem'; scene.add(group);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const ctx = { group, camera, heightAt, map, hero: new THREE.Vector3(1e6, 0, 1e6), heroNear: false, time: 0, rng: rngOf(seed),
    visible(p, r = 0.5) { sphere.center.copy(p); sphere.radius = r; return frustum.intersectsSphere(sphere); },
    agents: () => sets.flatMap((s) => s.inst.agents.map((a) => ({ kind: s.name, pos: a.pos, state: a.state }))),
    // main garden (world rules): constrain(agent) keeps flying agents out of crowns / bushes / roofs; claims = who holds
    // which landing spot (a flower, a perch site), so two agents never sit on the same spot
    constrain, claims: new Map() };
  const sets = [];
  for (const sp of species) { const cfg = map.species[sp.name]; if (!cfg) continue; const inst = sp.create(ctx, cfg, rngOf(seed * 31 + sets.length * 977)); sets.push({ name: sp.name, sp, cfg, inst, on: cfg.enabled !== false }); }
  let frame = 0;
  const stats = { agents: 0, updated: 0, drawCallsApprox: 0 };
  const api = {
    group, ctx, sets, speed: 1, stats,
    update(dt, heroPos) {
      dt *= api.speed; ctx.time += dt; frame++;
      if (heroPos) ctx.hero.copy(heroPos);
      camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      stats.agents = 0; stats.updated = 0;
      for (const s of sets) { if (!s.on) continue; const r = s.inst.update(dt, frame); stats.agents += r?.agents ?? 0; stats.updated += r?.updated ?? 0; }
      stats.drawCallsApprox = sets.filter((s) => s.on).reduce((a, s) => a + (s.inst.drawCalls ?? 0), 0);
    },
    setVisible(name, on) { const s = sets.find((x) => x.name === name); if (!s) return; s.on = on; s.inst.setVisible(on); },
    setAll(on) { for (const s of sets) api.setVisible(s.name, on); group.visible = on; },
    setCount(name, n) { const s = sets.find((x) => x.name === name); if (s) s.inst.setCount(n); },
    counts() { return Object.fromEntries(sets.map((s) => [s.name, s.inst.count])); },
    focus(name, k = 0) { const s = sets.find((x) => x.name === name); const a = s?.inst.agents[k % Math.max(1, s.inst.count)]; return a ? a.pos : null; },
  };
  return api;
}
