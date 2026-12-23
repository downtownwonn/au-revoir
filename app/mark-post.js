// AU REVOIR - marking a post (2026-12-10, user): now and then the dog goes to a tree, the cottage wall, a lantern, a fence,
// the mailbox or a rock near by, stands beside it (its side to it), sniffs the foot of it for a while, then higher up, and
// lifts the hind leg on that side. One of the brain's own behaviours (interaction/ brain.js extraBehaviours), so a touch,
// its name or the rain interrupt it as usual. A post is available again after a short cooldown, rarely in the rain.
//   const MP = createMarkPost({ posts, ok, dog, groundY });  extraBehaviours: (kit) => ({ markPost: { score: () => MP.score(kit), *run() { yield* MP.run(kit); } } })
//   every frame MP.update(dt)
import * as THREE from 'three';

const KINDS = ['tree', 'cottage', 'lantern', 'fence', 'mailbox', 'birdhouse', 'stone'];
export function measureMarkPosts(objects) {
  const posts = [], box = new THREE.Box3(), center = new THREE.Vector3();
  for (const { kind, obj } of objects) {
    if (!KINDS.includes(kind)) continue;
    box.setFromObject(obj);
    if (box.isEmpty()) continue;
    const hx = (box.max.x - box.min.x) / 2, hz = (box.max.z - box.min.z) / 2;
    if (kind === 'stone' && Math.max(hx, hz) > 1.3) continue;
    if (kind === 'tree') obj.getWorldPosition(center);
    else box.getCenter(center);
    posts.push({ kind, obj, cx: center.x, cz: center.z, hx: kind === 'tree' ? .6 : hx, hz: kind === 'tree' ? .6 : hz });
  }
  return posts;
}

export function createMarkPost({ posts, ok, dog, groundY = () => 0, wetAt = () => -9, clear = () => true, seen = () => true }) {
  const S = { since: 7 + Math.random() * 10, last: [] };
  // Try the closest spot first, then give the dog enough room to turn beside the post.
  function* spotsBy(p) {
    for (const gap of [1, 1.6, 2.2, 2.8, 3.4]) for (const a of [0, .6, -.6, 1.2, -1.2, 1.8, -1.8, 2.45, -2.45]) {
      const dx = Math.sin(a), dz = Math.cos(a);
      const ex = p.cx + Math.max(-p.hx, Math.min(p.hx, dx * 9)), ez = p.cz + Math.max(-p.hz, Math.min(p.hz, dz * 9));
      yield { at: [ex + dx * gap, ez + dz * gap], foot: [ex, ez] };
    }
  }
  function choose(maxD = 20) {
    const x = dog.position.x, z = dog.position.z, list = [];
    for (const p of posts) {
      if (S.last.includes(p.obj)) continue;
      const d = Math.hypot(p.cx - x, p.cz - z);
      if (d > maxD || d < 1) continue;
      list.push([p, 1 / (1 + d)]);
    }
    // by chance, nearer first; the first whose spot the camera really sees (nothing between: a tree in front, a roof)
    for (let n = 0; n < 8 && list.length; n++) {
      let r = Math.random() * list.reduce((sum, [, weight]) => sum + weight, 0);
      const i = Math.max(0, list.findIndex(([, weight]) => (r -= weight) <= 0));
      const [p] = list.splice(i, 1)[0];
      for (const s of spotsBy(p)) {
        if (ok(...s.at) && wetAt(...s.at) < -.8 && clear(...s.at) && seen(...s.at)) return [p, s];
      }
    }
    return null;
  }
  const api = {
    get state() { return S; },
    score(k) {
      if (S.since > 0 || k.walk.mode !== 'idle') return 0;
      const P = k.profile(), marker = P.habits?.includes('marker');
      return 0.8 * (marker ? 2 : 1) * (k.env().weather === 'rain' ? 0.15 : 1) * (0.6 + k.need.boredom);
    },
    /** a post within maxD of the dog (seen, ok) or null: for a stop on the way somewhere (outings.js) */
    pick: (maxD = 6) => choose(maxD),
    *run(k) { const c = choose(); S.since = c ? 26 + Math.random() * 22 : 12; if (c) yield* api.mark(k, c); },
    /** go to it, sniff the foot and higher up, lift the hind leg on its side */
    *mark(k, c) {
      const [p, s] = c; S.last.push(p.obj); if (S.last.length > 4) S.last.shift(); S.since = Math.max(S.since, 26);
      if (!(yield* k.go(s.at[0], s.at[1]))
        || Math.hypot(dog.position.x - s.at[0], dog.position.z - s.at[1]) > 1.45) return false;
      // side on: turn along it, so the post is beside the hind leg
      const tx = s.foot[0] - dog.position.x, tz = s.foot[1] - dog.position.z, side = Math.random() < 0.5 ? 1 : -1;
      yield* k.turnTo(dog.position.x + tz * side * 3, dog.position.z - tx * side * 3);
      const gy = groundY(...s.foot);
      k.lookAt(s.foot[0], gy + 0.15, s.foot[1]); k.act('sniffGround'); yield k.rnd(2.2, 3.8); if (Math.random() < 0.4) k.say('', '킁킁');
      k.lookAt(s.foot[0], gy + 0.7, s.foot[1]); k.act('sniff'); yield k.rnd(1.2, 2);
      k.look.set(null);
      // which hind leg: the one on the post's side (left = (cos yaw, -sin yaw) of where it faces)
      const f = k.turn.facing(), lx = Math.cos(f), lz = -Math.sin(f), leg = (s.foot[0] - dog.position.x) * lx + (s.foot[1] - dog.position.z) * lz > 0 ? 'L' : 'R';
      k.an.pee(leg); yield 4; k.act('sniff'); yield 1.2; k.act('wag2'); yield 0.6;
      k.need.boredom *= 0.6; return true;
    },
    update(dt) { if (S.since > 0) S.since -= dt; },
  };
  return api;
}
