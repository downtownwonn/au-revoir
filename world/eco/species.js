// Au revoir - ecosystem species: appearance (paper parts) + behaviour (state machine) per creature kind.
// Each export: { name, create(ctx, cfg, rng) } -> { agents, count, update(dt, frame), setVisible(on), setCount(n), drawCalls }
// Sizes are in world units of the garden (the dog = 3.6 tall); every creature stays far smaller than the dog.
import * as THREE from 'three';
import { paperMat, cardGeo, foldGeo, partSet, blotSet, tinyTex, range, smooth, lerp } from './core.js';
import { cuts } from '../base/papercraft/lib/paper-life.js';   // the papercraft skill's paper cuts (wing, birdWing)

const V = () => new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1);
const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1, order = 'YXZ') => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.clone().setFromEuler(E.set(rx, ry, rz, order)), S.clone().setScalar(s));
const C = (h) => new THREE.Color(h);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// main garden: landing spots held by one agent at a time (ctx.claims: spot -> agent)
// main garden: a landing spot is known by its position (butterflies and bees may hold separate copies of one flower)
const spotKey = (f) => f[0].toFixed(2) + ',' + f[2].toFixed(2);
const pickFar = (rng, list, from, minD = 0) => { const ok = list.filter((p) => Math.hypot(p[0] - from.x, p[2] - from.z) > minD); const L = ok.length ? ok : list; return L[Math.floor(rng() * L.length)]; };
// common per-species plumbing: count changes, visibility, view-based update throttling
function base(ctx, set, blots, agents, max, init) {
  let count = Math.min(max, init);
  return {
    get count() { return count; },
    setCount(n) { count = Math.max(0, Math.min(max, n | 0)); set.setCount(count); blots?.setCount(count); },
    setVisible(on) { for (const m of set.meshes) m.visible = on; if (blots) blots.mesh.visible = on; },
    // throttle: agents off-screen advance every 4th frame with the summed dt and skip their matrices
    tick(dt, frame, step, draw) { let updated = 0; for (let i = 0; i < count; i++) { const a = agents[i]; a.acc = (a.acc || 0) + dt; const vis = ctx.visible(a.pos, 1.5); if (!vis && (frame + i) % 4) continue; step(a, a.acc, i); ctx.constrain?.(a); a.acc = 0; updated++; if (vis) draw(a, i); else { set.hide(i); blots?.set(i, 0, 0, 0, 0); } } set.commit(); blots?.commit(); return { agents: count, updated }; },
  };
}

// ---------------------------------------------------------------------------------------------------------------- BIRD
// small songbirds (sparrow-like, 2-3 colour kinds). States: perch -> (look about) -> fly -> ground (hop, peck, look) ->
// fly -> perch; now and then away (out of the garden) and back. Hero (the dog) near a grounded bird: hops away / flies.
export const bird = { name: 'bird', create(ctx, cfg, rng) {
  const K = cfg.scale ?? ctx.map.scale ?? 1;   // creature size factor (map config)
  const max = cfg.max ?? 8, kinds = cfg.kinds;
  const W = cuts.birdWing().map(([x, y]) => [x * 0.26, y * 0.9]);
  const tailG = cardGeo([[-0.045, 0], [0.045, 0], [0.06, -0.16], [0, -0.13], [-0.06, -0.16]], { thick: 0.008 }).rotateX(-Math.PI / 2 + 0.25).translate(0, 0.01, -0.14);
  const legG = (x) => new THREE.BoxGeometry(0.012, 0.07, 0.012).translate(x, -0.035 - 0.07, 0.02);
  const torso = mergeGeos([foldGeo(0.11, 0.1, 0.17), tailG, legG(0.035), legG(-0.035)], [[1, 1, 1], [0.85, 0.85, 0.85], [0.75, 0.6, 0.5], [0.75, 0.6, 0.5]]);
  const headG = mergeGeos([foldGeo(0.075, 0.072, 0.075), new THREE.ConeGeometry(0.02, 0.06, 4).rotateX(Math.PI / 2).translate(0, -0.005, 0.085)], [[1, 1, 1], [1.7, 1.35, 0.6]]);
  const parts = [
    { name: 'torso', geo: torso, mat: paperMat('#ffffff', { vc: true }) },
    { name: 'belly', geo: foldGeo(0.085, 0.08, 0.12), mat: paperMat('#ffffff') },
    { name: 'head', geo: headG, mat: paperMat('#ffffff', { vc: true }) },
    { name: 'wingL', geo: cardGeo(W, { thick: 0.008 }).rotateX(-Math.PI / 2), mat: paperMat('#ffffff') },
    { name: 'wingR', geo: cardGeo(W, { thick: 0.008, mirror: true }).rotateX(-Math.PI / 2), mat: paperMat('#ffffff') },
  ];
  const set = partSet(ctx, parts, max, K), blots = blotSet(ctx, max), agents = [];
  for (let i = 0; i < max; i++) {
    const k = kinds[i % kinds.length], s = range(rng, [0.9, 1.1]);
    for (const [j, c] of [[0, k.back], [1, k.belly], [2, k.head], [3, k.wing], [4, k.wing]]) set.colour(j, i, C(c));
    const p = cfg.perches[(i * 5 + 3) % cfg.perches.length];
    agents.push({ kind: k.name, s, pos: new THREE.Vector3(p[0], p[1], p[2]), yaw: rng() * 6.28, state: 'perch', t: 0, dur: range(rng, [2, 12]), head: 0, headT: 0, headTimer: 0, pitch: 0, flap: 0, fold: 1, hop: 0, peck: 0, sub: 'look', subT: 0, from: V(), to: V(), ctrl: V(), target: null, groundY: 0 });
  }
  const B = base(ctx, set, blots, agents, max, cfg.count ?? 5);
  // FLOCKS: the active birds in groups of cfg.flockSize. A flock sits on one SITE (a fence top, a roof ridge, a crown, a
  // patch of lawn: each bird its own slot), stays a while, then all fly to the next site with small staggered starts and
  // one shared arc; on the ground each bird hops and pecks on its own within the patch. The dog near a grounded flock ->
  // the whole flock goes up to a far perch site. Now and then a flock leaves the garden together and comes back.
  const sites = cfg.sites, perchSites = sites.filter((x) => x.kind === 'perch');
  const siteDist = (site, p) => Math.hypot(site.c[0] - p.x, site.c[2] - p.z);
  let flocks = [];
  // main garden: a site held by another flock is not picked (falls back to any if all are held)
  const free = (list, f) => { const l = list.filter((x) => !flocks.some((o) => o !== f && o.site === x)); return l.length ? l : list; };
  const takeOff = (a, to, toState, apex) => { a.from.copy(a.pos); a.to.set(to[0], to[1], to[2]); const d = a.from.distanceTo(a.to); a.ctrl.copy(a.from).lerp(a.to, 0.5); a.ctrl.y = Math.max(a.from.y, a.to.y) + apex + d * 0.06;
    a.state = 'fly'; a.t = 0; a.dur = Math.max(1.2, d / 5.5) * range(rng, [0.95, 1.08]); a.next = toState; a.yaw = yawTo(a.from, a.to); };
  const slotsFor = (site, n) => { if (site.kind === 'ground') { const out = []; for (let k = 0; k < n; k++) { let p; for (let tries = 0; tries < 12; tries++) { const an = rng() * 6.28, rr = Math.sqrt(rng()) * site.r; p = [site.c[0] + Math.cos(an) * rr, 0, site.c[2] + Math.sin(an) * rr]; if (out.every((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) > 0.45 * K)) break; } p[1] = ctx.heightAt(p[0], p[2]); out.push(p); } return out; }
    const sl = site.slots.slice().sort(() => rng() - 0.5); return Array.from({ length: n }, (_, k) => { const b = sl[k % sl.length]; return k < sl.length ? b : [b[0] + (rng() - 0.5) * 0.3, b[1], b[2] + (rng() - 0.5) * 0.3]; }); };
  const flyFlock = (f, site, state) => { f.site = site; f.state = 'fly'; f.next = state; f.t = 0; const apex = range(rng, [1.4, 2.8]) * Math.min(2, K);
    const slots = site ? slotsFor(site, f.members.length) : null; const an = rng() * 6.28;
    f.members.forEach((a, k) => { a.pend = { to: slots ? slots[k] : [a.pos.x + Math.cos(an) * 45 + (rng() - 0.5) * 2, a.pos.y + 10, a.pos.z + Math.sin(an) * 45 + (rng() - 0.5) * 2], state, apex: apex + (rng() - 0.5) * 0.4 }; a.delay = k * 0.09 + rng() * 0.22; }); };
  const rebuild = () => { flocks = []; const fs = cfg.flockSize ?? 5, act = agents.slice(0, B.count); for (let k = 0; k < act.length; k += fs) { const members = act.slice(k, k + fs), site = perchSites[(k / fs * 3 + 1) % perchSites.length], slots = slotsFor(site, members.length);
    members.forEach((a, j) => { a.pos.set(...slots[j]); a.state = 'perch'; a.t = 0; a.pend = null; a.delay = 0; }); flocks.push({ members, site, state: 'perch', t: 0, dur: range(rng, [6, 14]) }); } };
  rebuild();
  const flockStep = (dt) => { for (const f of flocks) { f.t += dt;
    if (f.state === 'fly') { if (f.members.every((a) => !a.pend && a.state !== 'fly')) { f.state = f.next; f.t = 0; f.dur = f.state === 'away' ? range(rng, [10, 25]) : f.state === 'ground' ? range(rng, [8, 18]) : range(rng, [6, 16]); } continue; }
    const near = Math.min(...f.members.map((a) => Math.hypot(ctx.hero.x - a.pos.x, ctx.hero.z - a.pos.z)));
    const low = f.site && f.site.kind === 'perch' && f.site.c[1] - ctx.heightAt(f.site.c[0], f.site.c[2]) < 2.2;
    if ((f.state === 'ground' && near < (cfg.wary ?? 4.5)) || (low && near < (cfg.flee ?? 2.4))) { flyFlock(f, pickFar(rng, free(perchSites, f).map((x) => [x.c[0], x.c[1], x.c[2], x]), ctx.hero, 9)[3], 'perch'); continue; }   // the dog: up and away, together
    if (f.t < f.dur) continue;
    if (f.state === 'away') { const fp = free(perchSites, f); flyFlock(f, fp[Math.floor(rng() * fp.length)], 'perch'); continue; }
    const u = rng(); if (f.state === 'perch' && u < (cfg.awayChance ?? 0.12)) flyFlock(f, null, 'away');
    else if (f.state === 'perch' && u < 0.6) { const g = free(sites.filter((x) => x.kind === 'ground' && siteDist(x, ctx.hero) > 6), f); flyFlock(f, (g.length ? g : sites.filter((x) => x.kind === 'ground'))[Math.floor(rng() * Math.max(1, g.length))], 'ground'); }
    else { const p = free(perchSites.filter((x) => x !== f.site), f); flyFlock(f, p[Math.floor(rng() * p.length)], 'perch'); } } };
  const step = (a, dt) => {
    a.t += dt;
    if (a.pend) { a.delay -= dt; if (a.delay <= 0) { takeOff(a, a.pend.to, a.pend.state, a.pend.apex); a.pend = null; } }
    a.headTimer -= dt; if (a.headTimer <= 0) { a.headT = (rng() - 0.5) * 1.6; a.headTimer = range(rng, [0.35, 1.8]); } a.head = angLerp(a.head, a.headT, Math.min(1, dt * 18));
    if (a.state === 'perch') { a.fold = Math.min(1, a.fold + dt * 4); a.pitch = lerp(a.pitch, 0, dt * 5); }
    else if (a.state === 'ground') {
      a.fold = Math.min(1, a.fold + dt * 4); a.subT -= dt;
      if (a.subT <= 0) { const u = rng(); if (u < 0.45) { a.sub = 'peck'; a.subT = range(rng, [0.5, 1.4]); } else if (u < 0.75) { a.sub = 'look'; a.subT = range(rng, [0.6, 2]); } else { a.sub = 'hop'; a.subT = 0.28; a.yaw += (rng() - 0.5) * 1.6; const f = flocks.find((x) => x.members.includes(a)); if (f?.site?.kind === 'ground' && siteDist(f.site, a.pos) > f.site.r) a.yaw = yawTo(a.pos, new THREE.Vector3(f.site.c[0], 0, f.site.c[2])); a.hopFrom = a.pos.clone(); } }
      if (a.sub === 'peck') a.pitch = 0.55 * Math.max(0, Math.sin(a.t * 14)) ** 3; else a.pitch = lerp(a.pitch, 0, dt * 8);
      if (a.sub === 'hop' && a.hopFrom) { const p = 1 - a.subT / 0.28, d = 0.18 * K; a.pos.set(a.hopFrom.x + Math.sin(a.yaw) * d * p, 0, a.hopFrom.z + Math.cos(a.yaw) * d * p); a.pos.y = ctx.heightAt(a.pos.x, a.pos.z) + 0.07 * K * Math.sin(Math.PI * p); }
    } else if (a.state === 'fly') {
      const u = Math.min(1, a.t / a.dur), e = smooth(u), om = 1 - e;
      a.pos.set(om * om * a.from.x + 2 * om * e * a.ctrl.x + e * e * a.to.x, om * om * a.from.y + 2 * om * e * a.ctrl.y + e * e * a.to.y, om * om * a.from.z + 2 * om * e * a.ctrl.z + e * e * a.to.z);
      a.fold = Math.max(0, a.fold - dt * 6); const glide = Math.sin(a.t * 1.7 + a.s * 9) > 0.55;
      a.flap = glide ? lerp(a.flap, 0.15, dt * 6) : Math.sin(a.t * 2 * Math.PI * 9); a.pitch = lerp(a.pitch, -0.15, dt * 4);
      if (u >= 1) { a.state = a.next; a.t = 0; a.flap = 0; if (a.next === 'ground') { a.sub = 'look'; a.subT = 0.3 + rng() * 0.6; } }
    }
  };
  const loc = Array(5), M = new THREE.Matrix4();
  const draw = (a, i) => {
    if (a.state === 'away' && a.t > 0) { set.hide(i); blots.set(i, 0, 0, 0, 0); return; }
    M.compose(a.pos, Q.clone().setFromEuler(E.set(a.pitch, a.yaw, 0, 'YXZ')), S.clone().setScalar(a.s));
    const f = a.fold, fl = a.state === 'fly' ? a.flap : 0, hy = a.head;
    loc[0] = mat4(0, 0.14, 0); loc[1] = mat4(0, 0.11, 0.04); loc[2] = mat4(0, 0.24, 0.12, -a.pitch * 0.3, hy, 0);
    // wings: spread (flap about the body axis) in flight, folded back along the body at rest
    loc[3] = mat4(0.07, 0.17, 0.04, 0, lerp(0, 1.35, f), lerp(0.9 * fl, -0.25, f)); loc[4] = mat4(-0.07, 0.17, 0.04, 0, lerp(0, -1.35, f), lerp(-0.9 * fl, 0.25, f));
    set.write(i, M, loc);
    const gy = ctx.heightAt(a.pos.x, a.pos.z), h = a.pos.y - gy; blots.set(i, a.pos.x, gy, a.pos.z, h < 0.6 * K ? 0.35 * a.s * K : 0);
  };
  return { agents, get count() { return B.count; }, setVisible: B.setVisible, drawCalls: parts.length + 1, update: (dt, frame) => { flockStep(dt * 1); return B.tick(dt, frame, step, draw); }, setCount: (n) => { B.setCount(n); rebuild(); }, get flocks() { return flocks; } };
} };

// ----------------------------------------------------------------------------------------------------------- BUTTERFLY
// 3 kinds (colour + wing cut). fly (curving, never a circle: steering with drifting noise) -> approach a flower (slows)
// -> rest (wings open and close slowly) -> fly. A dog close to its flower makes it lift off; sometimes a wander point near
// the dog is chosen, so a butterfly may happen to pass by.
export const butterfly = { name: 'butterfly', create(ctx, cfg, rng) {
  const K = cfg.scale ?? ctx.map.scale ?? 1;   // creature size factor (map config)
  const max = cfg.max ?? 10, kinds = cfg.kinds;
  const SHAPE = { round: [0.9, 1.15], wing: [1, 1], long: [1.15, 0.95] };   // span x chord scale per kind (one shared wing cut)
  const wg = cuts.wing().map(([x, y]) => [x * 0.2, y * 0.2]);
  const parts = [{ name: 'body', geo: foldGeo(0.012, 0.012, 0.06), mat: paperMat('#4a3a3f') },
    { name: 'wL', geo: cardGeo(wg, { thick: 0.004 }).rotateX(-Math.PI / 2), mat: paperMat('#ffffff') }, { name: 'wR', geo: cardGeo(wg, { thick: 0.004, mirror: true }).rotateX(-Math.PI / 2), mat: paperMat('#ffffff') }];
  const set = partSet(ctx, parts, max, K), agents = [];
  for (let i = 0; i < max; i++) { set.colour(1, i, C(kinds[i % kinds.length].color)); set.colour(2, i, C(kinds[i % kinds.length].color)); const f = cfg.flowers[Math.floor(rng() * cfg.flowers.length)]; agents.push({ kind: i % kinds.length, pos: new THREE.Vector3(f[0], f[1] + 1, f[2]), vel: new THREE.Vector3(), yaw: rng() * 6.28, state: 'fly', t: 0, dur: range(rng, [3, 8]), target: null, wing: 0, ph: rng() * 100, nf: rng() * 100 }); }
  const B = base(ctx, set, null, agents, max, cfg.count ?? 5);
  const claim = (a, f) => { if (a.claimed && ctx.claims.get(a.claimed) === a) ctx.claims.delete(a.claimed); if (f) { const k = spotKey(f); ctx.claims.set(k, a); a.claimed = k; } };
  const freeFlowers = (a) => { const l = cfg.flowers.filter((f) => !ctx.claims.has(spotKey(f)) || ctx.claims.get(spotKey(f)) === a); return l.length ? l : cfg.flowers; };
  const newTarget = (a) => { if (rng() < (cfg.passByDog ?? 0.12) && ctx.hero.x < 1e5) { a.target = [ctx.hero.x + (rng() - 0.5) * 4, ctx.heightAt(ctx.hero.x, ctx.hero.z) + range(rng, [1.2, 2.4]), ctx.hero.z + (rng() - 0.5) * 4]; a.land = false; }
    else { a.target = pickFar(rng, freeFlowers(a), ctx.hero, cfg.avoidDog ?? 2.5); a.land = rng() < 0.75; claim(a, a.target); } };
  const step = (a, dt) => {
    a.t += dt; const hd = Math.hypot(ctx.hero.x - a.pos.x, ctx.hero.z - a.pos.z);
    if (a.state === 'rest') { a.wing = 0.75 + 0.55 * Math.sin(a.t * 2.2 + a.ph); if (a.t > a.dur || hd < (cfg.avoidDog ?? 2.5)) { a.state = 'fly'; a.t = 0; a.target = pickFar(rng, freeFlowers(a), ctx.hero, 5); a.land = true; claim(a, a.target); a.vel.set(0, 1.2, 0); } return; }
    if (!a.target) newTarget(a);
    const tg = new THREE.Vector3(...a.target), to = tg.clone().sub(a.pos), d = to.length();
    // steering: toward the target, plus a slow, drifting side wander and a bob (curved, irregular paths)
    const wander = new THREE.Vector3(Math.sin(a.t * 0.9 + a.nf) + 0.5 * Math.sin(a.t * 2.3 + a.ph), 0.6 * Math.sin(a.t * 1.7 + a.ph), Math.cos(a.t * 0.8 + a.nf * 1.3) + 0.5 * Math.sin(a.t * 1.9 + a.nf));
    const speed = a.land && d < 1.4 ? lerp(0.25, 1.1, d / 1.4) : 1.1;   // slow down onto a flower
    const want = to.normalize().multiplyScalar(speed).add(wander.multiplyScalar(d < 0.5 && a.land ? 0.05 : 0.55));
    a.vel.lerp(want, Math.min(1, dt * 2.2)); a.pos.addScaledVector(a.vel, dt); a.yaw = angLerp(a.yaw, Math.atan2(a.vel.x, a.vel.z), Math.min(1, dt * 4));
    const gy = ctx.heightAt(a.pos.x, a.pos.z); if (a.pos.y < gy + 0.4 && !(a.land && d < 0.6)) a.pos.y = gy + 0.4;
    // slow, peaceful wingbeats (~2.5-3.5 a second, was 7-9) with short glides on open wings now and then (user, 2026-11-29)
    { const fr = 2.5 + (0.5 + 0.5 * Math.sin(a.ph)), glide = Math.sin(a.t * 0.6 + a.ph * 3) > 0.6;
      a.wing = lerp(a.wing ?? 0.6, glide ? 0.55 : Math.sin(a.t * 2 * Math.PI * fr) * 0.9 + 0.35, Math.min(1, dt * (glide ? 3 : 12))); }
    if (d < 0.07 && a.land) { a.pos.copy(tg); a.state = 'rest'; a.t = 0; a.dur = range(rng, [3, 10]); a.vel.set(0, 0, 0); }
    else if (d < 0.3 && !a.land) a.target = null; else if (a.t > 25) { a.t = 0; a.target = null; }
  };
  const loc = Array(3), M = new THREE.Matrix4();
  const draw = (a, i) => { M.compose(a.pos, Q.clone().setFromEuler(E.set(a.state === 'rest' ? 0 : -0.25, a.yaw, 0, 'YXZ')), S);
    const sh = SHAPE[kinds[a.kind].shape] || SHAPE.wing, w = Math.min(1.45, a.wing);
    loc[0] = mat4(0, 0, 0); loc[1] = mat4(0.008, 0, 0, 0, 0, w).scale(new THREE.Vector3(sh[0], 1, sh[1])); loc[2] = mat4(-0.008, 0, 0, 0, 0, -w).scale(new THREE.Vector3(sh[0], 1, sh[1]));
    set.write(i, M, loc); };
  return { agents, get count() { return B.count; }, setCount: B.setCount, setVisible: B.setVisible, drawCalls: parts.length, update: (dt, frame) => B.tick(dt, frame, step, draw) };
} };

// ----------------------------------------------------------------------------------------------------------------- BEE
// search -> approach (decelerating) -> dwell (a little hover over the flower) -> move on (mostly within the same bed).
// Keeps its distance from the dog (never toward it).
export const bee = { name: 'bee', create(ctx, cfg, rng) {
  const K = cfg.scale ?? ctx.map.scale ?? 1;   // creature size factor (map config)
  const max = cfg.max ?? 6;
  const stripes = tinyTex(16, 8, (g, w, h) => { g.fillStyle = '#f1d27a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2f2c'; for (const x of [4, 8, 12]) g.fillRect(x, 0, 2, h); });
  const bodyGeo = foldGeo(0.045, 0.04, 0.065, 1); { const p = bodyGeo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getZ(i) / 0.065 + 1) / 2; uv[i * 2 + 1] = 0.5; } bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const wing = [[0, 0], [0.05, 0.03], [0.075, 0.0], [0.05, -0.02]];
  const parts = [{ name: 'body', geo: bodyGeo, mat: paperMat('#ffffff', { map: stripes }) },
    { name: 'wL', geo: cardGeo(wing, { thick: 0 }).rotateX(-Math.PI / 2), mat: paperMat('#f7f4ee', { opacity: 0.75 }) },
    { name: 'wR', geo: cardGeo(wing, { thick: 0, mirror: true }).rotateX(-Math.PI / 2), mat: paperMat('#f7f4ee', { opacity: 0.75 }) }];
  const set = partSet(ctx, parts, max, K), agents = [];
  for (let i = 0; i < max; i++) { const f = cfg.flowers[Math.floor(rng() * cfg.flowers.length)]; agents.push({ pos: new THREE.Vector3(f[0], f[1] + 0.5, f[2]), yaw: 0, state: 'search', t: 0, dur: 0, target: null, ph: rng() * 10, home: f }); }
  const B = base(ctx, set, null, agents, max, cfg.count ?? 3);
  const claim = (a, f) => { if (a.claimed && ctx.claims.get(a.claimed) === a) ctx.claims.delete(a.claimed); if (f) { const k = spotKey(f); ctx.claims.set(k, a); a.claimed = k; } };
  const freeFlowers = (a) => { const l = cfg.flowers.filter((f) => !ctx.claims.has(spotKey(f)) || ctx.claims.get(spotKey(f)) === a); return l.length ? l : cfg.flowers; };
  const next = (a) => { const near = cfg.flowers.filter((f) => Math.hypot(f[0] - a.pos.x, f[2] - a.pos.z) < (rng() < 0.7 ? 2.5 : 30) && Math.hypot(f[0] - ctx.hero.x, f[2] - ctx.hero.z) > (cfg.keepAway ?? 3));
    const nf = near.filter((f) => !ctx.claims.has(spotKey(f)) || ctx.claims.get(spotKey(f)) === a);
    a.target = nf.length ? nf[Math.floor(rng() * nf.length)] : pickFar(rng, freeFlowers(a), ctx.hero, cfg.keepAway ?? 3); claim(a, a.target); a.state = 'approach'; a.t = 0; };
  const step = (a, dt) => {
    a.t += dt;
    if (a.state === 'search' || !a.target) next(a);
    const tg = new THREE.Vector3(a.target[0], a.target[1] + 0.12 * K, a.target[2]);
    if (Math.hypot(tg.x - ctx.hero.x, tg.z - ctx.hero.z) < (cfg.keepAway ?? 3) && a.state !== 'approach') next(a);
    if (a.state === 'approach') {
      const to = tg.clone().sub(a.pos), d = to.length(), sp = Math.min(2.2, 0.35 + d * 1.4);   // decelerates as it closes in
      const away = new THREE.Vector3(a.pos.x - ctx.hero.x, 0, a.pos.z - ctx.hero.z), hd = away.length();
      const v = to.normalize().multiplyScalar(sp); if (hd < (cfg.keepAway ?? 3)) v.add(away.normalize().multiplyScalar(1.6));
      a.pos.addScaledVector(v, dt); a.pos.y += Math.sin(a.t * 9 + a.ph) * 0.004; a.yaw = angLerp(a.yaw, Math.atan2(v.x, v.z), Math.min(1, dt * 6));
      if (d < 0.05) { a.state = 'dwell'; a.t = 0; a.dur = range(rng, [1, 3.2]); }
    } else if (a.state === 'dwell') { a.pos.set(tg.x + 0.03 * Math.sin(a.t * 2.1 + a.ph), tg.y + 0.025 * Math.sin(a.t * 5.3), tg.z + 0.03 * Math.cos(a.t * 1.7)); if (a.t > a.dur) next(a); }
  };
  const loc = Array(3), M = new THREE.Matrix4();
  const draw = (a, i, t = a.t) => { M.compose(a.pos, Q.clone().setFromEuler(E.set(0, a.yaw, 0)), S); const w = 0.35 + 0.5 * Math.sin(t * 2 * Math.PI * 22);
    loc[0] = mat4(0, 0, 0); loc[1] = mat4(0.02, 0.035, 0, 0, 0, w); loc[2] = mat4(-0.02, 0.035, 0, 0, 0, -w); set.write(i, M, loc); };
  return { agents, get count() { return B.count; }, setCount: B.setCount, setVisible: B.setVisible, drawCalls: 3, update: (dt, frame) => B.tick(dt, frame, step, draw) };
} };

// ----------------------------------------------------------------------------------------------------------------- ANT
// a small column along a trail (path edge): move -> pause -> move; each ant its own speed and wobble, not a perfect line;
// some carry a leaf or petal crumb home. One merged geometry for the ant (head, thorax, abdomen, legs, antennae).
export const ant = { name: 'ant', create(ctx, cfg, rng) {
  const K = cfg.scale ?? ctx.map.scale ?? 1;   // creature size factor (map config)
  const max = cfg.max ?? 16;
  const g = []; const add = (geo) => g.push(geo.toNonIndexed());
  add(foldGeo(0.012, 0.011, 0.014).translate(0, 0.014, 0.03)); add(foldGeo(0.009, 0.009, 0.013).translate(0, 0.014, 0.008)); add(foldGeo(0.016, 0.014, 0.022).translate(0, 0.016, -0.022));
  for (const z of [-0.004, 0.008, 0.02]) for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.003, 0.003).rotateZ(s * 0.5).translate(s * 0.014, 0.008, z));
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.003, 0.003, 0.022).rotateY(s * 0.4).translate(s * 0.006, 0.022, 0.048));
  const merged = mergeGeos(g);
  const parts = [{ name: 'ant', geo: merged, mat: paperMat('#3d2c26') }, { name: 'crumb', geo: cardGeo(cuts.leaf().map(([x, y]) => [x * 0.045, y * 0.045]), { thick: 0 }).rotateX(-Math.PI / 2 + 0.4), mat: paperMat('#ffffff') }];
  const set = partSet(ctx, parts, max, K), agents = [];
  const trails = cfg.trails.map((pts) => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum[cum.length - 1] }; });
  const at = (tr, s) => { s = Math.max(0, Math.min(tr.len, s)); let i = 1; while (i < tr.cum.length - 1 && tr.cum[i] < s) i++; const u = (s - tr.cum[i - 1]) / ((tr.cum[i] - tr.cum[i - 1]) || 1); const a = tr.pts[i - 1], b = tr.pts[i]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[0] - a[0], b[1] - a[1])]; };
  // COLUMNS: ants in groups of cfg.groupSize, one group per trail section; the group has a head position along the trail
  // and its own pauses; each ant follows at its rank x gap, with its own small lag, side wobble and speed jitter (a loose
  // file, never a perfect line). Reversing at the trail ends turns the whole column; heading home some carry a crumb.
  const gs = cfg.groupSize ?? 6, groups = [];
  for (let i = 0; i < max; i++) { const gi = Math.floor(i / gs); if (!groups[gi]) { const tr = trails[gi % trails.length]; groups[gi] = { tr, s: tr.len * (0.2 + 0.6 * rng()), dir: rng() < 0.5 ? 1 : -1, sp: range(rng, [0.16, 0.22]) * K, pause: 0 }; }
    agents.push({ g: groups[gi], rank: i % gs, lag: range(rng, [0.85, 1.2]), lat: (rng() - 0.5) * 0.06 * K, ph: rng() * 10, carry: rng() < 0.45, pos: V(), yaw: 0, hold: 0 });
    set.colour(1, i, C(rng() < 0.5 ? '#8fb36b' : '#f2b8c4')); }
  const B = base(ctx, set, null, agents, max, cfg.count ?? 12);
  let lastT = -1;
  const groupStep = (dt) => { for (const g of groups) { if (g.pause > 0) { g.pause -= dt; continue; } g.s += g.dir * g.sp * dt; if (rng() < dt * 0.18) g.pause = range(rng, [0.4, 1.4]);
    const tail = (gs - 1) * 0.11 * K; if (g.dir > 0 && g.s >= g.tr.len) { g.dir = -1; g.s = g.tr.len; } else if (g.dir < 0 && g.s <= 0) { g.dir = 1; g.s = 0; } void tail; } };
  const step = (a, dt) => {
    const g = a.g; if (a.hold > 0) a.hold -= dt; else if (rng() < dt * 0.15) a.hold = range(rng, [0.1, 0.5]);   // an ant stops for a moment and catches up
    const gap = 0.11 * K * a.lag, sk = Math.max(0, Math.min(g.tr.len, g.s - g.dir * a.rank * gap - (a.hold > 0 ? g.dir * 0.05 * K : 0)));
    const [x, z, h] = at(g.tr, sk), w = a.lat + 0.02 * K * Math.sin(sk * 13 / K + a.ph), nx = Math.cos(h), nz = -Math.sin(h);
    a.pos.set(x + nx * w, ctx.heightAt(x, z) + 0.005, z + nz * w); a.yaw = h + (g.dir < 0 ? Math.PI : 0) + 0.25 * Math.sin(sk * 20 / K + a.ph);
  };
  const loc = [mat4(0, 0, 0), null], M = new THREE.Matrix4();
  const draw = (a, i) => { M.compose(a.pos, Q.clone().setFromEuler(E.set(0, a.yaw, 0)), S); loc[1] = a.carry && a.g.dir > 0 ? mat4(0, 0.04, 0.035) : null; set.write(i, M, loc); };
  return { agents, get count() { return B.count; }, setCount: B.setCount, setVisible: B.setVisible, drawCalls: 1, update: (dt, frame) => { groupStep(dt); return B.tick(dt, frame, step, draw); } };
} };
function mergeGeos(list, colours = null, withUv = false) { list = list.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; for (const g of list) n += g.attributes.position.count;
  const p = new Float32Array(n * 3), nr = new Float32Array(n * 3), c = colours ? new Float32Array(n * 3) : null, uv = withUv ? new Float32Array(n * 2) : null; let o = 0;
  list.forEach((g, k) => { g.computeVertexNormals(); const m = g.attributes.position.count; p.set(g.attributes.position.array, o * 3); nr.set(g.attributes.normal.array, o * 3);
    if (c) for (let i = 0; i < m; i++) c.set(colours[k], (o + i) * 3); if (uv && g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += m; });
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); if (c) m.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (uv) m.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return m; }

// ------------------------------------------------------------------------------------------------------------ LADYBUG
// on the top of a bush: crawl slowly over a small patch, stop, crawl on. No flight.
export const ladybug = { name: 'ladybug', create(ctx, cfg, rng) {
  const K = cfg.scale ?? ctx.map.scale ?? 1;   // creature size factor (map config)
  const max = cfg.max ?? 4;
  const dots = tinyTex(32, 16, (g, w, h) => { g.fillStyle = '#d4453c'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2222'; g.fillRect(w / 2 - 1, 0, 2, h); for (const [x, y] of [[7, 5], [10, 11], [22, 5], [25, 11], [16, 3]]) { g.beginPath(); g.arc(x, y, 2, 0, 6.3); g.fill(); } });
  const shell = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.04, 0.03, 0.048);
  const headG = foldGeo(0.018, 0.014, 0.014).translate(0, 0.008, 0.05); { const n = headG.attributes.position.count, uv = new Float32Array(n * 2).fill(0.5); for (let i = 0; i < n; i++) uv[i * 2] = 16.5 / 32; headG.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }   // the head samples the black mid-line of the dot texture
  const parts = [{ name: 'ladybug', geo: mergeGeos([shell, headG], null, true), mat: paperMat('#ffffff', { map: dots }) }];
  const set = partSet(ctx, parts, max, K), agents = [];
  for (let i = 0; i < max; i++) { const l = cfg.leaves[i % cfg.leaves.length]; agents.push({ home: l, pos: new THREE.Vector3(l[0], l[1] + 0.012 * K, l[2]),   /* a hair above the leaf card: never inside it */ yaw: rng() * 6.28, t: 0, pause: range(rng, [0, 3]), ph: rng() * 10 }); }
  const B = base(ctx, set, null, agents, max, cfg.count ?? 2);
  const step = (a, dt) => { a.t += dt; if (a.pause > 0) { a.pause -= dt; return; }
    a.yaw += (Math.sin(a.t * 0.9 + a.ph) * 0.9) * dt; const nx = a.pos.x + Math.sin(a.yaw) * 0.05 * K * dt, nz = a.pos.z + Math.cos(a.yaw) * 0.05 * K * dt;
    if (Math.hypot(nx - a.home[0], nz - a.home[2]) > (a.home[3] ?? 0.35)) a.yaw += Math.PI * 0.6; else { a.pos.x = nx; a.pos.z = nz; }
    if (rng() < dt * 0.3) a.pause = range(rng, [1, 4]); };
  const loc = [mat4(0, 0, 0)], M = new THREE.Matrix4();
  const draw = (a, i) => { M.compose(a.pos, Q.clone().setFromEuler(E.set(0, a.yaw, 0)), S); set.write(i, M, loc); };
  return { agents, get count() { return B.count; }, setCount: B.setCount, setVisible: B.setVisible, drawCalls: 1, update: (dt, frame) => B.tick(dt, frame, step, draw) };
} };
