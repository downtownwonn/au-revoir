// Au revoir - interaction: the dog's own BEHAVIOUR. Needs (stamina, social, boredom, thirst, bond) + the dog's LIFE PROFILE
// (profile.js: traits, habits, likes, rhythm, how it answered its name, how it showed affection) pick what it does next and
// how it answers. Each behaviour is a generator that yields a wait (seconds) or a predicate (t) => done.
// The dog has its own will: a user request (touch -> choice) is answered by its state and character, and it may say no.
// Transitions: it looks where it is going before it goes, turns with small steps (turn.js), gets up in stages, and pauses
// between one thing and the next. Breed / map independent (scene act / goTo / walk, the animator, world-rules, affordances).
import * as THREE from 'three';
import { mul } from './traits.js';
import { createNav } from './nav.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const chance = (p) => Math.random() < p;
// time of day -> activity for each rhythm (1 = as usual)
const RHYTHM = {
  '': { dawn: 0.8, morning: 1, day: 1, dusk: 0.9, night: 0.5 },
  morning: { dawn: 1.2, morning: 1.5, day: 1.1, dusk: 0.7, night: 0.35 },
  evening: { dawn: 0.6, morning: 0.8, day: 1, dusk: 1.5, night: 0.7 },
  sleepy: { dawn: 0.5, morning: 0.7, day: 0.7, dusk: 0.6, night: 0.35 },
};

export function createBrain(o) {
  const { dog, an, act, walk, rules, look, aff, ripples, camera, turn, getEnv = () => ({}), say = () => {}, onState = () => {} } = o;
  let P = o.profile, T = P.traits;
  const H = (h) => P.habits?.includes(h);
  const need = { stamina: 0.8, social: 0.4, boredom: 0.3, thirst: 0.2, bond: 0.5 };
  const recent = new Set(), recentQ = [];
  const remember = (obj) => { recent.add(obj); recentQ.push(obj); if (recentQ.length > 4) recent.delete(recentQ.shift()); };
  let cur = null, curName = 'idle', curPri = 0, wait = null, wt = 0, asleep = false, lastName = '', menuOpen = false, lastEnv = getEnv(), drink = 0, eyeCool = 10, clock = 0, calmUntil = 0;
  const history = [];   // the last few things it did (so it does not do the same thing over and over)
  const counts = {};
  const v3 = new THREE.Vector3();
  const pos = () => dog.position;
  const userPt = () => camera.position;
  const E = () => getEnv();
  const activity = () => (RHYTHM[P.rhythm] || RHYTHM[''])[E().time] ?? 1;
  const tiltP = (p) => p * (H('tilter') ? 2.2 : 1) * mul(T.curiosity, 0.7, 1.3);
  const posture = () => an.posture;
  const standing = () => posture() === 'stand';

  // ---- routes (its own nav: roomy ground, arches and bridges passable) -----------------------------------------------
  const WIDE = o.wide ?? 1.8, roam = o.roam || (() => true);
  const nav = createNav(rules, { r: o.body.r, wide: WIDE, waterSd: o.rulesWaterSd, external: o.navExternal ?? null }); nav.build();   // navExternal: the map's planner (app/)
  const pathTo = (x, z) => nav.findPath(pos().x, pos().z, x, z);
  const until = (fn, max = 20) => (t) => fn() || t > max;
  function startPath(p, gait) { const g = p[p.length - 1]; walk.gait = gait; walk.mode = 'go'; walk.path = p; walk.k = 1; walk.goal = g; walk.best = Infinity; walk.since = 0; an.standUp(); an.setGait(gait); }
  const arrived = (g) => until(() => { if (walk.mode !== 'go') return true; if (Math.hypot(g[0] - pos().x, g[1] - pos().z) < 1.1) { act('stop'); return true; } return false; }, 25);
  const stopMove = () => { if (walk.mode !== 'idle') act('stop'); };
  const wakeUp = () => { if (asleep) { act('wake'); asleep = false; } };
  /** get up in stages: eyes / head first, then the body; a stretch after lying if that was its way */
  function* rise() {
    if (asleep) { act('wake'); asleep = false; yield 1.1; }
    if (standing()) return;
    const wasLying = /lie|doze|curl/.test(posture());
    yield rnd(0.2, 0.6); act('stand'); yield until(standing, 3);
    if (wasLying && (H('stretcher') || chance(0.25))) { act('stretch'); yield 3.4; }
  }
  // ---- bridges (world-rules decks): a route over one = go to its entrance, then cross in one straight run -------------
  // (its own straight line, turn.drive: no weaving between the rails, no stops, no other business half way over)
  const solidSd = (x, z) => { let s = Infinity; for (const f of rules.solids) { const v = rules.sdGround(f, x, z); if (v < s) s = v; } return s; };
  const lines = new Map();
  function deckLine(d) {   // the clearest line along the deck (offset across) and how far it runs on straight past each end
    let L = lines.get(d); if (L) return L;
    const r = o.body.r, P = (u, w) => [d.x + d.dx * u + d.dz * w, d.z + d.dz * u - d.dx * w], lim = Math.max(0, d.inner - r - 0.15);
    let bw = 0, bc = -Infinity;
    for (let w = -lim; w <= lim + 1e-6; w += 0.1) { let c = Infinity; for (let u = -d.half - 1.5; u <= d.half + 1.5; u += 0.5) c = Math.min(c, solidSd(...P(u, w)));
      if (c > bc + 0.02 || (Math.abs(c - bc) <= 0.02 && Math.abs(w) < Math.abs(bw))) { bc = Math.max(bc, c); bw = w; } }
    const ext = {}; for (const s of [-1, 1]) { let e = 0.8;
      for (let t = 0.8; t <= 3.6; t += 0.2) { const [x, z] = P(s * (d.half + t), bw); if (solidSd(x, z) < r * 1.05 || (o.rulesWaterSd && o.rulesWaterSd(x, z) < r)) break; if (nav.isRoomy(x, z)) e = t; }
      ext[s] = e; }
    L = { w: bw, ext, at: (u) => P(u, bw) }; lines.set(d, L); return L;
  }
  /** the first bridge a path really crosses: { from, to } (from = null when it starts on the deck) or null */
  function crossingOf(p) {
    const S = []; for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
      for (let k = 0; k < n; k++) S.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    S.push(p[p.length - 1]);
    const i0 = S.findIndex((q) => rules.deckAt(q[0], q[1])); if (i0 < 0) return null;
    const d = rules.deckAt(S[i0][0], S[i0][1]).deck, uOf = (q) => (q[0] - d.x) * d.dx + (q[1] - d.z) * d.dz;
    let i1 = i0; while (i1 < S.length && rules.deckAt(S[i1][0], S[i1][1])?.deck === d) i1++;
    const inn = i0 > 0 ? Math.sign(uOf(S[i0 - 1])) : 0, out = i1 < S.length ? Math.sign(uOf(S[i1])) : 0;
    if (inn && inn === out) return null;   // only clips a corner of it
    const L = deckLine(d), s = inn || -out || -1;
    return { from: inn ? L.at(inn * (d.half + L.ext[inn])) : L.at(Math.max(-d.half, Math.min(d.half, uOf([pos().x, pos().z])))),
      to: out ? L.at(out * (d.half + L.ext[out])) : L.at(Math.max(-d.half, Math.min(d.half, uOf(p[p.length - 1])))), s };
  }
  let crossing = false;
  function* setOff(p, gait, glance) {   // glance at the way, turn with small steps if it is behind, then walk
    const [nx, nz] = p[1];
    if (glance && chance(0.75)) { look.set(new THREE.Vector3(nx, pos().y + 1, nz)); yield rnd(0.35, 0.7); }
    if (Math.abs(turn.angleTo(nx, nz)) > 1.1) { stopMove(); yield turn.pivotToward(nx, nz); yield 0.1; }
    look.set(null); startPath(p, gait);
  }
  const dist = (q) => Math.hypot(q[0] - pos().x, q[1] - pos().z);
  /** go somewhere like a dog: glance, turn if needed, walk; over a bridge: entrance -> one straight crossing -> on */
  function* go(x, z, gait = 'walk', { glance = true } = {}) {
    let p = pathTo(x, z); if (!p || p.length < 2 || !roam(...p[p.length - 1])) return false;
    yield* rise();
    if (an.tilting) yield until(() => !an.tilting, 1.6);   // [tilt-limit] a head tilt finishes before it sets off (else it eases out as it moves)
    const cr = crossingOf(p);
    if (cr) {
      if (dist(cr.from) > 0.9) {   // 1. to the entrance (it walks straight on into the crossing, no stop)
        const p1 = pathTo(...cr.from); if (!p1 || p1.length < 2) return false;
        yield* setOff(p1, gait, glance); yield until(() => walk.mode !== 'go' || dist(cr.from) < 0.9, 25); glance = false; }
      // 2. across: facing the bridge first if it came at it from the side
      if (Math.abs(turn.angleTo(...cr.to)) > 1.3) { stopMove(); yield turn.pivotToward(...cr.to); }
      if (walk.mode !== 'go') startPath([[pos().x, pos().z], cr.to], gait);
      crossing = true; look.set(new THREE.Vector3(cr.to[0], pos().y + 1, cr.to[1]));
      yield turn.drive(cr.from, cr.to); crossing = false; look.set(null);
      // 3. on to the goal without stopping
      if (Math.hypot(x - pos().x, z - pos().z) < 1.1) { stopMove(); return true; }
      p = pathTo(x, z); if (!p || p.length < 2) { stopMove(); return false; }
      if (crossingOf(p)) { stopMove(); return false; }   // (would go back over: done for now)
      startPath(p, gait); yield arrived(p[p.length - 1]); return true;
    }
    yield* setOff(p, gait, glance); yield arrived(p[p.length - 1]); return true;
  }
  function* turnTo(x, z) { if (Math.abs(turn.angleTo(x, z)) > 0.9) { if (!standing()) yield* rise(); yield turn.pivotToward(x, z); } }
  function* lieDown() {
    if (H('circleLie') && standing()) { const y = turn.facing(); yield turn.pivot(y + Math.PI * 0.95); yield turn.pivot(y + Math.PI * 1.9); yield 0.2; }
    act('lie'); yield until(() => posture() === 'lie', 3.5);
  }
  const freeNear = (x, z, r0, r1, bias = null) => { for (let i = 0; i < 10; i++) { let a = Math.random() * Math.PI * 2; if (bias != null) a = bias + rnd(-0.9, 0.9);
      const r = rnd(r0, r1), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (roam(px, pz) && !rules.deckAt(px, pz, 1) && pathTo(px, pz)) return [px, pz]; } return null; };
  const userDir = () => Math.atan2(userPt().x - pos().x, userPt().z - pos().z);
  const towardUser = (dist) => [pos().x + Math.sin(userDir()) * dist, pos().z + Math.cos(userDir()) * dist];
  const lookUser = () => look.set(() => userPt());
  const lookAt = (x, y, z) => look.set(new THREE.Vector3(x, y, z));
  const raining = () => E().weather === 'rain';
  const covered = () => rules.coverAt(pos().x, pos().z) > -Infinity;
  const wet = () => raining() && !covered() && P.rain !== 'like';
  const creature = (maxD) => { const list = aff.creatures(pos().x, pos().z, maxD); for (const c of list) if (c.kind === P.creature) { c.interest *= 2.5; } return list.sort((a, b) => b.interest / (1 + b.d) - a.interest / (1 + a.d))[0]; };
  const spotOf = (act, maxD, prefer) => { const list = aff.near(act, pos().x, pos().z, maxD, recent); return (prefer && list.find((s) => s.kind === prefer && chance(0.75))) || list[0]; };

  // ---- autonomous behaviours (score = how likely now; run = how it goes) -----------------------------------------------
  const B = {
    lookAround: { score: () => 0.45 * mul(T.confidence, 0.8, 1.2) * (H('lookout') ? 1.7 : 1), *run() {
      if (!/sit|lie|doze/.test(posture())) stopMove();
      const far = H('lookout') ? [10, 25] : [5, 15];
      for (let i = 0, n = Math.floor(rnd(2, 4)); i < n; i++) { const a = turn.facing() + rnd(-1.2, 1.2), d = rnd(...far); lookAt(pos().x + Math.sin(a) * d, rnd(0.5, 3), pos().z + Math.cos(a) * d); yield rnd(1.2, 2.6); }
      if (chance(tiltP(0.3))) { act('tilt'); yield 1.5; }
    } },
    wander: { score: () => (wet() ? 0.05 : 0.6) * need.stamina * (0.5 + need.boredom) * mul(T.energy, 0.5, 1.5) * activity(), *run() {
      const p = freeNear(pos().x, pos().z, 5, 14, H('followsMe') && chance(0.6) ? userDir() : null); if (!p) return;
      yield* go(p[0], p[1], chance(0.25 * mul(T.energy, 0.3, 2) * activity()) && need.stamina > 0.4 ? 'run' : 'walk'); need.boredom *= 0.6;
      if (chance(0.4)) { act('sniff'); yield 2; }
    } },
    sniffSpot: { score: () => (wet() ? 0.1 : 0.7) * mul(T.curiosity, 0.4, 2) * (H('sniffer') ? 1.8 : 1) * (0.6 + need.boredom), *run() {
      const s = spotOf('sniff', 22, P.spot === 'flowers' ? 'flowers' : null); if (!s) return; remember(s.obj);
      yield* go(s.x, s.z); yield* turnTo(s.x, s.z); lookAt(s.x, s.y, s.z); say(pick(['킁킁', '👃', '']));
      act('sniffGround'); yield rnd(3, 5) * mul(T.curiosity, 0.7, 1.5) * (H('sniffer') ? 1.4 : 1); need.boredom *= 0.4;
      if (chance(0.25)) { act('sniff'); yield 2; } if (chance(tiltP(0.3))) { act('tilt'); yield 1.4; }
    } },
    watchCreature: { score: () => { const c = creature(14); return c ? 0.6 * c.interest / (1 + c.d / 6) * mul(T.curiosity, 0.5, 1.6) * (H('watcher') || H('alert') ? 1.8 : 1) : 0; }, *run() {
      const c = creature(14); if (!c) return; wakeUp(); if (walk.mode !== 'idle') { act('stop'); yield 0.4; }
      look.set(() => c.pos); say(c.kind === P.creature ? '♡' : pick(['!', '👀', '?'])); yield rnd(1.2, 2);
      if (Math.abs(turn.angleTo(c.pos.x, c.pos.z)) > 1.2) yield* turnTo(c.pos.x, c.pos.z);
      yield rnd(1, 2.5);
      if (chance(tiltP(0.45))) { act('tilt'); yield 1.4; }
      const brave = mul(T.confidence, 0.4, 1.3), chase = 0.45 * mul(T.energy, 0.3, 1.8) * (H('watcher') ? 1.6 : 1) * (c.kind === P.creature ? 1.6 : 1) * brave;
      if (need.stamina > 0.35 && chance(chase)) {   // a short chase, then a play bow at it
        yield* go(c.pos.x, c.pos.z, 'run', { glance: false }); need.stamina -= 0.05; look.set(() => c.pos); an.playBow(); say('♪'); yield 2.2; act('stand'); yield 0.8; act('wag3'); yield 1.2;
      } else if (T.confidence < -0.3 && chance(0.5)) { act('wag0'); yield 0.6; const p = freeNear(pos().x, pos().z, 3, 5, userDir()); if (p) yield* go(p[0], p[1]); }   // a shy dog backs off toward you
      else yield rnd(1.5, 3);
      act('wag1');
    } },
    visitWater: { score: () => (!ripples || P.water === 'avoid' ? 0 : (0.25 + need.thirst) * (raining() ? 0.3 : 1) * (P.water === 'like' || P.spot === 'water' ? 2.5 : 1)), *run() {
      const p = ripples.waterPoint(pos().x, pos().z, 20, 0.3); if (!p) return;
      const [gx, gz] = ripples.grad(p[0], p[1]), sd = (x, z) => (o.rulesWaterSd ? o.rulesWaterSd(x, z) : 0);
      let ax = p[0], az = p[1]; for (let i = 0; i < 40 && sd(ax, az) < 4.2; i++) { ax += gx * 0.25; az += gz * 0.25; }   // the bank
      const rx = ax + gx * 4, rz = az + gz * 4;   // a run-up, so the last steps face the water
      if (Math.hypot(rx - pos().x, rz - pos().z) > 2.5) yield* go(rx, rz);
      yield* go(ax, az, 'walk', { glance: false });
      if (walk.mode === 'idle') { an.setGait('walk', { speed: 0.6 });   // (no pivot here: walking with no goal goes along the scene's heading)
        const reach = o.body.half + o.body.r;   // the last steps straight on, slower
        yield until(() => sd(pos().x + Math.sin(dog.rotation.y) * reach, pos().z + Math.cos(dog.rotation.y) * reach) < 0.3, 3.5); an.setGait('stand'); yield 0.6; }
      lookAt(p[0], 0, p[1]); say(P.water === 'like' ? '💦' : pick(['💧', '', '첨벙?'])); drink = P.water === 'like' ? 1.4 : 1; act('sniffGround'); yield rnd(3.5, 5); drink = 0; need.thirst = 0.05;
      if (P.water === 'like') { act('wag3'); an.playBow(); drink = 1; yield 2; drink = 0; act('stand'); yield 0.8; }
      if (chance(tiltP(0.3))) { act('tilt'); yield 1.4; }
    } },
    rest: { score: () => (1.15 - need.stamina) * mul(-T.energy, 0.5, 1.6) / activity() * (H('napper') || P.rhythm === 'sleepy' ? 1.8 : 1) * (E().time === 'night' ? 2 : 1) * (raining() && covered() ? 2 : 1), *run() {
      const prefer = ['bench', 'tree', 'cottage'].includes(P.spot) ? P.spot : null, s = spotOf('rest', 14, prefer);
      if (s && (chance(0.7) || s.kind === prefer)) { remember(s.obj); yield* go(s.x, s.z); }
      act('sit'); yield until(() => posture() === 'sit', 2.5); yield rnd(1.5, 3);
      if (chance(0.5 * mul(T.sociability, 0.4, 1.4))) { lookUser(); yield 1.5; look.set(null); }
      yield* lieDown(); yield rnd(3, 6);
      const sleepy = need.stamina < (H('napper') ? 0.6 : 0.45) || E().time === 'night';
      if (sleepy) { an.closeEyes({ mode: 'sleepy' }); yield 1.6; act('sleep'); asleep = true; say('💤'); yield until(() => need.stamina > 0.92 && E().time !== 'night', 90);
        act('wake'); asleep = false; yield rnd(1.2, 2.5); if (chance(0.5)) { lookUser(); yield 1.2; } }
      else yield rnd(4, 8) * (H('napper') ? 1.5 : 1);
    } },
    stretch: { score: () => 0.1 * (H('stretcher') ? 2 : 1), *run() { yield* rise(); act('stretch'); yield 3.5; } },
    mark: { score: () => (H('marker') ? 0.35 : 0.06) * (raining() ? 0.2 : 1), *run() {
      const s = spotOf('mark', 14); if (!s) return; remember(s.obj);
      yield* go(s.x, s.z); act('sniffGround'); yield 2.5; an.pee(chance(0.5) ? 'L' : 'R'); yield 4; act('sniff'); yield 1.5;
    } },
    favorite: { score: () => (P.spot && P.spot !== 'water' ? 0.3 : 0) * (wet() ? 0.2 : 1), *run() {   // its favourite place: go, settle, look about
      const s = aff.spots.filter((q) => q.kind === P.spot).sort((a, b) => Math.hypot(a.x - pos().x, a.z - pos().z) - Math.hypot(b.x - pos().x, b.z - pos().z))[0]; if (!s) return;
      yield* go(s.x, s.z); say(pick(['♡', '', '😌'])); act('sit'); yield 2.5; lookAt(s.x, s.top * 0.6, s.z); yield 2; look.set(null);
      if (chance(0.5)) { yield* lieDown(); yield rnd(5, 9); }
    } },
    checkIn: { score: () => need.social * mul(T.sociability, 0.3, 1.8) * (H('checkIn') ? 1.7 : 1) * (H('followsMe') ? 1.4 : 1), *run() {
      if (walk.mode !== 'idle') { act('stop'); yield 0.4; }
      lookUser(); yield 0.5; act('wag' + (T.sociability > 0.3 ? 3 : 2)); say(pick(['', '♡', '?'])); yield rnd(1.5, 3);
      if (chance(tiltP(0.45))) { act('tilt'); yield 1.4; }
      if (H('followsMe') && chance(0.6)) { const [x, z] = towardUser(rnd(2, 4)); yield* go(x, z); lookUser(); act('sit'); yield 2.5; }
      need.social *= 0.7; act('wag1');
    } },
    zoomies: { score: () => (need.stamina > 0.6 ? 0.3 : 0) * mul(T.energy, 0.2, 2) * activity() * (H('zoomies') ? 1.8 : 1) * (E().weather === 'snow' ? 2.2 : 1) * (raining() ? (P.rain === 'like' ? 2 : 0.1) : 1), *run() {
      yield* rise(); act('wag3'); say('♪'); an.playBow(); yield 1; act('stand'); yield 0.4; const c = [pos().x, pos().z];
      for (let i = 0; i < 3; i++) { const p = freeNear(c[0], c[1], 3, 7); if (p) yield* go(p[0], p[1], 'run', { glance: false }); }
      need.stamina -= 0.12; need.boredom = 0; act('sniff'); yield 1.5; act('wag1');
    } },
    shelter: { score: () => (raining() && !covered() ? (P.rain === 'like' ? 0.15 : P.rain === 'dislike' ? 6 : 3) : 0), *run() {
      say(P.rain === 'dislike' ? '😣' : '☔'); const s = aff.near('shelter', pos().x, pos().z, 30)[0]; if (!s) return;
      if (P.rain === 'dislike') act('wag0');
      yield* go(s.x, s.z, P.rain === 'dislike' ? 'run' : 'walk', { glance: false }); act('sit'); yield 3; yield* lieDown(); yield rnd(6, 10); act('wag1');
    } },
  };

  // ---- the map's own behaviours (2026-12-09, optional): o.extraBehaviours(kit) -> { name: { score: () => n, *run() } },
  // chosen like the dog's own (touch / name / shelter still interrupt them); kit = the brain's helpers. Absent = unchanged.
  if (o.extraBehaviours) Object.assign(B, o.extraBehaviours({ go, turnTo, lieDown, rise, until, lookAt, lookUser, wakeUp, look, turn, act, an, say, need, walk, aff, pos,
    env: E, profile: () => P, traits: () => T, rnd, pick, chance, standing }));

  // ---- the runner: a behaviour, then a short pause, then the next ----------------------------------------------------
  function* pause() {   // a breath between two things: calmer dogs linger longer; sometimes the eyes drift
    if (chance(0.45)) { const a = turn.facing() + rnd(-0.9, 0.9), d = rnd(4, 10); lookAt(pos().x + Math.sin(a) * d, rnd(0.3, 2), pos().z + Math.cos(a) * d); }
    yield rnd(0.6, 2) * mul(-T.energy, 0.6, 1.7); look.set(null);
  }
  function start(gen, name, pri = 1) { cur = gen; curName = name; curPri = pri; wait = null; wt = 0; counts[name] = (counts[name] || 0) + 1; step(); onState(); }
  function step() { if (!cur) return; let r; try { r = cur.next(); } catch (e) { console.warn('[interaction]', curName, e); r = { done: true }; }
    if (r.done) { const was = curName; cur = null; curPri = 0; curName = 'idle'; if (was !== 'pause') { lastName = was; history.push(was); if (history.length > 3) history.shift(); start(pause(), 'pause', 0.5); } else onState(); return; }
    wait = r.value; wt = 0; }
  const scores = () => Object.entries(B).map(([n, b]) => [n, Math.max(0, b.score())]);
  function choose() {
    const calm = clock < calmUntil, CALM = { rest: 1.6, checkIn: 1.5, lookAround: 1.3, zoomies: 0.2, wander: 0.6 };
    const list = scores().map(([n, v]) => { const k = history.lastIndexOf(n), rep = k < 0 ? 1 : [0.25, 0.45, 0.6][Math.min(2, history.length - 1 - k)];
      return [n, v * rep * (calm ? CALM[n] ?? 1 : 1) * rnd(0.7, 1.3)]; });
    const sum = list.reduce((s, [, v]) => s + v, 0); let r = Math.random() * sum;
    for (const [n, v] of list) { if ((r -= v) <= 0) return n; } return 'lookAround';
  }
  const interrupt = (gen, name, pri) => { if (pri < curPri || (crossing && pri < 3)) return false; crossing = false; turn.cancel(); drink = 0; look.set(null); if (pri >= 3) calmUntil = clock + 25; start(gen, name, pri); return true; };

  // ---- the user: touch -> the dog notices and looks; the menu shows the choices; the dog answers in its own way --------
  const ACCEPT = {
    pet: () => ((P.affection === 'independent' || T.sociability < -0.3) && need.social < 0.25 && chance(0.5)) ? '지금은 혼자 있고 싶은가 봐요' : null,
    praise: () => null,
    play: () => need.stamina < 0.3 ? '지금은 지쳐서 쉬고 싶어 해요' : asleep ? '자는 중이에요' : null,
    sleep: () => (need.stamina > (H('napper') ? 0.85 : 0.7) && E().time !== 'night') ? '아직 졸리지 않대요' : null,
  };
  const R = {
    *notice() {
      wakeUp(); if (walk.mode !== 'idle') { act('stop'); yield 0.3; }
      lookUser(); yield 0.4;   // eyes and head first
      if (Math.abs(turn.angleTo(userPt().x, userPt().z)) > 1.2 && !/lie|doze/.test(posture())) yield* turnTo(userPt().x, userPt().z);
      act('wag' + Math.max(1, Math.round(2 + T.sociability + (P.affection === 'clingy' ? 1 : 0)))); say(pick(['?', '!', '♡']));
      if (P.affection === 'clingy' && chance(0.6)) { const [x, z] = towardUser(2); yield* go(x, z, 'walk', { glance: false }); lookUser(); }
      yield until(() => !menuOpen, 10); if (curName === 'notice') act('wag1');   // nothing chosen: it goes on with its day
    },
    *pet() {
      lookUser(); act('sit'); yield until(() => posture() === 'sit', 2);
      if (P.affection === 'independent') { act('wag2'); an.closeEyes({ time: 0.3 }); yield 1.2; an.openEyes(); yield 0.6; say('', '잠깐은 좋았대요'); need.social = 0;
        const p = freeNear(pos().x, pos().z, 3, 6); if (p) yield* go(p[0], p[1]); return; }
      const clingy = P.affection === 'clingy';
      an.closeEyes({ time: 0.7 }); act(clingy ? 'wag4' : 'wag3'); say('♡'); yield rnd(2.4, 3.4) * (clingy ? 1.6 : 1); an.openEyes(); lookUser(); yield 0.5;
      if (chance(tiltP(0.6))) { act('tilt'); yield 1.6; }
      if (clingy) { yield* lieDown(); act('wag2'); yield 3; }   // stays right there with you
      need.social = 0; need.bond = clamp01(need.bond + 0.05); act('wag2'); yield 1.2;
    },
    *praise() { lookUser(); yield* rise(); act('wag4'); say('♥'); yield 0.6; act('tilt'); yield 1.6;
      if (need.stamina > 0.4 && T.energy > -0.3) { an.playBow(); yield 2; act('stand'); yield 1; } else { act('sit'); yield 2; }
      if (chance(tiltP(0.5))) { act('tilt'); yield 1.4; } need.social *= 0.3; need.bond = clamp01(need.bond + 0.05); act('wag2'); yield 1; },
    *play() { lookUser(); yield* rise(); an.playBow(); act('wag4'); say('♪'); yield 2.2; act('stand'); yield 0.5; const c = [pos().x, pos().z];
      if (P.play === 'bow') { for (let i = 0; i < 3; i++) { const p = freeNear(c[0], c[1], 1.5, 3); if (p) yield* go(p[0], p[1], 'run', { glance: false }); yield* turnTo(userPt().x, userPt().z); lookUser(); an.playBow(); yield 1.6; act('stand'); yield 0.4; } }
      else if (P.play === 'chase') { for (let i = 0; i < 2; i++) { const p = freeNear(c[0], c[1], 5, 9, userDir() + Math.PI); if (p) yield* go(p[0], p[1], 'run', { glance: false });   // runs off, looks back, comes back
          yield* turnTo(userPt().x, userPt().z); lookUser(); act('wag4'); yield 1; const [x, z] = towardUser(2); yield* go(x, z, 'run', { glance: false }); } }
      else for (let i = 0; i < 3; i++) { const p = freeNear(c[0], c[1], 3, 8); if (p) yield* go(p[0], p[1], 'run', { glance: false }); }
      const [x, z] = towardUser(1.5); yield* go(x, z); yield* turnTo(userPt().x, userPt().z); lookUser(); an.playBow(); yield 2; act('stand'); yield 1;
      need.stamina -= 0.2; need.social = 0; need.boredom = 0; need.bond = clamp01(need.bond + 0.05); act('wag2'); },
    *sleep() { lookUser(); act('sit'); yield 1.5; look.set(null); yield* lieDown(); yield 2; an.closeEyes({ mode: 'sleepy' }); yield 1.5; act('sleep'); asleep = true; say('💤');
      yield until(() => need.stamina > 0.95, 120); act('wake'); asleep = false; yield 1.5; if (H('stretcher') || chance(0.4)) { yield* rise(); act('stretch'); yield 3.5; } },
    *decline(msg) { say('…', msg); lookUser(); yield 1.2; look.set(null); act('wag1');
      if (asleep) return; const p = freeNear(pos().x, pos().z, 4, 8); if (p && chance(0.6)) yield* go(p[0], p[1]); else { act('sniff'); yield 2; } },
    *call(was) {
      const busy = ['sniffSpot', 'watchCreature', 'visitWater', 'favorite'].includes(was);
      if (asleep) { if (need.stamina > 0.5 || chance(P.call === 'always' ? 0.7 : 0.3)) { act('wake'); asleep = false; yield 1.2; lookUser(); yield 0.6; act('tilt'); yield 1.5; } else { say('💤'); yield 1; return; } }
      if (walk.mode !== 'idle') { act('stop'); yield 0.3; }
      lookUser(); say('!'); yield 0.7; if (chance(tiltP(0.6))) { act('tilt'); yield 1.4; }
      const base = P.call === 'always' ? 0.97 : P.call === 'selective' ? 0.35 : 0.75;
      const come = base * mul(T.sociability, 0.6, 1.2) * (0.6 + need.bond * 0.8) * (busy && P.call !== 'always' ? 0.6 : 1);
      if (chance(Math.min(0.98, come))) { const [x, z] = towardUser(rnd(3, 5)); yield* go(x, z, need.stamina > 0.5 && T.energy > -0.4 ? 'run' : 'walk', { glance: false });
        yield* turnTo(userPt().x, userPt().z); lookUser(); act('sit'); act('wag3'); say('♡'); yield 3; need.social = 0; }
      else { act('wag1'); say('', P.call === 'selective' ? '들었지만 지금은 오기 싫대요' : '이름은 들었지만 하던 걸 계속하고 싶대요'); yield 1.2; }
    },
  };

  const api = {
    nav, B, need, counts, _go: go,
    get name() { return curName; }, get asleep() { return asleep; }, get traits() { return T; }, get profile() { return P; },
    setProfile(p) { P = p; T = p.traits; },
    /** how likely each behaviour is right now (0..1, sums to 1): what this dog tends to do */
    preview() { const l = scores(), s = l.reduce((a, [, v]) => a + v, 0) || 1; return l.map(([n, v]) => [n, v / s]).sort((a, b) => b[1] - a[1]); },
    touch() { if (asleep && need.stamina < 0.5 && !(P.affection === 'clingy' && chance(0.5))) { say('💤', '곤히 자고 있어요'); return false; } menuOpen = true; interrupt(R.notice(), 'notice', 3); return true; },
    closeMenu() { menuOpen = false; },
    /** pet | praise | play | sleep: the dog decides */
    choose(kind) { menuOpen = false; const no = ACCEPT[kind]?.(); if (no) { interrupt(R.decline(no), 'decline', 3); return { accepted: false, msg: no }; } interrupt(R[kind](), kind, 3); return { accepted: true }; },
    callName() { const was = curName; interrupt(R.call(was), 'call', 3); },
    run(name) { if (B[name]) interrupt(B[name].run(), name, 2); },
    update(dt) {
      clock += dt;
      // needs
      const mv = walk.mode === 'go' ? (walk.gait === 'run' ? 2 : 1) : 0, still = mv === 0;
      need.stamina = clamp01(need.stamina - dt * (mv === 2 ? 0.02 : mv ? 0.006 : -0.004) * mul(-T.energy, 0.6, 1.4) + (asleep ? dt * 0.03 : 0));
      need.social = clamp01(need.social + dt * 0.004 * mul(T.sociability, 0.4, 1.6) * (P.affection === 'clingy' ? 1.5 : P.affection === 'independent' ? 0.6 : 1));
      need.boredom = clamp01(need.boredom + dt * (still ? 0.012 : 0.003) * mul(T.energy, 0.5, 1.5));
      need.thirst = clamp01(need.thirst + dt * (mv === 2 ? 0.008 : 0.002));
      // the environment: weather / time changes are noticed (an alert dog gets up to look)
      const env = getEnv();
      if (env.weather !== lastEnv.weather || env.time !== lastEnv.time) {
        const up = function* () { if (H('alert') || !/lie|doze/.test(posture())) { wakeUp(); stopMove(); }
          look.set(() => v3.set(pos().x + Math.sin(turn.facing()) * 6, pos().y + 14, pos().z + Math.cos(turn.facing()) * 6));
          say(env.weather === 'rain' ? (P.rain === 'like' ? '♪' : '☔') : env.weather === 'snow' ? '❄' : '?'); yield 2; if (chance(tiltP(0.6))) { act('tilt'); yield 1.5; } };
        if (!asleep || env.weather !== 'clear') interrupt(up(), 'notice-env', 2);
      }
      lastEnv = env;
      // a creature close by catches its eye (alert / watcher / its favourite: more often)
      if ((eyeCool -= dt) <= 0 && curPri < 1.5 && !asleep && chance(dt * 0.2 * (H('alert') || H('watcher') ? 2 : 1))) {
        const c = creature(4); if (c && c.interest >= 0.6 && curName !== 'watchCreature') { eyeCool = H('alert') ? 12 : 25; interrupt(B.watchCreature.run(), 'watchCreature', 1.5); } }
      // run
      if (cur) { wt += dt; const w = wait; const ok = typeof w === 'number' ? wt >= w : typeof w === 'function' ? w(wt) : true; if (ok) step(); }
      else { const n = choose(); start(B[n].run(), n, 1); }
      // ripples where the nose meets the water
      if (ripples) { look.headPos(v3); const a = turn.facing(); v3.x += Math.sin(a) * 0.7; v3.z += Math.cos(a) * 0.7; ripples.update(dt, v3, drink); }
    },
  };
  return api;
}
