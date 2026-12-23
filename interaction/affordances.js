// Au revoir - interaction: what the dog can DO with each kind of map piece (world-rules KIND_RULES kinds). A new map
// only registers its pieces under a kind (RULES.wrapKit) and every affordance applies; a piece can add its own with
// obj.userData.afford = ['sniff', 'rest', ...]. Creatures come from eco.agents() (kind = species name).
import * as THREE from 'three';

export const AFFORD = {
  flowers: ['sniff'], reeds: ['sniff', 'water'], bush: ['sniff', 'mark'], stone: ['sniff', 'mark'], lantern: ['sniff', 'mark'],
  mailbox: ['sniff'], birdhouse: ['watch'], bench: ['rest'], tree: ['rest', 'mark', 'shelter'], cottage: ['shelter', 'rest'],
  fence: ['sniff'], roseArch: ['sniff'], stoneBridge: [],
};
export const CREATURE_INTEREST = { butterfly: 1, bee: 0.6, bird: 0.8, dragonfly: 1, ladybug: 0.25, ant: 0 };

export function createAffordances({ rules, eco = null }) {
  let spots = [];
  const v = new THREE.Vector3(), box = new THREE.Box3();
  function scan() {
    spots = [];
    for (const { kind, obj } of rules.objects) {
      const list = obj.userData.afford || AFFORD[kind]; if (!list?.length) continue;
      box.setFromObject(obj); box.getCenter(v);
      spots.push({ kind, obj, acts: list, x: v.x, z: v.z, y: box.min.y + 0.3, top: box.max.y, r: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 });
    }
    return spots;
  }
  return {
    scan, get spots() { return spots; },
    /** spots that offer act within maxD of (x, z), nearest first; recent: Set of objects to skip */
    near(act, x, z, maxD = 20, recent = null) {
      return spots.filter((s) => s.acts.includes(act) && !(recent && recent.has(s.obj))).map((s) => ({ s, d: Math.hypot(s.x - x, s.z - z) - s.r }))
        .filter((e) => e.d < maxD).sort((a, b) => a.d - b.d).map((e) => e.s);
    },
    /** visible creatures by interest (nearest weighted), [{ kind, pos, state, d, interest }] */
    creatures(x, z, maxD = 14) {
      if (!eco || !eco.group.visible) return [];
      return eco.agents().map((a) => ({ ...a, d: Math.hypot(a.pos.x - x, a.pos.z - z), interest: CREATURE_INTEREST[a.kind] ?? 0.3 }))
        .filter((a) => a.d < maxD && a.interest > 0).sort((a, b) => b.interest / (1 + b.d) - a.interest / (1 + a.d));
    },
  };
}
