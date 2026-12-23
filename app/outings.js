// AU REVOIR - outings (2026-12-08; 2026-12-09: one of the dog's own behaviours). Now and then, when it is bored and has
// energy, the dog picks a place in an open zone (by season, time of day, weather, its character and what it did lately),
// walks there along the paths (stopping on the way now and then to sniff or to look at a creature near by), does what the
// place is for (looks out over the view, sniffs the flowers, watches the ducks, rests, plays) and then lives on there.
// It is the brain's behaviour 'outing' (interaction/ brain.js extraBehaviours): a touch, its name or the rain interrupt
// it like any of its own behaviours.   ?outing=0 = off, ?outing=fast = every ~20 s (checks)
import * as THREE from 'three';
import { PLACE_OF, OPEN_FIELDS } from './profile-app.js';   // [ob3] the owner's places (onboarding / memo)

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
// what each kind of place is for: the steps on arrival ([act, seconds]) and the line said on the way
const DO = {
  view: { steps: [['look'], ['sit', 2.5], ['tilt', 2], ['look', 3], ['wag2', 1]], say: ['저 멀리 구경하러 가요', '높은 데 올라가 보고 싶대요'] },
  flowers: { steps: [['look'], ['sniffGround', 4], ['sniff', 2], ['wag3', 1.5]], say: ['꽃 냄새 맡으러 가요', '꽃밭에 가고 싶대요'] },
  water: { steps: [['look'], ['sit', 2], ['look', 3.5], ['tilt', 1.6]], say: ['물 구경하러 가요', '물가에 가 보고 싶대요'] },
  rest: { steps: [['look'], ['sit', 2.5], ['lie', 6], ['stand', 1.2]], say: ['좀 쉬러 가요', ''] },
  play: { steps: [['bow', 2.2], ['stand', 0.6], ['wag4', 1.5], ['sniffGround', 3]], say: ['놀러 가요!', '저기 가 보고 싶대요'] },
  home: { steps: [['look'], ['sit', 2], ['wag2', 1.5]], say: ['집으로 돌아가요', ''] },
  reeds: { steps: [['look'], ['sit', 2], ['look', 3], ['tilt', 1.5], ['wag2', 1]], say: ['갈대밭 사이로 걸어가요', '갈대 사이를 지나가고 싶대요'] },
};
const SPOT_KINDS = { water: ['water', 'reeds'], flowers: ['flowers'], bench: ['rest', 'view'], tree: ['rest', 'play'], cottage: ['home'] };

/** places: [{ id, name, x, z, kind, look: [x, z], steps (own interaction; [...] or (env) => [...]), say: [lines], via: [[x, z], ...] (walked through first), season: { spring: 2, ... }, time: { morning: 1.5, ... } }]
 *  goTo(x, z, again, through): the scene's route walk; through = a pass-only spot (the reed bed) may be a waypoint.
 *  Use: createInteraction({ extraBehaviours: (kit) => ({ outing: { score: () => O.score(kit), *run() { yield* O.run(kit); } } }) });
 *  every frame O.update(dt, brainName). Step kinds: [act, s], ['look'], ['to', x, z], ['face', x, z], ['at', x, h, z, s],
 *  ['watch', () => pos, s], ['say', emoji, text], ['bow', s] */
export function createOutings({ places, ok, dog, walk, goTo, getEnv, say = () => {}, groundY = () => 0, marker = () => null }) {
  const Q = new URLSearchParams(location.search), off = Q.get('outing') === '0', fast = Q.get('outing') === 'fast';
  const S = { on: false, phase: null, place: null, step: 0, since: fast ? 15 : rnd(12, 24), last: [], forced: null };
  function weight(p, env, k) {
    const d = Math.hypot(p.x - dog.position.x, p.z - dog.position.z); if (d < 10) return 0;   // right here: not an outing
    const P = k.profile(), T = k.traits();
    let w = Math.exp(-d / 46) * (p.season?.[env.season] ?? 1) * (p.time?.[env.time] ?? 1);
    if (S.last.includes(p.id)) w *= S.last[S.last.length - 1] === p.id ? 0.05 : 0.35;
    if ((SPOT_KINDS[P.spot] || []).includes(p.kind)) w *= 2.5;
    // [ob3] the favourite place (a world place group) and the places from the owner's memo
    if ((P.spots || [P.spot]).some((g) => (PLACE_OF[g] || []).includes(p.id))) w *= 3;   // [ob4] every chosen place (app/profile-app.js brainProfile)
    if ((P.places || []).some((g) => (PLACE_OF[g] || []).includes(p.id))) w *= 2.2;
    if (P.runsOpen && OPEN_FIELDS.some((g) => PLACE_OF[g].includes(p.id))) w *= 1.6;
    if (p.kind === 'water' && P.water === 'avoid') w *= 0.2;
    if (p.kind === 'home') w *= env.time === 'night' || k.need.stamina < 0.45 ? 4 : 0.3;
    if (p.kind === 'view') w *= 1 + Math.max(0, T.curiosity ?? 0);
    if (p.kind === 'play') w *= 1 + Math.max(0, T.energy ?? 0);
    return ok(p.x, p.z) ? w : 0;
  }
  function choose(k) {
    const env = getEnv(), list = places.map((p) => [p, weight(p, env, k)]).filter(([, w]) => w > 0); if (!list.length) return null;
    let r = Math.random() * list.reduce((s, [, w]) => s + w, 0); for (const [p, w] of list) if ((r -= w) <= 0) return p; return list[0][0];
  }
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function* walkTo(k, x, z, through) {   // the route walk, with a sniff or a look at a creature now and then on the way
    if (!goTo(x, z, false, through)) return false;
    const goal = walk.goal;
    let t = 0, run = 0, tot = 0, px = dog.position.x, pz = dog.position.z, looked = 0, sniffAt = rnd(10, 19);
    let lastStopDistance = Infinity;
    while (walk.mode === 'go' && t < 120) {
      yield 0.3; t += 0.3; const step = Math.hypot(dog.position.x - px, dog.position.z - pz); run += step; tot += step; px = dog.position.x; pz = dog.position.z;
      if (walk.mode !== 'go') break;
      // [map6] Transit waypoints continue the route without a stop for an activity.
      const distance = Math.hypot(goal[0] - px, goal[1] - pz);
      if (!ok(px, pz) || distance <= 5 || distance > lastStopDistance - 3) continue;
      // (2026-12-10, user) once on the way: a post near the route is sniffed and marked, then on it goes
      const M = marker(); if (S.wantMark && M?.state.since <= 0 && tot > 9 && Math.random() < 0.25) { const c = M.pick(6); if (c) { S.wantMark = false; lastStopDistance = distance; k.act('stop'); yield 0.3; yield* M.mark(k, c); walk.gait = 'walk'; if (!goTo(x, z, false, through)) return false; run = 0; continue; } }
      const c = k.aff.creatures(px, pz, 7)[0];
      if (c && t - looked > 8 && Math.random() < 0.12) { looked = t; lastStopDistance = distance; k.act('stop'); k.look.set(() => c.pos); say(pick(['👀', '!', ''])); yield rnd(1.4, 2.2); k.look.set(null); if (!goTo(x, z, false, through)) return false; continue; }
      if (run > sniffAt) { run = 0; lastStopDistance = distance; sniffAt = rnd(10, 19); k.act('stop'); yield 0.3; k.act('sniffGround'); yield rnd(1.4, 2.2); if (!goTo(x, z, false, through)) return false; }
    }
    return walk.mode === 'idle' && Math.hypot(goal[0] - dog.position.x, goal[1] - dog.position.z) < 1;
  }
  // [ob3] (memo: "들판에서 왔다갔다 뛰어다니는 걸 좋아했다") on an open field it runs back and forth a few times, then sniffs
  function* runAbout(k, p) {
    say('♪'); k.an.playBow(); yield 1.2; k.act('stand'); yield 0.3;
    const cx = dog.position.x, cz = dog.position.z;
    for (let i = 0, n = 3 + Math.floor(Math.random() * 3), a = Math.random() * 6.28; i < n; i++) {
      a += Math.PI * (0.7 + Math.random() * 0.6);   // there and back again, roughly
      let q = null; for (let t = 0; t < 8 && !q; t++) { const r = rnd(5, 10), x = cx + Math.sin(a + t * 0.5) * r, z = cz + Math.cos(a + t * 0.5) * r; if (ok(x, z)) q = [x, z]; }
      if (q) yield* k.go(q[0], q[1], 'run', { glance: false });
    }
    k.need.stamina = Math.max(0.15, k.need.stamina - 0.1); k.act('sniffGround'); yield 2; k.act('wag3'); yield 1.2;
  }
  function* doSteps(k, p, track = false) {
    const own = typeof p.steps === 'function' ? p.steps(getEnv()) : p.steps, steps = own || DO[p.kind].steps;
    const lookAtPlace = () => { const [lx, lz] = p.look || [p.x, p.z + 8]; k.look.set(v3(lx, dog.position.y + 1.2, lz)); return k.turn.pivotToward(lx, lz); };
    for (const [index, st] of steps.entries()) {
      if (track) S.step = index;
      const a = st[0], dur = typeof st[1] === 'number' && st.length === 2 ? st[1] : 1.5;
      if (a === 'look') { const done = lookAtPlace(); if (Math.random() < 0.5) say(pick(['♡', '😌', '!', ''])); yield k.until(done, 2); yield 0.4; }
      else if (a === 'to') { k.look.set(null); yield* k.rise(); if (goTo(st[1], st[2])) yield k.until(() => walk.mode !== 'go', 15); yield 0.3; }
      else if (a === 'dash') { k.look.set(null); yield* k.rise(); yield* k.go(st[1], st[2], 'run', { glance: false }); }
      else if (a === 'chaseButterfly') {
        const { x, z } = dog.position;
        const butterfly = k.aff.creatures(x, z, 7).find((c) => c.kind === 'butterfly');
        if (butterfly) {
          const { x: bx, z: bz } = butterfly.pos;
          k.look.set(() => butterfly.pos);
          if (ok(bx, bz)) { yield* k.rise(); yield* k.go(bx, bz, 'run', { glance: false }); }
          else yield k.until(k.turn.pivotToward(bx, bz), 2);
          k.look.set(null);
        }
      }
      else if (a === 'face') { yield* k.rise(); yield k.until(k.turn.pivotToward(st[1], st[2]), 2); }
      else if (a === 'at') { k.look.set(v3(st[1], groundY(st[1], st[3]) + st[2], st[3])); yield st[4] ?? 2; }
      else if (a === 'watch') { const q = st[1](); if (q) { if (Math.abs(k.turn.angleTo(q.x, q.z)) > 1.2) yield k.until(k.turn.pivotToward(q.x, q.z), 2); k.look.set(() => st[1]() || q); } else lookAtPlace(); yield st[2] ?? 3; }
      else if (a === 'say') { say(st[1], st[2] || ''); yield 0.6; }
      else if (a === 'bow') { yield* k.rise(); k.an.playBow(); yield st[1] ?? 2.2; }
      else { k.act(a); if (a === 'lie') k.look.set(null); yield dur; }
    }
  }
  const api = {
    get state() { return S; }, places, doSteps,
    /** a test hook: go there next (as soon as the dog is between two things) */
    start(p) { S.forced = p; S.since = 0; return true; },
    stop() { S.forced = null; S.on = false; S.phase = null; },
    score(k) {
      if (off) return 0; if (S.forced) return 60; if (S.since > 0 || k.walk.mode !== 'idle') return 0;
      const env = getEnv(); if (env.weather === 'rain' && k.profile().rain !== 'like') return 0;
      const tired = k.need.stamina < 0.45 && env.time === 'night', mood = k.need.stamina > 0.4 && (k.need.boredom > 0.2 || fast);
      return mood || tired ? (fast ? 8 : 2.3) : 0;
    },
    *run(k) {
      const again = !!S.forced && S.resumes > 0, p = S.forced || choose(k); S.forced = null; if (!p) { S.since = 20; return; }
      S.on = true; S.phase = 'go'; S.place = p; if (!again) { S.resumes = 0; S.wantMark = Math.random() < 0.8; S.last.push(p.id); if (S.last.length > 3) S.last.shift(); }
      const line = pick(p.say || DO[p.kind].say); if (!again) k.act('wag2'); if (!again && Math.random() < 0.6) say(pick(['♪', '!', '']), line ? `${p.name}: ${line}` : '');
      yield* k.rise(); walk.gait = 'walk'; // The map's existing run logic switches back to a walk before arrival.
      const route = [...(p.via || []), [p.x, p.z]];
      for (let i = 0; i < route.length; i++) { const done = yield* walkTo(k, route[i][0], route[i][1], i < route.length - 1); if (!done && i === route.length - 1) { S.on = false; S.phase = null; S.since = 20; return; } }
      walk.gait = 'walk'; S.phase = 'do'; yield 0.3;
      yield* doSteps(k, p, true);
      if (k.profile().runsOpen && OPEN_FIELDS.some((g) => PLACE_OF[g].includes(p.id)) && k.need.stamina > 0.35) yield* runAbout(k, p);   // [ob3]
      k.need.boredom = 0.05; k.need.stamina = Math.max(0.2, k.need.stamina - 0.08); k.act('wag1'); k.look.set(null);
      S.on = false; S.phase = null; S.resumes = 0; S.since = fast ? 15 : rnd(22, 45);
    },
    /** every frame: the countdown to the next outing; an outing cut short by the user (touch, name) is closed */
    update(dt, brainName) {
      if (S.on && brainName !== 'outing') {   // its own glance at a creature or at the sky: it goes on afterwards; the user (touch, name): it stays
        const resume = ['watchCreature', 'notice-env', 'pause'].includes(brainName) && S.phase === 'go' && (S.resumes = (S.resumes || 0) + 1) <= 3;
        S.on = false; S.phase = null; if (resume) { S.forced = S.place; S.since = 0; } else { S.resumes = 0; S.since = fast ? 15 : rnd(18, 32); } }
      if (!S.on && S.since > 0) S.since -= dt;
    },
  };
  return api;
}
