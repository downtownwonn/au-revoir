// Au revoir - things that MOVE with the season (garden-season-experiment, round 6):
//   겨울  paw prints wherever the dog's paw lands on snow (heavy snow: everywhere, the trodden path too; light snow:
//         only on the snow patches); they fade after a while
//   가을  now and then one or two leaves let go of a tree near the dog, flutter down, lie a moment and fade
//   가을  red dragonflies (고추잠자리) instead of butterflies: hover, dart, perch on reed tips, flee from the dog
// Read-only use of the dog: its paw bones' world positions (the rig and the animator are not touched).
import * as THREE from 'three';
import * as P2 from './base/papercraft/lib/paperkit-2d.js';
import { paperMaterial } from './base/papercraft/lib/paperkit-3d.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const flat = (pts) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)))); g.rotateX(-Math.PI / 2); return g; };
const ellipse = (rx, rz, n = 16, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });

// hoverAt(x, z) (2026-12-09, optional): a big map's own spot [x, z] for the dragonflies near the dog (over water or open
// fields), or null; absent = over the garden stream as before
export function createSeasonLife(H, { L, dog, skinned, trees, reeds, decor, getSeason, getSnow, getWind, getRaining = () => false, fliesAllowed = () => true, hoverAt = null }) {
  const { scene } = H, rnd = P2.rng(808), o3 = new THREE.Object3D(), col = new THREE.Color();

  // ================= 겨울: paw prints ==================================================================================
  const paws = ['legFL_paw', 'legFR_paw', 'legBL_paw', 'legBR_paw'].map((n) => skinned.skeleton.getBoneByName(n)).filter(Boolean);
  // one print: a main pad + four toes, pointing +z (forward) before rotation; ~0.36 wide for a 3.6-tall dog
  const printGeo = mergeGeometries([flat(ellipse(0.12, 0.1, 18, 0, -0.04)), ...[[-0.11, 0.08], [-0.04, 0.14], [0.04, 0.14], [0.11, 0.08]].map(([x, z]) => flat(ellipse(0.04, 0.05, 12, x, z)))]);
  // round 7: two see-through layers (overlapping steps build up darker), turned the right way round:
  //   on the trodden path (thin snow, heavy snowfall only) 20 % opaque; in snow 50 %
  // (the shape's toes sit at -z after flat() lays it down, so a print is turned by yaw + PI to point where the dog walks)
  // main garden: a print is gone 10 s after the step (7 s, then a 3 s fade); it was 40 + 6 s
  const MAXP = 240, LIFE = 7, FADE = 3;   // prints per layer; seconds a print stays, then shrinks away
  const prints = new THREE.Group(); scene.add(prints);
  const layer = (color, opacity) => {
    const m = paperMaterial({ color }); m.side = THREE.DoubleSide; m.transparent = true; m.opacity = opacity; m.depthWrite = false;
    const mesh = new THREE.InstancedMesh(printGeo, m, MAXP); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 3; prints.add(mesh);
    return { mesh, list: [], next: 0 };
  };
  const PRINTS = { path: layer('#4e3c26', 0.2), snow: layer('#5c6a8c', 0.5) };
  const P = { get length() { return PRINTS.path.list.length + PRINTS.snow.list.length; }, filter: (f) => [...PRINTS.path.list, ...PRINTS.snow.list].filter(f) };
  const pawState = paws.map(() => ({ min: Infinity, down: true }));
  const wp = new THREE.Vector3();
  function addPrint(x, z, yaw, t) {
    const onPath = onPathAt(x, z), Ly = onPath ? PRINTS.path : PRINTS.snow;
    const i = Ly.next; Ly.next = (Ly.next + 1) % MAXP; Ly.list[i] = { x, z, yaw: yaw + Math.PI, born: t, kind: onPath ? 'path' : 'snow' };
    Ly.mesh.count = Math.max(Ly.mesh.count, i + 1);
  }
  function updatePrints(t) {
    for (const Ly of Object.values(PRINTS)) {
      for (let i = 0; i < Ly.mesh.count; i++) {
        const p = Ly.list[i]; if (!p) continue; const age = t - p.born, k = age < LIFE ? 1 : Math.max(0, 1 - (age - LIFE) / FADE);
        // 1.4x: readable at the 20 % framing
        o3.position.set(p.x, L.heightAt(p.x, p.z) + 0.032, p.z); o3.rotation.set(0, p.yaw, 0); o3.scale.setScalar(1.4 * k); o3.updateMatrix(); Ly.mesh.setMatrixAt(i, o3.matrix);
      }
      Ly.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // where a paw leaves a print (main garden rules):
  //   winter, on snow (a lying patch, or anywhere off the path in heavy snow) -> 50 % (snow layer)
  //   winter, heavy snow (>= 0.5), on the trodden path                       -> 20 % (path layer)
  //   winter, light snow, on the cleared path                                -> none (it is not snow)
  //   any other season while it rains, on the wet path                       -> 20 % (path layer); the lawn takes none
  const onPathAt = (x, z) => L.pathDist(x, z) < 1.3 || L.trailDist(x, z) < 0.9;
  const leavesPrint = (x, z) => getSeason() === 'winter' ? decor.snowAt(x, z) : getRaining() && onPathAt(x, z);
  function stepPaws(t, moving) {
    paws.forEach((b, i) => {
      b.getWorldPosition(wp); const S = pawState[i], gy = L.heightAt(wp.x, wp.z), h = wp.y - gy;
      S.min = Math.min(S.min, h);                       // the paw bone's height above the ground when it stands
      const down = h < S.min + 0.07;
      if (down && !S.down && moving && L.streamDist(wp.x, wp.z) > 2.0 && leavesPrint(wp.x, wp.z)) addPrint(wp.x, wp.z, dog.rotation.y, t);
      S.down = down;
    });
  }

  // ================= 가을: a leaf now and then from a tree near the dog =================================================
  const leafPts = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [Math.cos(a) * 0.2 * (1 - 0.25 * Math.cos(2 * a)), Math.sin(a) * 0.12]; });
  const fallMat = paperMaterial({ color: '#ffffff' }); fallMat.side = THREE.DoubleSide;
  const MAXF = 16, falls = new THREE.InstancedMesh(flat(leafPts), fallMat, MAXF);
  // colours before the first render
  for (let i = 0; i < MAXF; i++) { falls.setColorAt(i, col.set('#e8903a')); o3.scale.setScalar(0); o3.updateMatrix(); falls.setMatrixAt(i, o3.matrix); }
  falls.frustumCulled = false; falls.castShadow = true; scene.add(falls);
  const F = Array.from({ length: MAXF }, () => null);
  const COLS = ['#d9602e', '#e8903a', '#f0b848', '#c4502e', '#e6a040'];
  const crownBox = trees.map(({ g }) => { const b = new THREE.Box3(); g.children.forEach((m) => { if (m.isMesh && m.geometry.type !== 'CylinderGeometry') b.expandByObject(m); }); return b; });
  let nextFall = 1.5;
  function spawnLeaf(t) {
    const near = trees.map((tr, i) => [i, Math.hypot(tr.g.position.x - dog.position.x, tr.g.position.z - dog.position.z)]).filter(([, d]) => d < 24);
    if (!near.length) return; const [ti] = near[Math.floor(rnd() * near.length)], B = crownBox[ti], slot = F.findIndex((f) => !f); if (slot < 0) return;
    const c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), a = rnd() * 6.28;
    F[slot] = { tree: ti, x: c.x + Math.cos(a) * s.x * 0.4, y: c.y - s.y * (0.05 + rnd() * 0.25), z: c.z + Math.sin(a) * s.z * 0.4, born: t, land: null,
      ph: rnd() * 6.28, sway: 0.5 + rnd() * 0.5, spin: (rnd() - 0.5) * 3, fall: 0.5 + rnd() * 0.25, yaw: rnd() * 6.28 };
    col.set(COLS[Math.floor(rnd() * COLS.length)]); falls.setColorAt(slot, col); falls.instanceColor.needsUpdate = true;
  }
  function updateFalls(t, dt, autumn) {
    if (autumn && t > nextFall) { spawnLeaf(t); if (rnd() < 0.3) spawnLeaf(t); nextFall = t + 1.2 + rnd() * 2.6; }   // one or two, every 1.2 .. 3.8 s
    const wind = getWind();
    for (let i = 0; i < MAXF; i++) {
      const f = F[i]; let k = 0;
      if (f) {
        const gy = L.heightAt(f.x, f.z) + 0.04;
        if (!f.land) {
          const age = t - f.born;
          f.y -= f.fall * dt; f.x += (Math.sin(age * 2.2 + f.ph) * f.sway * 0.9 + 0.25 + wind * 0.5) * dt; f.z += Math.cos(age * 1.7 + f.ph) * f.sway * 0.4 * dt; f.yaw += f.spin * dt;
          if (f.y <= gy) { f.y = gy; f.land = t; }
          o3.rotation.set(Math.sin(age * 3 + f.ph) * 0.7, f.yaw, Math.cos(age * 2.4 + f.ph) * 0.6); k = 1;
        } else { const lie = t - f.land; k = lie < 4 ? 1 : Math.max(0, 1 - (lie - 4) / 1.5); o3.rotation.set(0, f.yaw, 0); if (k <= 0) F[i] = null; }
        if (!autumn) { F[i] = null; k = 0; }
        o3.position.set(f.x, f.y, f.z);
      }
      o3.scale.setScalar(k); o3.updateMatrix(); falls.setMatrixAt(i, o3.matrix);
    }
    falls.instanceMatrix.needsUpdate = true; falls.visible = autumn;
  }

  // ================= 가을: red dragonflies =============================================================================
  const bodyMat = paperMaterial({ color: '#d8402c' }), darkMat = paperMaterial({ color: '#5a2a26' });
  const wingMat = new THREE.MeshLambertMaterial({ color: '#eef4ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const wingGeo = flat(ellipse(0.34, 0.075, 18, 0.34, 0));   // one wing from the body outward (+x)
  function makeFly() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.62, 6), bodyMat); tail.rotation.x = Math.PI / 2; tail.position.z = -0.38; body.add(tail);
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bodyMat); thorax.scale.set(1, 0.9, 1.4); body.add(thorax);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), darkMat); head.position.z = 0.14; body.add(head);
    const wings = [];
    for (const [side, z] of [[1, 0.03], [-1, 0.03], [1, -0.07], [-1, -0.07]]) { const w = new THREE.Mesh(wingGeo, wingMat); w.position.set(0, 0.04, z); w.scale.x = side; w.rotation.y = side * (z > 0 ? -0.12 : 0.18); body.add(w); wings.push(w); }
    g.scale.setScalar(0.625); scene.add(g); return { g, wings };   // round 7: half of round 6 (1.25 read too big)
  }
  // perches: reed blade tips (the highest point of each reed tuft); areas to hover: over the stream and the meadow
  const perches = reeds.map(({ g }) => { const b = new THREE.Box3().setFromObject(g); return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + 0.05, (b.min.z + b.max.z) / 2); });
  // a hover spot over the water / its banks near the dog (so they are seen)
  const hoverPoint = () => { const q = hoverAt && hoverAt(dog.position.x, dog.position.z); if (q) return new THREE.Vector3(q[0], 1.4 + rnd() * 1.6, q[1]);
    const near = L.STREAM.pts.filter(([x, z]) => Math.hypot(x - dog.position.x, z - dog.position.z) < 14), P = near.length ? near : L.STREAM.pts;
    const [x, z] = P[Math.floor(rnd() * P.length)]; return new THREE.Vector3(x + (rnd() - 0.5) * 6, 1.4 + rnd() * 1.6, z + (rnd() - 0.5) * 5); };
  // they start near the dog's starting spot
  const flies = Array.from({ length: 4 }, (_, i) => { const f = makeFly(), p = hoverPoint(); f.g.position.copy(p); return { ...f, state: 'hover', until: 1 + rnd() * 3, to: p.clone(), from: p.clone(), t0: 0, ph: rnd() * 6.28, yaw: rnd() * 6.28 }; });
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
  function pickTarget(f) {
    // stay round the dog's part of the garden (so they are seen), never on top of the dog
    for (let k = 0; k < 8; k++) {
      const usePerch = rnd() < 0.35 && perches.length, p = usePerch ? perches[Math.floor(rnd() * perches.length)].clone() : hoverPoint();
      // short darts (a dragonfly zips a few metres, it does not cross the garden) near the dog, never onto it
      if (p.distanceTo(f.g.position) < 8 && Math.hypot(p.x - dog.position.x, p.z - dog.position.z) < 16 && !near(p, dog.position.x, dog.position.z, 3)) return { p, perch: usePerch };
    }
    const a = rnd() * 6.28, q = f.g.position; return { p: new THREE.Vector3(q.x + Math.cos(a) * 4, 1.5 + rnd() * 1.2, q.z + Math.sin(a) * 4), perch: false };
  }
  function updateFlies(t, dt, autumn) {
    for (const f of flies) {
      f.g.visible = autumn; if (!autumn) continue;
      const pos = f.g.position, fleeing = near(pos, dog.position.x, dog.position.z, 2.4);
      if (fleeing && f.state !== 'dart') f.until = 0;
      if (t > f.until && f.state !== 'dart') { const { p, perch } = pickTarget(f); f.from.copy(pos); f.to.copy(p); f.perchNext = perch; f.state = 'dart'; f.t0 = t; f.dur = 0.35 + pos.distanceTo(p) / 9; }
      if (f.state === 'dart') {
        const k = Math.min(1, (t - f.t0) / f.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        pos.lerpVectors(f.from, f.to, e); pos.y += Math.sin(k * Math.PI) * 0.35;
        f.yaw = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z);
        if (k >= 1) { f.state = f.perchNext ? 'perch' : 'hover'; f.until = t + (f.perchNext ? 3 + rnd() * 5 : 1.5 + rnd() * 3.5); }
      } else if (f.state === 'hover') { pos.y = f.to.y + Math.sin(t * 2.3 + f.ph) * 0.06; pos.x = f.to.x + Math.sin(t * 1.3 + f.ph) * 0.05; f.yaw += Math.sin(t * 0.7 + f.ph) * 0.4 * dt; }
      f.g.rotation.set(f.state === 'dart' ? -0.12 : 0, f.yaw, 0);
      // wings: a fast shimmer in flight, held flat (slightly down) when perched
      const flap = f.state === 'perch' ? 0 : Math.sin(t * 60 + f.ph) * 0.35;
      f.wings.forEach((w, j) => { w.rotation.z = (j % 2 ? -1 : 1) * (f.state === 'perch' ? -0.12 : flap + (j > 1 ? 0.12 : 0)); });
    }
  }

  let moving = false;
  return {
    flies, falls: F, prints: P, PRINTS,
    update(t, dt, velocity) {
      const s = getSeason(), autumn = s === 'autumn';
      moving = velocity > 0.05;
      // prints show in any season (rain leaves them on the wet path too); each fades on its own clock
      stepPaws(t, moving); updatePrints(t); prints.visible = true;
      updateFalls(t, dt, autumn); updateFlies(t, dt, autumn && fliesAllowed());
    },
    stats: () => ({ prints: P.filter(Boolean).length, pathPrints: PRINTS.path.list.filter(Boolean).length, snowPrints: PRINTS.snow.list.filter(Boolean).length, fallingNow: F.filter((f) => f && !f.land).length, landedNow: F.filter((f) => f && f.land).length, dragonflies: flies.length, paws: paws.length }),
  };
}
