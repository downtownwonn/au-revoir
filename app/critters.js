// AU REVOIR - creatures that answer the dog (2026-11-30), on the ecosystem's species interface (world/eco/core.js):
//   duck    a mother and her ducklings in a line, paddling round the lake / pond; when the dog comes to the water's edge
//           the family turns and swims out to the middle.          cfg: { count (families), water: [[x, z]], y }
//   rabbit  hops about the lawn / hill, stops to sniff, ears up; when the dog comes, bolts to the nearest bush and hides
//           there a while, then peeks out again.                   cfg: { count, spots: [[x, z]], bushes: [[x, z]] }
//   crab    sidles over the sand, stops, waves a claw; when the dog comes, digs in (sinks into the sand) and comes up
//           again later somewhere near.                            cfg: { count, spots: [[x, z]] }
//   frog    sits on a lily pad, now and then hops to the next; when the dog comes, plops into the water (a ripple) and
//           comes up later on another pad.                         cfg: { count, pads: [[x, z]], y, splash(x, z) }
import * as THREE from 'three';
import { paperMat, partSet } from '../world/eco/core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), BASE = new THREE.Matrix4();
const L = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const ell = (r, sx, sy, sz, seg = 10) => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)).scale(sx, sy, sz);
const dist = (a, h) => Math.hypot(a.x - h.x, a.z - h.z);
const angTo = (from, x, z) => Math.atan2(x - from.x, z - from.z);
const turnTo = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k); };
function species(name, partsOf, setup, step) {
  return { name, create(ctx, cfg, rng) {
    const parts = partsOf(cfg), n = cfg.max ?? cfg.count * 2, set = partSet(ctx, parts, n, (ctx.map.scale ?? 2) * (cfg.size ?? 1)), agents = [];
    for (let i = 0; i < n; i++) agents.push(setup(cfg, rng, i, ctx));
    const inst = { agents, count: cfg.count, drawCalls: parts.length,
      setVisible(on) { for (const m of set.meshes) m.visible = on; }, setCount(c) { inst.count = Math.min(n, c); set.setCount(inst.count); },
      update(dt) { for (let i = 0; i < n; i++) { if (i >= inst.count) { set.hide(i); continue; } const locals = step(agents[i], dt, ctx, cfg, rng, agents, i); if (!locals) set.hide(i); else { set.write(i, BASE, locals); if (locals.fade != null) fadeTo(set, i, locals.fade, cfg.fadeTo); } } set.commit(); return { agents: inst.count, updated: inst.count }; } };
    set.setCount(inst.count); return inst; } };
}
const WHITE = new THREE.Color(1, 1, 1), FC = new THREE.Color(), FT = new THREE.Color();
const fadeTo = (set, i, f, col = '#efe2c8') => { FT.set(col); for (let j = 0; j < set.meshes.length; j++) { if (set.meshes[j].name === 'hole') continue; const mc = set.meshes[j].material.color; FC.setRGB(FT.r / Math.max(0.05, mc.r), FT.g / Math.max(0.05, mc.g), FT.b / Math.max(0.05, mc.b)); set.colour(j, i, FC.lerpColors(WHITE, FC, f)); } };
const place = (a, y) => BASE.compose(V.set(a.pos.x, y, a.pos.z), Q.setFromEuler(E.set(0, a.yaw, 0)), ONE);

// ---- duck family ---------------------------------------------------------------------------------------------------------
export const duck = species('duck', (cfg) => cfg.baby ? [
  { name: 'body', geo: ell(0.2, 1, 0.85, 1.25), mat: paperMat('#f7e39a') }, { name: 'head', geo: ell(0.13, 1, 1, 1), mat: paperMat('#f9e9ac') }, { name: 'beak', geo: ell(0.07, 1.1, 0.4, 1.3), mat: paperMat('#f3c98a') },
  { name: 'tail', geo: new THREE.ConeGeometry(0.06, 0.12, 5).rotateX(-Math.PI / 2 - 0.5), mat: paperMat('#f5dc8e') }, { name: 'wing', geo: ell(0.12, 0.35, 0.55, 1.0), mat: paperMat('#f3d98a') },
] : [
  { name: 'body', geo: ell(0.2, 1, 0.75, 1.45), mat: paperMat('#f6efe2') }, { name: 'head', geo: ell(0.11, 1, 1, 1.05), mat: paperMat('#e8f0dc') },
  { name: 'beak', geo: ell(0.06, 1.1, 0.35, 1.4), mat: paperMat('#f3c98a') }, { name: 'tail', geo: new THREE.ConeGeometry(0.07, 0.16, 5).rotateX(-Math.PI / 2 - 0.5), mat: paperMat('#efe6d6') },
  { name: 'wing', geo: ell(0.15, 0.35, 0.55, 1.1), mat: paperMat('#e6dccb') },
], (cfg, rng, i) => { const p = cfg.water[Math.floor(rng() * cfg.water.length)]; return { pos: new THREE.Vector3(p[0], 0, p[1]), yaw: rng() * 6.28, to: null, t: 0, wait: 0, kids: Array.from({ length: 4 }, () => new THREE.Vector3(p[0], 0, p[1])), kidYaw: [0, 0, 0, 0], hist: [], flee: 0 }; },
(a, dt, ctx, cfg, rng, all, i) => {
  a.t += dt; const h = ctx.hero, near = dist(a.pos, h) < 6.5; a.v ??= 0; a.s ??= 0;
  a.flee -= dt;
  const dTo = a.to ? Math.hypot(a.to[0] - a.pos.x, a.to[1] - a.pos.z) : 0;
  const clearLine = (p) => { if (!cfg.blocked) return true; for (let k = 1; k <= 10; k++) { const u = k / 10; if (cfg.blocked(a.pos.x + (p[0] - a.pos.x) * u, a.pos.z + (p[1] - a.pos.z) * u)) return false; } return true; };
  const others = all.filter((b, j) => j !== i && j < (cfg.count ?? all.length));
  const awayOk = (p) => others.every((b) => Math.hypot(p[0] - b.pos.x, p[1] - b.pos.z) > 9 && Math.hypot((b.to ?? [1e9, 1e9])[0] - p[0], (b.to ?? [1e9, 1e9])[1] - p[1]) > 9);
  const close = others.find((b) => dist(a.pos, b.pos) < (a.init ? 9 : 14));
  if (close && !cfg.baby && (a.sepT = (a.sepT ?? 0) - dt) <= 0) {   // another family close: swim off, away from it
    let best = null, bd = -1; for (let k = 0; k < 30; k++) { const p = cfg.water[Math.floor(rng() * cfg.water.length)], d = Math.hypot(p[0] - close.pos.x, p[1] - close.pos.z); if (d > bd && Math.hypot(p[0] - a.pos.x, p[1] - a.pos.z) < 16 && clearLine(p)) { bd = d; best = p; } }
    if (best) { a.to = best; a.sepT = 4; a.flee = Math.max(a.flee, a.init ? 1.5 : 0); } if (!a.init) { a.pos.set(best ? best[0] : a.pos.x, 0, best ? best[1] : a.pos.z); a.hist.length = 0; } }
  a.init = 1;
  if (near && a.flee <= 0) { let best = null, bd = -1; for (let k = 0; k < 12; k++) { const p = cfg.water[Math.floor(rng() * cfg.water.length)], d = Math.hypot(p[0] - h.x, p[1] - h.z); if (d > bd && Math.hypot(p[0] - a.pos.x, p[1] - a.pos.z) < 14 && clearLine(p)) { bd = d; best = p; } } if (best) { a.to = best; a.flee = 4; } }
  if (!a.to || dTo < 0.7) { a.to = null; if ((a.wait -= dt) <= 0) { for (let k = 0; k < 24; k++) { const p = cfg.water[Math.floor(rng() * cfg.water.length)], d = Math.hypot(p[0] - a.pos.x, p[1] - a.pos.z); if (d > 2 && d < 11 && clearLine(p) && (cfg.baby || awayOk(p) || k > 18)) { a.to = p; break; } } a.wait = 2 + rng() * 4; } }
  const want = a.to ? (a.flee > 0 ? 1.5 : cfg.baby ? 0.45 : 0.55) * Math.min(1, 0.35 + dTo / 2.5) : 0;
  a.v += (want - a.v) * Math.min(1, dt * (a.flee > 0 ? 2 : 0.9));   // paddling: eases in and out, glides to a stop
  if (a.to) { const t = angTo(a.pos, a.to[0], a.to[1]); a.yaw = turnTo(a.yaw, t, dt * (0.9 + a.v * 1.2)); }
  const step = a.v * dt, nx = a.pos.x + Math.sin(a.yaw) * step, nz = a.pos.z + Math.cos(a.yaw) * step;
  if (cfg.blocked?.(nx + Math.sin(a.yaw) * 0.8, nz + Math.cos(a.yaw) * 0.8)) { a.to = null; a.v *= 0.5; } else { a.pos.x = nx; a.pos.z = nz; a.s += step; }
  { const l = a.hist[0]; if (!l || a.s - l[3] > 0.05) { a.hist.unshift([a.pos.x, a.pos.z, a.yaw, a.s]); if (a.hist.length > 140) a.hist.length = 140; } }   // the wake, by distance swum
  const y = (cfg.y ?? -0.15) + Math.sin(a.t * 2.2 + i) * 0.012, bob = Math.sin(a.t * 6 + i) * a.v * 0.06; place(a, y);
  return cfg.baby ? [L(0, 0.08, 0, bob), L(0, 0.27, 0.2, bob), L(0, 0.25, 0.33), L(0, 0.13, -0.24), L(0, 0.13, -0.02)]
    : [L(0, 0.08, 0, bob), L(0, 0.27, 0.24, bob), L(0, 0.24, 0.38), L(0, 0.13, -0.3), L(0, 0.13, -0.02)];
});
// the other ducklings ride along as separate small agents (one set per family member): simpler to give each its own
export const duckling = species('duckling', () => [{ name: 'kid', geo: ell(0.1, 1, 0.85, 1.25), mat: paperMat('#f7e39a') }, { name: 'kidHead', geo: ell(0.065, 1, 1, 1), mat: paperMat('#f9e9ac') }, { name: 'kidBeak', geo: ell(0.035, 1.1, 0.4, 1.3), mat: paperMat('#f3c98a') }],
  (cfg, rng, i) => ({ fam: Math.floor(i / 3), k: (i % 3) + 1, back: [1.3, 2.5, 4.1][i % 3] + rng() * 0.35, pos: new THREE.Vector3(), yaw: 0, t: 0 }),   // cfg.families = the mothers (set after creation)
  (a, dt, ctx, cfg) => { const fam = cfg.families?.[a.fam]; if (!fam || !fam.hist.length) return null; a.t += dt;
    const H = fam.hist, want = (fam.s ?? 0) - a.back; let k = 0; while (k < H.length - 1 && H[k + 1][3] > want) k++;
    const p0 = H[k], p1 = H[Math.min(H.length - 1, k + 1)], u = p0[3] === p1[3] ? 0 : Math.min(1, Math.max(0, (p0[3] - want) / (p0[3] - p1[3])));
    a.pos.set(p0[0] + (p1[0] - p0[0]) * u, 0, p0[1] + (p1[1] - p0[1]) * u); a.yaw = turnTo(a.yaw, p0[2] + Math.atan2(Math.sin(p1[2] - p0[2]), Math.cos(p1[2] - p0[2])) * u, Math.min(1, dt * 6)); place(a, (cfg.y ?? -0.15) - 0.03 + Math.sin(a.t * 3 + a.k) * 0.012); return [L(0, 0.05, 0), L(0, 0.15, 0.12), L(0, 0.14, 0.2)]; });

// ---- rabbit ----------------------------------------------------------------------------------------------------------------
export const rabbit = species('rabbit', () => [   // a crouched body: big round haunches behind, a smaller chest, the head held up
  { name: 'haunch', geo: ell(0.2, 1, 0.9, 1.05, 12), mat: paperMat('#ece4da') }, { name: 'chest', geo: ell(0.13, 0.95, 1, 0.95, 12), mat: paperMat('#f1eae1') },
  { name: 'head', geo: ell(0.1, 0.95, 0.9, 1.2, 12), mat: paperMat('#efe7dd') }, { name: 'earL', geo: ell(0.045, 0.55, 2.7, 0.3), mat: paperMat('#e8dcd2') }, { name: 'earR', geo: ell(0.045, 0.55, 2.7, 0.3), mat: paperMat('#e8dcd2') },
  { name: 'tail', geo: ell(0.055, 1, 1, 0.9), mat: paperMat('#fbf8f4') }, { name: 'nose', geo: ell(0.018, 1, 0.8, 0.6), mat: paperMat('#e9b1bc') },
  { name: 'eyes', geo: mergeGeometries([-1, 1].map((sd) => new THREE.SphereGeometry(0.02, 8, 6).translate(sd * 0.065, 0, 0))), mat: paperMat('#3f3a46') },
  { name: 'feet', geo: mergeGeometries([-1, 1].map((sd) => ell(0.04, 0.8, 0.45, 2.2).translate(sd * 0.09, 0, 0))), mat: paperMat('#f4eee6') },
  { name: 'paws', geo: mergeGeometries([-1, 1].map((sd) => ell(0.028, 0.8, 1.6, 1).translate(sd * 0.05, 0, 0))), mat: paperMat('#f4eee6') },
], (cfg, rng) => { const p = cfg.spots[Math.floor(rng() * cfg.spots.length)]; return { pos: new THREE.Vector3(p[0], 0, p[1]), yaw: rng() * 6.28, state: 'sit', t: 0, dur: 1 + rng() * 3, hop: 0, from: null, to: null, hide: null }; },
(a, dt, ctx, cfg, rng) => {
  a.t += dt; const h = ctx.hero, dh = dist(a.pos, h); let y = ctx.heightAt(a.pos.x, a.pos.z);
  let pitch = 0, st = 0, hp = 0, hy = 0, hz = 0, ear = 0, earSpread = 0.12, feet = 0, paws = 0, up = 0, nose = 0;
  if (a.state === 'sit') a.state = 'graze';
  const calm = a.state === 'graze' || a.state === 'look' || a.state === 'hop';
  if (a.state === 'freeze') a.run = 0;
  if (calm && dh < 6.5) { a.state = 'freeze'; a.t = 0; a.dur = 0.2 + rng() * 0.35; }
  const hopTo = (fast) => { a.ph = 0; a.T = fast ? 0.2 : 0.26; a.G = fast ? 0.05 : 0.16 + rng() * 0.12; a.len = fast ? 1.25 : 0.42 + rng() * 0.2; a.H = fast ? 0.2 : 0.09; };
  if (a.state === 'freeze') { ear = 0.3; up = 0.35; hp = -0.15; if (a.t > a.dur) {   // which way: away from the dog, to a bush on the far side if there is one
      const ax = a.pos.x - h.x, az = a.pos.z - h.z, al = Math.hypot(ax, az) || 1; let b = null, bd = 1e9;
      for (const q of cfg.bushes ?? []) { const d = Math.hypot(q[0] - a.pos.x, q[1] - a.pos.z), dot = ((q[0] - a.pos.x) * ax + (q[1] - a.pos.z) * az) / (d * al || 1); if (d < 16 && dot > 0.3 && d < bd) { bd = d; b = q; } }
      a.to = b ?? [a.pos.x + ax / al * 11, a.pos.z + az / al * 11]; a.hideAt = !!b; a.state = 'bolt'; a.t = 0; a.zig = 0; hopTo(true); } }
  else if (a.state === 'graze') { hp = 0.75; hy = -0.1; hz = 0.06; nose = Math.sin(a.t * 24) * 0.006; ear = -0.15 + Math.sin(a.t * 0.8) * 0.12; earSpread = 0.2;
    if (a.t > a.dur) { a.t = 0; if (rng() < 0.3) { a.state = 'look'; a.dur = 1.2 + rng() * 1.8; } else {
      const ang = a.yaw + (rng() - 0.5) * 2.4, L0 = 1.2 + rng() * 2; a.to = [a.pos.x + Math.sin(ang) * L0, a.pos.z + Math.cos(ang) * L0];
      if (!cfg.spots.some((p) => Math.hypot(p[0] - a.to[0], p[1] - a.to[1]) < 5)) a.to = cfg.spots[Math.floor(rng() * cfg.spots.length)]; a.state = 'hop'; hopTo(false); } } }
  else if (a.state === 'look') { const k = Math.min(1, a.t * 3, (a.dur - a.t) * 3); up = Math.max(0, k); ear = 0.3 * up; hp = -0.2 * up; nose = Math.sin(a.t * 20) * 0.005;   // up on the haunches, ears up, looking round
    a.yaw += Math.sin(a.t * 1.3) * dt * 0.4; if (a.t > a.dur) { a.state = 'graze'; a.t = 0; a.dur = 2 + rng() * 4; } }
  else if (a.state === 'hop' || a.state === 'bolt') { const fast = a.state === 'bolt', d = Math.hypot(a.to[0] - a.pos.x, a.to[1] - a.pos.z), cyc = a.T + a.G;
    a.ph += dt; const ph = a.ph % cyc, air = ph < a.T;
    if (!air) { let tgt = angTo(a.pos, a.to[0], a.to[1]); if (fast) { if (a.ph - a.zig > 0.7) { a.zig = a.ph; a.zo = (rng() - 0.5) * 1.1; } tgt += a.zo ?? 0; } a.yaw = turnTo(a.yaw, tgt, dt * (fast ? 14 : 7)); }
    else { const u = ph / a.T, v = a.len / a.T; a.pos.x += Math.sin(a.yaw) * v * dt; a.pos.z += Math.cos(a.yaw) * v * dt; y += Math.sin(u * Math.PI) * a.H;
      st = Math.sin(u * Math.PI); pitch = (u - 0.5) * (fast ? 0.7 : 0.5); feet = Math.max(0, 1 - u * 2) * 0.14; paws = Math.max(0, u * 2 - 1) * 0.1; }
    ear = fast ? -0.75 : -0.05; earSpread = fast ? 0.05 : 0.12; hp = fast ? 0.15 : 0;
    const bouts = fast ? 3 + (a.run ?? 0) % 2 : 2 + Math.floor((a.len * 10) % 3);
    if (d < (fast ? 0.7 : 0.35)) { a.t = 0; if (fast) { if (a.hideAt) { a.state = 'hidden'; a.dur = 6 + rng() * 6; } else { a.state = 'wary'; a.dur = 2.5 + rng() * 2; } } else { a.state = 'graze'; a.dur = 2 + rng() * 5; } }
    else if (!fast && a.ph > cyc * bouts && !air) { a.state = 'graze'; a.t = 0; a.dur = 1.5 + rng() * 4; }
    else if (fast && a.ph > cyc * bouts && !air) { a.run = (a.run ?? 0) + 1; if (a.run > 3) { a.run = 0; a.state = 'wary'; a.t = 0; a.dur = 3; } else { a.state = 'pause'; a.t = 0; a.dur = 0.35 + rng() * 0.3; } } }
  else if (a.state === 'pause') { ear = 0.2; up = 0.25; if (a.t > a.dur) { a.state = 'bolt'; a.t = 0; hopTo(true); } }
  else if (a.state === 'wary') { ear = -0.6; earSpread = 0.05; hp = 0.1; y -= 0.03; if (a.t > a.dur && dh > 8) { a.state = 'graze'; a.t = 0; a.dur = 2 + rng() * 3; } else if (dh < 4.5) { a.state = 'freeze'; a.t = 0; a.dur = 0.1; } }
  else if (a.state === 'hidden') { if (a.t > a.dur && dh > 9) { a.state = 'look'; a.t = 0; a.dur = 2; a.pos.x += Math.sin(a.yaw) * 1.1; a.pos.z += Math.cos(a.yaw) * 1.1; } else return null; }
  place(a, y);
  // the body pitches round its middle (take-off nose up, landing nose down) or rears up round the haunches (looking)
  const piv = up > 0 ? PIV.makeTranslation(0, 0.1, -0.12).multiply(new THREE.Matrix4().makeRotationX(-0.75 * up)).multiply(new THREE.Matrix4().makeTranslation(0, -0.1, 0.12))
    : PIV.makeTranslation(0, 0.17, 0).multiply(new THREE.Matrix4().makeRotationX(pitch)).multiply(new THREE.Matrix4().makeTranslation(0, -0.17, 0));
  const P = (l) => l && piv.clone().multiply(l), sx = 1 - st * 0.08, sz = 1 + st * 0.18;
  const headY = 0.33 + hy, headZ = 0.21 + hz + st * 0.04;
  const out = [L(0, 0.17, -0.06 - st * 0.04, 0, 0, 0, sx, 1 - st * 0.06, sz), L(0, 0.2, 0.12 + st * 0.05, -0.35, 0, 0, 1, 1, 1 + st * 0.1), L(0, headY, headZ, 0.2 + hp), L(-0.045, headY + 0.14 - Math.max(0, hp) * 0.08, headZ - 0.04, ear - 0.35, 0, earSpread), L(0.045, headY + 0.14 - Math.max(0, hp) * 0.08, headZ - 0.04, ear - 0.35, 0, -earSpread),
    L(0, 0.17, -0.27 - st * 0.05), L(0, headY - 0.01 - hp * 0.04, headZ + 0.12 + nose), L(0, headY + 0.03, headZ + 0.07), L(0, 0.02, -0.08 - feet, feet * 3), L(0, 0.05 - paws * 0.2, 0.17 + paws, -paws * 4)];
  return up > 0 || pitch !== 0 ? out.map(P) : out;
});
const PIV = new THREE.Matrix4();

// ---- crab ----------------------------------------------------------------------------------------------------------------
export const crab = species('crab', () => [
  { name: 'body', geo: ell(0.14, 1.25, 0.45, 0.95), mat: paperMat('#f3b3a2') }, { name: 'clawL', geo: ell(0.06, 1.1, 0.6, 0.8), mat: paperMat('#efa594') }, { name: 'clawR', geo: ell(0.06, 1.1, 0.6, 0.8), mat: paperMat('#efa594') },
  { name: 'legs', geo: mergeGeometries([-1, 1].flatMap((sd) => [-0.07, 0, 0.07].map((z) => new THREE.BoxGeometry(0.14, 0.018, 0.022).translate(0.07, 0, 0).rotateZ(-0.5).translate(0.12, 0.02, 0).rotateY(sd < 0 ? Math.PI : 0).translate(0, 0, z)))), mat: paperMat('#eeaa98') },   // six thin bent legs
  { name: 'eyes', geo: mergeGeometries([-1, 1].flatMap((sd) => [new THREE.CylinderGeometry(0.008, 0.01, 0.06, 4).translate(sd * 0.035, 0, 0), new THREE.SphereGeometry(0.018, 6, 5).translate(sd * 0.035, 0.035, 0)])), mat: paperMat('#6a5f6e') },
  { name: 'hole', geo: new THREE.CircleGeometry(0.16, 14).rotateX(-Math.PI / 2).scale(1.2, 1, 0.9), mat: paperMat('#bba684') },
], (cfg, rng) => { const p = cfg.spots[Math.floor(rng() * cfg.spots.length)]; return { pos: new THREE.Vector3(p[0] + (rng() - 0.5) * 3, 0, p[1] + (rng() - 0.5) * 3), yaw: rng() * 6.28, state: 'walk', t: 0, dur: 2, dir: 1, sink: 0 }; },
(a, dt, ctx, cfg, rng) => {
  a.t += dt; const h = ctx.hero;
  if (a.state !== 'under' && dist(a.pos, h) < 3.8) { a.state = 'dig'; a.t = 0; }
  if (a.state === 'walk') { const nx = a.pos.x + Math.cos(a.yaw) * a.dir * 0.5 * dt, nz = a.pos.z - Math.sin(a.yaw) * a.dir * 0.5 * dt; if (!cfg.onSand || cfg.onSand(nx, nz)) { a.pos.x = nx; a.pos.z = nz; } else a.dir = -a.dir;   // sideways, never off the sand
    if (a.t > a.dur) { a.state = 'rest'; a.t = 0; a.dur = 1 + rng() * 3; } }
  else if (a.state === 'rest') { if (a.t > a.dur) { a.state = 'walk'; a.t = 0; a.dur = 1 + rng() * 2.5; a.dir = rng() < 0.5 ? -1 : 1; if (rng() < 0.3) a.yaw += (rng() - 0.5) * 1.2; } }
  else if (a.state === 'dig') { a.sink = Math.min(1, a.sink + dt * 0.55); a.yaw += Math.sin(a.t * 22) * dt * 2.5; if (a.sink >= 1) { a.state = 'under'; a.t = 0; a.dur = 5 + rng() * 6; } }
  else if (a.state === 'under') { if (a.t > a.dur && dist(a.pos, h) > 6) { const p = cfg.spots[Math.floor(rng() * cfg.spots.length)]; a.pos.set(p[0] + (rng() - 0.5) * 2, 0, p[1] + (rng() - 0.5) * 2); a.state = 'up'; a.t = 0; } }
  else if (a.state === 'up') { a.sink = Math.max(0, a.sink - dt * 0.7); a.yaw += Math.sin(a.t * 20) * dt * 2; if (a.sink <= 0) { a.state = 'rest'; a.t = 0; a.dur = 1; } }
  place(a, ctx.heightAt(a.pos.x, a.pos.z) - a.sink * 0.22); if (a.sink > 0) BASE.scale(V.setScalar(1 - Math.min(1, a.sink) * 0.55)); const wave = a.state === 'rest' ? Math.max(0, Math.sin(a.t * 4)) * 0.5 : 0, step = a.state === 'walk' ? Math.sin(a.t * 18) * 0.03 : 0;
  const hole = a.state === 'under' ? L(0, a.sink * 0.22 + 0.012, 0, 0, 0, 0, 0.5 + Math.min(1, a.sink) * 0.6, 1, 0.5 + Math.min(1, a.sink) * 0.6) : null;   // the hole it digs (in sand coordinates: lifted back by its sink)
  if (a.state === 'under') { if (a.t >= 0) return null; const k = 1 - a.t / 2.2, o = [null, null, null, null, null, L(0, 0.234, 0, 0, 0, 0, 1.1 * k, 1, 1.1 * k)]; o.fade = 0; return o; }   // the hole fills in
  const out = [L(0, 0.08 + step, 0, a.sink * 0.5, 0, 0), L(-0.21, 0.1, 0.12, 0, 0.4, wave), L(0.21, 0.1, 0.12, 0, -0.4), L(0, 0.04, 0, 0, 0, step * 2), L(0, 0.17, 0.08), hole]; out.fade = Math.min(1, a.sink * a.sink * 1.1); return out;   // fades into the sand as it sinks
});

// ---- frog ----------------------------------------------------------------------------------------------------------------
export const frog = species('frog', () => [
  { name: 'body', geo: ell(0.13, 1.05, 0.7, 1.15), mat: paperMat('#b7d79a') }, { name: 'eyes', geo: mergeGeometries([-1, 1].map((sd) => new THREE.SphereGeometry(0.045, 10, 8).translate(sd * 0.065, 0, 0))), mat: paperMat('#d6eabf') },
  { name: 'pupils', geo: mergeGeometries([-1, 1].map((sd) => new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1, 0.5).translate(sd * 0.068, 0.005, 0.036))), mat: paperMat('#4f4a58') }, { name: 'legs', geo: ell(0.06, 3.4, 0.45, 1.2), mat: paperMat('#a8cc8a') }, { name: 'belly', geo: ell(0.1, 1, 0.4, 1), mat: paperMat('#eef3d8') },
], (cfg, rng) => { const p = cfg.pads[Math.floor(rng() * cfg.pads.length)]; return { pos: new THREE.Vector3(p[0], 0, p[1]), yaw: rng() * 6.28, state: 'sit', t: 0, dur: 3 + rng() * 6, from: null, to: null }; },
(a, dt, ctx, cfg, rng) => {
  a.t += dt; const h = ctx.hero, padY = (cfg.y ?? -0.15) + 0.06; let y = padY, crouch = 1;
  if ((a.state === 'sit' || a.state === 'jump') && dist(a.pos, h) < 4.2 && a.state !== 'dive') { a.state = 'dive'; a.t = 0; a.from = a.pos.clone(); a.yaw = angTo(h, a.pos.x, a.pos.z); }
  if (a.state === 'sit') { crouch = 1 + Math.sin(a.t * 3) * 0.04; if (a.t > a.dur) { let best = null; for (let k = 0; k < 8; k++) { const p = cfg.pads[Math.floor(rng() * cfg.pads.length)], d = Math.hypot(p[0] - a.pos.x, p[1] - a.pos.z); if (d > 0.5 && d < 3.5) { best = p; break; } }
      if (best) { a.state = 'jump'; a.t = 0; a.from = a.pos.clone(); a.to = best; a.yaw = angTo(a.pos, best[0], best[1]); } else { a.t = 0; a.dur = 3; } } }
  else if (a.state === 'jump') { const u = Math.min(1, a.t / 0.5); a.pos.x = a.from.x + (a.to[0] - a.from.x) * u; a.pos.z = a.from.z + (a.to[1] - a.from.z) * u; y = padY + Math.sin(u * Math.PI) * 0.6; crouch = 0.8; if (u >= 1) { a.state = 'sit'; a.t = 0; a.dur = 3 + rng() * 7; } }
  else if (a.state === 'dive') { const u = Math.min(1, a.t / 0.45); a.pos.x = a.from.x + Math.sin(a.yaw) * u * 1.2; a.pos.z = a.from.z + Math.cos(a.yaw) * u * 1.2; y = padY + Math.sin(u * Math.PI) * 0.4 - u * 0.4;
    if (u >= 1) { cfg.splash?.(a.pos.x, a.pos.z); a.state = 'under'; a.t = 0; a.dur = 6 + rng() * 8; } }
  else if (a.state === 'under') { if (a.t > a.dur && dist(a.pos, h) > 7) { const p = cfg.pads[Math.floor(rng() * cfg.pads.length)]; a.pos.set(p[0], 0, p[1]); a.state = 'sit'; a.t = 0; a.dur = 4; } else return null; }
  place(a, y);
  return [L(0, 0.08, 0, -0.25, 0, 0, 1, crouch, 1), L(0, 0.17, 0.08), L(0, 0.17, 0.08), L(0, 0.03, -0.04), L(0, 0.04, 0.03)];
});

// ---- turtle ----------------------------------------------------------------------------------------------------------------
export const turtle = species('turtle', () => [
  { name: 'shell', geo: new THREE.SphereGeometry(0.15, 12, 6, 0, 6.29, 0, Math.PI / 2).scale(1, 0.55, 1.2), mat: paperMat('#a9b78a') },
  { name: 'rim', geo: new THREE.CylinderGeometry(0.155, 0.16, 0.025, 14).scale(1, 1, 1.2), mat: paperMat('#d9cf9e') },
  { name: 'plates', geo: mergeGeometries([[0, 0.083, 0], [0, 0.07, 0.09], [0, 0.07, -0.09], [0.08, 0.06, 0.03], [-0.08, 0.06, 0.03], [0.08, 0.06, -0.06], [-0.08, 0.06, -0.06]].map(([x, y, z]) => new THREE.CylinderGeometry(0.04, 0.045, 0.012, 6).rotateX((z > 0 ? -1 : z < 0 ? 1 : 0) * 0.35).rotateZ(-x * 4).translate(x, y, z))), mat: paperMat('#8fa074') },
  { name: 'head', geo: ell(0.045, 1, 0.9, 1.35, 10), mat: paperMat('#b7c79a') },
  { name: 'flippers', geo: mergeGeometries([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => ell(0.035, 1.4, 0.35, 0.8, 6).translate(sx * 0.14, 0, sz * 0.1))), mat: paperMat('#b7c79a') },
  { name: 'eyes', geo: mergeGeometries([-1, 1].map((sd) => new THREE.SphereGeometry(0.009, 6, 4).translate(sd * 0.03, 0.012, 0.03))), mat: paperMat('#4f4a58') },
], (cfg, rng) => { const p = cfg.water[Math.floor(rng() * cfg.water.length)]; return { pos: new THREE.Vector3(p[0], 0, p[1]), yaw: rng() * 6.28, state: 'still', t: 0, dur: 8 + rng() * 20, to: null, v: 0 }; },
(a, dt, ctx, cfg, rng, all, i) => {
  a.t += dt; const h = ctx.hero; let paddle = 0, headOut = 1;
  if (a.state === 'still' && dist(a.pos, h) < 3.5) { a.state = 'dive'; a.t = 0; }
  if (a.state === 'still') { headOut = 0.8 + Math.sin(a.t * 0.4 + i) * 0.2; if (a.t > a.dur) { for (let k = 0; k < 20; k++) { const p = cfg.water[Math.floor(rng() * cfg.water.length)], d = Math.hypot(p[0] - a.pos.x, p[1] - a.pos.z);
      let ok = d > 2 && d < 8; for (let q = 1; ok && q <= 8; q++) ok = !cfg.blocked?.(a.pos.x + (p[0] - a.pos.x) * q / 8, a.pos.z + (p[1] - a.pos.z) * q / 8); if (ok) { a.to = p; a.state = 'swim'; a.t = 0; break; } } a.dur = 10 + rng() * 25; if (a.state !== 'swim') a.t = 0; } }
  else if (a.state === 'swim') { const d = Math.hypot(a.to[0] - a.pos.x, a.to[1] - a.pos.z); a.v += (Math.min(0.35, d * 0.3) - a.v) * Math.min(1, dt); a.yaw = turnTo(a.yaw, angTo(a.pos, a.to[0], a.to[1]), dt * 1.2);
    a.pos.x += Math.sin(a.yaw) * a.v * dt; a.pos.z += Math.cos(a.yaw) * a.v * dt; paddle = Math.sin(a.t * 4); if (d < 0.3 || a.t > 40) { a.state = 'still'; a.t = 0; a.v = 0; } }
  else if (a.state === 'dive') { if (a.t > 0.6) { a.state = 'gone'; a.t = 0; } }
  else if (a.state === 'gone') { if (a.t > 8 && dist(a.pos, h) > 7) { a.state = 'still'; a.t = 0; } else return null; }
  const sink = a.state === 'dive' ? a.t * 0.4 : 0; place(a, (cfg.y ?? -0.15) - 0.03 - sink + Math.sin(a.t * 1.2 + i) * 0.006);
  return [L(0, 0.02, 0), L(0, 0.02, 0), L(0, 0.02, 0), L(0, 0.03 + headOut * 0.03, 0.2 + headOut * 0.04, -0.2), L(0, 0.0, 0, 0, paddle * 0.3, 0), L(0, 0.03 + headOut * 0.03, 0.24 + headOut * 0.04)];
});
