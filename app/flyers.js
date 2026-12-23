// AU REVOIR - two new creatures for the wider world, on the ecosystem's species interface (world/eco/core.js
// createEcosystem: species = { name, create(ctx, cfg, rng) -> { agents, count, update, setVisible, setCount } }):
//   gull       a real gull shape (not the garden bird recoloured): white body and head, pale grey wings with black tips,
//              a yellow beak; glides in wide slow circles over the coast, now and then lands on the sand, walks a few
//              steps, lifts off again when the dog comes close. cfg: { count, spots: [[x, z]], centres: [[x, z, r]] }
//   dragonfly  a slim pastel body and four clear wings; darts between cattail / iris tips over the water, hovers, perches
//              on a tip (wings flat) for a while. cfg: { count, perches: [[x, y, z]] }
import * as THREE from 'three';
import { paperMat, partSet } from '../world/eco/core.js';

const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return g; };
const poly = (pts) => { const out = []; for (let i = 1; i + 1 < pts.length; i++) out.push(pts[0], pts[i], pts[i + 1]); return tri(out); };
const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), BASE = new THREE.Matrix4();
const local = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export const gull = {
  name: 'gull',
  create(ctx, cfg, rng) {
    const sc = (ctx.map.scale ?? 2) * 1.15 * 0.7, n = cfg.max ?? cfg.count * 2;   // 0.7 x (2026-11-30)
    const wing = poly([[0, 0, -0.12], [0.55, 0.02, -0.1], [0.95, 0.04, 0.02], [0.55, 0.02, 0.12], [0, 0, 0.13]]), tip = poly([[0.9, 0.04, -0.02], [1.25, 0.05, 0.06], [0.95, 0.04, 0.07]]);
    const mirror = (g) => { const m = g.clone(); m.scale(-1, 1, 1); m.computeVertexNormals(); return m; };
    const parts = [
      { name: 'body', geo: new THREE.SphereGeometry(0.13, 10, 8).scale(0.9, 0.85, 2.3), mat: paperMat('#fbfbf8') },
      { name: 'head', geo: new THREE.SphereGeometry(0.1, 10, 8), mat: paperMat('#ffffff') },
      { name: 'beak', geo: new THREE.ConeGeometry(0.025, 0.12, 6).rotateX(Math.PI / 2), mat: paperMat('#f4d06a') },
      { name: 'tail', geo: poly([[-0.07, 0, 0], [0.07, 0, 0], [0.05, 0, -0.2], [-0.05, 0, -0.2]]), mat: paperMat('#f2f2ee') },
      { name: 'wingL', geo: wing, mat: paperMat('#d4dbe3') }, { name: 'wingR', geo: mirror(wing), mat: paperMat('#d4dbe3') },
      { name: 'tipL', geo: tip, mat: paperMat('#4a4a52') }, { name: 'tipR', geo: mirror(tip), mat: paperMat('#4a4a52') },
      { name: 'legs', geo: new THREE.BoxGeometry(0.1, 0.16, 0.02), mat: paperMat('#f0c070') },
    ];
    const set = partSet(ctx, parts, n, sc), agents = [];
    for (let i = 0; i < n; i++) { const c = cfg.centres[i % cfg.centres.length];
      agents.push({ pos: new THREE.Vector3(c[0] + (rng() - 0.5) * c[2], 6 + rng() * 4, c[1] + (rng() - 0.5) * c[2]), state: 'circle', t: rng() * 20, ang: rng() * 6.28, r: c[2] * (0.6 + rng() * 0.5), cx: c[0], cz: c[1], h: 6 + rng() * 4, dur: 14 + rng() * 20, yaw: 0, flap: 0, bank: 0, land: null }); }
    const inst = { agents, count: cfg.count, drawCalls: parts.length, visible: true,
      setVisible(on) { inst.visible = on; for (const m of set.meshes) m.visible = on; }, setCount(c) { inst.count = Math.min(n, c); set.setCount(inst.count); },
      update(dt) {
        const hero = ctx.hero;
        for (let i = 0; i < n; i++) { const a = agents[i]; if (i >= inst.count) { set.hide(i); continue; } a.t += dt;
          let wing = 0.25, legs = false;
          let pitch = 0.06;
          if (a.state === 'circle') {
            if ((a.wt = (a.wt ?? 0) - dt) <= 0) { a.turnT = (rng() - 0.5) * 0.8; a.wt = 2.5 + rng() * 4; }
            const dx = a.cx - a.pos.x, dz = a.cz - a.pos.z; let want = a.turnT;
            if (Math.hypot(dx, dz) > a.r) { const d = Math.atan2(Math.sin(Math.atan2(dx, dz) - a.yaw), Math.cos(Math.atan2(dx, dz) - a.yaw)); want = Math.sign(d) * 0.55; }
            a.turn = (a.turn ?? 0) + (want - (a.turn ?? 0)) * Math.min(1, dt * 0.7); a.yaw += a.turn * dt;
            if (!(a.flapT > 0) && (a.ft = (a.ft ?? 2 + rng() * 4) - dt) <= 0) { a.flapT = 0.9 + rng() * 0.9; a.ft = 4 + rng() * 7; }
            const flapping = a.flapT > 0; if (flapping) a.flapT -= dt;
            a.sp = (a.sp ?? 3) + ((flapping ? 3.6 : 2.8) - a.sp) * Math.min(1, dt * 0.5);
            a.pos.x += Math.sin(a.yaw) * a.sp * dt; a.pos.z += Math.cos(a.yaw) * a.sp * dt;
            a.pos.y += (a.h + Math.sin(a.t * 0.21 + i * 1.7) * 1.3 - a.pos.y) * Math.min(1, dt * 0.4);
            a.bank = -a.turn * 1.1; pitch = flapping ? 0 : 0.07; wing = flapping ? 0.1 + 0.42 * Math.sin(a.t * 2 * Math.PI * 2.1) : 0.13 + Math.sin(a.t * 1.1 + i) * 0.03;
            if (a.t > a.dur && cfg.spots.length) { let s = null; for (let k = 0; k < 8 && !s; k++) { const q = cfg.spots[Math.floor(rng() * cfg.spots.length)]; if (Math.hypot(q[0] - hero.x, q[1] - hero.z) > 9) s = q; } if (!s) { a.t = 0; } else { a.land = new THREE.Vector3(s[0], ctx.heightAt(s[0], s[1]), s[1]); a.from = a.pos.clone(); a.state = 'down'; a.t = 0; } } }
          else if (a.state === 'down') { const dx = a.land.x - a.pos.x, dz = a.land.z - a.pos.z, d = Math.hypot(dx, dz), t = Math.atan2(dx, dz);
            a.yaw += Math.atan2(Math.sin(t - a.yaw), Math.cos(t - a.yaw)) * Math.min(1, dt * 1.6); a.sp = Math.max(0.6, Math.min(2.8, d * 0.45));
            a.pos.x += Math.sin(a.yaw) * a.sp * dt; a.pos.z += Math.cos(a.yaw) * a.sp * dt; const ty = a.land.y + Math.min(a.from.y - a.land.y, d * 0.4); a.pos.y += (ty - a.pos.y) * Math.min(1, dt * 2.2);
            const flare = d < 2.4; a.bank = 0; pitch = flare ? -0.4 : 0.12; wing = flare ? 0.15 + 0.55 * Math.sin(a.t * 2 * Math.PI * 3.2) : 0.12; legs = d < 1.6;
            if (d < 0.25 || a.t > 25) { a.pos.copy(a.land); a.state = 'stand'; a.t = 0; a.dur = 6 + rng() * 10; } }
          else if (a.state === 'stand') { legs = true; wing = -0.9; a.bank = 0; pitch = 0; a.pos.y = ctx.heightAt(a.pos.x, a.pos.z); if (Math.sin(a.t * 0.8 + i) > 0.9) { a.pos.x += Math.sin(a.yaw) * dt * 0.4; a.pos.z += Math.cos(a.yaw) * dt * 0.4; } if (rng() < dt * 0.15) a.yaw += (rng() - 0.5) * 1.5;
            if (a.t > a.dur || Math.hypot(hero.x - a.pos.x, hero.z - a.pos.z) < 4.5) { if (Math.hypot(hero.x - a.pos.x, hero.z - a.pos.z) < 4.5) a.yaw = Math.atan2(a.pos.x - hero.x, a.pos.z - hero.z); a.state = 'up'; a.t = 0; a.sp = 0.5; a.from = a.pos.clone(); } }
          else if (a.state === 'up') { a.sp = Math.min(3.2, a.sp + dt * 2.2); a.pos.x += Math.sin(a.yaw) * a.sp * dt; a.pos.z += Math.cos(a.yaw) * a.sp * dt; a.pos.y += dt * (0.6 + a.t * 0.9); legs = a.t < 0.4;
            pitch = -0.3 + Math.min(0.3, a.t * 0.15); a.bank = 0; wing = 0.12 + 0.6 * Math.sin(a.t * 2 * Math.PI * 3);
            if (a.pos.y > a.from.y + a.h * 0.85) { a.state = 'circle'; a.t = 0; a.cx = a.pos.x + Math.sin(a.yaw) * a.r * 0.7; a.cz = a.pos.z + Math.cos(a.yaw) * a.r * 0.7; a.dur = 14 + rng() * 20; a.turn = 0; } }

          BASE.compose(V.set(a.pos.x, a.pos.y + (a.state === 'stand' ? 0.2 : 0), a.pos.z), Q.setFromEuler(E.set(pitch, a.yaw, a.bank, 'YXZ')), S1);   // standing: on its legs
          const folded = wing < -0.5, wl = folded ? local(0.11, 0.09, 0.12, 0, Math.PI / 2 * 0.94, -0.12, 0.5, 1, 1) : local(0.08, 0.04, 0, 0, 0, wing), wr = folded ? local(-0.11, 0.09, 0.12, 0, -Math.PI / 2 * 0.94, 0.12, 0.5, 1, 1) : local(-0.08, 0.04, 0, 0, 0, -wing);   // standing: the wings lie folded along the back
          set.write(i, BASE, [local(0, 0, 0), local(0, 0.1, 0.26), local(0, 0.09, 0.39), local(0, 0.02, -0.27), wl, wr, wl, wr, legs ? local(0, -0.17, 0) : null]); }
        set.commit(); return { agents: inst.count, updated: inst.count }; } };
    set.setCount(inst.count); return inst;
  },
};

export const dragonfly = {
  name: 'dragonfly',
  create(ctx, cfg, rng) {
    const sc = (ctx.map.scale ?? 2) * 0.9, n = cfg.max ?? cfg.count * 2, P = cfg.perches;
    const wing = poly([[0, 0, -0.025], [0.2, 0, -0.03], [0.26, 0, 0], [0.2, 0, 0.03], [0, 0, 0.025]]);
    const parts = [
      { name: 'body', geo: new THREE.CylinderGeometry(0.018, 0.012, 0.42, 6).rotateX(Math.PI / 2).translate(0, 0, -0.08), mat: paperMat('#9ec7e6') },
      { name: 'head', geo: new THREE.SphereGeometry(0.035, 8, 6), mat: paperMat('#7fb3dc') },
      { name: 'wings', geo: (() => { const g = []; for (const [dz, s] of [[0.05, 1], [-0.02, 0.9]]) for (const side of [1, -1]) { const w = wing.clone(); w.scale(side * s, 1, 1); w.translate(0, 0, dz); g.push(w); }
          const pos = g.flatMap((x) => [...x.attributes.position.array]); const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.computeVertexNormals(); return out; })(), mat: paperMat('#f4f8fc', { opacity: 0.75 }) },
    ];
    const set = partSet(ctx, parts, n, sc), agents = [];
    for (let i = 0; i < n; i++) { const p = P[Math.floor(rng() * P.length)]; agents.push({ pos: new THREE.Vector3(p[0], p[1] + 0.6, p[2]), state: 'hover', t: rng() * 3, dur: 1 + rng() * 2, yaw: rng() * 6.28, to: null, from: null }); }
    const pick = (a) => { for (let k = 0; k < 6; k++) { const p = P[Math.floor(rng() * P.length)]; if (Math.hypot(p[0] - a.pos.x, p[2] - a.pos.z) < 9) return p; } return P[Math.floor(rng() * P.length)]; };
    const inst = { agents, count: cfg.count, drawCalls: parts.length,
      setVisible(on) { for (const m of set.meshes) m.visible = on; }, setCount(c) { inst.count = Math.min(n, c); set.setCount(inst.count); },
      update(dt) {
        const hero = ctx.hero;
        for (let i = 0; i < n; i++) { const a = agents[i]; if (i >= inst.count) { set.hide(i); continue; } a.t += dt; let flat = false;
          if (a.state === 'hover') { a.pos.y += Math.sin(a.t * 6 + i) * 0.003; if (a.t > a.dur) { const p = pick(a), perch = rng() < 0.45; a.to = new THREE.Vector3(p[0], p[1] + (perch ? 0.02 : 0.5 + rng() * 0.8), p[2]); a.from = a.pos.clone(); a.state = 'dart'; a.t = 0; a.perch = perch; a.yaw = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z); } }
          else if (a.state === 'dart') { const d = a.from.distanceTo(a.to), u = Math.min(1, a.t / Math.max(0.35, d / 5)), e = u * u * (3 - 2 * u); a.pos.lerpVectors(a.from, a.to, e); a.pos.y += Math.sin(u * Math.PI) * 0.25;
            if (u >= 1) { a.state = a.perch ? 'perch' : 'hover'; a.t = 0; a.dur = a.perch ? 3 + rng() * 6 : 0.6 + rng() * 1.6; } }
          else if (a.state === 'perch') { flat = true; if (a.t > a.dur || Math.hypot(hero.x - a.pos.x, hero.z - a.pos.z) < 2.6) { a.state = 'hover'; a.t = 0; a.dur = 0.3; a.pos.y += 0.4; } }
          BASE.compose(a.pos, Q.setFromEuler(E.set(0, a.yaw, 0)), S1);
          const flick = flat ? 0 : Math.sin(a.t * 60 + i) * 0.35;
          set.write(i, BASE, [local(0, 0, 0), local(0, 0, 0.14), local(0, 0.02, 0.05, 0, 0, flick)]); }
        set.commit(); return { agents: inst.count, updated: inst.count }; } };
    set.setCount(inst.count); return inst;
  },
};
