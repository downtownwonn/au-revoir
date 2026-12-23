// AU REVOIR - playing on the open beach (2026-12-10, user): on the sand, with energy, the dog plays: a play bow, then 3-5
// runs across the beach, now and then a bow in between, once a dash down to the water's edge (it looks out to sea, tilts
// its head) and back up the sand; then it sits, panting happily. One of the brain's own behaviours (extraBehaviours).
//   const BP = createBeachPlay({ onSand, ok, dog, seaW });  extraBehaviours: (kit) => ({ beachPlay: { score: () => BP.score(kit), *run() { yield* BP.run(kit); } } })
//   every frame BP.update(dt)
export function createBeachPlay({ onSand, ok, dog, seaW, groundY = () => 0 }) {
  const S = { since: 8 };
  const good = (x, z) => onSand(x, z) && ok(x, z);
  const sandNear = (x, z, r0, r1, away = null) => { for (let i = 0; i < 24; i++) { let a = Math.random() * 6.28; if (away != null) a = away + (Math.random() - 0.5) * 1.6;
      const r = r0 + Math.random() * (r1 - r0), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (good(px, pz)) return [px, pz]; } return null; };
  // down the slope of the sea's distance to a point just above the waterline (seaW: < 0 on land, rising toward the water)
  const edgeFrom = (x, z) => { let px = x, pz = z; for (let i = 0; i < 60; i++) { const w = seaW(px, pz); if (w > -2.4) break; const e = 0.3, gx = seaW(px + e, pz) - seaW(px - e, pz), gz = seaW(px, pz + e) - seaW(px, pz - e), l = Math.hypot(gx, gz) || 1; px += gx / l * 0.5; pz += gz / l * 0.5; }
    return good(px, pz) ? [px, pz] : null; };
  return {
    get state() { return S; }, sandNear, edgeFrom,
    score(k) {
      if (S.since > 0 || k.walk.mode !== 'idle' || !onSand(dog.position.x, dog.position.z) || k.need.stamina < 0.45) return 0;
      return 1.3 * (1 + Math.max(0, k.traits().energy ?? 0)) * (k.env().weather === 'rain' ? 0.2 : 1);
    },
    *run(k) {
      S.since = 50 + Math.random() * 40;
      yield* k.rise(); k.act('wag4'); k.say('♪'); k.an.playBow(); yield 2; k.act('stand'); yield 0.4;
      const laps = 3 + Math.floor(Math.random() * 3), sea = Math.floor(1 + Math.random() * (laps - 1));
      for (let i = 0; i < laps; i++) {
        const x = dog.position.x, z = dog.position.z;
        if (i === sea) {   // a dash to the water's edge, a look out to sea, then back up the sand
          const e = edgeFrom(x, z); if (e) { yield* k.go(e[0], e[1], 'run', { glance: false });
            const gx = seaW(e[0] + 0.3, e[1]) - seaW(e[0] - 0.3, e[1]), gz = seaW(e[0], e[1] + 0.3) - seaW(e[0], e[1] - 0.3), l = Math.hypot(gx, gz) || 1;
            yield* k.turnTo(e[0] + gx / l * 6, e[1] + gz / l * 6); k.lookAt(e[0] + gx / l * 10, groundY(e[0], e[1]) + 0.5, e[1] + gz / l * 10); yield 1.8;
            if (Math.random() < 0.6) { k.act('tilt'); yield 1.4; } k.look.set(null);
            const back = sandNear(e[0], e[1], 5, 9, Math.atan2(-gx, -gz)); if (back) yield* k.go(back[0], back[1], 'run', { glance: false }); continue; } }
        const p = sandNear(x, z, 6, 13); if (!p) break;
        yield* k.go(p[0], p[1], 'run', { glance: false });
        if (Math.random() < 0.35) { k.an.playBow(); yield 1.6; k.act('stand'); yield 0.3; }
      }
      k.need.stamina = Math.max(0.15, k.need.stamina - 0.12); k.need.boredom = 0;
      k.act('sit'); yield 1.2; k.act('wag3'); k.say('', Math.random() < 0.5 ? '헥헥, 신났대요' : ''); yield 2.5;
    },
    update(dt) { if (S.since > 0) S.since -= dt; },
  };
}
